package com.antonio.bodydashboard.dto;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Outcome of each change, plus everything the phone shows offline.
 *
 * @param generatedAt orders replies; the phone ignores one older than the last it applied
 * @param workoutClientIds server workout ID to the ID the phone gave it
 * @param days status of each day from this Monday to two weeks ahead, for widgets and reminders
 * @param analysis latest saved AI analysis, or null
 */
public record SyncResponse(
        Instant generatedAt,
        List<Result> results,
        List<WorkoutResponse> workouts,
        Map<Long, UUID> workoutClientIds,
        List<DailyLogResponse> dailyLogs,
        List<BodyMetricResponse> bodyMetrics,
        List<RoutineResponse> routines,
        List<ScheduleChangeResponse> schedule,
        DashboardResponse.Goal goal,
        List<DashboardResponse.Day> days,
        WeeklyAnalyticsResponse weekly,
        WeeklyAiAnalysisResponse analysis) {

    public enum Status {
        /** Everything the phone changed is stored. */
        APPLIED,
        /** A newer server edit was kept for at least one field; {@code fields} names them. */
        SUPERSEDED,
        /** Nothing was stored; {@code message} says why. */
        REJECTED
    }

    public record Result(UUID id, Status status, List<String> fields, String message) {}
}
