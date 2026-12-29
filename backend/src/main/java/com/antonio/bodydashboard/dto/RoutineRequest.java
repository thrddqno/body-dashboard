package com.antonio.bodydashboard.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;

/** @param archived true hides the routine and turns its days into rest */
public record RoutineRequest(
        @NotBlank(message = "name is required") @Size(max = 100, message = "name must be at most 100 characters")
        String name,

        @NotNull(message = "exercises are required")
        @Size(max = 50, message = "a routine can hold at most 50 exercises")
        List<@NotNull(message = "exercise must not be null") @Valid PlanExercise> exercises,

        Boolean archived) {

    public RoutineRequest {
        archived = Boolean.TRUE.equals(archived);
    }
}
