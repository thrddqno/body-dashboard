package com.antonio.bodydashboard.entity;

import jakarta.persistence.Embeddable;
import jakarta.validation.constraints.NotNull;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;

/** Local clock times for one day of waking up. A bedtime that is not before the wake time is the evening before. */
@Embeddable
public record SleepTarget(
        @NotNull(message = "bedtime is required") LocalTime bedtime,
        @NotNull(message = "wakeTime is required") LocalTime wakeTime) {

    public LocalDateTime bedtimeFor(LocalDate date) {
        return (bedtime.isBefore(wakeTime) ? date : date.minusDays(1)).atTime(bedtime);
    }
}
