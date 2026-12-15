package com.antonio.bodydashboard.exception;

public class WorkoutCompletedException extends RuntimeException {

    public WorkoutCompletedException() {
        super("Cannot update a workout that is already completed");
    }
}
