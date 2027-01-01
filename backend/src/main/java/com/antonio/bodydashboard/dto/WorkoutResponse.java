package com.antonio.bodydashboard.dto;

import com.antonio.bodydashboard.entity.WorkoutStatus;
import io.swagger.v3.oas.annotations.media.Schema;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/**
 * @param newRecords exercises whose heaviest set beats every earlier workout's
 */
public record WorkoutResponse(
        Long id,
        LocalDate date,
        String workoutType,
        WorkoutStatus status,
        @Schema(nullable = true) String notes,
        List<WorkoutExerciseResponse> exercises,
        LocalDateTime createdAt,
        LocalDateTime updatedAt,
        @Schema(nullable = true) Integer durationMinutes,
        int sets,
        BigDecimal volumeKg,
        int newRecords) {}
