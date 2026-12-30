package com.antonio.bodydashboard.dto;

import com.antonio.bodydashboard.entity.WorkoutStatus;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public record WorkoutResponse(
        Long id,
        LocalDate date,
        String workoutType,
        WorkoutStatus status,
        String notes,
        List<WorkoutExerciseResponse> exercises,
        LocalDateTime createdAt,
        LocalDateTime updatedAt,
        Integer durationMinutes) {}
