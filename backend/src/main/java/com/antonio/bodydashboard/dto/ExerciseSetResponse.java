package com.antonio.bodydashboard.dto;

import io.swagger.v3.oas.annotations.media.Schema;
import java.math.BigDecimal;

public record ExerciseSetResponse(
        Long id,
        Integer setNumber,
        BigDecimal weightKg,
        Integer reps,
        @Schema(nullable = true) Integer rir,
        boolean warmup) {}
