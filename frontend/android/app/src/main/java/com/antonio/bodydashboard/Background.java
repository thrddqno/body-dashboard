package com.antonio.bodydashboard;

import android.content.Context;
import android.content.SharedPreferences;
import android.util.AtomicFile;
import android.util.Log;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * What the app and the background worker leave for each other. The worker never opens the database: the app uses its
 * own SQLite library, and two of them on one file in one process can corrupt it.
 *
 * request: the waiting changes, ready to send. attempted: IDs that may have reached the server. days: what reminders
 * and widgets need. The server's last reply is a file, for the app to apply when it is next opened.
 */
final class Background {

    private static final Object LOCK = new Object();
    private static final String[] LOG_FIELDS = {
        "sleepMinutes",
        "steps",
        "energy",
        "painNotes",
        "recoveryNotes",
        "estimatedCalories",
        "estimatedProteinGrams",
    };

    private Background() {}

    static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences("background", Context.MODE_PRIVATE);
    }

    /** Replaces what the worker sends. The app has already recorded the attempted IDs through {@link #takeBack}. */
    static void handOver(Context context, String request, JSONObject records) throws JSONException {
        synchronized (LOCK) {
            prefs(context).edit().putString("request", request).remove("attempted").putString("days", days(records)).commit();
        }
    }

    /** After this, nothing is sent until the next hand-over. */
    static JSONArray takeBack(Context context) throws JSONException {
        synchronized (LOCK) {
            prefs(context).edit().remove("request").commit();
            return new JSONArray(prefs(context).getString("attempted", "[]"));
        }
    }

    /** Sends what is waiting and saves the reply. Being away from home is normal, so failures only go to the log. */
    static void sync(Context context) {
        String request = prefs(context).getString("request", null);
        if (request == null) return;
        try {
            JSONObject parts = new JSONObject(request);
            SyncClient.Reply reply = SyncClient.post(
                parts.getString("url"),
                parts.getString("token"),
                parts.getString("certificate"),
                Health.attach(context, parts.getString("body")),
                () -> markAttempted(context, request, parts.optJSONArray("ids"))
            );
            if (reply == null) return;
            Log.i("Sync", "Server answered " + reply.status());
            if (reply.status() == 200) save(context, request, reply.body());
        } catch (IOException | JSONException | java.security.GeneralSecurityException e) {
            Log.i("Sync", "Not synced: " + e.getClass().getSimpleName());
        }
    }

    /** False when the app took the changes back while the connection was being made. */
    private static boolean markAttempted(Context context, String request, JSONArray ids) {
        synchronized (LOCK) {
            if (!request.equals(prefs(context).getString("request", null))) return false;
            return prefs(context).edit().putString("attempted", String.valueOf(ids)).commit();
        }
    }

    private static void save(Context context, String request, String body) throws IOException, JSONException {
        String days = days(new JSONObject(body));
        synchronized (LOCK) {
            AtomicFile file = replyFile(context);
            FileOutputStream out = file.startWrite();
            try {
                out.write(body.getBytes(StandardCharsets.UTF_8));
                file.finishWrite(out);
            } catch (IOException e) {
                file.failWrite(out);
                throw e;
            }
            SharedPreferences.Editor edit = prefs(context).edit();
            edit.putInt("reply", prefs(context).getInt("reply", 0) + 1);
            // If the app has saved something since, its own days are newer than this reply.
            if (request.equals(prefs(context).getString("request", null))) edit.putString("days", days);
            edit.commit();
        }
    }

    private static AtomicFile replyFile(Context context) {
        return new AtomicFile(new File(context.getNoBackupFilesDir(), "reply.json"));
    }

    /** The saved reply and its number, or null. It stays until the app has applied it. */
    static JSONObject reply(Context context) throws IOException, JSONException {
        synchronized (LOCK) {
            try {
                String body = new String(replyFile(context).readFully(), StandardCharsets.UTF_8);
                return new JSONObject().put("number", prefs(context).getInt("reply", 0)).put("body", body);
            } catch (FileNotFoundException e) {
                return null;
            }
        }
    }

    static void dropReply(Context context, int number) {
        synchronized (LOCK) {
            if (number == prefs(context).getInt("reply", 0)) replyFile(context).delete();
        }
    }

    /** Keeps only each day's plan and what was logged, no measurements, from records shaped like the server's reply. */
    private static String days(JSONObject records) throws JSONException {
        Set<String> logged = new HashSet<>();
        JSONArray logs = records.getJSONArray("dailyLogs");
        for (int i = 0; i < logs.length(); i++) {
            JSONObject log = logs.getJSONObject(i);
            if (!onlyImported(log)) logged.add(log.getString("date"));
        }
        JSONObject result = new JSONObject();
        JSONArray days = records.getJSONArray("days");
        for (int i = 0; i < days.length(); i++) {
            JSONObject day = days.getJSONObject(i);
            String date = day.getString("date");
            String type = day.isNull("workoutType") ? "" : day.getString("workoutType");
            result.put(
                date,
                new JSONObject()
                    .put("status", day.getString("status"))
                    .put("type", type)
                    .put("exercises", exercises(records.getJSONArray("plans"), date, type))
                    .put("weighed", !day.isNull("weightKg"))
                    .put("logged", logged.contains(date))
            );
        }
        return result.toString();
    }

    private static int exercises(JSONArray plans, String date, String type) throws JSONException {
        String weekday = LocalDate.parse(date).getDayOfWeek().name();
        for (int i = 0; i < plans.length(); i++) {
            JSONObject plan = plans.getJSONObject(i);
            if (weekday.equals(plan.optString("dayOfWeek")) && type.equals(plan.getString("workoutType")))
                return plan.getJSONArray("exercises").length();
        }
        return 0;
    }

    /** Whether Mi Fitness filled in all there is, so the day still needs the person's own log. */
    private static boolean onlyImported(JSONObject log) {
        JSONArray imported = log.optJSONArray("importedFields");
        if (imported == null || imported.length() == 0) return false;
        Set<String> fields = new HashSet<>();
        for (int i = 0; i < imported.length(); i++) fields.add(imported.optString(i));
        for (String field : LOG_FIELDS) if (!log.isNull(field) && !fields.contains(field)) return false;
        return true;
    }

    /** Today as last known, or null when there has been no sync for two weeks. */
    static JSONObject today(Context context) {
        return day(context, LocalDate.now());
    }

    static JSONObject day(Context context, LocalDate date) {
        try {
            return new JSONObject(prefs(context).getString("days", "{}")).optJSONObject(date.toString());
        } catch (JSONException e) {
            return null;
        }
    }
}
