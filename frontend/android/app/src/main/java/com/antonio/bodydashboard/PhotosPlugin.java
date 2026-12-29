package com.antonio.bodydashboard;

import android.content.ClipData;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.PointF;
import android.media.FaceDetector;
import android.net.Uri;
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
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.UUID;

/**
 * One photo per workout, in the app's private storage and named after the workout. src/local/photos.ts re-encodes each
 * image first, which leaves out its location and other metadata. Photos are never synced or backed up.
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
            File card = new File(folder, "workout-" + UUID.randomUUID() + ".jpg");
            Files.write(card.toPath(), bytes(call));
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", card);
            Intent send = new Intent(Intent.ACTION_SEND)
                .setType("image/jpeg")
                .putExtra(Intent.EXTRA_STREAM, uri)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            send.setClipData(ClipData.newRawUri(null, uri));
            getActivity().startActivity(Intent.createChooser(send, null));
            call.resolve();
        } catch (IOException e) {
            call.reject("The card could not be prepared. Check that the phone has free space.", e);
        }
    }

    private File folder() {
        File folder = new File(getContext().getFilesDir(), "photos");
        folder.mkdirs();
        return folder;
    }

    private File photo(PluginCall call) {
        String id = call.getString("id", "");
        if (!id.matches("[0-9a-f-]{1,36}")) throw new IllegalArgumentException("Not a workout ID");
        return new File(folder(), id + ".jpg");
    }

    private static byte[] bytes(PluginCall call) {
        return Base64.decode(call.getString("data", ""), Base64.DEFAULT);
    }
}
