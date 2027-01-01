package com.antonio.bodydashboard.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/**
 * Weight, nights and steps as they stood on a day. Nothing recorded for a later day is in it.
 *
 * @param nights the three days up to the date, oldest first, also those without times
 * @param averageSleepMinutes of the week so far, for when there are no times
 */
public record DayTrendsResponse(
        LocalDate date, Weight weight, List<Night> nights, Integer averageSleepMinutes, Steps steps) {

    /**
     * @param averageKg of the weigh-ins in the seven days up to the date, or null without any
     * @param weekBeforeKg the same a week earlier
     * @param points the weigh-ins of the last three weeks, oldest first
     */
    public record Weight(BigDecimal averageKg, BigDecimal weekBeforeKg, List<Point> points) {}

    public record Point(LocalDate date, BigDecimal weightKg, BigDecimal averageKg) {}

    public record Night(LocalDate date, LocalDateTime sleepStart, LocalDateTime wakeTime, Integer sleepMinutes) {}

    /**
     * @param average of the week so far, Monday to the date
     * @param weekBefore the average of the whole week before
     * @param days Monday to the date. Null steps were not recorded, which is not zero
     */
    public record Steps(Integer average, Integer weekBefore, List<Day> days) {}

    public record Day(LocalDate date, Integer steps) {}
}
