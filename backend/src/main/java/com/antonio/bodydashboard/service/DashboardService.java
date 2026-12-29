package com.antonio.bodydashboard.service;

import com.antonio.bodydashboard.dto.BodyMetricResponse;
import com.antonio.bodydashboard.dto.DashboardResponse;
import com.antonio.bodydashboard.dto.WorkoutSummaryResponse;
import com.antonio.bodydashboard.entity.BodyMetric;
import com.antonio.bodydashboard.entity.DailyLog;
import com.antonio.bodydashboard.entity.Workout;
import com.antonio.bodydashboard.entity.WorkoutStatus;
import com.antonio.bodydashboard.mapper.BodyMetricMapper;
import com.antonio.bodydashboard.mapper.DailyLogMapper;
import com.antonio.bodydashboard.repository.BodyMetricRepository;
import com.antonio.bodydashboard.repository.DailyLogRepository;
import com.antonio.bodydashboard.repository.WorkoutRepository;
import com.antonio.bodydashboard.service.analytics.FitnessGoals;
import com.antonio.bodydashboard.service.analytics.WeekRange;
import com.antonio.bodydashboard.service.analytics.WorkoutAnalyticsService;
import com.antonio.bodydashboard.service.analytics.WorkoutAnalyticsSummary;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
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
    private final WorkoutAnalyticsService workoutAnalyticsService;
    private final TrainingPlanService trainingPlanService;

    public DashboardService(
            Clock clock,
            FitnessGoals fitnessGoals,
            BodyMetricRepository bodyMetricRepository,
            DailyLogRepository dailyLogRepository,
            WorkoutRepository workoutRepository,
            WorkoutAnalyticsService workoutAnalyticsService,
            TrainingPlanService trainingPlanService) {
        this.clock = clock;
        this.fitnessGoals = fitnessGoals;
        this.bodyMetricRepository = bodyMetricRepository;
        this.dailyLogRepository = dailyLogRepository;
        this.workoutRepository = workoutRepository;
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
        Map<DayOfWeek, String> schedule = trainingPlanService.scheduledWorkoutTypes();

        List<DashboardResponse.Day> days = new ArrayList<>();
        for (LocalDate date = start; !date.isAfter(end); date = date.plusDays(1)) {
            List<Workout> records = workoutsByDate.getOrDefault(date, List.of());
            String scheduledType = schedule.get(date.getDayOfWeek());
            Optional<Workout> plannedTraining = firstTraining(records, WorkoutStatus.PLANNED);
            Workout session = firstTraining(records, WorkoutStatus.COMPLETED)
                    .or(() -> firstTraining(records, WorkoutStatus.MISSED))
                    .or(() -> plannedTraining)
                    .or(() -> records.stream().filter(DashboardService::isRest).findFirst())
                    .orElse(null);
            String displayType = records.stream()
                    .filter(record -> !isRest(record))
                    .findFirst()
                    .map(Workout::getWorkoutType)
                    .or(() -> Optional.ofNullable(scheduledType))
                    .or(() -> records.stream().findFirst().map(Workout::getWorkoutType))
                    .orElse(null);
            DailyLog log = logsByDate.get(date);
            days.add(new DashboardResponse.Day(
                    date,
                    scheduledStatus(date, today, scheduledType, records),
                    plannedTraining.map(Workout::getWorkoutType).orElse(scheduledType),
                    displayType,
                    session == null ? null : toWorkoutSummaryResponse(session),
                    log == null ? null : log.getSleepMinutes(),
                    log == null ? null : log.getSteps(),
                    log == null ? null : log.getEstimatedCalories(),
                    weightByDate.get(date)));
        }
        return days;
    }

    /**
     * Status of one scheduled day: recorded training wins (completed, then missed, then planned),
     * then a rest plan or rest record, then the schedule relative to today.
     */
    static DashboardResponse.DayStatus scheduledStatus(
            LocalDate date, LocalDate today, String scheduledType, List<Workout> records) {
        if (firstTraining(records, WorkoutStatus.COMPLETED).isPresent()) {
            return DashboardResponse.DayStatus.DONE;
        }
        if (firstTraining(records, WorkoutStatus.MISSED).isPresent()) {
            return DashboardResponse.DayStatus.MISSED;
        }
        boolean hasPlannedTraining =
                firstTraining(records, WorkoutStatus.PLANNED).isPresent();
        if (!hasPlannedTraining) {
            if (isRest(scheduledType) || records.stream().anyMatch(DashboardService::isRest)) {
                return DashboardResponse.DayStatus.REST;
            }
            if (scheduledType == null) {
                return DashboardResponse.DayStatus.NO_PLAN;
            }
        }
        if (date.isBefore(today)) {
            return DashboardResponse.DayStatus.MISSED;
        }
        return date.equals(today) ? DashboardResponse.DayStatus.TODAY : DashboardResponse.DayStatus.PLANNED;
    }

    private static Optional<Workout> firstTraining(List<Workout> records, WorkoutStatus status) {
        return records.stream()
                .filter(record -> !isRest(record) && record.getStatus() == status)
                .findFirst();
    }

    private static boolean isRest(Workout workout) {
        return isRest(workout.getWorkoutType());
    }

    private static boolean isRest(String workoutType) {
        return workoutType != null && "REST".equalsIgnoreCase(workoutType.trim());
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
