package com.antonio.bodydashboard.dto;

import java.util.Arrays;

/**
 * A recorded fact that is missing from the analysis context. {@code code} is the stable
 * identifier clients act on; {@code message} is display text and may change.
 */
public record DataGap(Code code, String message) {

    public enum Code {
        NO_BODY_WEIGHT("No body weight metrics are available."),
        SEVEN_DAY_WEIGHT_CHANGE_UNAVAILABLE(
                "Seven-day weight change is unavailable because an exact comparison date is missing."),
        AVERAGE_SLEEP_UNAVAILABLE("Average sleep is unavailable for the current seven-day recovery window."),
        AVERAGE_STEPS_UNAVAILABLE("Average steps are unavailable for the current seven-day recovery window."),
        ADHERENCE_UNAVAILABLE(
                "Workout adherence is unavailable because no planned workout data exists for the current week."),
        NO_RECENT_DAILY_LOGS("No recent daily logs are available for recovery context."),
        NO_RECENT_WORKOUTS("No recent workouts are available for training context."),
        /** Stored text from an older version that matches no current code. */
        UNKNOWN("");

        private final String message;

        Code(String message) {
            this.message = message;
        }
    }

    public static DataGap of(Code code) {
        return new DataGap(code, code.message);
    }

    /** Restores a code for analyses stored before gaps carried one. */
    public static DataGap fromLegacyMessage(String message) {
        Code code = Arrays.stream(Code.values())
                .filter(candidate -> candidate != Code.UNKNOWN && candidate.message.equals(message))
                .findFirst()
                .orElse(Code.UNKNOWN);
        return new DataGap(code, message);
    }
}
