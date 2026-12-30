package com.antonio.bodydashboard.service;

import com.antonio.bodydashboard.dto.BodyMetricChanges;
import com.antonio.bodydashboard.dto.BodyMetricRequest;
import com.antonio.bodydashboard.dto.BodyMetricResponse;
import com.antonio.bodydashboard.entity.BodyMetric;
import com.antonio.bodydashboard.exception.BodyMetricNotFoundException;
import com.antonio.bodydashboard.exception.DuplicateBodyMetricDateException;
import com.antonio.bodydashboard.exception.InvalidRequestException;
import com.antonio.bodydashboard.exception.PersistenceConstraintViolation;
import com.antonio.bodydashboard.exception.RecordChangedException;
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
    private final DeletedRecords deletedRecords;

    public BodyMetricService(BodyMetricRepository bodyMetricRepository, DeletedRecords deletedRecords) {
        this.bodyMetricRepository = bodyMetricRepository;
        this.deletedRecords = deletedRecords;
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

    /** Saves only the fields that differ from what the form started from. This edit is the newest one, so it wins. */
    @Transactional
    public BodyMetricResponse correct(Long id, BodyMetricChanges changes) {
        BodyMetric metric =
                bodyMetricRepository.findLockedById(id).orElseThrow(() -> new BodyMetricNotFoundException(id));
        BodyMetricRequest server = toRequest(metric);
        BodyMetricRequest values = canonical(changes.values());
        // The phone knows a measurement by its date, so moving one would look like a second record there.
        if (!values.date().equals(server.date())) {
            throw new InvalidRequestException("The date of a saved measurement cannot be changed");
        }
        BodyMetricRequest merged = merge(new FieldMerge(true), canonical(changes.base()), server, values);
        if (!merged.equals(server)) {
            replaceDetails(metric, merged);
        }
        return BodyMetricMapper.toResponse(metric);
    }

    /** Deleting again does no harm. @param seen the version on screen when it was deleted */
    @Transactional
    public void delete(Long id, BodyMetricRequest seen) {
        BodyMetric metric = bodyMetricRepository.findLockedById(id).orElse(null);
        if (metric == null) {
            if (deletedRecords.contains(DeletedRecords.Kind.BODY_METRIC, id)) {
                return;
            }
            throw new BodyMetricNotFoundException(id);
        }
        if (!canonical(seen).equals(toRequest(metric))) {
            throw new RecordChangedException("measurement");
        }
        remove(metric, Instant.now());
    }

    void remove(BodyMetric metric, Instant at) {
        deletedRecords.remember(
                DeletedRecords.Kind.BODY_METRIC, metric.getId(), null, metric.getDate(), toRequest(metric), at);
        bodyMetricRepository.delete(metric);
    }

    static BodyMetricRequest merge(
            FieldMerge merge, BodyMetricRequest base, BodyMetricRequest server, BodyMetricRequest edited) {
        return new BodyMetricRequest(
                edited.date(),
                merge.pick("weightKg", base.weightKg(), server.weightKg(), edited.weightKg()),
                merge.pick("waistCm", base.waistCm(), server.waistCm(), edited.waistCm()),
                merge.pick(
                        "bodyFatPercentage",
                        base.bodyFatPercentage(),
                        server.bodyFatPercentage(),
                        edited.bodyFatPercentage()));
    }

    static BodyMetricRequest toRequest(BodyMetric metric) {
        return canonical(new BodyMetricRequest(
                metric.getDate(), metric.getWeightKg(), metric.getWaistCm(), metric.getBodyFatPercentage()));
    }

    static BodyMetricRequest canonical(BodyMetricRequest request) {
        return new BodyMetricRequest(
                request.date(),
                FieldMerge.canonical(request.weightKg()),
                FieldMerge.canonical(request.waistCm()),
                FieldMerge.canonical(request.bodyFatPercentage()));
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
