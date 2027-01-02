package com.antonio.bodydashboard.service;

import com.antonio.bodydashboard.dto.RoutineResponse;
import com.antonio.bodydashboard.dto.ScheduleChangeResponse;
import com.antonio.bodydashboard.dto.TrainingPlanResponse;
import com.antonio.bodydashboard.dto.WorkoutMoveResponse;
import com.antonio.bodydashboard.entity.WorkoutMove;
import com.antonio.bodydashboard.entity.WorkoutStatus;
import com.antonio.bodydashboard.repository.WorkoutMoveRepository;
import com.antonio.bodydashboard.repository.WorkoutRepository;
import com.antonio.bodydashboard.service.analytics.WorkoutSchedule;
import com.antonio.bodydashboard.service.analytics.WorkoutWeek;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Which routine a date holds, from the weekly schedule and the moves that apply. */
@Service
public class TrainingPlanService {
    private static final String REST_TYPE = "REST";
    private static final Set<String> RETIRED_WORKOUT_TYPES = Set.of("push", "pull", "legs", "upper", "lower");

    private final RoutineService routineService;
    private final WorkoutMoveRepository moveRepository;
    private final WorkoutRepository workoutRepository;

    public TrainingPlanService(
            RoutineService routineService, WorkoutMoveRepository moveRepository, WorkoutRepository workoutRepository) {
        this.routineService = routineService;
        this.moveRepository = moveRepository;
        this.workoutRepository = workoutRepository;
    }

    @Transactional(readOnly = true)
    public WorkoutSchedule schedule(LocalDate start, LocalDate end) {
        List<RoutineResponse> routines = routineService.getAll();
        List<ScheduleChangeResponse> changes = routineService.getScheduleChanges();
        Map<LocalDate, String> types = new HashMap<>();
        for (LocalDate date = start; !date.isAfter(end); date = date.plusDays(1)) {
            LocalDate day = date;
            scheduledOn(date, changes, routines).ifPresent(plan -> types.put(day, plan.workoutType()));
        }
        Map<LocalDate, WorkoutMoveResponse> moves = new HashMap<>();
        // A move stays within its week, so none that starts earlier reaches the range.
        for (WorkoutMove move : moveRepository.findByFromDateBetweenAndToDateNotNull(start.minusDays(6), end)) {
            if (!applies(move, changes, routines)) {
                continue;
            }
            moves.put(move.getFromDate(), toResponse(move));
            types.computeIfPresent(move.getFromDate(), (date, type) -> REST_TYPE);
            types.computeIfPresent(move.getToDate(), (date, type) -> move.getWorkoutType());
        }
        return new WorkoutSchedule(types, moves);
    }

    /** What the weekly schedule alone says, or empty before any schedule. */
    Optional<String> weeklyType(LocalDate date) {
        return scheduledOn(date, routineService.getScheduleChanges(), routineService.getAll())
                .map(TrainingPlanResponse::workoutType);
    }

    boolean applies(WorkoutMove move) {
        return applies(move, routineService.getScheduleChanges(), routineService.getAll());
    }

    /** The schedule wins over a move, and so does doing the workout on its own day after all. */
    private boolean applies(WorkoutMove move, List<ScheduleChangeResponse> changes, List<RoutineResponse> routines) {
        return scheduledOn(move.getFromDate(), changes, routines)
                        .filter(plan -> !WorkoutWeek.isRest(plan.workoutType()))
                        .isPresent()
                && scheduledOn(move.getToDate(), changes, routines)
                        .filter(plan -> WorkoutWeek.isRest(plan.workoutType()))
                        .isPresent()
                && WorkoutWeek.firstTraining(
                                workoutRepository.findByDateBetweenOrderByDateAscCreatedAtAsc(
                                        move.getFromDate(), move.getFromDate()),
                                WorkoutStatus.COMPLETED)
                        .isEmpty();
    }

    static WorkoutMoveResponse toResponse(WorkoutMove move) {
        return new WorkoutMoveResponse(move.getFromDate(), move.getToDate(), move.getWorkoutType());
    }

    @Transactional(readOnly = true)
    public Optional<TrainingPlanResponse> getForDate(LocalDate date) {
        return getForDate(date, null);
    }

    /** The routine called {@code workoutType}, or the scheduled one when it is blank. */
    @Transactional(readOnly = true)
    public Optional<TrainingPlanResponse> getForDate(LocalDate date, String workoutType) {
        if (date == null) {
            throw new IllegalArgumentException("Training plan date is required");
        }
        List<RoutineResponse> routines = routineService.getAll();
        Optional<TrainingPlanResponse> scheduled = afterMoves(date, routines);
        if (workoutType == null || workoutType.isBlank()) {
            return scheduled;
        }
        String wanted = RoutineService.nameKey(workoutType);
        if (scheduled
                .filter(plan -> RoutineService.nameKey(plan.workoutType()).equals(wanted))
                .isPresent()) {
            return scheduled;
        }
        if (wanted.equals(RoutineService.REST)) {
            return Optional.of(rest(date));
        }
        Optional<TrainingPlanResponse> matching = routines.stream()
                .filter(routine -> !routine.archived()
                        && RoutineService.nameKey(routine.name()).equals(wanted))
                .findFirst()
                .map(routine -> plan(date, routine));
        return matching.isPresent() || !RETIRED_WORKOUT_TYPES.contains(wanted) ? matching : scheduled;
    }

    private Optional<TrainingPlanResponse> afterMoves(LocalDate date, List<RoutineResponse> routines) {
        WorkoutSchedule day = schedule(date, date);
        if (day.moves().containsKey(date)) {
            return Optional.of(rest(date));
        }
        if (day.movedFrom(date) == null) {
            return scheduledOn(date, routineService.getScheduleChanges(), routines);
        }
        String moved = RoutineService.nameKey(day.types().get(date));
        return routines.stream()
                .filter(routine -> RoutineService.nameKey(routine.name()).equals(moved))
                .min(Comparator.comparing(RoutineResponse::archived))
                .map(routine -> plan(date, routine));
    }

    private static Optional<TrainingPlanResponse> scheduledOn(
            LocalDate date, List<ScheduleChangeResponse> changes, List<RoutineResponse> routines) {
        return RoutineService.current(changes, date.getDayOfWeek(), date).map(change -> routines.stream()
                .filter(routine -> routine.id().equals(change.routineId()))
                .findFirst()
                .map(routine -> plan(date, routine))
                .orElseGet(() -> rest(date)));
    }

    private static TrainingPlanResponse plan(LocalDate date, RoutineResponse routine) {
        return new TrainingPlanResponse(
                date,
                date.getDayOfWeek(),
                routine.name(),
                WorkoutWeek.isRest(routine.name()) ? "rest" : "workout",
                routine.title(),
                routine.subtitle(),
                routine.warmup(),
                routine.exercises(),
                routine.guardrails(),
                routine.optional());
    }

    private static TrainingPlanResponse rest(LocalDate date) {
        return new TrainingPlanResponse(
                date,
                date.getDayOfWeek(),
                REST_TYPE,
                "rest",
                "Rest",
                "Recovery day",
                List.of(),
                List.of(),
                List.of("This is an intentional rest day."),
                List.of());
    }
}
