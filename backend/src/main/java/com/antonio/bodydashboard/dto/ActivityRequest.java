package com.antonio.bodydashboard.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

/** @param deleted only in a sync, and missing means no. The website has its own request for it */
public record ActivityRequest(
        @NotNull(message = "date is required") LocalDate date,

        @NotBlank(message = "name is required") @Size(max = 100, message = "name must be at most 100 characters")
        String name,

        @Min(value = 1, message = "minutes must be at least 1")
        @Max(value = 1440, message = "minutes must be at most 1440")
        Integer minutes,

        @Size(max = 4000, message = "note must be at most 4000 characters")
        String note,

        Boolean deleted) {}
