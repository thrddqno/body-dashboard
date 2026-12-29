package com.antonio.bodydashboard.dto;

import java.util.List;
import java.util.UUID;

/**
 * @param name saved as the workout type of a session
 * @param archived deleted by the user, kept because past days may still point to it
 */
public record RoutineResponse(
        UUID id,
        String name,
        String title,
        String subtitle,
        List<String> warmup,
        List<PlanExercise> exercises,
        List<String> guardrails,
        List<String> optional,
        boolean archived) {}
