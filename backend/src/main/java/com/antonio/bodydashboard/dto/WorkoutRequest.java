package com.antonio.bodydashboard.dto;

import com.antonio.bodydashboard.entity.WorkoutStatus;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;
import java.util.List;
import org.springframework.ai.mcp.annotation.McpToolParam;

public record WorkoutRequest(
        @NotNull(message = "date is required") LocalDate date,

        @NotBlank(message = "workoutType is required")
        @Size(max = 100, message = "workoutType must be at most 100 characters")
        String workoutType,

        @NotNull(message = "status is required") WorkoutStatus status,

        @Size(max = 4000, message = "notes must be at most 4000 characters") @McpToolParam(required = false)
        String notes,

        @McpToolParam(required = false)
        List<@NotNull(message = "exercise must not be null") @Valid WorkoutExerciseRequest> exercises,

        @Min(value = 1, message = "durationMinutes must be at least 1")
        @Max(value = 1440, message = "durationMinutes must be at most 1440")
        @McpToolParam(required = false)
        Integer durationMinutes) {}
