package com.antonio.bodydashboard;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.graphics.Typeface;
import android.text.SpannableString;
import android.text.style.StyleSpan;
import android.view.View;
import android.widget.RemoteViews;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.TextStyle;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.json.JSONObject;

/**
 * The home screen widgets. They draw the days kept by {@link Background}, which hold no measurements, because anyone
 * who sees the phone can read them.
 */
public abstract class Widgets extends AppWidgetProvider {

    public static final class Today extends Widgets {}

    public static final class Checklist extends Widgets {}

    public static final class Week extends Widgets {}

    private static final String NEW_DAY = "com.antonio.bodydashboard.NEW_DAY";
    private static final long MINUTES_10 = 10 * 60 * 1000L;

    @Override
    public void onReceive(Context context, Intent intent) {
        if (NEW_DAY.equals(intent.getAction())) drawAll(context);
        else super.onReceive(context, intent);
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        drawAll(context);
    }

    static void drawAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        // Null on the few devices without home screen widgets.
        if (manager == null) return;
        LocalDate today = LocalDate.now();
        boolean any = draw(context, manager, Today.class, today(context, today));
        any |= draw(context, manager, Checklist.class, checklist(context, today));
        any |= draw(context, manager, Week.class, week(context, today));
        if (any) drawAtMidnight(context, today);
    }

    private static boolean draw(Context context, AppWidgetManager manager, Class<?> widget, RemoteViews views) {
        ComponentName name = new ComponentName(context, widget);
        if (manager.getAppWidgetIds(name).length == 0) return false;
        manager.updateAppWidget(name, views);
        return true;
    }

    /** Does not wake the phone: a sleeping one draws the new day when it is next picked up. */
    private static void drawAtMidnight(Context context, LocalDate today) {
        PendingIntent alarm = PendingIntent.getBroadcast(
            context,
            0,
            new Intent(context, Today.class).setAction(NEW_DAY),
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        long midnight = today.plusDays(1).atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli();
        context.getSystemService(AlarmManager.class).setWindow(AlarmManager.RTC, midnight, MINUTES_10, alarm);
    }

    private static RemoteViews today(Context context, LocalDate date) {
        RemoteViews views = heading(context, R.layout.widget_today, date, false);
        open(context, views, android.R.id.background, "/?add");
        return views;
    }

    private static RemoteViews checklist(Context context, LocalDate date) {
        JSONObject day = Background.day(context, date);
        String status = status(day, date, date);
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_checklist);
        views.setTextViewText(R.id.widget_workout_name, day == null ? context.getString(R.string.widget_workout) : title(day, status));
        views.setImageViewResource(R.id.widget_workout_mark, mark(status));
        views.setContentDescription(R.id.widget_workout, title(day, status) + ", " + spoken(status));
        // A finished workout is shown on Today. Logging a second one goes through the plus.
        open(context, views, R.id.widget_workout, status.equals("DONE") ? "/" : "/?add=workout");
        boolean weighed = day != null && day.optBoolean("weighed");
        item(context, views, R.id.widget_weight, R.id.widget_weight_mark, R.string.widget_weight, weighed, R.drawable.widget_weight);
        open(context, views, R.id.widget_weight, weighed ? "/measurements" : "/measurements?new");
        boolean logged = day != null && day.optBoolean("logged");
        item(context, views, R.id.widget_log, R.id.widget_log_mark, R.string.widget_log, logged, R.drawable.widget_log);
        open(context, views, R.id.widget_log, "/daily-log");
        open(context, views, android.R.id.background, "/");
        return views;
    }

    private static void item(Context context, RemoteViews views, int id, int mark, int name, boolean done, int todo) {
        views.setImageViewResource(mark, done ? R.drawable.widget_done : todo);
        views.setContentDescription(id, context.getString(name) + ", " + (done ? "done" : "not logged yet"));
    }

    private static RemoteViews week(Context context, LocalDate today) {
        RemoteViews views = heading(context, R.layout.widget_week, today, true);
        open(context, views, android.R.id.background, "/");
        open(context, views, R.id.widget_plus, "/?add");
        views.setContentDescription(R.id.widget_plus, context.getString(R.string.widget_add));
        views.removeAllViews(R.id.widget_days);
        LocalDate monday = today.with(DayOfWeek.MONDAY);
        for (LocalDate date = monday; date.isBefore(monday.plusDays(7)); date = date.plusDays(1)) {
            JSONObject day = Background.day(context, date);
            String status = status(day, date, today);
            RemoteViews cell = new RemoteViews(context.getPackageName(), R.layout.widget_day);
            SpannableString name = new SpannableString(date.getDayOfWeek().getDisplayName(TextStyle.SHORT, Locale.ENGLISH));
            if (date.equals(today)) name.setSpan(new StyleSpan(Typeface.BOLD), 0, name.length(), 0);
            cell.setTextViewText(R.id.widget_day_name, name);
            cell.setImageViewResource(R.id.widget_day_mark, mark(status));
            cell.setContentDescription(
                R.id.widget_day,
                date.getDayOfWeek().getDisplayName(TextStyle.FULL, Locale.ENGLISH) + ", " + title(day, status) + ", " + spoken(status)
            );
            views.addView(R.id.widget_days, cell);
        }
        return views;
    }

    private static RemoteViews heading(Context context, int layout, LocalDate date, boolean exercises) {
        JSONObject day = Background.day(context, date);
        String status = status(day, date, date);
        String label = switch (status) {
            case "DONE" -> "Done today";
            case "MISSED" -> "Missed today";
            case "MOVED" -> "Moved to another day";
            default -> "Today";
        };
        int count = day == null ? 0 : day.optInt("exercises");
        if (exercises && status.equals("TODAY") && count > 0) label += ", " + count + (count == 1 ? " exercise" : " exercises");
        RemoteViews views = new RemoteViews(context.getPackageName(), layout);
        views.setTextViewText(R.id.widget_label, label);
        views.setViewVisibility(R.id.widget_label, day == null ? View.GONE : View.VISIBLE);
        views.setTextViewText(R.id.widget_title, title(day, status));
        return views;
    }

    private static void open(Context context, RemoteViews views, int id, String path) {
        // The action keeps each path a separate PendingIntent.
        Intent intent = new Intent(context, MainActivity.class)
            .setAction("widget" + path)
            .putExtra(SyncHttpPlugin.PATH, path)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        views.setOnClickPendingIntent(id, PendingIntent.getActivity(context, 0, intent, flags));
    }

    private static String status(JSONObject day, LocalDate date, LocalDate today) {
        return day == null ? "UNKNOWN" : statusOn(day.optString("status"), date, today);
    }

    /** The saved status is from the last sync, so an open workout may have become today's or been missed since. */
    static String statusOn(String saved, LocalDate date, LocalDate today) {
        if (!saved.equals("TODAY") && !saved.equals("PLANNED")) return saved;
        return date.isBefore(today) ? "MISSED" : date.equals(today) ? "TODAY" : "PLANNED";
    }

    private static int mark(String status) {
        return switch (status) {
            case "DONE" -> R.drawable.widget_done;
            case "MISSED" -> R.drawable.widget_missed;
            case "MOVED" -> R.drawable.widget_moved;
            case "TODAY" -> R.drawable.widget_today;
            case "PLANNED" -> R.drawable.widget_planned;
            case "REST" -> R.drawable.widget_rest;
            default -> R.drawable.widget_none;
        };
    }

    private static String spoken(String status) {
        return switch (status) {
            case "DONE" -> "done";
            case "MISSED" -> "missed";
            case "MOVED" -> "moved to another day";
            case "TODAY" -> "not logged yet";
            case "PLANNED" -> "planned";
            default -> "nothing planned";
        };
    }

    private static String title(JSONObject day, String status) {
        if (day == null) return "Open to update";
        if (status.equals("REST")) return "Rest day";
        if (status.equals("NO_PLAN")) return "No plan";
        String type = day.optString("type");
        return type.isEmpty() ? "Workout" : typeName(type);
    }

    /** workoutType in src/utils/format.ts */
    static String typeName(String type) {
        if (type.equals("FULLBODY")) return "Full body";
        if (type.equals("FULL_BODY_1")) return "Full Body A";
        if (type.equals("FULL_BODY_2")) return "Full Body B";
        if (type.equals("FULL_BODY_3")) return "Full Body C";
        if (!type.equals(type.toUpperCase(Locale.ROOT))) return type;
        List<String> words = new ArrayList<>();
        for (String word : type.split("[_\\s]+"))
            if (!word.isEmpty()) words.add(word.charAt(0) + word.substring(1).toLowerCase(Locale.ROOT));
        return String.join(" ", words);
    }
}
