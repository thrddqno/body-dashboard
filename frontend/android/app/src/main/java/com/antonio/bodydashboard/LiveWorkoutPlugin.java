package com.antonio.bodydashboard;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.KeyguardManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.os.Build;
import android.view.View;
import android.widget.RemoteViews;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.IOException;
import java.io.InputStream;

/** The workout in progress as a notification, and the logging screen over the lock screen. See src/local/live.ts. */
@CapacitorPlugin(
    name = "LiveWorkout",
    permissions = @Permission(alias = "notifications", strings = Manifest.permission.POST_NOTIFICATIONS)
)
public class LiveWorkoutPlugin extends Plugin {

    private static final String CHANNEL = "workout";
    // Reminders use their own small numbers.
    private static final int ID = 100;
    private static final long HOURS_6 = 6 * 60 * 60 * 1000L;

    @PluginMethod
    public void show(PluginCall call) {
        // Asked once, when it first matters. Logging works the same without it.
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") == PermissionState.PROMPT)
            requestPermissionForAlias("notifications", call, "post");
        else post(call);
    }

    // Reminders.allowed is false without the permission.
    @SuppressLint("MissingPermission")
    @PermissionCallback
    private void post(PluginCall call) {
        Context context = getContext();
        if (Reminders.allowed(context)) {
            // Important enough for the lock screen, but without sound or vibration.
            NotificationChannel channel = new NotificationChannel(
                CHANNEL,
                context.getString(R.string.live_workout),
                NotificationManager.IMPORTANCE_DEFAULT
            );
            channel.setSound(null, null);
            channel.enableVibration(false);
            channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            NotificationManagerCompat notifications = NotificationManagerCompat.from(context);
            notifications.createNotificationChannel(channel);
            String path = call.getString("path", "/");
            Bitmap figure = figure(call.getString("figure"));
            long startedAt = call.getLong("startedAt", 0L);
            notifications.notify(
                ID,
                new NotificationCompat.Builder(context, CHANNEL)
                    .setSmallIcon(R.drawable.ic_stat_activity)
                    .setColor(context.getColor(R.color.reminder))
                    // Also read by watches and screen readers, which do not show the card.
                    .setContentTitle(call.getString("title"))
                    .setContentText(call.getString("text"))
                    .setCustomContentView(card(call, R.layout.live_workout_small, figure))
                    .setCustomBigContentView(card(call, R.layout.live_workout, figure))
                    .setStyle(new NotificationCompat.DecoratedCustomViewStyle())
                    .setContentIntent(open(1, path))
                    .setCategory(NotificationCompat.CATEGORY_WORKOUT)
                    .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                    .setOngoing(true)
                    .setOnlyAlertOnce(true)
                    // Android keeps this timer running, also while the app is closed.
                    .setWhen(startedAt > 0 ? startedAt : System.currentTimeMillis())
                    .setShowWhen(startedAt > 0)
                    .setUsesChronometer(startedAt > 0)
                    .setTimeoutAfter(HOURS_6)
                    .build()
            );
        }
        call.resolve();
    }

    private RemoteViews card(PluginCall call, int layout, Bitmap figure) {
        RemoteViews card = new RemoteViews(getContext().getPackageName(), layout);
        card.setTextViewText(R.id.live_title, call.getString("title"));
        card.setTextViewText(R.id.live_text, call.getString("text"));
        if (figure == null) card.setImageViewResource(R.id.live_figure, R.drawable.ic_stat_activity);
        else card.setImageViewBitmap(R.id.live_figure, figure);
        card.setOnClickPendingIntent(R.id.live_stop, open(2, call.getString("path", "/") + "&finish"));
        if (layout == R.layout.live_workout) {
            int total = call.getInt("total", 0);
            card.setTextViewText(R.id.live_detail, call.getString("detail"));
            card.setViewVisibility(R.id.live_progress, total > 0 ? View.VISIBLE : View.GONE);
            card.setProgressBar(R.id.live_progress, total, call.getInt("done", 0), false);
        }
        return card;
    }

    private PendingIntent open(int request, String path) {
        Intent intent = new Intent(getContext(), MainActivity.class)
            .setAction("live" + request)
            .putExtra(SyncHttpPlugin.PATH, path);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        return PendingIntent.getActivity(getContext(), request, intent, flags);
    }

    /** The drawing the app shows for this exercise, from the app's own files. */
    private Bitmap figure(String name) {
        if (name == null) return null;
        try (InputStream file = getContext().getAssets().open("public/exercises/" + name + "-peak.webp")) {
            Bitmap full = BitmapFactory.decodeStream(file);
            if (full == null) return null;
            int size = Math.round(56 * getContext().getResources().getDisplayMetrics().density);
            float scale = Math.min(1f, (float) size / Math.max(full.getWidth(), full.getHeight()));
            int width = Math.max(1, Math.round(full.getWidth() * scale));
            int height = Math.max(1, Math.round(full.getHeight() * scale));
            return Bitmap.createScaledBitmap(full, width, height, true);
        } catch (IOException e) {
            return null;
        }
    }

    @PluginMethod
    public void hide(PluginCall call) {
        NotificationManagerCompat.from(getContext()).cancel(ID);
        call.resolve();
    }

    /** On only while the logging screen is open, so nothing else in the app can be seen without unlocking. */
    @PluginMethod
    public void overLock(PluginCall call) {
        boolean on = call.getBoolean("on", false);
        getActivity().runOnUiThread(() -> {
            if (Build.VERSION.SDK_INT >= 27) {
                KeyguardManager lock = getContext().getSystemService(KeyguardManager.class);
                // The next screen may be drawn before the lock screen is back. It returns in handleOnResume.
                if (!on && lock.isKeyguardLocked()) getBridge().getWebView().setVisibility(View.INVISIBLE);
                getActivity().setShowWhenLocked(on);
            }
            call.resolve();
        });
    }

    @Override
    protected void handleOnResume() {
        getBridge().getWebView().setVisibility(View.VISIBLE);
    }
}
