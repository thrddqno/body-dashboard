package com.antonio.bodydashboard.dto;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;

/**
 * When each night was.
 *
 * @param nights days with at least one of the two times, oldest first
 * @param averageWakeTime to the minute; null, like the other two, without any wake time
 * @param nightsMissingTimes days up to today without both times
 */
public record SleepTimingResponse(
        LocalDate from,
        LocalDate to,
        List<Night> nights,
        LocalTime averageWakeTime,
        LocalTime earliestWakeTime,
        LocalTime latestWakeTime,
        int nightsMissingTimes) {

    /** @param date the day of waking up */
    public record Night(LocalDate date, LocalDateTime sleepStart, LocalDateTime wakeTime, Integer sleepMinutes) {}
}
