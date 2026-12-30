package com.antonio.bodydashboard.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

/**
 * An edited form. A field that is the same in both was left alone.
 *
 * @param base what the form showed when it opened
 */
public record WorkoutChanges(
        @NotNull(message = "values is required") @Valid WorkoutRequest values,
        @NotNull(message = "base is required") WorkoutRequest base) {}
