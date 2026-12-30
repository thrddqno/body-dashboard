package com.antonio.bodydashboard.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

/**
 * An edited form. A field that is the same in both was left alone.
 *
 * @param base what the form showed when it opened
 */
public record BodyMetricChanges(
        @NotNull(message = "values is required") @Valid BodyMetricRequest values,
        @NotNull(message = "base is required") BodyMetricRequest base) {}
