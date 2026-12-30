package com.antonio.bodydashboard.service;

import com.antonio.bodydashboard.dto.DailyLogRequest;
import com.antonio.bodydashboard.entity.DailyLog;
import com.antonio.bodydashboard.repository.DailyLogRepository;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Optional;
import java.util.function.Function;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
class DailyLogPersistenceService {

    static final DailyLogRequest EMPTY = new DailyLogRequest(null, null, null, null, null, null, null);

    private final DailyLogRepository dailyLogRepository;

    DailyLogPersistenceService(DailyLogRepository dailyLogRepository) {
        this.dailyLogRepository = dailyLogRepository;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    DailyLog upsertInNewTransaction(LocalDate date, DailyLogRequest request) {
        DailyLog dailyLog = dailyLogRepository.findByDate(date).orElseGet(DailyLog::new);

        dailyLog.setDate(date);
        replaceDetails(dailyLog, request);

        return dailyLogRepository.saveAndFlush(dailyLog);
    }

    /**
     * Works from the row as it is now, and holds it until the change is stored.
     *
     * @param change gets the saved fields, or empty when the day has no log yet
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    DailyLog changeInNewTransaction(LocalDate date, Function<Optional<DailyLogRequest>, DailyLogRequest> change) {
        Optional<DailyLog> saved = dailyLogRepository.findLockedByDate(date);
        Optional<DailyLogRequest> before = saved.map(DailyLogPersistenceService::toRequest);
        DailyLogRequest after = change.apply(before);
        if (before.isPresent() && before.get().equals(after)) {
            return saved.get();
        }
        DailyLog dailyLog = saved.orElseGet(DailyLog::new);
        dailyLog.setDate(date);
        replaceDetails(dailyLog, after);
        return dailyLogRepository.saveAndFlush(dailyLog);
    }

    static DailyLogRequest merge(
            FieldMerge merge, DailyLogRequest base, DailyLogRequest server, DailyLogRequest edited) {
        return new DailyLogRequest(
                merge.pick("sleepMinutes", base.sleepMinutes(), server.sleepMinutes(), edited.sleepMinutes()),
                merge.pick("steps", base.steps(), server.steps(), edited.steps()),
                merge.pick("energy", base.energy(), server.energy(), edited.energy()),
                merge.pick("painNotes", base.painNotes(), server.painNotes(), edited.painNotes()),
                merge.pick("recoveryNotes", base.recoveryNotes(), server.recoveryNotes(), edited.recoveryNotes()),
                merge.pick(
                        "estimatedCalories",
                        base.estimatedCalories(),
                        server.estimatedCalories(),
                        edited.estimatedCalories()),
                merge.pick(
                        "estimatedProteinGrams",
                        base.estimatedProteinGrams(),
                        server.estimatedProteinGrams(),
                        edited.estimatedProteinGrams()));
    }

    static DailyLogRequest toRequest(DailyLog log) {
        return canonical(new DailyLogRequest(
                log.getSleepMinutes(),
                log.getSteps(),
                log.getEnergy(),
                log.getPainNotes(),
                log.getRecoveryNotes(),
                log.getEstimatedCalories(),
                log.getEstimatedProteinGrams()));
    }

    /** Blank and missing notes compare equal. */
    static DailyLogRequest canonical(DailyLogRequest request) {
        return new DailyLogRequest(
                request.sleepMinutes(),
                request.steps(),
                request.energy(),
                blankToNull(request.painNotes()),
                blankToNull(request.recoveryNotes()),
                request.estimatedCalories(),
                request.estimatedProteinGrams());
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value;
    }

    static void replaceDetails(DailyLog dailyLog, DailyLogRequest request) {
        dailyLog.setSleepMinutes(request.sleepMinutes());
        dailyLog.setSteps(request.steps());
        dailyLog.setEnergy(request.energy());
        dailyLog.setPainNotes(request.painNotes());
        dailyLog.setRecoveryNotes(request.recoveryNotes());
        dailyLog.setEstimatedCalories(request.estimatedCalories());
        dailyLog.setEstimatedProteinGrams(request.estimatedProteinGrams());
        dailyLog.setEditedAt(Instant.now());
    }
}
