package com.antonio.bodydashboard.service.analytics;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.temporal.TemporalAdjusters;

/** Monday-to-Sunday calendar week containing a date. */
public record WeekRange(LocalDate start, LocalDate end) {

    public static WeekRange containing(LocalDate date) {
        return new WeekRange(
                date.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY)),
                date.with(TemporalAdjusters.nextOrSame(DayOfWeek.SUNDAY)));
    }
}
