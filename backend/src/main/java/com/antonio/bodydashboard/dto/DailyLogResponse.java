package com.antonio.bodydashboard.dto;

import com.antonio.bodydashboard.entity.EnergyLevel;
import java.time.LocalDate;
import java.time.LocalDateTime;

public record DailyLogResponse(
        Long id,
        LocalDate date,
        Integer sleepMinutes,
        Integer steps,
        EnergyLevel energy,
        String painNotes,
        String recoveryNotes,
        Integer estimatedCalories,
        Integer estimatedProteinGrams,
        LocalDateTime createdAt,
        LocalDateTime updatedAt) {}
