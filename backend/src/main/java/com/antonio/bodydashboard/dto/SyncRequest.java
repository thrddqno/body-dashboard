package com.antonio.bodydashboard.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public record SyncRequest(@NotNull @Size(max = 500) List<@NotNull @Valid Op> ops) {

    public enum Type {
        SAVE_WORKOUT,
        SAVE_DAILY_LOG,
        SAVE_BODY_METRIC
    }

    /**
     * One change made on the phone.
     *
     * @param id identifies the change; resending it returns the first result
     * @param occurredAt when it was made on the phone
     * @param workoutId server ID of the workout, when the phone knows it
     * @param clientId ID the phone gave a workout it created
     * @param date day of the daily log
     * @param body the same body the matching REST endpoint takes
     * @param base the version the phone started from, or null for a new record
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
