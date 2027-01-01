package com.antonio.bodydashboard.dto;

import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;

/** @param to a later rest day in the same week. In a sync, null undoes the move */
public record WorkoutMoveRequest(
        @NotNull(message = "to is required") LocalDate to) {}
