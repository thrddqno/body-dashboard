package com.antonio.bodydashboard.mcp;

import com.antonio.bodydashboard.dto.BodyMetricRequest;
import com.antonio.bodydashboard.dto.BodyMetricResponse;
import com.antonio.bodydashboard.dto.DailyLogRequest;
import com.antonio.bodydashboard.dto.DailyLogResponse;
import com.antonio.bodydashboard.dto.WorkoutRequest;
import com.antonio.bodydashboard.dto.WorkoutResponse;
import com.antonio.bodydashboard.dto.WorkoutStatusUpdateRequest;
import com.antonio.bodydashboard.exception.DuplicateBodyMetricDateException;
import com.antonio.bodydashboard.exception.WorkoutCompletedException;
import com.antonio.bodydashboard.exception.WorkoutNotFoundException;
import com.antonio.bodydashboard.service.BodyMetricService;
import com.antonio.bodydashboard.service.DailyLogService;
import com.antonio.bodydashboard.service.WorkoutService;
import jakarta.validation.Validator;
import java.time.LocalDate;
import java.util.List;
import java.util.function.Supplier;
import java.util.stream.Collectors;
import org.springframework.ai.mcp.annotation.McpTool;
import org.springframework.ai.mcp.annotation.McpToolParam;

// Return normal DTO JSON without generated output schemas: nullable fields must
// remain null, and range reads return arrays rather than schema-required objects.
public class RecordMcpTools {
    private final WorkoutService workouts;
    private final DailyLogService dailyLogs;
    private final BodyMetricService metrics;
    private final Validator validator;

    public RecordMcpTools(
            WorkoutService workouts, DailyLogService dailyLogs, BodyMetricService metrics, Validator validator) {
        this.workouts = workouts;
        this.dailyLogs = dailyLogs;
        this.metrics = metrics;
        this.validator = validator;
    }

    @McpTool(
            name = "create_workout",
            description =
                    "Create a workout, including exercises and sets. Use the existing status values. Non-idempotent: check recorded workouts before retrying.",
            generateOutputSchema = false,
            annotations =
                    @McpTool.McpAnnotations(
                            readOnlyHint = false,
                            destructiveHint = false,
                            idempotentHint = false,
                            openWorldHint = false))
    public WorkoutResponse createWorkout(
            @McpToolParam(description = "Full record using existing field names and units", required = true)
                    WorkoutRequest request) {
        return invoke("create_workout", () -> workouts.create(valid(request)));
    }

    @McpTool(
            name = "update_workout",
            description =
                    "Replace workout date, type, notes, exercises and sets by ID. Status is unchanged; use update_workout_status separately. Completed workouts cannot be edited. Omitted optional fields are cleared.",
            generateOutputSchema = false,
            annotations =
                    @McpTool.McpAnnotations(
                            readOnlyHint = false,
                            destructiveHint = true,
                            idempotentHint = true,
                            openWorldHint = false))
    public WorkoutResponse updateWorkout(
            @McpToolParam(description = "Existing workout ID", required = true) Long id,
            @McpToolParam(description = "Full record using existing field names and units", required = true)
                    WorkoutRequest request) {
        return invoke("update_workout", () -> workouts.updateWorkout(validId(id), valid(request)));
    }

    @McpTool(
            name = "update_workout_status",
            description = "Change a workout status by ID using existing backend rules.",
            generateOutputSchema = false,
            annotations =
                    @McpTool.McpAnnotations(
                            readOnlyHint = false,
                            destructiveHint = true,
                            idempotentHint = true,
                            openWorldHint = false))
    public WorkoutResponse updateWorkoutStatus(
            @McpToolParam(description = "Existing workout ID", required = true) Long id,
            @McpToolParam(description = "Full record using existing field names and units", required = true)
                    WorkoutStatusUpdateRequest request) {
        return invoke(
                "update_workout_status",
                () -> workouts.updateStatus(validId(id), valid(request).status()));
    }

