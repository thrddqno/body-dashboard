package com.antonio.bodydashboard.service.analytics;

import static com.antonio.bodydashboard.service.Lists.nullSafe;

import com.antonio.bodydashboard.dto.TrainingDaysResponse;
import com.antonio.bodydashboard.entity.ExerciseSet;
import com.antonio.bodydashboard.entity.Workout;
import com.antonio.bodydashboard.entity.WorkoutExercise;
import com.antonio.bodydashboard.entity.WorkoutStatus;
import com.antonio.bodydashboard.repository.WorkoutRepository;
import com.antonio.bodydashboard.repository.WorkoutRepository.LoggedSet;
import com.antonio.bodydashboard.service.TrainingPlanService;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.TreeMap;
import java.util.function.BinaryOperator;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class WorkoutAnalyticsService {

    private final Clock clock;
    private final WorkoutRepository workoutRepository;
    private final TrainingPlanService trainingPlanService;

    public WorkoutAnalyticsService(
            Clock clock, WorkoutRepository workoutRepository, TrainingPlanService trainingPlanService) {
        this.clock = clock;
        this.workoutRepository = workoutRepository;
        this.trainingPlanService = trainingPlanService;
    }

    @Transactional(readOnly = true)
    public WorkoutAnalyticsSummary summarizeWeek(LocalDate weekStart, LocalDate weekEnd) {
        List<Workout> workouts = workoutRepository.findAllByOrderByDateDescCreatedAtDesc();
        List<Workout> workoutsThisWeek = workouts.stream()
                .filter(workout -> isInPeriod(workout, weekStart, weekEnd))
                .toList()
                .reversed();
        return summarize(
                weekStart,
                weekEnd,
                trainingPlanService.scheduledWorkoutTypes(weekStart, weekEnd),
                workoutsThisWeek,
                workouts);
    }

    public WorkoutAnalyticsSummary summarize(
            LocalDate weekStart,
            LocalDate weekEnd,
            Map<LocalDate, String> schedule,
            List<Workout> workoutsThisWeek,
            List<Workout> allWorkouts) {
        WorkoutWeek.Counts counts =
                WorkoutWeek.count(weekStart, weekEnd, LocalDate.now(clock), schedule, nullSafe(workoutsThisWeek));
        List<Workout> weeklyWorkouts = nullSafe(workoutsThisWeek).stream()
                .filter(workout -> isInPeriod(workout, weekStart, weekEnd))
                .filter(this::isTrainingWorkout)
                .toList();
        List<Workout> trainingHistory =
                nullSafe(allWorkouts).stream().filter(this::isTrainingWorkout).toList();

        return new WorkoutAnalyticsSummary(
                weekStart,
                weekEnd,
                counts.done(),
                counts.missed(),
                counts.madeUp(),
                counts.extra(),
                counts.percentDone(),
                weeklyWorkoutVolumes(weeklyWorkouts),
                personalRecords(trainingHistory));
    }

    public BigDecimal exerciseSetVolume(ExerciseSet set) {
        return set.getWeightKg().multiply(BigDecimal.valueOf(set.getReps())).setScale(2, RoundingMode.HALF_UP);
    }

    public BigDecimal workoutVolume(Workout workout) {
        return nullSafe(workout.getExercises()).stream()
                .flatMap(exercise -> nullSafe(exercise.getSets()).stream())
                .map(this::exerciseSetVolume)
                .reduce(BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP), BigDecimal::add);
    }

    /**
     * How many exercises got a new heaviest set (then most reps) in each workout, by workout ID. Doing an exercise for
     * the first time is not a record, and workouts without one are left out.
     */
    @Transactional(readOnly = true)
    public Map<Long, Integer> newRecordCounts() {
        Comparator<LoggedSet> heaviest =
                Comparator.comparing(LoggedSet::weightKg).thenComparing(LoggedSet::reps);
        Map<Long, List<LoggedSet>> byWorkout = workoutRepository.findSetsByStatus(WorkoutStatus.COMPLETED).stream()
                .filter(set -> !WorkoutWeek.isRest(set.workoutType()))
                .collect(Collectors.groupingBy(LoggedSet::workoutId, LinkedHashMap::new, Collectors.toList()));
        Map<String, LoggedSet> best = new HashMap<>();
        Map<Long, Integer> counts = new HashMap<>();
        byWorkout.forEach((id, sets) -> sets.stream()
                .collect(Collectors.toMap(LoggedSet::exerciseName, set -> set, BinaryOperator.maxBy(heaviest)))
                .forEach((name, set) -> {
                    LoggedSet before = best.get(name);
                    if (before == null || heaviest.compare(set, before) > 0) {
                        best.put(name, set);
                        if (before != null) {
                            counts.merge(id, 1, Integer::sum);
                        }
                    }
                }));
        return counts;
    }

    /** Every logged set counts, warm-ups included, as in {@link #workoutVolume}. */
    @Transactional(readOnly = true)
    public TrainingDaysResponse trainingDays(LocalDate from, LocalDate to) {
        Map<LocalDate, List<Workout>> byDate = workoutRepository.findAllByOrderByDateDescCreatedAtDesc().stream()
                .filter(workout -> isTrainingWorkout(workout) && workout.getStatus() == WorkoutStatus.COMPLETED)
                .collect(Collectors.groupingBy(Workout::getDate, TreeMap::new, Collectors.toList()));
        return new TrainingDaysResponse(
                byDate.keySet().stream().findFirst().orElse(null),
                byDate.entrySet().stream()
                        .filter(day ->
                                !day.getKey().isBefore(from) && !day.getKey().isAfter(to))
                        .map(day -> new TrainingDaysResponse.Day(
                                day.getKey(),
                                day.getValue().stream()
                                        .flatMap(workout -> nullSafe(workout.getExercises()).stream())
                                        .mapToInt(exercise ->
                                                nullSafe(exercise.getSets()).size())
                                        .sum(),
                                day.getValue().stream()
                                        .map(this::workoutVolume)
                                        .reduce(BigDecimal.ZERO, BigDecimal::add)))
                        .toList());
    }

    private List<WorkoutAnalyticsSummary.WorkoutVolume> weeklyWorkoutVolumes(List<Workout> weeklyWorkouts) {
        return weeklyWorkouts.stream()
                .filter(workout -> workout.getStatus() == WorkoutStatus.COMPLETED)
                .sorted(Comparator.comparing(Workout::getDate))
                .map(workout -> new WorkoutAnalyticsSummary.WorkoutVolume(
                        workout.getId(), workout.getDate(), workout.getWorkoutType(), workoutVolume(workout)))
                .toList();
    }

    private List<WorkoutAnalyticsSummary.ExercisePersonalRecords> personalRecords(List<Workout> allWorkouts) {
        Map<String, List<SetWithContext>> setsByExercise = nullSafe(allWorkouts).stream()
                .filter(workout -> workout.getStatus() == WorkoutStatus.COMPLETED)
                .flatMap(workout -> nullSafe(workout.getExercises()).stream()
                        .flatMap(exercise -> nullSafe(exercise.getSets()).stream()
                                .map(set -> new SetWithContext(workout, exercise, set))))
                .collect(Collectors.groupingBy(context -> context.exercise().getExerciseName()));

        return setsByExercise.entrySet().stream()
                .sorted(Map.Entry.comparingByKey())
                .map(entry -> new WorkoutAnalyticsSummary.ExercisePersonalRecords(
                        entry.getKey(),
                        highestWeight(entry.getValue()),
                        highestRepsByWeight(entry.getValue()),
                        highestTotalVolume(entry.getKey(), allWorkouts)))
                .toList();
    }

    private Optional<WorkoutAnalyticsSummary.SetRecord> highestWeight(List<SetWithContext> sets) {
        return sets.stream()
                .max(Comparator.comparing(
                                (SetWithContext context) -> context.set().getWeightKg())
                        .thenComparing(context -> context.set().getReps()))
                .map(this::toSetRecord);
    }

    private List<WorkoutAnalyticsSummary.SetRecord> highestRepsByWeight(List<SetWithContext> sets) {
        return sets.stream()
                .collect(Collectors.groupingBy(context -> context.set().getWeightKg()))
                .entrySet()
                .stream()
                .sorted(Map.Entry.comparingByKey())
                .map(entry -> entry.getValue().stream()
                        .max(Comparator.comparing(
                                (SetWithContext context) -> context.set().getReps()))
                        .map(this::toSetRecord)
                        .orElse(null))
                .filter(Objects::nonNull)
                .toList();
    }

    private Optional<WorkoutAnalyticsSummary.ExerciseVolumeRecord> highestTotalVolume(
            String exerciseName, List<Workout> allWorkouts) {
        return nullSafe(allWorkouts).stream()
                .filter(workout -> workout.getStatus() == WorkoutStatus.COMPLETED)
                .flatMap(workout -> nullSafe(workout.getExercises()).stream()
                        .filter(exercise -> exerciseName.equals(exercise.getExerciseName()))
                        .map(exercise -> toExerciseVolumeRecord(workout, exercise)))
                .max(Comparator.comparing(WorkoutAnalyticsSummary.ExerciseVolumeRecord::totalVolume));
    }

    private WorkoutAnalyticsSummary.SetRecord toSetRecord(SetWithContext context) {
        return new WorkoutAnalyticsSummary.SetRecord(
                context.workout().getId(),
                context.workout().getDate(),
                context.exercise().getExerciseName(),
                context.set().getWeightKg(),
                context.set().getReps(),
                exerciseSetVolume(context.set()));
    }

    private WorkoutAnalyticsSummary.ExerciseVolumeRecord toExerciseVolumeRecord(
            Workout workout, WorkoutExercise exercise) {
        BigDecimal totalVolume = nullSafe(exercise.getSets()).stream()
                .map(this::exerciseSetVolume)
                .reduce(BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP), BigDecimal::add);
        return new WorkoutAnalyticsSummary.ExerciseVolumeRecord(
                workout.getId(), workout.getDate(), exercise.getExerciseName(), totalVolume);
    }

    private boolean isInPeriod(Workout workout, LocalDate start, LocalDate end) {
        return !workout.getDate().isBefore(start) && !workout.getDate().isAfter(end);
    }

    private boolean isTrainingWorkout(Workout workout) {
        return !WorkoutWeek.isRest(workout.getWorkoutType());
    }

    private record SetWithContext(Workout workout, WorkoutExercise exercise, ExerciseSet set) {}
}
