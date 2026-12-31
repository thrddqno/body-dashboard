package com.antonio.bodydashboard;

import android.content.Context;
import android.content.pm.PackageManager;
import android.health.connect.AggregateRecordsGroupedByPeriodResponse;
import android.health.connect.AggregateRecordsRequest;
import android.health.connect.HealthConnectException;
import android.health.connect.HealthConnectManager;
import android.health.connect.LocalTimeRangeFilter;
import android.health.connect.ReadRecordsRequestUsingFilters;
import android.health.connect.ReadRecordsResponse;
import android.health.connect.TimeInstantRangeFilter;
import android.health.connect.datatypes.AggregationType;
import android.health.connect.datatypes.DataOrigin;
import android.health.connect.datatypes.SleepSessionRecord;
import android.health.connect.datatypes.StepsRecord;
import android.os.Build;
import android.os.OutcomeReceiver;
import android.util.Log;
import androidx.annotation.ChecksSdkIntAtLeast;
import androidx.annotation.RequiresApi;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.Period;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Reads the past week's steps and sleep that Mi Fitness wrote to Health Connect, Android's on-device health store, and when
 * each night of the past month was. SyncService on the server and rules.ts in the app decide which of them to keep.
 */
final class Health {

    static final String READ_STEPS = "android.permission.health.READ_STEPS";
    static final String READ_SLEEP = "android.permission.health.READ_SLEEP";
    static final String READ_IN_BACKGROUND = "android.permission.health.READ_HEALTH_DATA_IN_BACKGROUND";

    // Only this source: the phone's own step counter and other apps would count the same steps again.
    private static final String MI_FITNESS = "com.xiaomi.wearable";
    private static final int DAYS = 7;
    /** As far back as Health Connect lets an app read by default, and within the server's limit of 31 days. */
    private static final int NIGHTS = 30;
    /** Times are kept in this zone, wherever the phone is. */
    private static final ZoneId ZONE = ZoneId.of("Asia/Manila");
    /** A shorter session is a nap. SleepTimes on the server and rules.ts have the same limit. */
    private static final Duration SHORTEST_NIGHT = Duration.ofHours(3);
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
            addNights(context, days);
        }
        return new JSONArray(days.values());
    }

    private static void add(Map<LocalDate, JSONObject> days, String field, Map<LocalDate, Long> totals, long unit)
        throws JSONException {
        for (Map.Entry<LocalDate, Long> total : totals.entrySet()) {
            long value = Math.round((double) total.getValue() / unit);
            if (value <= 0) continue;
            on(days, total.getKey()).put(field, value);
        }
    }

    private static JSONObject on(Map<LocalDate, JSONObject> days, LocalDate date) throws JSONException {
        if (!days.containsKey(date)) days.put(date, new JSONObject().put("date", date.toString()));
        return days.get(date);
    }

    /** Without the sessions, the totals are still worth sending. */
    @RequiresApi(34)
    private static void addNights(Context context, Map<LocalDate, JSONObject> days) throws JSONException {
        LocalDate first = LocalDate.now(ZONE).minusDays(NIGHTS - 1);
        Map<LocalDate, Night> nights;
        try {
            nights = longest(sessions(context, first));
        } catch (Exception e) {
            Log.i("Health", "Sleep sessions not read: " + e.getClass().getSimpleName());
            return;
        }
        for (Map.Entry<LocalDate, Night> night : nights.entrySet()) {
            if (night.getKey().isBefore(first)) continue;
            on(days, night.getKey())
                .put("sleepStart", DateTimeFormatter.ISO_LOCAL_DATE_TIME.format(night.getValue().start()))
                .put("wakeTime", DateTimeFormatter.ISO_LOCAL_DATE_TIME.format(night.getValue().wake()));
        }
    }

    record Night(LocalDateTime start, LocalDateTime wake) {
        static Night of(Instant start, Instant wake) {
            return new Night(local(start), local(wake));
        }

        private static LocalDateTime local(Instant time) {
            return LocalDateTime.ofInstant(time, ZONE).truncatedTo(ChronoUnit.MINUTES);
        }

        Duration length() {
            return Duration.between(start, wake);
        }
    }

    /** The main sleep of each day, under the date it ends on. Naps are left out, also on a day with nothing else. */
    static Map<LocalDate, Night> longest(List<Night> sessions) {
        Map<LocalDate, Night> nights = new TreeMap<>();
        for (Night session : sessions) {
            if (session.length().compareTo(SHORTEST_NIGHT) < 0) continue;
            nights.merge(session.wake().toLocalDate(), session, (a, b) -> b.length().compareTo(a.length()) > 0 ? b : a);
        }
        return nights;
    }

    @RequiresApi(34)
    private static List<Night> sessions(Context context, LocalDate first) throws Exception {
        ReadRecordsRequestUsingFilters<SleepSessionRecord> request = new ReadRecordsRequestUsingFilters.Builder<>(
            SleepSessionRecord.class
        )
            // A day early, because the first night starts the evening before.
            .setTimeRangeFilter(
                new TimeInstantRangeFilter.Builder().setStartTime(first.minusDays(1).atStartOfDay(ZONE).toInstant()).build()
            )
            .addDataOrigins(new DataOrigin.Builder().setPackageName(MI_FITNESS).build())
            .build();
        CompletableFuture<List<SleepSessionRecord>> answer = new CompletableFuture<>();
        context
            .getSystemService(HealthConnectManager.class)
            .readRecords(
                request,
                Runnable::run,
                new OutcomeReceiver<ReadRecordsResponse<SleepSessionRecord>, HealthConnectException>() {
                    @Override
                    public void onResult(ReadRecordsResponse<SleepSessionRecord> result) {
                        answer.complete(result.getRecords());
                    }

                    @Override
                    public void onError(HealthConnectException error) {
                        answer.completeExceptionally(error);
                    }
                }
            );
        List<Night> nights = new ArrayList<>();
        for (SleepSessionRecord session : answer.get(3, TimeUnit.SECONDS))
            nights.add(Night.of(session.getStartTime(), session.getEndTime()));
        return nights;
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
