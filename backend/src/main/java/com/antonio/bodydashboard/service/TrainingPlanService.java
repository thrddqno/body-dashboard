package com.antonio.bodydashboard.service;

import com.antonio.bodydashboard.dto.TrainingPlanResponse;
import com.antonio.bodydashboard.entity.TrainingPlan;
import com.antonio.bodydashboard.repository.TrainingPlanRepository;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;

@Service
public class TrainingPlanService {
    private static final Set<String> RETIRED_WORKOUT_TYPES = Set.of("PUSH", "PULL", "LEGS", "UPPER", "LOWER");

    private final TrainingPlanRepository repository;
    private final ObjectMapper objectMapper;

    public TrainingPlanService(TrainingPlanRepository repository, ObjectMapper objectMapper) {
        this.repository = repository;
        this.objectMapper = objectMapper;
    }

    /** Weekday schedule as a map of day to workout type, read in one query. */
    @Transactional(readOnly = true)
    public Map<DayOfWeek, String> scheduledWorkoutTypes() {
        Map<DayOfWeek, String> schedule = new EnumMap<>(DayOfWeek.class);
        for (TrainingPlan plan : repository.findAll()) {
            if (plan.getDayOfWeek() != null) {
                schedule.put(plan.getDayOfWeek(), plan.getWorkoutType());
            }
        }
        return schedule;
    }

    /** Every stored plan, undated: {@code dayOfWeek} is the weekday it is scheduled on, or null for unscheduled ones. */
    @Transactional(readOnly = true)
    public List<TrainingPlanResponse> getAll() {
        return repository.findAll().stream()
                .map(plan -> toResponse(null, plan.getDayOfWeek(), plan))
                .toList();
    }

    @Transactional(readOnly = true)
    public Optional<TrainingPlanResponse> getForDate(LocalDate date) {
        return getForDate(date, null);
    }

    @Transactional(readOnly = true)
    public Optional<TrainingPlanResponse> getForDate(LocalDate date, String workoutType) {
        if (date == null) {
            throw new IllegalArgumentException("Training plan date is required");
        }

        Optional<TrainingPlan> scheduledPlan = repository.findByDayOfWeek(date.getDayOfWeek());
        if (workoutType == null || workoutType.isBlank()) {
            return scheduledPlan.map(plan -> toResponse(date, date.getDayOfWeek(), plan));
        }

        String normalizedWorkoutType = workoutType.trim().toUpperCase(Locale.ROOT);
        if (scheduledPlan
                .filter(plan -> plan.getWorkoutType().equals(normalizedWorkoutType))
                .isPresent()) {
            return scheduledPlan.map(plan -> toResponse(date, date.getDayOfWeek(), plan));
        }

        Optional<TrainingPlanResponse> matchingPlan = repository.findByWorkoutType(normalizedWorkoutType).stream()
                .min(Comparator.comparing(TrainingPlan::getDayOfWeek, Comparator.nullsLast(Comparator.naturalOrder())))
                .map(plan -> toResponse(date, date.getDayOfWeek(), plan));

        if (matchingPlan.isPresent() || !RETIRED_WORKOUT_TYPES.contains(normalizedWorkoutType)) {
            return matchingPlan;
        }

        return scheduledPlan.map(plan -> toResponse(date, date.getDayOfWeek(), plan));
    }

    private TrainingPlanResponse toResponse(LocalDate date, DayOfWeek dayOfWeek, TrainingPlan plan) {
        try {
            PlanContent content = objectMapper.readValue(plan.getContentJson(), PlanContent.class);
            return new TrainingPlanResponse(
                    date,
                    dayOfWeek,
                    plan.getWorkoutType(),
                    content.type(),
                    content.title(),
                    content.subtitle(),
                    content.warmup(),
                    content.exercises(),
                    content.guardrails(),
                    content.optional());
        } catch (JacksonException exception) {
            throw new IllegalStateException("Stored training plan is invalid", exception);
        }
    }

    private record PlanContent(
            String type,
            String title,
            String subtitle,
            List<String> warmup,
            List<TrainingPlanResponse.Exercise> exercises,
            List<String> guardrails,
            List<String> optional) {}
}
