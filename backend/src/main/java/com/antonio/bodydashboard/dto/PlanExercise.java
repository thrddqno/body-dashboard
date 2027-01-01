package com.antonio.bodydashboard.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

/**
 * One exercise of a routine.
 *
 * @param setPrescription text such as "2-3 sets", used when {@code sets} is missing
 * @param reps a number or a range, such as "8-12"
 */
public record PlanExercise(
        @NotBlank(message = "exercise name is required")
        @Size(max = 255, message = "exercise name must be at most 255 characters")
        String name,

        @Positive(message = "sets must be positive")
        @Max(value = 20, message = "sets must be at most 20")
        @Schema(nullable = true)
        Integer sets,

        @Size(max = 100, message = "setPrescription must be at most 100 characters") @Schema(nullable = true)
        String setPrescription,

        @Size(max = 50, message = "reps must be at most 50 characters") @Schema(nullable = true)
        String reps,

        @Size(max = 50, message = "rir must be at most 50 characters") @Schema(nullable = true)
        String rir,

        @Size(max = 50, message = "rest must be at most 50 characters") @Schema(nullable = true)
        String rest,

        @Size(max = 1000, message = "notes must be at most 1000 characters") @Schema(nullable = true)
        String notes) {}
