package com.antonio.bodydashboard;

import android.Manifest;
import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import org.json.JSONObject;

/**
 * Two daily alarms. Each looks at the latest records when it goes off, so nothing is shown for something already
 * logged here, on the PC or by an assistant.
 */
public class Reminders extends BroadcastReceiver {

    enum Kind {
        WORKOUT("17:00", R.string.reminder_workout, "/"),
        LOG("21:00", R.string.reminder_log, "/daily-log");

        final String defaultTime;
        final int title;
        final String path;

        Kind(String defaultTime, int title, String path) {
            this.defaultTime = defaultTime;
            this.title = title;
            this.path = path;
        }

        /** Days are compared as planned or not: a day that was still ahead at the last sync may be today by now. */
        boolean isDue(JSONObject today) {
            if (this == LOG) return today == null || !today.optBoolean("logged");
            String status = today == null ? "" : today.optString("status");
            return status.equals("TODAY") || status.equals("PLANNED");
        }
    }

    private static final String CHANNEL = "reminders";

    static boolean isOn(Context context, Kind kind) {
        return Background.prefs(context).getBoolean(kind + ".on", true);
    }

    static String time(Context context, Kind kind) {
        return Background.prefs(context).getString(kind + ".time", kind.defaultTime);
    }

    static void set(Context context, Kind kind, boolean on, String time) {
        // A time that has already passed starts tomorrow.
        boolean passed = !LocalTime.parse(time).isAfter(LocalTime.now());
        SharedPreferences.Editor edit = Background.prefs(context).edit();
        edit.putBoolean(kind + ".on", on).putString(kind + ".time", time);
        edit.putString(kind + ".ran", passed ? LocalDate.now().toString() : null).commit();
        schedule(context, kind);
    }

    static void scheduleAll(Context context) {
        for (Kind kind : Kind.values()) schedule(context, kind);
    }

    /**
     * Inexact, because exact alarms need a permission that a reminder does not justify. Android may delay an alarm by up
     * to an hour when it is set far ahead and about 10 minutes when set shortly before, so SyncWorker sets them again.
     */
    private static void schedule(Context context, Kind kind) {
        AlarmManager alarms = context.getSystemService(AlarmManager.class);
        PendingIntent alarm = PendingIntent.getBroadcast(
            context,
            kind.ordinal(),
            new Intent(context, Reminders.class).setAction(kind.name()),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        alarms.cancel(alarm);
        if (!isOn(context, kind)) return;
        ZonedDateTime now = ZonedDateTime.now(ZoneId.systemDefault());
        ZonedDateTime next = now.with(LocalTime.parse(time(context, kind)));
        boolean ran = now.toLocalDate().toString().equals(Background.prefs(context).getString(kind + ".ran", null));
        // Recently missed, for example while the phone was off or by an alarm still being delayed: run it now.
        if (ran || next.isBefore(now.minusHours(2))) next = next.plusDays(1);
        alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next.toInstant().toEpochMilli(), alarm);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        Kind due = null;
        for (Kind kind : Kind.values()) if (kind.name().equals(intent.getAction())) due = kind;
        if (due == null) {
            // After a restart, an update, or a clock or time zone change.
            scheduleAll(context);
            Widgets.drawAll(context);
            return;
        }
        if (LocalTime.now().isBefore(LocalTime.parse(time(context, due)))) {
            // Delayed past midnight: that day is over, and today's turn is still to come.
            schedule(context, due);
            return;
        }
        Background.prefs(context).edit().putString(due + ".ran", LocalDate.now().toString()).commit();
        schedule(context, due);
        Kind kind = due;
        PendingResult result = goAsync();
        Thread sync = new Thread(() -> Background.sync(context));
        sync.start();
        new Thread(() -> {
            try {
                // Android allows a receiver only a few seconds, so an unreachable PC must not hold up the reminder.
                sync.join(7000);
                Widgets.drawAll(context);
                // Nothing to remind about before the first sync.
                boolean synced = Background.prefs(context).contains("days");
                if (synced && isOn(context, kind) && kind.isDue(Background.today(context))) show(context, kind);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            } finally {
                result.finish();
            }
        }).start();
    }

    static boolean allowed(Context context) {
        return NotificationManagerCompat.from(context).areNotificationsEnabled();
    }

    private static void show(Context context, Kind kind) {
        if (
            android.os.Build.VERSION.SDK_INT >= 33 &&
            context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) return;
        NotificationManagerCompat notifications = NotificationManagerCompat.from(context);
        notifications.createNotificationChannel(
            new NotificationChannel(CHANNEL, context.getString(R.string.reminders), NotificationManager.IMPORTANCE_DEFAULT)
        );
        PendingIntent open = PendingIntent.getActivity(
            context,
            kind.ordinal(),
            new Intent(context, MainActivity.class).setAction(kind.name()).putExtra(SyncHttpPlugin.PATH, kind.path),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        notifications.notify(
            kind.ordinal(),
            new NotificationCompat.Builder(context, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat_activity)
                .setColor(context.getColor(R.color.reminder))
                .setContentTitle(context.getString(kind.title))
                .setContentText(context.getString(R.string.reminder_text))
                .setContentIntent(open)
                .setAutoCancel(true)
                .build()
        );
    }

    /** Removes a reminder still on screen once its record is there. */
    static void clearDone(Context context) {
        JSONObject today = Background.today(context);
        for (Kind kind : Kind.values()) if (!kind.isDue(today)) NotificationManagerCompat.from(context).cancel(kind.ordinal());
    }
}
