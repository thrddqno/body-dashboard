package com.antonio.bodydashboard.dto;

import com.antonio.bodydashboard.entity.EnergyLevel;
import com.antonio.bodydashboard.entity.LateReason;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/**
 * @param date the day of waking up
 * @param sleepStart local time, often on the day before
 * @param lateReason why the bedtime was late, as the user said, or null
 * @param importedFields fields filled from Mi Fitness and not changed since
 */
public record DailyLogResponse(
        Long id,
        LocalDate date,
        Integer sleepMinutes,
        LocalDateTime sleepStart,
        LocalDateTime wakeTime,
        LateReason lateReason,
        Integer steps,
        EnergyLevel energy,
        String painNotes,
        String recoveryNotes,
        Integer estimatedCalories,
        Integer estimatedProteinGrams,
        LocalDateTime createdAt,
        LocalDateTime updatedAt,
        List<String> importedFields) {}
