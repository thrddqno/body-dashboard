package com.antonio.bodydashboard.service;

import com.antonio.bodydashboard.dto.BodyMetricRequest;
import com.antonio.bodydashboard.dto.BodyMetricResponse;
import com.antonio.bodydashboard.entity.BodyMetric;
import com.antonio.bodydashboard.exception.BodyMetricNotFoundException;
import com.antonio.bodydashboard.exception.DuplicateBodyMetricDateException;
import com.antonio.bodydashboard.exception.PersistenceConstraintViolation;
import com.antonio.bodydashboard.mapper.BodyMetricMapper;
import com.antonio.bodydashboard.repository.BodyMetricRepository;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class BodyMetricService {

    private final BodyMetricRepository bodyMetricRepository;

    public BodyMetricService(BodyMetricRepository bodyMetricRepository) {
        this.bodyMetricRepository = bodyMetricRepository;
    }

    @Transactional
    public BodyMetricResponse create(BodyMetricRequest request) {
        if (bodyMetricRepository.existsByDate(request.date())) {
            throw new DuplicateBodyMetricDateException(request.date());
        }

        BodyMetric bodyMetric = new BodyMetric();
        replaceDetails(bodyMetric, request);

        try {
            return BodyMetricMapper.toResponse(bodyMetricRepository.saveAndFlush(bodyMetric));
        } catch (DataIntegrityViolationException exception) {
            if (PersistenceConstraintViolation.isConstraint(exception, "uq_body_metrics_date")) {
                throw new DuplicateBodyMetricDateException(request.date());
            }
            throw exception;
        }
    }

    static void replaceDetails(BodyMetric bodyMetric, BodyMetricRequest request) {
        bodyMetric.setDate(request.date());
        bodyMetric.setWeightKg(request.weightKg());
        bodyMetric.setWaistCm(request.waistCm());
        bodyMetric.setBodyFatPercentage(request.bodyFatPercentage());
        bodyMetric.setEditedAt(Instant.now());
    }

    @Transactional(readOnly = true)
    public List<BodyMetricResponse> getAll() {
        return bodyMetricRepository.findAllByOrderByDateDesc().stream()
                .map(BodyMetricMapper::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<BodyMetricResponse> getBetween(LocalDate start, LocalDate end) {
        DateRanges.requireValid("Body metric", start, end);
        return bodyMetricRepository.findByDateBetweenOrderByDateAsc(start, end).stream()
                .map(BodyMetricMapper::toResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public BodyMetricResponse getById(Long id) {
        return bodyMetricRepository
                .findById(id)
                .map(BodyMetricMapper::toResponse)
                .orElseThrow(() -> new BodyMetricNotFoundException(id));
    }
}
