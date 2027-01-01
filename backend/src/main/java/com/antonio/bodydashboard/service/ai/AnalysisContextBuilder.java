package com.antonio.bodydashboard.service.ai;

import com.antonio.bodydashboard.dto.DashboardResponse;
import com.antonio.bodydashboard.dto.DataGap;
import com.antonio.bodydashboard.entity.DailyLog;
import com.antonio.bodydashboard.entity.Workout;
import com.antonio.bodydashboard.repository.ActivityRepository;
import com.antonio.bodydashboard.repository.DailyLogRepository;
import com.antonio.bodydashboard.repository.WorkoutRepository;
import com.antonio.bodydashboard.service.MissedReasonService;
import com.antonio.bodydashboard.service.TrainingPlanService;
import com.antonio.bodydashboard.service.analytics.BodyAnalyticsService;
import com.antonio.bodydashboard.service.analytics.BodyAnalyticsSummary;
import com.antonio.bodydashboard.service.analytics.ReadinessDecision;
import com.antonio.bodydashboard.service.analytics.ReadinessDecisionService;
import com.antonio.bodydashboard.service.analytics.RecoveryAnalyticsService;
import com.antonio.bodydashboard.service.analytics.RecoveryAnalyticsSummary;
import com.antonio.bodydashboard.service.analytics.Units;
import com.antonio.bodydashboard.service.analytics.WeekRange;
import com.antonio.bodydashboard.service.analytics.WorkoutAnalyticsService;
import com.antonio.bodydashboard.service.analytics.WorkoutAnalyticsSummary;
import com.antonio.bodydashboard.service.analytics.WorkoutWeek;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AnalysisContextBuilder {

    private static final int RECENT_DAILY_LOG_LIMIT = 7;
    private static final int RECENT_WORKOUT_LIMIT = 5;
    private static final int UPCOMING_DAYS = 7;
    private static final int RECENT_ACTIVITY_DAYS = 14;
    /** Four weeks, so the same weekday comes back often enough to show a pattern. */
    private static final int MISSED_REASON_DAYS = 28;

    private final Clock clock;
    private final BodyAnalyticsService bodyAnalyticsService;
    private final RecoveryAnalyticsService recoveryAnalyticsService;
    private final WorkoutAnalyticsService workoutAnalyticsService;
    private final ReadinessDecisionService readinessDecisionService;
    private final DailyLogRepository dailyLogRepository;
    private final WorkoutRepository workoutRepository;
    private final TrainingPlanService trainingPlanService;
    private final MissedReasonService missedReasonService;
    private final ActivityRepository activityRepository;

    public AnalysisContextBuilder(
            Clock clock,
            BodyAnalyticsService bodyAnalyticsService,
            RecoveryAnalyticsService recoveryAnalyticsService,
            WorkoutAnalyticsService workoutAnalyticsService,
            ReadinessDecisionService readinessDecisionService,
            DailyLogRepository dailyLogRepository,
            WorkoutRepository workoutRepository,
            TrainingPlanService trainingPlanService,
            MissedReasonService missedReasonService,
            ActivityRepository activityRepository) {
        this.clock = clock;
        this.bodyAnalyticsService = bodyAnalyticsService;
        this.recoveryAnalyticsService = recoveryAnalyticsService;
        this.workoutAnalyticsService = workoutAnalyticsService;
        this.readinessDecisionService = readinessDecisionService;
        this.dailyLogRepository = dailyLogRepository;
        this.workoutRepository = workoutRepository;
        this.trainingPlanService = trainingPlanService;
        this.missedReasonService = missedReasonService;
        this.activityRepository = activityRepository;
    }

    @Transactional(readOnly = true)
    public AnalysisContext buildCurrentDashboardContext() {
        LocalDate today = LocalDate.now(clock);
        WeekRange week = WeekRange.containing(today);
        LocalDate weekStart = week.start();
        LocalDate weekEnd = week.end();

        BodyAnalyticsSummary body = bodyAnalyticsService.summarize();
        RecoveryAnalyticsSummary recovery = recoveryAnalyticsService.summarizePeriod(weekStart, today);
        WorkoutAnalyticsSummary training = workoutAnalyticsService.summarizeWeek(weekStart, weekEnd);

        List<AnalysisContext.RecentDailyLog> recentDailyLogs =
                dailyLogRepository.findByOrderByDateDesc(PageRequest.of(0, RECENT_DAILY_LOG_LIMIT)).stream()
                        .map(this::toRecentDailyLog)
                        .toList();
        List<AnalysisContext.RecentWorkout> recentWorkouts =
                workoutRepository.findByOrderByDateDescCreatedAtDesc(PageRequest.of(0, RECENT_WORKOUT_LIMIT)).stream()
                        .map(this::toRecentWorkout)
                        .toList();

        return new AnalysisContext(
                Instant.now(clock),
                new AnalysisContext.Today(today, today.getDayOfWeek()),
                new AnalysisContext.Period(weekStart, weekEnd),
                toBodyFacts(body),
                toRecoveryFacts(recovery),
                toTrainingFacts(training),
                toReadinessFacts(weekStart, weekEnd, training),
                recentDailyLogs,
                recentWorkouts,
                reportedMissedReasons(today),
                recentActivities(today),
                upcomingWorkouts(today),
                dataGaps(body, recovery, training, recentDailyLogs, recentWorkouts));
    }

    /** The schedule from today on, so the advice can name real days. */
    private List<AnalysisContext.UpcomingWorkout> upcomingWorkouts(LocalDate today) {
        return trainingPlanService.schedule(today, today.plusDays(UPCOMING_DAYS - 1)).types().entrySet().stream()
                .filter(day -> !WorkoutWeek.isRest(day.getValue()))
                .sorted(Map.Entry.comparingByKey())
                .map(day -> new AnalysisContext.UpcomingWorkout(
                        day.getKey(), day.getKey().getDayOfWeek(), day.getValue()))
                .toList();
    }

    private List<AnalysisContext.MissedWorkout> reportedMissedReasons(LocalDate today) {
        LocalDate from = today.minusDays(MISSED_REASON_DAYS - 1);
        List<DashboardResponse.Day> days = missedReasonService.explainedDays(from, today);
        Map<LocalDate, DailyLog> logs = dailyLogRepository.findByDateBetweenOrderByDateAsc(from, today).stream()
                .collect(Collectors.toMap(DailyLog::getDate, Function.identity()));
        return days.stream()
                .map(day -> {
                    DailyLog log = logs.getOrDefault(day.date(), new DailyLog());
                    return new AnalysisContext.MissedWorkout(
                            day.date(),
                            day.date().getDayOfWeek(),
                            day.workoutType(),
                            day.missedReason(),
                            days.stream()
                                    .filter(other -> other.missedReason() == day.missedReason())
                                    .count(),
                            log.getSleepMinutes() == null ? null : Units.minutesToHours(log.getSleepMinutes()),
                            log.getSleepStart(),
                            log.getWakeTime());
                })
                .toList();
    }

    private List<AnalysisContext.RecentActivity> recentActivities(LocalDate today) {
        return activityRepository
                .findByDateBetweenAndDeletedFalseOrderByDateAscNameAscIdAsc(
                        today.minusDays(RECENT_ACTIVITY_DAYS - 1), today)
                .stream()
                .map(activity -> new AnalysisContext.RecentActivity(
                        activity.getDate(),
                        activity.getDate().getDayOfWeek(),
                        activity.getName(),
                        activity.getMinutes(),
                        activity.getNote()))
                .toList();
    }

    private AnalysisContext.ReadinessFacts toReadinessFacts(
            LocalDate weekStart, LocalDate weekEnd, WorkoutAnalyticsSummary training) {
        ReadinessDecision decision = readinessDecisionService.decideForWeek(
                bodyAnalyticsService.summarizePeriod(weekStart, weekEnd),
                recoveryAnalyticsService.summarizeLastSevenDays(weekEnd),
                training);
        return new AnalysisContext.ReadinessFacts(
                decision.verdict().name(), decision.sufficientData(), decision.factors());
    }

    private AnalysisContext.BodyFacts toBodyFacts(BodyAnalyticsSummary body) {
        return new AnalysisContext.BodyFacts(
                body.latestWeightKg().orElse(null),
                body.latestWeightDate().orElse(null),
                body.sevenDayWeightChangeKg().orElse(null),
                body.thirtyDayWeightChangeKg().orElse(null));
    }

    private AnalysisContext.RecoveryFacts toRecoveryFacts(RecoveryAnalyticsSummary recovery) {
        return new AnalysisContext.RecoveryFacts(
                recovery.periodStart(),
                recovery.periodEnd(),
                recovery.averageSleepMinutes().map(Units::minutesToHours).orElse(null),
                recovery.averageSteps().orElse(null),
                recovery.daysWithReportedEnergy());
    }

    private AnalysisContext.TrainingFacts toTrainingFacts(WorkoutAnalyticsSummary training) {
        return new AnalysisContext.TrainingFacts(
                training.weekStart(),
                training.weekEnd(),
                training.completedWorkoutsThisWeek(),
                training.missedWorkoutsThisWeek(),
                training.madeUpWorkoutsThisWeek(),
                training.extraWorkoutsThisWeek(),
                training.adherencePercentage().orElse(null),
                training.workoutVolumes().stream()
                        .map(volume -> new AnalysisContext.WorkoutVolumeFact(
                                volume.workoutId(), volume.date(), volume.workoutType(), volume.totalVolume()))
                        .toList(),
                training.personalRecords().stream()
                        .map(this::toPersonalRecordFact)
                        .toList());
    }

    private AnalysisContext.PersonalRecordFact toPersonalRecordFact(
            WorkoutAnalyticsSummary.ExercisePersonalRecords records) {
        BigDecimal highestWorkoutExerciseVolume = records.highestTotalVolume()
                .map(WorkoutAnalyticsSummary.ExerciseVolumeRecord::totalVolume)
                .orElse(null);
        return records.highestWeight()
                .map(record -> new AnalysisContext.PersonalRecordFact(
                        records.exerciseName(),
                        record.weightKg(),
                        record.reps(),
                        record.volume(),
                        highestWorkoutExerciseVolume))
                .orElseGet(() -> new AnalysisContext.PersonalRecordFact(
                        records.exerciseName(), null, null, null, highestWorkoutExerciseVolume));
    }

    private AnalysisContext.RecentDailyLog toRecentDailyLog(DailyLog log) {
        return new AnalysisContext.RecentDailyLog(
                log.getDate(),
                log.getSleepMinutes() == null ? null : Units.minutesToHours(log.getSleepMinutes()),
                log.getSteps(),
                log.getEnergy(),
                log.getPainNotes(),
                log.getRecoveryNotes());
    }

    private AnalysisContext.RecentWorkout toRecentWorkout(Workout workout) {
        return new AnalysisContext.RecentWorkout(
                workout.getId(), workout.getDate(), workout.getWorkoutType(), workout.getStatus(), workout.getNotes());
    }

    private List<DataGap> dataGaps(
            BodyAnalyticsSummary body,
            RecoveryAnalyticsSummary recovery,
            WorkoutAnalyticsSummary training,
            List<AnalysisContext.RecentDailyLog> recentDailyLogs,
            List<AnalysisContext.RecentWorkout> recentWorkouts) {
        List<DataGap> gaps = new ArrayList<>();
        if (body.latestWeightKg().isEmpty()) {
            gaps.add(DataGap.of(DataGap.Code.NO_BODY_WEIGHT));
        }
        if (body.sevenDayWeightChangeKg().isEmpty()) {
            gaps.add(DataGap.of(DataGap.Code.SEVEN_DAY_WEIGHT_CHANGE_UNAVAILABLE));
        }
        if (recovery.averageSleepMinutes().isEmpty()) {
            gaps.add(DataGap.of(DataGap.Code.AVERAGE_SLEEP_UNAVAILABLE));
        }
        if (recovery.averageSteps().isEmpty()) {
            gaps.add(DataGap.of(DataGap.Code.AVERAGE_STEPS_UNAVAILABLE));
        }
        if (training.adherencePercentage().isEmpty()) {
            gaps.add(DataGap.of(DataGap.Code.ADHERENCE_UNAVAILABLE));
        }
        if (recentDailyLogs.isEmpty()) {
            gaps.add(DataGap.of(DataGap.Code.NO_RECENT_DAILY_LOGS));
        }
        if (recentWorkouts.isEmpty()) {
            gaps.add(DataGap.of(DataGap.Code.NO_RECENT_WORKOUTS));
        }
        return gaps;
    }
}
