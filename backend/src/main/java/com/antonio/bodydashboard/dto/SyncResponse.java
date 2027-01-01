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
 * @param deletedWorkouts IDs of deleted workouts, so the phone can remove their photos
 * @param days status of each day from this Monday to two weeks ahead, for widgets and reminders
 * @param analysis latest saved AI analysis, or null
 * @param habits as of today
 */
public record SyncResponse(
        Instant generatedAt,
        List<Result> results,
        List<WorkoutResponse> workouts,
        Map<Long, UUID> workoutClientIds,
        List<String> deletedWorkouts,
        List<DailyLogResponse> dailyLogs,
        List<BodyMetricResponse> bodyMetrics,
        List<RoutineResponse> routines,
        List<ScheduleChangeResponse> schedule,
        List<WorkoutMoveResponse> workoutMoves,
        List<MissedReasonResponse> missedReasons,
        List<ActivityResponse> activities,
        DashboardResponse.Goal goal,
        List<DashboardResponse.Day> days,
        WeeklyAnalyticsResponse weekly,
        WeeklyAiAnalysisResponse analysis,
        HabitsResponse habits,
        List<HabitTargetsResponse> habitTargets) {

    public enum Status {
        /** Everything the phone changed is stored. */
        APPLIED,
        /**
         * A newer server edit was kept for at least one field; {@code fields} names them. A deletion waits when the
         * record has any edit it did not know about.
         */
        SUPERSEDED,
        /** Nothing was stored; {@code message} says why. */
        REJECTED,
        /** Nothing was stored, because the record was deleted here. The phone asks whether to keep it deleted. */
        DELETED
    }

    public record Result(UUID id, Status status, List<String> fields, String message) {}
}
