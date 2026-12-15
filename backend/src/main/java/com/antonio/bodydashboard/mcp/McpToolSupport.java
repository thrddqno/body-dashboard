package com.antonio.bodydashboard.mcp;

import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.time.temporal.ChronoUnit;
import java.util.function.Supplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

final class McpToolSupport {

    private static final Logger log = LoggerFactory.getLogger(McpToolSupport.class);

    private McpToolSupport() {}

    static LocalDate parseDate(String value, String field) {
        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException("Invalid '" + field + "': expected YYYY-MM-DD");
        }
        try {
            return LocalDate.parse(value);
        } catch (DateTimeParseException exception) {
            throw new IllegalArgumentException("Invalid '" + field + "': expected YYYY-MM-DD");
        }
    }

    static final long MAX_RANGE_DAYS = 366;

    /** Rejects reversed or over-long ranges. */
    static void requireBoundedRange(String label, LocalDate from, LocalDate to) {
        if (from.isAfter(to)) {
            throw new IllegalArgumentException(label + " date range 'from' must not be after 'to'");
        }
        if (ChronoUnit.DAYS.between(from, to) >= MAX_RANGE_DAYS) {
            throw new IllegalArgumentException(label + " date range must not exceed " + MAX_RANGE_DAYS + " days");
        }
    }

    static <T> T invoke(String toolName, Supplier<T> invocation) {
        log.info("MCP tool invoked: {}", toolName);
        try {
            T result = invocation.get();
            log.info("MCP tool completed: {}", toolName);
            return result;
        } catch (RuntimeException exception) {
            log.warn("MCP tool failed: {}", toolName);
            throw exception;
        }
    }
}
