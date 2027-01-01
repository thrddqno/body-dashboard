package com.antonio.bodydashboard.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.time.LocalDate;

/** The reason reported for a missed day. No {@code reason} means it was cleared. */
@Entity
@Table(name = "missed_reasons")
public class MissedWorkoutReason {

    @Id
    private LocalDate date;

    @Enumerated(EnumType.STRING)
    @Column(length = 20)
    private MissedReason reason;

    @Column(name = "edited_at", nullable = false)
    private Instant editedAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected MissedWorkoutReason() {}

    public MissedWorkoutReason(LocalDate date) {
        this.date = date;
    }

    public void change(MissedReason reason, Instant editedAt, Instant storedAt) {
        this.reason = reason;
        this.editedAt = editedAt;
        this.updatedAt = storedAt;
    }

    public LocalDate getDate() {
        return date;
    }

    public MissedReason getReason() {
        return reason;
    }

    public Instant getEditedAt() {
        return editedAt;
    }
}
