package com.antonio.bodydashboard.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record WeeklyAnalyticsResponse(
        Period period, Body body, Recovery recovery, Training training, Decision decision) {

    public record Decision(String verdict, boolean sufficientData, List<String> factors) {}

    public record Period(LocalDate start, LocalDate end) {}

    public record Body(BigDecimal latestWeightKg, BigDecimal weightChangeKg) {}

    public record Recovery(
            BigDecimal averageSleepHours, Integer averageSteps, long sleepDaysLogged, long stepsDaysLogged) {}

    /** @param scheduledWorkouts how many the whole week holds, days still to come included */
    public record Training(
            long scheduledWorkouts,
            long completedWorkouts,
            long missedWorkouts,
            BigDecimal adherencePercentage,
            long extraWorkouts) {}
}
