package com.antonio.bodydashboard.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

/**
 * An edited form. A field that is the same in both was left alone.
 *
 * @param base what the form showed when it opened, or null when the day had no log
 */
public record DailyLogChanges(
        @NotNull(message = "values is required") @Valid DailyLogRequest values, DailyLogRequest base) {}
