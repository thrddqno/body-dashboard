package com.antonio.bodydashboard.mcp;

import com.antonio.bodydashboard.dto.HabitsResponse;
import com.antonio.bodydashboard.dto.SleepTimingResponse;
import com.antonio.bodydashboard.dto.WeeklyAiAnalysisResponse;
import com.antonio.bodydashboard.service.ai.WeeklyAiAnalysisService;
import com.antonio.bodydashboard.service.analytics.HabitService;
import com.antonio.bodydashboard.service.analytics.RecoveryAnalyticsService;
import com.antonio.bodydashboard.service.analytics.WorkoutAnalyticsService;
import com.antonio.bodydashboard.service.analytics.WorkoutAnalyticsSummary;
import io.swagger.v3.oas.annotations.media.Schema;
import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.List;
import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpToolParam;

public class AnalyticsMcpTools {

    private final WorkoutAnalyticsService workoutAnalyticsService;
    private final WeeklyAiAnalysisService weeklyAiAnalysisService;
    private final RecoveryAnalyticsService recoveryAnalyticsService;
    private final HabitService habitService;

    public AnalyticsMcpTools(
            WorkoutAnalyticsService workoutAnalyticsService,
            WeeklyAiAnalysisService weeklyAiAnalysisService,
            RecoveryAnalyticsService recoveryAnalyticsService,
            HabitService habitService) {
        this.workoutAnalyticsService = workoutAnalyticsService;
        this.weeklyAiAnalysisService = weeklyAiAnalysisService;
        this.recoveryAnalyticsService = recoveryAnalyticsService;
        this.habitService = habitService;
    }

    @McpTool(
            name = "get_weekly_workout_summary",
            description =
                    "Retrieve deterministic factual workout analytics for a Monday-to-Sunday week. completedWorkouts counts scheduled workouts done, on their day or made up later that week. missedWorkouts still includes the made-up ones, and madeUpWorkouts says how many. extraWorkouts are beyond the schedule and not in completedWorkouts. adherencePercentage leaves out days still to come.",
            generateOutputSchema = true,
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public WeeklyWorkoutSummaryResult getWeeklyWorkoutSummary(
            @McpToolParam(description = "Monday week start in YYYY-MM-DD format", required = true) String weekStart) {
        return McpToolSupport.invoke("get_weekly_workout_summary", () -> {
            LocalDate start = McpToolSupport.parseDate(weekStart, "weekStart");
            if (start.getDayOfWeek() != DayOfWeek.MONDAY) {
                throw new IllegalArgumentException("Invalid 'weekStart': date must be a Monday");
            }
            WorkoutAnalyticsSummary summary = workoutAnalyticsService.summarizeWeek(start, start.plusDays(6));
            return WeeklyWorkoutSummaryResult.from(summary);
        });
    }

    @McpTool(
            name = "get_latest_analysis",
            description = "Retrieve the latest stored weekly AI analysis without generating a new analysis.",
            generateOutputSchema = true,
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public LatestAnalysisResult getLatestAnalysis() {
        return McpToolSupport.invoke("get_latest_analysis", () -> weeklyAiAnalysisService
                .latest()
                .map(analysis -> new LatestAnalysisResult(true, analysis))
                .orElseGet(() -> new LatestAnalysisResult(false, null)));
    }

    // Without an output schema, because the average and range are null when no wake time is recorded.
    @McpTool(
            name = "get_sleep_timing",
            description =
                    "Read when each night was, for an inclusive date range of at most 366 days, with the average, earliest and latest wake time. A night's date is the day of waking up, and times are local Asia/Manila. nightsMissingTimes counts days without both times. They are unknown, not bad nights.",
            generateOutputSchema = false,
            annotations =
                    @McpTool.McpAnnotations(
                            readOnlyHint = true,
                            destructiveHint = false,
                            idempotentHint = true,
                            openWorldHint = false))
    public SleepTimingResponse getSleepTiming(
            @McpToolParam(description = "Date in YYYY-MM-DD format", required = true) String from,
            @McpToolParam(description = "Date in YYYY-MM-DD format", required = true) String to) {
        return McpToolSupport.invoke("get_sleep_timing", () -> {
            LocalDate start = McpToolSupport.parseDate(from, "from");
            LocalDate end = McpToolSupport.parseDate(to, "to");
            McpToolSupport.requireBoundedRange("Sleep timing", start, end);
            return recoveryAnalyticsService.sleepTiming(start, end);
        });
    }

    // Without an output schema, because each kind of habit fills other fields.
    @McpTool(
            name = "get_habit_flags",
            description =
                    "Read repeated habits in the 7 days up to a date, calculated by fixed rules and compared with the 7 days before. LATE_BEDTIME: more than 60 minutes past the target on 3 or more nights. IRREGULAR_WAKE: more than 60 minutes from the target, early or late, on 3 or more days. SHORT_SLEEP: under 6 hours on 2 nights in a row. LOW_STEPS: below the target on 4 or more days. MISSED_WORKOUTS: 2 or more scheduled workouts missed and not made up that week. Only status ACTIVE is a habit now. NOT_ENOUGH_DATA and days without data are unknown: never call them good or bad. trend compares the two weeks; RESOLVED means it was active the week before. days lists the dates with the recorded values and their targets. Use only these facts. Never suggest a cause for a late bedtime unless that day has a lateReason. Raise at most 2 habits at a time.",
            generateOutputSchema = false,
            annotations =
                    @McpTool.McpAnnotations(
                            readOnlyHint = true,
                            destructiveHint = false,
                            idempotentHint = true,
                            openWorldHint = false))
    public HabitsResponse getHabitFlags(
            @McpToolParam(description = "Last day of the 7, in YYYY-MM-DD format, not after today", required = true)
                    String date) {
        return McpToolSupport.invoke(
                "get_habit_flags", () -> habitService.find(McpToolSupport.parseDate(date, "date")));
    }

    public record WeeklyWorkoutSummaryResult(
            LocalDate weekStart,
            LocalDate weekEnd,
            long completedWorkouts,
            long missedWorkouts,
            long madeUpWorkouts,
            long extraWorkouts,
            @Schema(nullable = true) BigDecimal adherencePercentage,
            List<WorkoutAnalyticsSummary.WorkoutVolume> workoutVolumes,
            List<WorkoutAnalyticsSummary.ExercisePersonalRecords> personalRecords) {

        static WeeklyWorkoutSummaryResult from(WorkoutAnalyticsSummary summary) {
            return new WeeklyWorkoutSummaryResult(
                    summary.weekStart(),
                    summary.weekEnd(),
                    summary.completedWorkoutsThisWeek(),
                    summary.missedWorkoutsThisWeek(),
                    summary.madeUpWorkoutsThisWeek(),
                    summary.extraWorkoutsThisWeek(),
                    summary.adherencePercentage().orElse(null),
                    summary.workoutVolumes(),
                    summary.personalRecords());
        }
    }

    public record LatestAnalysisResult(
            boolean available, @Schema(nullable = true) WeeklyAiAnalysisResponse analysis) {}
}
