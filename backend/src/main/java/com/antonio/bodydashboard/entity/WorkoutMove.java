package com.antonio.bodydashboard.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import java.time.LocalDate;

/** A gym day done on a later rest day of the same week. No {@code toDate} means it was undone. */
@Entity
@Table(name = "workout_moves")
public class WorkoutMove {

    @Id
    @Column(name = "from_date")
    private LocalDate fromDate;

    @Column(name = "to_date")
    private LocalDate toDate;

    @Column(name = "workout_type", nullable = false, length = 100)
    private String workoutType;

    @Column(name = "edited_at", nullable = false)
    private Instant editedAt;

    protected WorkoutMove() {}

    public WorkoutMove(LocalDate fromDate) {
        this.fromDate = fromDate;
    }

    public void moveTo(LocalDate toDate, String workoutType, Instant editedAt) {
        this.toDate = toDate;
        this.workoutType = workoutType;
        this.editedAt = editedAt;
    }

    public void undo(Instant editedAt) {
        this.toDate = null;
        this.editedAt = editedAt;
    }

    public LocalDate getFromDate() {
        return fromDate;
    }

    public LocalDate getToDate() {
        return toDate;
    }

    public String getWorkoutType() {
        return workoutType;
    }

    public Instant getEditedAt() {
        return editedAt;
    }
}
