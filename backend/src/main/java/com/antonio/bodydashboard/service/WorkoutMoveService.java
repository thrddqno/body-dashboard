package com.antonio.bodydashboard.service;

import com.antonio.bodydashboard.dto.WorkoutMoveResponse;
import com.antonio.bodydashboard.entity.Workout;
import com.antonio.bodydashboard.entity.WorkoutMove;
import com.antonio.bodydashboard.entity.WorkoutStatus;
import com.antonio.bodydashboard.exception.InvalidRequestException;
import com.antonio.bodydashboard.repository.WorkoutMoveRepository;
import com.antonio.bodydashboard.repository.WorkoutRepository;
import com.antonio.bodydashboard.service.analytics.WeekRange;
import com.antonio.bodydashboard.service.analytics.WorkoutWeek;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.TextStyle;
import java.util.List;
import java.util.Locale;
import java.util.Objects;
import java.util.Optional;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Moves a gym day to a rest day of its week. It never looks at today: a move made offline can arrive days later, and
 * which day to offer is decided where the move is made.
 */
@Service
public class WorkoutMoveService {

    private final WorkoutMoveRepository moveRepository;
    private final WorkoutRepository workoutRepository;
    private final TrainingPlanService trainingPlanService;
    private final Clock clock;

    public WorkoutMoveService(
            WorkoutMoveRepository moveRepository,
            WorkoutRepository workoutRepository,
            TrainingPlanService trainingPlanService,
            Clock clock) {
        this.moveRepository = moveRepository;
        this.workoutRepository = workoutRepository;
        this.trainingPlanService = trainingPlanService;
        this.clock = clock;
    }

    /** Every move that was not undone, also those that stopped applying: the phone decides that by the same rule. */
    @Transactional(readOnly = true)
    public List<WorkoutMoveResponse> getAll() {
        return moveRepository.findByToDateNotNullOrderByFromDateAsc().stream()
                .map(TrainingPlanService::toResponse)
                .toList();
    }

    @Transactional
    public WorkoutMoveResponse move(LocalDate from, LocalDate to) {
        return TrainingPlanService.toResponse(place(from, to, null, clock.instant()));
    }

    @Transactional
    public void undo(LocalDate from) {
        moveRepository
                .findLockedByFromDate(from)
                .filter(move -> move.getToDate() != null)
                .ifPresent(move -> undo(move, clock.instant()));
    }

    /**
     * A change made on the phone.
     *
     * @param base where the phone knew the workout to be moved to, or null
     * @param to where to move it, or null to undo the move
     */
    @Transactional
    public void replay(LocalDate from, LocalDate base, LocalDate to, Instant madeAt) {
        if (Objects.equals(base, to)) {
            return;
        }
        if (to != null) {
            place(from, to, base, madeAt);
            return;
        }
        Optional<WorkoutMove> move =
                moveRepository.findLockedByFromDate(from).filter(existing -> existing.getToDate() != null);
        if (move.isPresent()) {
            requireStill(move.get(), base);
            undo(move.get(), madeAt);
        }
    }

    private WorkoutMove place(LocalDate from, LocalDate to, LocalDate base, Instant madeAt) {
        WorkoutMove move = moveRepository.findLockedByFromDate(from).orElseGet(() -> new WorkoutMove(from));
        if (to.equals(move.getToDate())) {
            return move;
        }
        if (move.getToDate() != null && trainingPlanService.applies(move)) {
            requireStill(move, base);
            undo(move, madeAt);
        } else if (move.getToDate() == null && move.getEditedAt() != null && madeAt.isBefore(move.getEditedAt())) {
            throw new InvalidRequestException("This move was undone on another device since");
        }
        if (!to.isAfter(from) || !WeekRange.containing(from).equals(WeekRange.containing(to))) {
            throw new InvalidRequestException("A gym day can only move to a later day in the same week");
        }
        String scheduled = trainingPlanService.weeklyType(from).orElse(null);
        if (scheduled == null || WorkoutWeek.isRest(scheduled)) {
            throw new InvalidRequestException(name(from) + " is not a gym day in your week");
        }
        if (isDone(from)) {
            throw new InvalidRequestException("The workout of " + name(from) + " is already done");
        }
        if (!trainingPlanService.weeklyType(to).filter(WorkoutWeek::isRest).isPresent()) {
            throw new InvalidRequestException(name(to) + " is not a rest day in your week");
        }
        moveRepository.findByToDate(to).ifPresent(other -> {
            if (trainingPlanService.applies(other)) {
                throw taken(to);
            }
            // It no longer applies, so it must not keep the day from another workout.
            other.undo(madeAt);
            moveRepository.saveAndFlush(other);
        });
        move.moveTo(to, WorkoutWeek.workoutType(scheduled, on(from)), madeAt);
        try {
            return moveRepository.saveAndFlush(move);
        } catch (DataIntegrityViolationException exception) {
            // Another device took the day between the check above and here.
            throw taken(to);
        }
    }

    private static void requireStill(WorkoutMove move, LocalDate base) {
        if (!move.getToDate().equals(base)) {
            throw new InvalidRequestException(
                    name(move.getFromDate()) + " was already moved to " + name(move.getToDate()));
        }
    }

    private void undo(WorkoutMove move, Instant at) {
        if (trainingPlanService.applies(move) && isDone(move.getToDate())) {
            throw new InvalidRequestException(
                    "The moved workout was already done on " + name(move.getToDate()) + ", so the move stays");
        }
        move.undo(at);
        moveRepository.saveAndFlush(move);
    }

    private boolean isDone(LocalDate date) {
        return WorkoutWeek.firstTraining(on(date), WorkoutStatus.COMPLETED).isPresent();
    }

    private List<Workout> on(LocalDate date) {
        return workoutRepository.findByDateBetweenOrderByDateAscCreatedAtAsc(date, date);
    }

    private static InvalidRequestException taken(LocalDate to) {
        return new InvalidRequestException(name(to) + " already holds another moved workout");
    }

    private static String name(LocalDate date) {
        return date.getDayOfWeek().getDisplayName(TextStyle.FULL, Locale.ENGLISH);
    }
}
