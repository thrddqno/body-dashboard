package com.antonio.bodydashboard.mcp;

import com.antonio.bodydashboard.dto.DashboardResponse;
import com.antonio.bodydashboard.dto.WorkoutResponse;
import com.antonio.bodydashboard.entity.MissedReason;
import com.antonio.bodydashboard.service.MissedReasonService;
import com.antonio.bodydashboard.service.WorkoutService;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.LocalDate;
import java.util.List;
import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpToolParam;

public class WorkoutMcpTools {

    private final WorkoutService workoutService;
    private final MissedReasonService missedReasonService;

    public WorkoutMcpTools(WorkoutService workoutService, MissedReasonService missedReasonService) {
        this.workoutService = workoutService;
        this.missedReasonService = missedReasonService;
    }

    @McpTool(
            name = "get_workouts",
            description =
                    "Retrieve recorded workouts in an inclusive ISO date range, and what the user said got in the way of"
                            + " missed ones. A missed day can have a reason without a recorded workout.",
            generateOutputSchema = true,
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public WorkoutRangeResult getWorkouts(
            @McpToolParam(description = "Inclusive start date in YYYY-MM-DD format", required = true) String from,
            @McpToolParam(description = "Inclusive end date in YYYY-MM-DD format", required = true) String to) {
        return McpToolSupport.invoke("get_workouts", () -> {
            LocalDate parsedFrom = McpToolSupport.parseDate(from, "from");
            LocalDate parsedTo = McpToolSupport.parseDate(to, "to");
            McpToolSupport.requireBoundedRange("Workout", parsedFrom, parsedTo);
            return new WorkoutRangeResult(
                    parsedFrom,
                    parsedTo,
                    workoutService.getByDateRange(parsedFrom, parsedTo),
                    missedReasonService.explainedDays(parsedFrom, parsedTo).stream()
                            .map(MissedWorkout::of)
                            .toList());
        });
    }

    @McpTool(
            name = "get_workout_by_date",
            description = "Retrieve all workouts recorded for an ISO date.",
            generateOutputSchema = true,
            annotations = @McpTool.McpAnnotations(readOnlyHint = true, destructiveHint = false, openWorldHint = false))
    public WorkoutDateResult getWorkoutByDate(
            @McpToolParam(description = "Date in YYYY-MM-DD format", required = true) String date) {
        return McpToolSupport.invoke("get_workout_by_date", () -> {
            LocalDate parsedDate = McpToolSupport.parseDate(date, "date");
            List<WorkoutResponse> workouts = workoutService.getByDate(parsedDate);
            MissedReason reason = missedReasonService.explainedDays(parsedDate, parsedDate).stream()
                    .map(DashboardResponse.Day::missedReason)
                    .findFirst()
                    .orElse(null);
            return new WorkoutDateResult(parsedDate, !workouts.isEmpty(), workouts, reason);
        });
    }

    /** @param reason as the user reported it */
    public record MissedWorkout(LocalDate date, String workoutType, MissedReason reason) {
        static MissedWorkout of(DashboardResponse.Day day) {
            return new MissedWorkout(day.date(), day.workoutType(), day.missedReason());
        }
    }

    public record WorkoutRangeResult(
            LocalDate from, LocalDate to, List<WorkoutResponse> workouts, List<MissedWorkout> missedReasons) {
        public WorkoutRangeResult {
            workouts = workouts == null ? List.of() : List.copyOf(workouts);
            missedReasons = missedReasons == null ? List.of() : List.copyOf(missedReasons);
        }
    }

    public record WorkoutDateResult(
            LocalDate date,
            boolean found,
            List<WorkoutResponse> workouts,
            @Schema(nullable = true) MissedReason missedReason) {
        public WorkoutDateResult {
            workouts = workouts == null ? List.of() : List.copyOf(workouts);
        }
    }
}
