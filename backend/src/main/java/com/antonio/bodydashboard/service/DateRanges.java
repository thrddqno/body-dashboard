package com.antonio.bodydashboard.service;

import com.antonio.bodydashboard.exception.InvalidRequestException;
import java.time.LocalDate;

public final class DateRanges {

    private DateRanges() {}

    /** Rejects half-open or reversed ranges with a 400-mapped error naming the resource. */
    public static void requireValid(String resource, LocalDate from, LocalDate to) {
        if (from == null || to == null) {
            throw new InvalidRequestException(resource + " date range requires both 'from' and 'to'");
        }
        if (from.isAfter(to)) {
            throw new InvalidRequestException(resource + " date range 'from' must not be after 'to'");
        }
    }
}
