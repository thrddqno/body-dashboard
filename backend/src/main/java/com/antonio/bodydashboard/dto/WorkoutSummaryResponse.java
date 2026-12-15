package com.antonio.bodydashboard.dto;

import com.antonio.bodydashboard.entity.WorkoutStatus;
import java.time.LocalDate;
import java.time.LocalDateTime;

public record WorkoutSummaryResponse(
        Long id,
        LocalDate date,
        String workoutType,
        WorkoutStatus status,
        String notes,
        LocalDateTime createdAt,
        LocalDateTime updatedAt) {}