    @McpTool(
            name = "save_daily_log",
            description =
                    "Create or replace the entire daily log for YYYY-MM-DD. Read the existing log first to preserve fields. Omitted optional fields are cleared. Sleep is in minutes.",
            generateOutputSchema = false,
            annotations =
                    @McpTool.McpAnnotations(
                            readOnlyHint = false,
                            destructiveHint = true,
                            idempotentHint = true,
                            openWorldHint = false))
    public DailyLogResponse saveDailyLog(
            @McpToolParam(description = "Date in YYYY-MM-DD format", required = true) String date,
            @McpToolParam(description = "Full record using existing field names and units", required = true)
                    DailyLogRequest request) {
        return invoke("save_daily_log", () -> dailyLogs.upsert(McpToolSupport.parseDate(date, "date"), valid(request)));
    }

    @McpTool(
            name = "add_body_metric",
            description =
                    "Create a measurement for a date. Weight is required; waist and body fat are optional. Non-idempotent: check existing measurements before retrying.",
            generateOutputSchema = false,
            annotations =
                    @McpTool.McpAnnotations(
                            readOnlyHint = false,
                            destructiveHint = false,
                            idempotentHint = false,
                            openWorldHint = false))
    public BodyMetricResponse addBodyMetric(
            @McpToolParam(description = "Full record using existing field names and units", required = true)
                    BodyMetricRequest request) {
        return invoke("add_body_metric", () -> metrics.create(valid(request)));
    }

    @McpTool(
            name = "get_daily_logs",
            description = "Read daily logs for an inclusive date range of at most 366 days.",
            generateOutputSchema = false,
            annotations =
                    @McpTool.McpAnnotations(
                            readOnlyHint = true,
                            destructiveHint = false,
                            idempotentHint = true,
                            openWorldHint = false))
    public List<DailyLogResponse> getDailyLogs(
            @McpToolParam(description = "Date in YYYY-MM-DD format", required = true) String from,
            @McpToolParam(description = "Date in YYYY-MM-DD format", required = true) String to) {
        return invoke(
                "get_daily_logs", () -> dailyLogs.getBetween(rangeStart(from, to), McpToolSupport.parseDate(to, "to")));
    }

    @McpTool(
            name = "get_body_metrics",
            description = "Read body measurements for an inclusive date range of at most 366 days.",
            generateOutputSchema = false,
            annotations =
                    @McpTool.McpAnnotations(
                            readOnlyHint = true,
                            destructiveHint = false,
                            idempotentHint = true,
                            openWorldHint = false))
    public List<BodyMetricResponse> getBodyMetrics(
            @McpToolParam(description = "Date in YYYY-MM-DD format", required = true) String from,
            @McpToolParam(description = "Date in YYYY-MM-DD format", required = true) String to) {
        return invoke(
                "get_body_metrics", () -> metrics.getBetween(rangeStart(from, to), McpToolSupport.parseDate(to, "to")));
    }

    private <T> T valid(T request) {
        if (request == null) throw new IllegalArgumentException("Record is required");
        var violations = validator.validate(request);
        if (!violations.isEmpty())
            throw new IllegalArgumentException(violations.stream()
                    .map(v -> v.getPropertyPath() + ": " + v.getMessage())
                    .sorted()
                    .collect(Collectors.joining("; ")));
        return request;
    }

    private Long validId(Long id) {
        if (id == null || id <= 0) throw new IllegalArgumentException("Workout ID must be positive");
        return id;
    }

    private LocalDate rangeStart(String from, String to) {
        var start = McpToolSupport.parseDate(from, "from");
        var end = McpToolSupport.parseDate(to, "to");
        McpToolSupport.requireBoundedRange("Record", start, end);
        return start;
    }

    private <T> T invoke(String name, Supplier<T> operation) {
        return McpToolSupport.invoke(name, () -> {
            try {
                return operation.get();
            } catch (IllegalArgumentException | WorkoutNotFoundException | DuplicateBodyMetricDateException error) {
                throw new IllegalArgumentException(error.getMessage());
            } catch (WorkoutCompletedException error) {
                throw new IllegalArgumentException(error.getMessage());
            } catch (RuntimeException error) {
                throw new IllegalArgumentException("Request failed. Check recorded data before retrying.");
            }
        });
    }
}
