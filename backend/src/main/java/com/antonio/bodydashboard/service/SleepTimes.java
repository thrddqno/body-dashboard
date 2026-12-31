package com.antonio.bodydashboard.service;

import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.Optional;

/** The rules for when a night was. A log's date is the date of waking up. The phone repeats them in rules.ts. */
public final class SleepTimes {
    /** A shorter imported session is a nap, which says nothing about bedtime. */
    private static final int SHORTEST_IMPORTED_NIGHT_MINUTES = 180;

    private SleepTimes() {}

    /** What is wrong with these times, or empty when they can be saved. Either may be missing. */
    static Optional<String> problem(LocalDate date, LocalDateTime sleepStart, LocalDateTime wakeTime) {
        if (wakeTime != null && !wakeTime.toLocalDate().equals(date)) {
            return Optional.of("wakeTime must be on " + date + ", because a log's date is the day you woke up");
        }
        if (sleepStart == null) {
            return Optional.empty();
        }
        if (wakeTime == null) {
            return sleepStart.toLocalDate().equals(date)
                            || sleepStart.toLocalDate().equals(date.minusDays(1))
                    ? Optional.empty()
                    : Optional.of("sleepStart must be on " + date + " or the day before");
        }
        if (!wakeTime.isAfter(sleepStart)) {
            return Optional.of("wakeTime must be after sleepStart");
        }
        return wakeTime.isBefore(sleepStart.plusDays(1))
                ? Optional.empty()
                : Optional.of("sleepStart and wakeTime must be less than 24 hours apart");
    }

    static boolean isImportableNight(LocalDate date, LocalDateTime sleepStart, LocalDateTime wakeTime) {
        return sleepStart != null
                && wakeTime != null
                && problem(date, sleepStart, wakeTime).isEmpty()
                && minutes(sleepStart, wakeTime) >= SHORTEST_IMPORTED_NIGHT_MINUTES;
    }

    static int minutes(LocalDateTime sleepStart, LocalDateTime wakeTime) {
        return (int) Duration.between(sleepStart, wakeTime).toMinutes();
    }

    static LocalDateTime toMinute(LocalDateTime time) {
        return time == null ? null : time.truncatedTo(ChronoUnit.MINUTES);
    }
}
