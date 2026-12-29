package com.antonio.bodydashboard.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/** What a weekday holds from {@code startsOn} until the next change. No routine means rest. */
@Entity
@Table(name = "schedule_changes")
public class ScheduleChange {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    @Column(name = "day_of_week", nullable = false, length = 9)
    private DayOfWeek dayOfWeek;

    @Column(name = "starts_on", nullable = false)
    private LocalDate startsOn;

    @Column(name = "routine_id")
    private UUID routineId;

    @Column(name = "edited_at")
    private Instant editedAt;

    protected ScheduleChange() {}

    public ScheduleChange(DayOfWeek dayOfWeek, LocalDate startsOn) {
        this.dayOfWeek = dayOfWeek;
        this.startsOn = startsOn;
    }

    public DayOfWeek getDayOfWeek() {
        return dayOfWeek;
    }

    public LocalDate getStartsOn() {
        return startsOn;
    }

    public UUID getRoutineId() {
        return routineId;
    }

    public void setRoutineId(UUID routineId) {
        this.routineId = routineId;
    }

    public Instant getEditedAt() {
        return editedAt;
    }

    public void setEditedAt(Instant editedAt) {
        this.editedAt = editedAt;
    }
}
