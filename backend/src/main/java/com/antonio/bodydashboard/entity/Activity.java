package com.antonio.bodydashboard.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/** Something active that is not a gym workout, such as badminton. */
@Entity
@Table(name = "activities")
public class Activity {

    @Id
    private UUID id;

    @Column(nullable = false)
    private LocalDate date;

    @Column(nullable = false, length = 100)
    private String name;

    private Integer minutes;

    @Column(columnDefinition = "TEXT")
    private String note;

    @Column(nullable = false)
    private boolean deleted;

    @Column(name = "edited_at", nullable = false)
    private Instant editedAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    protected Activity() {}

    public Activity(UUID id) {
        this.id = id;
    }

    public void change(
            LocalDate date,
            String name,
            Integer minutes,
            String note,
            boolean deleted,
            Instant editedAt,
            Instant storedAt) {
        this.date = date;
        this.name = name;
        this.minutes = minutes;
        this.note = note;
        this.deleted = deleted;
        this.editedAt = editedAt;
        this.updatedAt = storedAt;
    }

    public UUID getId() {
        return id;
    }

    public LocalDate getDate() {
        return date;
    }

    public String getName() {
        return name;
    }

    public Integer getMinutes() {
        return minutes;
    }

    public String getNote() {
        return note;
    }

    public boolean isDeleted() {
        return deleted;
    }

    public Instant getEditedAt() {
        return editedAt;
    }
}
