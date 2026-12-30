package com.antonio.bodydashboard;

import android.content.Context;
import android.content.pm.PackageManager;
import android.health.connect.AggregateRecordsGroupedByPeriodResponse;
import android.health.connect.AggregateRecordsRequest;
import android.health.connect.HealthConnectException;
import android.health.connect.HealthConnectManager;
import android.health.connect.LocalTimeRangeFilter;
import android.health.connect.datatypes.AggregationType;
import android.health.connect.datatypes.DataOrigin;
import android.health.connect.datatypes.SleepSessionRecord;
import android.health.connect.datatypes.StepsRecord;
import android.os.Build;
import android.os.OutcomeReceiver;
import android.util.Log;
import androidx.annotation.ChecksSdkIntAtLeast;
import androidx.annotation.RequiresApi;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.Period;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Reads the past week's steps and sleep that Mi Fitness wrote to Health Connect, Android's on-device health store. SyncService
 * on the server and rules.ts in the app decide which of them to keep.
 */
final class Health {

    static final String READ_STEPS = "android.permission.health.READ_STEPS";
    static final String READ_SLEEP = "android.permission.health.READ_SLEEP";
    static final String READ_IN_BACKGROUND = "android.permission.health.READ_HEALTH_DATA_IN_BACKGROUND";

    // Only this source: the phone's own step counter and other apps would count the same steps again.
    private static final String MI_FITNESS = "com.xiaomi.wearable";
    private static final int DAYS = 7;
    /** Sleep counts for the day it ends on. Starting the day at 6 PM keeps a night whole, with that day's naps. */
    private static final int SLEEP_DAY_STARTS = 18;

    private Health() {}

    /** Health Connect is part of Android from version 14. */
    @ChecksSdkIntAtLeast(api = 34)
    static boolean supported() {
        return Build.VERSION.SDK_INT >= 34;
    }

    static boolean granted(Context context, String permission) {
        return context.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED;
    }

    static boolean connected(Context context) {
        return supported() && (granted(context, READ_STEPS) || granted(context, READ_SLEEP));
    }

    /** Adds the readings to a sync request. Without them the request is sent as it is. */
    static String attach(Context context, String body) {
        if (!supported() || !connected(context)) return body;
        try {
            JSONArray days = read(context);
            return days.length() == 0 ? body : new JSONObject(body).put("health", days).toString();
        } catch (Exception e) {
            // Expected in the background without that permission.
            Log.i("Health", "Not read: " + e.getClass().getSimpleName());
            return body;
        }
    }

    /** Oldest first; days without data are left out. Waits for Android, so not for the main thread. */
    @RequiresApi(34)
    static JSONArray read(Context context) throws Exception {
        LocalDate today = LocalDate.now();
        LocalDateTime first = today.minusDays(DAYS - 1).atStartOfDay();
        Map<LocalDate, JSONObject> days = new TreeMap<>();
        if (granted(context, READ_STEPS)) add(days, "steps", totals(context, StepsRecord.STEPS_COUNT_TOTAL, first), 1);
        if (granted(context, READ_SLEEP)) {
            LocalDateTime evening = first.minusDays(1).withHour(SLEEP_DAY_STARTS);
            add(days, "sleepMinutes", totals(context, SleepSessionRecord.SLEEP_DURATION_TOTAL, evening), 60_000);
        }
        return new JSONArray(days.values());
    }

    private static void add(Map<LocalDate, JSONObject> days, String field, Map<LocalDate, Long> totals, long unit)
        throws JSONException {
        for (Map.Entry<LocalDate, Long> total : totals.entrySet()) {
            long value = Math.round((double) total.getValue() / unit);
            if (value <= 0) continue;
            LocalDate date = total.getKey();
            if (!days.containsKey(date)) days.put(date, new JSONObject().put("date", date.toString()));
            days.get(date).put(field, value);
        }
    }

    /** Totals of 24-hour periods from the given time, under the date each one ends in. */
    @RequiresApi(34)
    private static Map<LocalDate, Long> totals(Context context, AggregationType<Long> type, LocalDateTime from)
        throws Exception {
        AggregateRecordsRequest<Long> request = new AggregateRecordsRequest.Builder<Long>(
            new LocalTimeRangeFilter.Builder().setStartTime(from).setEndTime(from.plusDays(DAYS)).build()
        )
            .addAggregationType(type)
            .addDataOriginsFilter(new DataOrigin.Builder().setPackageName(MI_FITNESS).build())
            .build();
        CompletableFuture<List<AggregateRecordsGroupedByPeriodResponse<Long>>> answer = new CompletableFuture<>();
        context
            .getSystemService(HealthConnectManager.class)
            .aggregateGroupByPeriod(
                request,
                Period.ofDays(1),
                Runnable::run,
                new OutcomeReceiver<List<AggregateRecordsGroupedByPeriodResponse<Long>>, HealthConnectException>() {
                    @Override
                    public void onResult(List<AggregateRecordsGroupedByPeriodResponse<Long>> result) {
                        answer.complete(result);
                    }

                    @Override
                    public void onError(HealthConnectException error) {
                        answer.completeExceptionally(error);
                    }
                }
            );
        Map<LocalDate, Long> totals = new TreeMap<>();
        // A reminder has only a few seconds in the background, and it syncs first.
        for (AggregateRecordsGroupedByPeriodResponse<Long> period : answer.get(3, TimeUnit.SECONDS)) {
            Long total = period.get(type);
            if (total != null) totals.put(period.getEndTime().minusNanos(1).toLocalDate(), total);
        }
        return totals;
    }
}
