package com.antonio.bodydashboard.mapper;

import com.antonio.bodydashboard.dto.DailyLogResponse;
import com.antonio.bodydashboard.entity.DailyLog;

public final class DailyLogMapper {
    private DailyLogMapper() {}

    public static DailyLogResponse toResponse(DailyLog dailyLog) {
        return new DailyLogResponse(
                dailyLog.getId(),
                dailyLog.getDate(),
                dailyLog.getSleepMinutes(),
                dailyLog.getSteps(),
                dailyLog.getEnergy(),
                dailyLog.getPainNotes(),
                dailyLog.getRecoveryNotes(),
                dailyLog.getEstimatedCalories(),
                dailyLog.getEstimatedProteinGrams(),
                dailyLog.getCreatedAt(),
                dailyLog.getUpdatedAt());
    }
}
