package com.antonio.bodydashboard.service;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

/** Remembers deleted workouts and weigh-ins with their last contents. */
@Component
public class DeletedRecords {
    enum Kind {
        WORKOUT,
        BODY_METRIC
    }

    private final JdbcTemplate jdbc;
    private final ObjectMapper objectMapper;

    public DeletedRecords(JdbcTemplate jdbc, ObjectMapper objectMapper) {
        this.jdbc = jdbc;
        this.objectMapper = objectMapper;
    }

    /** @param clientId ID the phone gave the record, or null */
    void remember(Kind kind, Long id, UUID clientId, LocalDate date, Object contents, Instant at) {
        jdbc.update(
                "insert into deleted_records (kind, record_id, client_id, record_date, contents_json, deleted_at)"
                        + " values (?, ?, ?, ?, ?, ?)",
                kind.name(),
                id,
                clientId,
                date,
                objectMapper.writeValueAsString(contents),
                Timestamp.from(at));
    }

    boolean contains(Kind kind, Long id) {
        return exists("kind = ? and record_id = ?", kind.name(), id);
    }

    boolean containsWorkout(UUID clientId) {
        return exists("client_id = ?", clientId);
    }

    boolean containsMetric(LocalDate date) {
        return exists("kind = 'BODY_METRIC' and record_date = ?", date);
    }

    boolean containsMetricDeletedAfter(LocalDate date, Instant at) {
        return exists("kind = 'BODY_METRIC' and record_date = ? and deleted_at > ?", date, Timestamp.from(at));
    }

    /** The IDs the phone knows these workouts by. */
    List<String> workoutIds() {
        return jdbc.queryForList(
                "select coalesce(cast(client_id as varchar), cast(record_id as varchar))"
                        + " from deleted_records where kind = 'WORKOUT' order by id",
                String.class);
    }

    public boolean anySince(Instant at) {
        return exists("created_at > ?", Timestamp.from(at));
    }

    private boolean exists(String condition, Object... values) {
        return Boolean.TRUE.equals(jdbc.queryForObject(
                "select exists (select 1 from deleted_records where " + condition + ")", Boolean.class, values));
    }
}
