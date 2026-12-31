package com.antonio.bodydashboard.mapper;

import com.antonio.bodydashboard.dto.DailyLogResponse;
import com.antonio.bodydashboard.entity.DailyLog;
import java.util.ArrayList;
import java.util.List;

public final class DailyLogMapper {
    private DailyLogMapper() {}

    public static DailyLogResponse toResponse(DailyLog dailyLog) {
        return new DailyLogResponse(
                dailyLog.getId(),
                dailyLog.getDate(),
                dailyLog.getSleepMinutes(),
                dailyLog.getSleepStart(),
                dailyLog.getWakeTime(),
                dailyLog.getLateReason(),
                dailyLog.getSteps(),
                dailyLog.getEnergy(),
                dailyLog.getPainNotes(),
                dailyLog.getRecoveryNotes(),
                dailyLog.getEstimatedCalories(),
                dailyLog.getEstimatedProteinGrams(),
                dailyLog.getCreatedAt(),
                dailyLog.getUpdatedAt(),
                importedFields(dailyLog));
    }

    private static List<String> importedFields(DailyLog log) {
        List<String> fields = new ArrayList<>();
        if (log.getSleepMinutes() != null && log.getSleepMinutes().equals(log.getImportedSleepMinutes())) {
            fields.add("sleepMinutes");
        }
        if (log.getSteps() != null && log.getSteps().equals(log.getImportedSteps())) {
            fields.add("steps");
        }
        if (log.getSleepStart() != null && log.getSleepStart().equals(log.getImportedSleepStart())) {
            fields.add("sleepStart");
        }
        if (log.getWakeTime() != null && log.getWakeTime().equals(log.getImportedWakeTime())) {
            fields.add("wakeTime");
        }
        return fields;
    }
}
