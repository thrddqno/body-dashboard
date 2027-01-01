package com.antonio.bodydashboard.service;

import com.antonio.bodydashboard.dto.WeeklyAnalyticsResponse;
import com.antonio.bodydashboard.service.analytics.BodyAnalyticsService;
import com.antonio.bodydashboard.service.analytics.BodyPeriodAnalyticsSummary;
import com.antonio.bodydashboard.service.analytics.ReadinessDecision;
import com.antonio.bodydashboard.service.analytics.ReadinessDecisionService;
import com.antonio.bodydashboard.service.analytics.RecoveryAnalyticsService;
import com.antonio.bodydashboard.service.analytics.RecoveryAnalyticsSummary;
import com.antonio.bodydashboard.service.analytics.Units;
import com.antonio.bodydashboard.service.analytics.WeekRange;
import com.antonio.bodydashboard.service.analytics.WorkoutAnalyticsService;
import com.antonio.bodydashboard.service.analytics.WorkoutAnalyticsSummary;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.LocalDate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class WeeklyAnalyticsService {

    private final BodyAnalyticsService bodyAnalyticsService;
    private final RecoveryAnalyticsService recoveryAnalyticsService;
    private final WorkoutAnalyticsService workoutAnalyticsService;
    private final ReadinessDecisionService readinessDecisionService;
    private final Clock clock;

    public WeeklyAnalyticsService(
            BodyAnalyticsService bodyAnalyticsService,
            RecoveryAnalyticsService recoveryAnalyticsService,
            WorkoutAnalyticsService workoutAnalyticsService,
            ReadinessDecisionService readinessDecisionService,
            Clock clock) {
        this.bodyAnalyticsService = bodyAnalyticsService;
        this.recoveryAnalyticsService = recoveryAnalyticsService;
        this.workoutAnalyticsService = workoutAnalyticsService;
        this.readinessDecisionService = readinessDecisionService;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public WeeklyAnalyticsResponse getCurrentWeekSummary() {
        return getWeekSummary(LocalDate.now(clock));
    }

    @Transactional(readOnly = true)
    public WeeklyAnalyticsResponse getWeekSummary(LocalDate date) {
        WeekRange week = WeekRange.containing(date);
        return getSummary(week.start(), week.end());
    }

    WeeklyAnalyticsResponse getSummary(LocalDate start, LocalDate end) {
        BodyPeriodAnalyticsSummary body = bodyAnalyticsService.summarizePeriod(start, end);
        RecoveryAnalyticsSummary recovery = recoveryAnalyticsService.summarizeLastSevenDays(end);
        WorkoutAnalyticsSummary training = workoutAnalyticsService.summarizeWeek(start, end);

        return new WeeklyAnalyticsResponse(
                new WeeklyAnalyticsResponse.Period(start, end),
                buildBody(body),
                buildRecovery(recovery),
                buildTraining(training),
                buildDecision(body, recovery, training));
    }

    private WeeklyAnalyticsResponse.Decision buildDecision(
            BodyPeriodAnalyticsSummary body, RecoveryAnalyticsSummary recovery, WorkoutAnalyticsSummary training) {
        ReadinessDecision decision = readinessDecisionService.decideForWeek(body, recovery, training);
        return new WeeklyAnalyticsResponse.Decision(
                decision.verdict().name(), decision.sufficientData(), decision.factors());
    }

    private WeeklyAnalyticsResponse.Body buildBody(BodyPeriodAnalyticsSummary body) {
        return new WeeklyAnalyticsResponse.Body(
                body.latestWeightKg().orElse(null), body.weightChangeKg().orElse(null));
    }

    private WeeklyAnalyticsResponse.Recovery buildRecovery(RecoveryAnalyticsSummary recovery) {
        BigDecimal averageSleepHours =
                recovery.averageSleepMinutes().map(Units::minutesToHours).orElse(null);
        return new WeeklyAnalyticsResponse.Recovery(
                averageSleepHours,
                recovery.averageSteps().orElse(null),
                recovery.sleepDaysLogged(),
                recovery.stepsDaysLogged());
    }

    private WeeklyAnalyticsResponse.Training buildTraining(WorkoutAnalyticsSummary training) {
        BigDecimal adherencePercentage = training.adherencePercentage()
                .map(value -> value.setScale(1, RoundingMode.HALF_UP))
                .orElse(null);
        return new WeeklyAnalyticsResponse.Training(
                training.scheduledWorkoutsThisWeek(),
                training.completedWorkoutsThisWeek(),
                training.missedWorkoutsThisWeek(),
                adherencePercentage,
                training.extraWorkoutsThisWeek());
    }
}
