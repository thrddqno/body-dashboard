package com.antonio.bodydashboard.service;

import com.antonio.bodydashboard.dto.DailyLogRequest;
import com.antonio.bodydashboard.dto.DailyLogResponse;
import com.antonio.bodydashboard.exception.DailyLogNotFoundException;
import com.antonio.bodydashboard.exception.PersistenceConstraintViolation;
import com.antonio.bodydashboard.mapper.DailyLogMapper;
import com.antonio.bodydashboard.repository.DailyLogRepository;
import java.time.LocalDate;
import java.util.List;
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
        try {
            return DailyLogMapper.toResponse(dailyLogPersistenceService.upsertInNewTransaction(date, request));
        } catch (DataIntegrityViolationException exception) {
            if (!PersistenceConstraintViolation.isConstraint(exception, "uq_daily_logs_date")) {
                throw exception;
            }
            return DailyLogMapper.toResponse(dailyLogPersistenceService.upsertInNewTransaction(date, request));
        }
    }
}
