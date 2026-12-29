package com.antonio.bodydashboard.dto;

import com.antonio.bodydashboard.entity.EnergyLevel;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/** @param importedFields fields filled from Mi Fitness and not changed since */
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
        LocalDateTime updatedAt,
        List<String> importedFields) {}
