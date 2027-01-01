package com.antonio.bodydashboard.service;

import com.antonio.bodydashboard.dto.DailyLogChanges;
import com.antonio.bodydashboard.dto.DailyLogRequest;
import com.antonio.bodydashboard.dto.DailyLogResponse;
import com.antonio.bodydashboard.entity.DailyLog;
import com.antonio.bodydashboard.exception.DailyLogNotFoundException;
import com.antonio.bodydashboard.exception.PersistenceConstraintViolation;
import com.antonio.bodydashboard.mapper.DailyLogMapper;
import com.antonio.bodydashboard.repository.DailyLogRepository;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.function.Supplier;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class DailyLogService {

    private final DailyLogRepository dailyLogRepository;
    private final DailyLogPersistenceService dailyLogPersistenceService;

    public DailyLogService(
            DailyLogRepository dailyLogRepository, DailyLogPersistenceService dailyLogPersistenceService) {
        this.dailyLogRepository = dailyLogRepository;
        this.dailyLogPersistenceService = dailyLogPersistenceService;
    }

    @Transactional(readOnly = true)
    public DailyLogResponse getByDate(LocalDate date) {
        return dailyLogRepository
                .findByDate(date)
                .map(DailyLogMapper::toResponse)
                .orElseThrow(() -> new DailyLogNotFoundException(date));
    }

    @Transactional(readOnly = true)
    public List<DailyLogResponse> getAll() {
        return dailyLogRepository.findAllByOrderByDateDesc().stream()
                .map(DailyLogMapper::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<DailyLogResponse> getBetween(LocalDate start, LocalDate end) {
        DateRanges.requireValid("Daily log", start, end);
        return dailyLogRepository.findByDateBetweenOrderByDateAsc(start, end).stream()
                .map(DailyLogMapper::toResponse)
                .toList();
    }

    public DailyLogResponse upsert(LocalDate date, DailyLogRequest request) {
        return retryFirstInsert(() -> dailyLogPersistenceService.upsertInNewTransaction(date, request));
    }

    /** Saves only the fields that differ from what the form started from. This edit is the newest one, so it wins. */
    public DailyLogResponse saveChanges(LocalDate date, DailyLogChanges changes) {
        DailyLogRequest values = DailyLogPersistenceService.canonical(changes.values());
        DailyLogRequest base = changes.base() == null
                ? DailyLogPersistenceService.EMPTY
                : DailyLogPersistenceService.canonical(changes.base());
        return change(
                date,
                server -> DailyLogPersistenceService.merge(new FieldMerge(true), base, server.orElse(base), values));
    }

    /** Sets the given fields, empties the ones named in {@code clear}, and leaves the rest alone. */
    public DailyLogResponse setFields(LocalDate date, DailyLogRequest request, Set<String> clear) {
        DailyLogRequest given = DailyLogPersistenceService.canonical(request);
        return change(date, server -> {
            DailyLogRequest current = server.orElse(DailyLogPersistenceService.EMPTY);
            return new DailyLogRequest(
                    pick(clear, "sleepMinutes", given.sleepMinutes(), current.sleepMinutes()),
                    pick(clear, "steps", given.steps(), current.steps()),
                    pick(clear, "energy", given.energy(), current.energy()),
                    pick(clear, "painNotes", given.painNotes(), current.painNotes()),
                    pick(clear, "recoveryNotes", given.recoveryNotes(), current.recoveryNotes()),
                    pick(clear, "estimatedCalories", given.estimatedCalories(), current.estimatedCalories()),
                    pick(
                            clear,
                            "estimatedProteinGrams",
                            given.estimatedProteinGrams(),
                            current.estimatedProteinGrams()),
                    pick(clear, "sleepStart", given.sleepStart(), current.sleepStart()),
                    pick(clear, "wakeTime", given.wakeTime(), current.wakeTime()),
                    pick(clear, "lateReason", given.lateReason(), current.lateReason()));
        });
    }

    private static <T> T pick(Set<String> clear, String field, T given, T current) {
        if (!clear.contains(field)) {
            return given == null ? current : given;
        }
        if (given != null) {
            throw new IllegalArgumentException(field + " cannot be both set and cleared");
        }
        return null;
    }

    private DailyLogResponse change(LocalDate date, Function<Optional<DailyLogRequest>, DailyLogRequest> change) {
        return retryFirstInsert(() -> dailyLogPersistenceService.changeInNewTransaction(date, change));
    }

    /** Two first saves of a day can meet. The second one then works from the first one's record. */
    private static DailyLogResponse retryFirstInsert(Supplier<DailyLog> save) {
        try {
            return DailyLogMapper.toResponse(save.get());
        } catch (DataIntegrityViolationException exception) {
            if (!PersistenceConstraintViolation.isConstraint(exception, "uq_daily_logs_date")) {
                throw exception;
            }
            return DailyLogMapper.toResponse(save.get());
        }
    }
}
