package com.antonio.bodydashboard.service;

import com.antonio.bodydashboard.dto.DashboardResponse;
import com.antonio.bodydashboard.dto.DashboardResponse.DayStatus;
import com.antonio.bodydashboard.dto.MissedReasonResponse;
import com.antonio.bodydashboard.entity.MissedReason;
import com.antonio.bodydashboard.entity.MissedWorkoutReason;
import com.antonio.bodydashboard.entity.WorkoutStatus;
import com.antonio.bodydashboard.exception.InvalidRequestException;
import com.antonio.bodydashboard.repository.MissedReasonRepository;
import com.antonio.bodydashboard.repository.WorkoutRepository;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** What the user says got in the way of a missed workout. Optional, and about the day, not about a workout record. */
@Service
public class MissedReasonService {

    private final MissedReasonRepository repository;
    private final WorkoutRepository workoutRepository;
    private final DashboardService dashboardService;
    private final Clock clock;

    public MissedReasonService(
            MissedReasonRepository repository,
            WorkoutRepository workoutRepository,
            DashboardService dashboardService,
            Clock clock) {
        this.repository = repository;
        this.workoutRepository = workoutRepository;
        this.dashboardService = dashboardService;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<MissedReasonResponse> getAll() {
        return repository.findByReasonNotNullOrderByDateAsc().stream()
                .map(MissedReasonService::toResponse)
                .toList();
    }

    /** The days that still count as missed and have a reason. */
    @Transactional(readOnly = true)
    public List<DashboardResponse.Day> explainedDays(LocalDate from, LocalDate to) {
        return dashboardService.getDays(from, to).stream()
                .filter(day -> day.missedReason() != null)
                .toList();
    }

    @Transactional
    public MissedReasonResponse save(LocalDate date, MissedReason reason) {
        if (reason != null && dashboardService.getDays(date, date).getFirst().status() != DayStatus.MISSED) {
            throw new InvalidRequestException("This day is not a missed workout");
        }
        return toResponse(store(find(date), reason, clock.instant()));
    }

    /** The day's row, locked, or a new one without an edit time. */
    MissedWorkoutReason find(LocalDate date) {
        return repository.findLockedByDate(date).orElseGet(() -> new MissedWorkoutReason(date));
    }

    /** A day that is done keeps no reason, also when an offline choice arrives later. */
    MissedWorkoutReason store(MissedWorkoutReason row, MissedReason reason, Instant editedAt) {
        row.change(isDone(row.getDate()) ? null : reason, editedAt, clock.instant());
        return repository.saveAndFlush(row);
    }

    /** Called once a workout or rest day is saved as done on this day. */
    void clear(LocalDate date) {
        repository
                .findLockedByDate(date)
                .filter(row -> row.getReason() != null)
                .ifPresent(row -> row.change(null, clock.instant(), clock.instant()));
    }

    private boolean isDone(LocalDate date) {
        return workoutRepository.findByDateBetweenOrderByDateAscCreatedAtAsc(date, date).stream()
                .anyMatch(workout -> workout.getStatus() == WorkoutStatus.COMPLETED);
    }

    private static MissedReasonResponse toResponse(MissedWorkoutReason row) {
        return new MissedReasonResponse(row.getDate(), row.getReason());
    }
}
