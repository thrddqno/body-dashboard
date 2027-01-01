package com.antonio.bodydashboard.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** @param health recent days read from Mi Fitness, or null when the phone has no access to them */
public record SyncRequest(
        @NotNull @Size(max = 500) List<@NotNull @Valid Op> ops,
        @Size(max = 31) List<@NotNull HealthDay> health) {

    /**
     * Anything may be missing. Sleep belongs to the day it ended.
     *
     * @param sleepStart when the longest sleep that ended this day began, as local time
     */
    public record HealthDay(
            LocalDate date, Integer steps, Integer sleepMinutes, LocalDateTime sleepStart, LocalDateTime wakeTime) {}

    public enum Type {
        SAVE_WORKOUT,
        SAVE_DAILY_LOG,
        SAVE_BODY_METRIC,
        SAVE_ROUTINE,
        SAVE_SCHEDULE,
        SAVE_MOVE,
        SAVE_MISSED_REASON,
        SAVE_ACTIVITY,
        DELETE_WORKOUT,
        DELETE_BODY_METRIC
    }

    /**
     * One change made on the phone.
     *
     * @param id identifies the change; resending it returns the first result
     * @param occurredAt when it was made on the phone
     * @param workoutId server ID of the workout, when the phone knows it
     * @param clientId ID the phone gave a workout it created, or the ID of a routine or an activity
     * @param date day of the daily log, of the weigh-in to delete, of the missed workout, or that a workout moves from
     * @param body the same body the matching REST endpoint takes; empty for a deletion
     * @param base the version the phone started from, or null for a new record; for a deletion, the version it showed
     */
    public record Op(
            @NotNull UUID id,
            @NotNull Type type,
            @NotNull Instant occurredAt,
            Long workoutId,
            UUID clientId,
            LocalDate date,
            @NotNull Map<String, Object> body,
            Map<String, Object> base) {}
}
