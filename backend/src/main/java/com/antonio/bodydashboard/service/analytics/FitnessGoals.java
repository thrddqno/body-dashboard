package com.antonio.bodydashboard.service.analytics;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import java.math.BigDecimal;
import java.time.LocalDate;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/**
 * Personal fitness goals, read from private configuration. There are no defaults: the backend refuses to start
 * without them, so it can never show made-up goals.
 *
 * <p>The weight goal is staged. Stage 1 is the active milestone. The stage 2 range is not automatically active and
 * only becomes relevant after reassessing progress around stage 1.
 *
 * <p>Nutrition values have different meanings: the calorie target is the configured intake level; the maintenance
 * figures are only an estimated range and must not be treated as measured or used to automatically adjust the calorie
 * target.
 */
@Validated
@ConfigurationProperties(prefix = "body-dashboard.goals")
public record FitnessGoals(
        @NotNull LocalDate baselineDate,
        @NotNull @Positive BigDecimal baselineWeightKg,
        @NotNull @Positive BigDecimal stage1TargetKg,
        @NotNull @Positive BigDecimal stage2MinKg,
        @NotNull @Positive BigDecimal stage2MaxKg,
        @NotNull @Positive Integer calorieTargetKcal,
        @NotNull @Positive Integer estimatedMaintenanceMinKcal,
        @NotNull @Positive Integer estimatedMaintenanceMaxKcal,
        @NotNull @Positive BigDecimal minWeightLossKgPerWeek,
        @NotNull @Positive BigDecimal maxWeightLossKgPerWeek) {

    public BigDecimal activeTargetKg() {
        return stage1TargetKg;
    }
}
