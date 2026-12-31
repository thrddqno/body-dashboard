package com.antonio.bodydashboard.service;

import com.antonio.bodydashboard.dto.DailyLogRequest;
import com.antonio.bodydashboard.entity.DailyLog;
import com.antonio.bodydashboard.exception.InvalidRequestException;
import com.antonio.bodydashboard.repository.DailyLogRepository;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Objects;
import java.util.Optional;
import java.util.function.Function;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
class DailyLogPersistenceService {

    static final DailyLogRequest EMPTY =
            new DailyLogRequest(null, null, null, null, null, null, null, null, null, null);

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
                        edited.estimatedProteinGrams()),
                merge.pick("sleepStart", base.sleepStart(), server.sleepStart(), edited.sleepStart()),
                merge.pick("wakeTime", base.wakeTime(), server.wakeTime(), edited.wakeTime()),
                merge.pick("lateReason", base.lateReason(), server.lateReason(), edited.lateReason()));
    }

    static DailyLogRequest toRequest(DailyLog log) {
        return canonical(new DailyLogRequest(
                log.getSleepMinutes(),
                log.getSteps(),
                log.getEnergy(),
                log.getPainNotes(),
                log.getRecoveryNotes(),
                log.getEstimatedCalories(),
                log.getEstimatedProteinGrams(),
                log.getSleepStart(),
                log.getWakeTime(),
                log.getLateReason()));
    }

    /** Blank and missing notes compare equal, and so do times within the same minute. */
    static DailyLogRequest canonical(DailyLogRequest request) {
        return new DailyLogRequest(
                request.sleepMinutes(),
                request.steps(),
                request.energy(),
                FieldMerge.blankToNull(request.painNotes()),
                FieldMerge.blankToNull(request.recoveryNotes()),
                request.estimatedCalories(),
                request.estimatedProteinGrams(),
                SleepTimes.toMinute(request.sleepStart()),
                SleepTimes.toMinute(request.wakeTime()),
                request.lateReason());
    }

    /**
     * Every edit by a person or assistant ends here, with the whole record as it will be and the date already set.
     * Times that were just entered fill in the minutes asleep when there are none.
     */
    static void replaceDetails(DailyLog dailyLog, DailyLogRequest request) {
        LocalDateTime sleepStart = SleepTimes.toMinute(request.sleepStart());
        LocalDateTime wakeTime = SleepTimes.toMinute(request.wakeTime());
        SleepTimes.problem(dailyLog.getDate(), sleepStart, wakeTime).ifPresent(problem -> {
            throw new InvalidRequestException(problem);
        });
        boolean newTimes = !Objects.equals(sleepStart, dailyLog.getSleepStart())
                || !Objects.equals(wakeTime, dailyLog.getWakeTime());
        boolean fill = request.sleepMinutes() == null && newTimes && sleepStart != null && wakeTime != null;
        dailyLog.setSleepMinutes(
                fill ? Integer.valueOf(SleepTimes.minutes(sleepStart, wakeTime)) : request.sleepMinutes());
        dailyLog.setSleepStart(sleepStart);
        dailyLog.setWakeTime(wakeTime);
        dailyLog.setLateReason(request.lateReason());
        dailyLog.setSteps(request.steps());
        dailyLog.setEnergy(request.energy());
        dailyLog.setPainNotes(request.painNotes());
        dailyLog.setRecoveryNotes(request.recoveryNotes());
        dailyLog.setEstimatedCalories(request.estimatedCalories());
        dailyLog.setEstimatedProteinGrams(request.estimatedProteinGrams());
        dailyLog.setEditedAt(Instant.now());
    }
}
