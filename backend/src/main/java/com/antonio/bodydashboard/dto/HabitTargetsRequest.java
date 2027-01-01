package com.antonio.bodydashboard.dto;

import com.antonio.bodydashboard.entity.SleepTarget;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import java.time.DayOfWeek;
import java.util.Map;

/**
 * A full set of targets.
 *
 * @param sleep by the day of waking up. A weekday left out has no sleep target
 * @param dailySteps null for no step target
 */
public record HabitTargetsRequest(
        @NotNull(message = "sleep is required")
        Map<DayOfWeek, @NotNull(message = "bedtime and wakeTime are required") @Valid SleepTarget> sleep,

        @Positive(message = "dailySteps must be greater than 0")
        @Max(value = 200_000, message = "dailySteps must be at most 200000")
        Integer dailySteps) {}
