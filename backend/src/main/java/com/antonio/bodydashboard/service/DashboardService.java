package com.antonio.bodydashboard.service;

import com.antonio.bodydashboard.dto.ActivityResponse;
import com.antonio.bodydashboard.dto.BodyMetricResponse;
import com.antonio.bodydashboard.dto.DashboardResponse;
import com.antonio.bodydashboard.dto.WorkoutMoveResponse;
import com.antonio.bodydashboard.dto.WorkoutSummaryResponse;
import com.antonio.bodydashboard.entity.BodyMetric;
import com.antonio.bodydashboard.entity.DailyLog;
import com.antonio.bodydashboard.entity.MissedReason;
import com.antonio.bodydashboard.entity.MissedWorkoutReason;
import com.antonio.bodydashboard.entity.Workout;
import com.antonio.bodydashboard.entity.WorkoutStatus;
import com.antonio.bodydashboard.exception.InvalidRequestException;
import com.antonio.bodydashboard.mapper.BodyMetricMapper;
import com.antonio.bodydashboard.mapper.DailyLogMapper;
import com.antonio.bodydashboard.repository.ActivityRepository;
import com.antonio.bodydashboard.repository.BodyMetricRepository;
import com.antonio.bodydashboard.repository.DailyLogRepository;
import com.antonio.bodydashboard.repository.MissedReasonRepository;
import com.antonio.bodydashboard.repository.WorkoutRepository;
import com.antonio.bodydashboard.service.analytics.FitnessGoals;
import com.antonio.bodydashboard.service.analytics.WeekRange;
import com.antonio.bodydashboard.service.analytics.WorkoutAnalyticsService;
import com.antonio.bodydashboard.service.analytics.WorkoutAnalyticsSummary;
import com.antonio.bodydashboard.service.analytics.WorkoutSchedule;
import com.antonio.bodydashboard.service.analytics.WorkoutWeek;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class DashboardService {

    private static final int RECENT_BODY_METRIC_LIMIT = 30;

    private final Clock clock;
    private final FitnessGoals fitnessGoals;
    private final BodyMetricRepository bodyMetricRepository;
    private final DailyLogRepository dailyLogRepository;
    private final WorkoutRepository workoutRepository;
    private final MissedReasonRepository missedReasonRepository;
    private final ActivityRepository activityRepository;
    private final WorkoutAnalyticsService workoutAnalyticsService;
    private final TrainingPlanService trainingPlanService;

    public DashboardService(
            Clock clock,
            FitnessGoals fitnessGoals,
            BodyMetricRepository bodyMetricRepository,
            DailyLogRepository dailyLogRepository,
            WorkoutRepository workoutRepository,
            MissedReasonRepository missedReasonRepository,
            ActivityRepository activityRepository,
            WorkoutAnalyticsService workoutAnalyticsService,
            TrainingPlanService trainingPlanService) {
        this.clock = clock;
        this.fitnessGoals = fitnessGoals;
        this.bodyMetricRepository = bodyMetricRepository;
        this.dailyLogRepository = dailyLogRepository;
        this.workoutRepository = workoutRepository;
        this.missedReasonRepository = missedReasonRepository;
        this.activityRepository = activityRepository;
        this.workoutAnalyticsService = workoutAnalyticsService;
        this.trainingPlanService = trainingPlanService;
    }

    @Transactional(readOnly = true)
    public DashboardResponse getDashboard() {
        LocalDate today = LocalDate.now(clock);
        List<BodyMetricResponse> recentMetrics =
                bodyMetricRepository.findByOrderByDateDesc(PageRequest.of(0, RECENT_BODY_METRIC_LIMIT)).stream()
                        .map(BodyMetricMapper::toResponse)
                        .toList();
        WeekRange week = WeekRange.containing(today);
        LocalDate weekStart = week.start();
        LocalDate weekEnd = week.end();
        WorkoutAnalyticsSummary trainingAnalytics = workoutAnalyticsService.summarizeWeek(weekStart, weekEnd);

        DashboardResponse.Today todayResponse = new DashboardResponse.Today(
                today,
                dailyLogRepository
                        .findByDate(today)
                        .map(DailyLogMapper::toResponse)
                        .orElse(null));
        BigDecimal currentWeightKg =
                recentMetrics.isEmpty() ? null : recentMetrics.getFirst().weightKg();
        DashboardResponse.Body bodyResponse = new DashboardResponse.Body(
                currentWeightKg,
                fitnessGoals.activeTargetKg(),
                weightRemainingKg(currentWeightKg),
                getGoal(),
                recentMetrics);
        DashboardResponse.Training trainingResponse = new DashboardResponse.Training(
                workoutRepository
                        .findFirstByOrderByDateDescIdDesc()
                        .map(this::toWorkoutSummaryResponse)
                        .orElse(null),
                trainingAnalytics.completedWorkoutsThisWeek(),
                trainingAnalytics.missedWorkoutsThisWeek());

        return new DashboardResponse(todayResponse, bodyResponse, trainingResponse, getDays(weekStart, weekEnd));
    }

    /** {@link #getDays} for a range somebody asked for: valid, and at most a year. */
    @Transactional(readOnly = true)
    public List<DashboardResponse.Day> getDaysInRange(LocalDate from, LocalDate to) {
        DateRanges.requireValid("Day", from, to);
        if (from.plusYears(1).isBefore(to)) {
            throw new InvalidRequestException("Day date range must not be longer than a year");
        }
        return getDays(from, to);
    }

    /** Status and recorded facts for each day from {@code start} to {@code end}, inclusive. */
    @Transactional(readOnly = true)
    public List<DashboardResponse.Day> getDays(LocalDate start, LocalDate end) {
        LocalDate today = LocalDate.now(clock);
        Map<LocalDate, List<Workout>> workoutsByDate =
                workoutRepository.findByDateBetweenOrderByDateAscCreatedAtAsc(start, end).stream()
                        .collect(Collectors.groupingBy(Workout::getDate));
        Map<LocalDate, DailyLog> logsByDate = dailyLogRepository.findByDateBetweenOrderByDateAsc(start, end).stream()
                .collect(Collectors.toMap(DailyLog::getDate, Function.identity()));
        Map<LocalDate, BigDecimal> weightByDate =
                bodyMetricRepository.findByDateBetweenOrderByDateAsc(start, end).stream()
                        .filter(metric -> metric.getWeightKg() != null)
                        .collect(Collectors.toMap(BodyMetric::getDate, BodyMetric::getWeightKg));
        Map<LocalDate, MissedReason> reasons =
                missedReasonRepository.findByDateBetweenAndReasonNotNull(start, end).stream()
                        .collect(Collectors.toMap(MissedWorkoutReason::getDate, MissedWorkoutReason::getReason));
        Map<LocalDate, List<ActivityResponse>> activities =
                activityRepository.findByDateBetweenAndDeletedFalseOrderByDateAscNameAscIdAsc(start, end).stream()
                        .map(ActivityResponse::of)
                        .collect(Collectors.groupingBy(ActivityResponse::date));
        WorkoutSchedule schedule = trainingPlanService.schedule(start, end);
        WeekRange thisWeek = WeekRange.containing(today);
        Set<LocalDate> movable = Set.of();
        LocalDate freeDay = null;
        if (!start.isAfter(thisWeek.end()) && !end.isBefore(thisWeek.start())) {
            // The whole week decides this, also when only a part of it was asked for.
            WorkoutSchedule weekSchedule = trainingPlanService.schedule(thisWeek.start(), thisWeek.end());
            List<Workout> weekWorkouts =
                    workoutRepository.findByDateBetweenOrderByDateAscCreatedAtAsc(thisWeek.start(), thisWeek.end());
            movable = WorkoutWeek.movable(today, weekSchedule, weekWorkouts);
            freeDay = WorkoutWeek.freeDay(today, weekSchedule, weekWorkouts).orElse(null);
        }

        List<DashboardResponse.Day> days = new ArrayList<>();
        for (LocalDate date = start; !date.isAfter(end); date = date.plusDays(1)) {
            List<Workout> records = workoutsByDate.getOrDefault(date, List.of());
            String scheduledType = schedule.types().get(date);
            WorkoutMoveResponse move = schedule.moves().get(date);
            Workout session = WorkoutWeek.firstTraining(records, WorkoutStatus.COMPLETED)
                    .or(() -> WorkoutWeek.firstTraining(records, WorkoutStatus.MISSED))
                    .or(() -> WorkoutWeek.firstTraining(records, WorkoutStatus.PLANNED))
                    .or(() -> records.stream()
                            .filter(record -> WorkoutWeek.isRest(record.getWorkoutType()))
                            .findFirst())
                    .orElse(null);
            DailyLog log = logsByDate.get(date);
            DashboardResponse.DayStatus status = WorkoutWeek.status(date, today, schedule, records);
            days.add(new DashboardResponse.Day(
                    date,
                    status,
                    WorkoutWeek.plannedType(scheduledType, records),
                    move != null ? move.workoutType() : WorkoutWeek.workoutType(scheduledType, records),
                    session == null ? null : toWorkoutSummaryResponse(session),
                    log == null ? null : log.getSleepMinutes(),
                    log == null ? null : log.getSteps(),
                    log == null ? null : log.getEstimatedCalories(),
                    weightByDate.get(date),
                    move == null ? null : move.toDate(),
                    schedule.movedFrom(date),
                    movable.contains(date) ? freeDay : null,
                    status == DashboardResponse.DayStatus.MISSED ? reasons.get(date) : null,
                    activities.getOrDefault(date, List.of())));
        }
        return days;
    }

    private BigDecimal weightRemainingKg(BigDecimal currentWeightKg) {
        if (currentWeightKg == null) {
            return null;
        }
        return currentWeightKg.subtract(fitnessGoals.activeTargetKg()).max(BigDecimal.ZERO);
    }

    public DashboardResponse.Goal getGoal() {
        FitnessGoals goals = fitnessGoals;
        return new DashboardResponse.Goal(
                goals.baselineDate(),
                goals.baselineWeightKg(),
                goals.activeTargetKg(),
                goals.stage2MinKg(),
                goals.stage2MaxKg(),
                goals.calorieTargetKcal(),
                goals.estimatedMaintenanceMinKcal(),
                goals.estimatedMaintenanceMaxKcal(),
                goals.minWeightLossKgPerWeek(),
                goals.maxWeightLossKgPerWeek());
    }

    private WorkoutSummaryResponse toWorkoutSummaryResponse(Workout workout) {
        return new WorkoutSummaryResponse(
                workout.getId(),
                workout.getDate(),
                workout.getWorkoutType(),
                workout.getStatus(),
                workout.getNotes(),
                workout.getCreatedAt(),
                workout.getUpdatedAt());
    }
}
