package com.antonio.bodydashboard;

import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.PointF;
import android.media.FaceDetector;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;
import android.util.Base64;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.UUID;

/**
 * One photo per workout or day, in the app's private storage and named by workout ID or date. src/local/photos.ts
 * re-encodes each image first, which leaves out its location and other metadata. Photos are never synced or backed up.
 */
@CapacitorPlugin(name = "Photos")
public class PhotosPlugin extends Plugin {

    private static final int MAX_FACES = 8;
    /** Large enough for faces in a group, and quick on slow phones. */
    private static final int FACE_IMAGE_EDGE = 1000;

    @PluginMethod
    public void list(PluginCall call) {
        JSArray photos = new JSArray();
        File[] files = folder().listFiles((dir, name) -> name.endsWith(".jpg"));
        if (files != null) for (File file : files) photos.put(
            new JSObject()
                .put("id", file.getName().replace(".jpg", ""))
                .put("path", file.getPath())
                .put("modified", file.lastModified())
        );
        call.resolve(new JSObject().put("photos", photos));
    }

    @PluginMethod
    public void save(PluginCall call) {
        try {
            File photo = photo(call);
            File part = new File(folder(), "new.part");
            Files.write(part.toPath(), bytes(call));
            // The old photo stays until the new one is complete.
            Files.move(part.toPath(), photo.toPath(), StandardCopyOption.REPLACE_EXISTING);
            call.resolve();
        } catch (IOException e) {
            call.reject("The photo could not be saved. Check that the phone has free space.", e);
        }
    }

    @PluginMethod
    public void remove(PluginCall call) {
        try {
            Files.deleteIfExists(photo(call).toPath());
            call.resolve();
        } catch (IOException e) {
            call.reject("The photo could not be removed.", e);
        }
    }

    /** For a restored workout, which gets a new ID. */
    @PluginMethod
    public void copy(PluginCall call) {
        try {
            File from = photo(call.getString("id", ""));
            File to = photo(call.getString("to", ""));
            if (from.exists()) {
                File part = new File(folder(), "new.part");
                Files.copy(from.toPath(), part.toPath(), StandardCopyOption.REPLACE_EXISTING);
                Files.move(part.toPath(), to.toPath(), StandardCopyOption.REPLACE_EXISTING);
            }
            call.resolve();
        } catch (IOException e) {
            call.reject("The photo could not be kept. Check that the phone has free space.", e);
        }
    }

    /** Where faces are, as fractions of the photo. Android's detector needs faces that are upright and look forward. */
    @PluginMethod
    public void faces(PluginCall call) {
        String path = photo(call).getPath();
        BitmapFactory.Options options = new BitmapFactory.Options();
        options.inJustDecodeBounds = true;
        BitmapFactory.decodeFile(path, options);
        int edge = Math.max(options.outWidth, options.outHeight);
        options.inJustDecodeBounds = false;
        options.inSampleSize = Math.max(1, edge / FACE_IMAGE_EDGE);
        Bitmap image = BitmapFactory.decodeFile(path, options);
        if (image == null) {
            call.reject("The photo could not be read.");
            return;
        }
        // The detector accepts only this format and an even width.
        Bitmap even = Bitmap.createBitmap(image, 0, 0, image.getWidth() & ~1, image.getHeight());
        Bitmap input = even.copy(Bitmap.Config.RGB_565, false);
        FaceDetector.Face[] found = new FaceDetector.Face[MAX_FACES];
        int count = new FaceDetector(input.getWidth(), input.getHeight(), MAX_FACES).findFaces(input, found);
        JSArray faces = new JSArray();
        for (int i = 0; i < count; i++) {
            PointF middle = new PointF();
            found[i].getMidPoint(middle);
            // It reports only the eyes. A head reaches about this far around them.
            float eyes = found[i].eyesDistance();
            faces.put(
                new JSObject()
                    .put("x", (middle.x - eyes * 1.2) / input.getWidth())
                    .put("y", (middle.y - eyes * 1.4) / input.getHeight())
                    .put("width", (eyes * 2.4) / input.getWidth())
                    .put("height", (eyes * 3.4) / input.getHeight())
            );
        }
        call.resolve(new JSObject().put("faces", faces));
    }

    /** Opens Android's share menu. The chosen app can read this one image. */
    @PluginMethod
    public void share(PluginCall call) {
        try {
            File folder = new File(getContext().getCacheDir(), "shared");
            // An app may still be reading the last card, so only older ones go.
            File[] cards = folder.listFiles();
            long hourAgo = System.currentTimeMillis() - 3_600_000;
            if (cards != null) for (File old : cards) if (old.lastModified() < hourAgo) old.delete();
            Files.createDirectories(folder.toPath());
            boolean png = isPng(call);
            File card = new File(folder, "workout-" + UUID.randomUUID() + (png ? ".png" : ".jpg"));
            Files.write(card.toPath(), bytes(call));
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", card);
            Intent send = new Intent(Intent.ACTION_SEND)
                .setType(png ? "image/png" : "image/jpeg")
                .putExtra(Intent.EXTRA_STREAM, uri)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            send.setClipData(ClipData.newRawUri(null, uri));
            getActivity().startActivity(Intent.createChooser(send, null));
            call.resolve();
        } catch (IOException e) {
            call.reject("The card could not be prepared. Check that the phone has free space.", e);
        }
    }

    /** Adds the card to the gallery. An app needs no permission for its own images from Android 10. */
    @PluginMethod
    public void saveToGallery(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            call.reject("Saving to the gallery needs Android 10 or newer. Use Share instead.");
            return;
        }
        boolean png = isPng(call);
        ContentResolver resolver = getContext().getContentResolver();
        ContentValues values = new ContentValues();
        values.put(MediaStore.Images.Media.DISPLAY_NAME, "workout-" + System.currentTimeMillis() + (png ? ".png" : ".jpg"));
        values.put(MediaStore.Images.Media.MIME_TYPE, png ? "image/png" : "image/jpeg");
        values.put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/Body Dashboard");
        values.put(MediaStore.Images.Media.IS_PENDING, 1);
        Uri uri = null;
        try {
            uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
            if (uri == null) throw new IOException("The gallery refused the image");
            try (OutputStream out = resolver.openOutputStream(uri)) {
                if (out == null) throw new IOException("The gallery image could not be opened");
                out.write(bytes(call));
            }
            values.clear();
            values.put(MediaStore.Images.Media.IS_PENDING, 0);
            resolver.update(uri, values, null, null);
            call.resolve();
        } catch (IOException | RuntimeException e) {
            if (uri != null) resolver.delete(uri, null, null);
            call.reject("The card could not be saved. Check that the phone has free space.", e);
        }
    }

    private static boolean isPng(PluginCall call) {
        return "png".equals(call.getString("type"));
    }

    private File folder() {
        File folder = new File(getContext().getFilesDir(), "photos");
        folder.mkdirs();
        return folder;
    }

    private File photo(PluginCall call) {
        return photo(call.getString("id", ""));
    }

    private File photo(String id) {
        if (!id.matches("[0-9a-f-]{1,36}")) throw new IllegalArgumentException("Not a workout ID or date");
        return new File(folder(), id + ".jpg");
    }

    private static byte[] bytes(PluginCall call) {
        return Base64.decode(call.getString("data", ""), Base64.DEFAULT);
    }
}
