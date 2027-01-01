package com.antonio.bodydashboard.dto;

import com.antonio.bodydashboard.entity.MissedReason;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record DashboardResponse(Today today, Body body, Training training, List<Day> week) {

    public record Today(LocalDate date, DailyLogResponse dailyLog) {}

    public record Body(
            BigDecimal currentWeightKg,
            BigDecimal activeTargetKg,
            BigDecimal weightRemainingKg,
            Goal goal,
            List<BodyMetricResponse> recentMetrics) {}

    /**
     * Staged goal summary. The active target is the Stage 1 milestone; the
     * stage 2 range is a future/reassessment target, not the current
     * completion threshold.
     */
    public record Goal(
            LocalDate baselineDate,
            BigDecimal baselineWeightKg,
            BigDecimal stage1TargetKg,
            BigDecimal stage2MinKg,
            BigDecimal stage2MaxKg,
            Integer calorieTargetKcal,
            Integer estimatedMaintenanceMinKcal,
            Integer estimatedMaintenanceMaxKcal,
            BigDecimal minWeightLossKgPerWeek,
            BigDecimal maxWeightLossKgPerWeek) {}

    public enum DayStatus {
        DONE,
        MISSED,
        TODAY,
        PLANNED,
        REST,
        MOVED,
        NO_PLAN
    }

    /**
     * One Monday-to-Sunday day of the current week.
     *
     * @param plannedWorkoutType workout type to request the day's training plan with: the type of a
     *        planned non-rest record if one exists, otherwise the weekday schedule type (null if none)
     * @param workoutType display type: first non-rest record, else scheduled type, else first record
     * @param session the record a "view workout" action should open (completed, then missed, then
     *        planned training, then a rest record), or null when nothing is recorded
     * @param movedTo where this day's workout moved to
     * @param movedFrom the day this day's workout came from
     * @param canMoveTo where a missed workout of this week can go, or null when it cannot move
     * @param missedReason what got in the way, as reported. Only on a missed day
     * @param activities what was done outside the gym. They never change the status
     */
    public record Day(
            LocalDate date,
            DayStatus status,
            String plannedWorkoutType,
            String workoutType,
            WorkoutSummaryResponse session,
            Integer sleepMinutes,
            Integer steps,
            Integer estimatedCalories,
            BigDecimal weightKg,
            LocalDate movedTo,
            LocalDate movedFrom,
            LocalDate canMoveTo,
            MissedReason missedReason,
            List<ActivityResponse> activities) {}

    public record Training(WorkoutSummaryResponse latestWorkout, long completedThisWeek, long missedThisWeek) {}
}
