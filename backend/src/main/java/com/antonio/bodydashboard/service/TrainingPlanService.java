package com.antonio.bodydashboard.service;

import com.antonio.bodydashboard.dto.RoutineResponse;
import com.antonio.bodydashboard.dto.ScheduleChangeResponse;
import com.antonio.bodydashboard.dto.TrainingPlanResponse;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Which routine a date holds, from the weekly schedule. */
@Service
public class TrainingPlanService {
    private static final Set<String> RETIRED_WORKOUT_TYPES = Set.of("push", "pull", "legs", "upper", "lower");

    private final RoutineService routineService;

    public TrainingPlanService(RoutineService routineService) {
        this.routineService = routineService;
    }

    /** Workout type each date holds. Dates before any schedule are missing. */
    @Transactional(readOnly = true)
    public Map<LocalDate, String> scheduledWorkoutTypes(LocalDate start, LocalDate end) {
        List<RoutineResponse> routines = routineService.getAll();
        List<ScheduleChangeResponse> changes = routineService.getScheduleChanges();
        Map<LocalDate, String> types = new HashMap<>();
        for (LocalDate date = start; !date.isAfter(end); date = date.plusDays(1)) {
            LocalDate day = date;
            scheduledOn(date, changes, routines).ifPresent(plan -> types.put(day, plan.workoutType()));
        }
        return types;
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
        Optional<TrainingPlanResponse> scheduled = scheduledOn(date, routineService.getScheduleChanges(), routines);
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
                "workout",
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
                "REST",
                "rest",
                "Rest",
                "Recovery day",
                List.of(),
                List.of(),
                List.of("This is an intentional rest day."),
                List.of());
    }
}
