package com.antonio.bodydashboard.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.List;

public record TrainingPlanResponse(
        LocalDate date,
        DayOfWeek dayOfWeek,
        String workoutType,
        String type,
        String title,
        @Schema(nullable = true) String subtitle,
        List<String> warmup,
        List<PlanExercise> exercises,
        List<String> guardrails,
        List<String> optional) {

    public TrainingPlanResponse {
        warmup = copy(warmup);
        exercises = exercises == null ? List.of() : List.copyOf(exercises);
        guardrails = copy(guardrails);
        optional = copy(optional);
    }

    private static <T> List<T> copy(List<T> values) {
        return values == null ? List.of() : List.copyOf(values);
    }
}
