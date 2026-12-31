package com.antonio.bodydashboard.dto;

import com.antonio.bodydashboard.entity.LateReason;
import com.fasterxml.jackson.annotation.JsonInclude;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/** Habits in the 7 days up to {@code date}, compared with the 7 days before those. */
public record HabitsResponse(LocalDate date, List<Habit> habits) {

    public enum Type {
        LATE_BEDTIME,
        IRREGULAR_WAKE,
        SHORT_SLEEP,
        LOW_STEPS,
        MISSED_WORKOUTS
    }

    public enum Status {
        ACTIVE,
        CLEAR,
        /** Too few recorded days or targets to say. */
        NOT_ENOUGH_DATA
    }

    public enum Trend {
        NEW,
        CONTINUING,
        /** Still active, on fewer days and a smaller share of the recorded ones. */
        IMPROVING,
        RESOLVED,
        /** One of the two weeks has not enough data. */
        UNKNOWN
    }

    /** @param trend null when neither week has the habit */
    public record Habit(Type type, Status status, Trend trend, Week current, Week previous) {}

    /**
     * @param daysWithData days that could be judged. The others are unknown
     * @param days only the days that count toward the habit
     */
    public record Week(LocalDate from, LocalDate to, Status status, int daysWithData, List<Day> days) {}

    /**
     * What was recorded next to its target. Only the fields of its habit are present.
     *
     * @param minutesOff minutes after the target time, negative when before it
     * @param targetSleepMinutes the fixed 6 hours
     * @param workoutType the scheduled workout that was missed and not made up
     */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Day(
            LocalDate date,
            LocalDateTime sleepStart,
            LocalDateTime targetBedtime,
            LocalDateTime wakeTime,
            LocalDateTime targetWakeTime,
            Integer minutesOff,
            LateReason lateReason,
            Integer sleepMinutes,
            Integer targetSleepMinutes,
            Integer steps,
            Integer targetSteps,
            String workoutType) {

        public static Day bedtime(
                LocalDate date, LocalDateTime actual, LocalDateTime target, int minutesOff, LateReason reason) {
            return new Day(date, actual, target, null, null, minutesOff, reason, null, null, null, null, null);
        }

        public static Day wake(LocalDate date, LocalDateTime actual, LocalDateTime target, int minutesOff) {
            return new Day(date, null, null, actual, target, minutesOff, null, null, null, null, null, null);
        }

        public static Day sleep(LocalDate date, int minutes, int target) {
            return new Day(date, null, null, null, null, null, null, minutes, target, null, null, null);
        }

        public static Day steps(LocalDate date, int steps, int target) {
            return new Day(date, null, null, null, null, null, null, null, null, steps, target, null);
        }

        public static Day workout(LocalDate date, String workoutType) {
            return new Day(date, null, null, null, null, null, null, null, null, null, null, workoutType);
        }
    }
}
