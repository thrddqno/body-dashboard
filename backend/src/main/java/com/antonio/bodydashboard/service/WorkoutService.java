package com.antonio.bodydashboard.service;

import static com.antonio.bodydashboard.service.Lists.nullSafe;

import com.antonio.bodydashboard.dto.ExerciseSetRequest;
import com.antonio.bodydashboard.dto.ExerciseSetResponse;
import com.antonio.bodydashboard.dto.LastExerciseResponse;
import com.antonio.bodydashboard.dto.WorkoutChanges;
import com.antonio.bodydashboard.dto.WorkoutExerciseRequest;
import com.antonio.bodydashboard.dto.WorkoutExerciseResponse;
import com.antonio.bodydashboard.dto.WorkoutPageResponse;
import com.antonio.bodydashboard.dto.WorkoutRequest;
import com.antonio.bodydashboard.dto.WorkoutResponse;
import com.antonio.bodydashboard.entity.ExerciseSet;
import com.antonio.bodydashboard.entity.Workout;
import com.antonio.bodydashboard.entity.WorkoutExercise;
import com.antonio.bodydashboard.entity.WorkoutStatus;
import com.antonio.bodydashboard.exception.InvalidRequestException;
import com.antonio.bodydashboard.exception.RecordChangedException;
import com.antonio.bodydashboard.exception.WorkoutCompletedException;
import com.antonio.bodydashboard.exception.WorkoutNotFoundException;
import com.antonio.bodydashboard.repository.WorkoutRepository;
import com.antonio.bodydashboard.service.analytics.WorkoutAnalyticsService;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class WorkoutService {
    private static final Set<Integer> SUPPORTED_PAGE_SIZES = Set.of(7, 15, 30);

    private final WorkoutRepository workoutRepository;

    private final WorkoutAnalyticsService analytics;

    private final DeletedRecords deletedRecords;

    private final MissedReasonService missedReasons;

    public WorkoutService(
            WorkoutRepository workoutRepository,
            WorkoutAnalyticsService analytics,
            DeletedRecords deletedRecords,
            MissedReasonService missedReasons) {
        this.missedReasons = missedReasons;
        this.deletedRecords = deletedRecords;
        this.workoutRepository = workoutRepository;
        this.analytics = analytics;
    }

    @Transactional
    public WorkoutResponse create(WorkoutRequest request) {
        Workout workout = new Workout();
        workout.setStatus(request.status());
        replaceDetails(workout, request);

        return toResponse(store(workout));
    }

    @Transactional(readOnly = true)
    public List<WorkoutResponse> getAll() {
        return toResponses(workoutRepository.findAllByOrderByDateDescCreatedAtDesc());
    }

    @Transactional(readOnly = true)
    public WorkoutPageResponse getPage(int page, int pageSize) {
        if (page < 0) {
            throw new InvalidRequestException("Workout page must be greater than or equal to 0");
        }
        if (!SUPPORTED_PAGE_SIZES.contains(pageSize)) {
            throw new InvalidRequestException("Workout page size must be one of 7, 15, or 30");
        }

        Page<Workout> workoutPage =
                workoutRepository.findAllByOrderByDateDescCreatedAtDescIdDesc(PageRequest.of(page, pageSize));
        return new WorkoutPageResponse(
                toResponses(workoutPage.getContent()),
                workoutPage.getNumber(),
                workoutPage.getSize(),
                workoutPage.getTotalElements(),
                workoutPage.getTotalPages());
    }

    @Transactional(readOnly = true)
    public List<WorkoutResponse> getByDateRange(LocalDate from, LocalDate to) {
        DateRanges.requireValid("Workout", from, to);
        return toResponses(workoutRepository.findByDateBetweenOrderByDateAscCreatedAtAsc(from, to));
    }

    @Transactional(readOnly = true)
    public List<WorkoutResponse> getByDate(LocalDate date) {
        if (date == null) {
            throw new InvalidRequestException("Workout date is required");
        }
        return getByDateRange(date, date);
    }

    @Transactional(readOnly = true)
    public WorkoutResponse getById(Long id) {
        return workoutRepository.findById(id).map(this::toResponse).orElseThrow(() -> new WorkoutNotFoundException(id));
    }

    @Transactional
    public WorkoutResponse updateStatus(Long id, WorkoutStatus status) {
        Workout workout = workoutRepository.findById(id).orElseThrow(() -> new WorkoutNotFoundException(id));

        workout.setStatus(status);
        workout.setEditedAt(Instant.now());

        return toResponse(store(workout));
    }

    @Transactional
    public WorkoutResponse updateWorkout(Long id, WorkoutRequest request) {
        Workout workout = workoutRepository.findById(id).orElseThrow(() -> new WorkoutNotFoundException(id));

        if (workout.getStatus() == WorkoutStatus.COMPLETED) {
            throw new WorkoutCompletedException();
        }

        replaceDetails(workout, request);
        workoutRepository.flush();

        return toResponse(workout);
    }

    /**
     * Fixes a mistake in a finished workout, which {@link #updateWorkout} refuses. Saves only the fields that differ
     * from what the form started from, and never the status.
     */
    @Transactional
    public WorkoutResponse correct(Long id, WorkoutChanges changes) {
        Workout workout = workoutRepository.findLockedById(id).orElseThrow(() -> new WorkoutNotFoundException(id));
        WorkoutRequest server = toRequest(workout);
        WorkoutRequest merged =
                merge(new FieldMerge(true), canonical(changes.base()), server, canonical(changes.values()));
        if (!merged.equals(server)) {
            replaceDetails(workout, merged);
        }
        return toResponse(store(workout));
    }

    /** A day that is done was not missed, so nothing got in its way. */
    Workout store(Workout workout) {
        Workout saved = workoutRepository.saveAndFlush(workout);
        if (saved.getStatus() == WorkoutStatus.COMPLETED) {
            missedReasons.clear(saved.getDate());
        }
        return saved;
    }

    /** Deleting again does no harm. @param seen the version on screen when it was deleted */
    @Transactional
    public void delete(Long id, WorkoutRequest seen) {
        Workout workout = workoutRepository.findLockedById(id).orElse(null);
        if (workout == null) {
            if (deletedRecords.contains(DeletedRecords.Kind.WORKOUT, id)) {
                return;
            }
            throw new WorkoutNotFoundException(id);
        }
        if (!canonical(seen).equals(toRequest(workout))) {
            throw new RecordChangedException("workout");
        }
        remove(workout, Instant.now());
    }

    void remove(Workout workout, Instant at) {
        deletedRecords.remember(
                DeletedRecords.Kind.WORKOUT,
                workout.getId(),
                workout.getClientId(),
                workout.getDate(),
                toRequest(workout),
                at);
        workoutRepository.delete(workout);
    }

    static WorkoutRequest merge(FieldMerge merge, WorkoutRequest base, WorkoutRequest server, WorkoutRequest edited) {
        return new WorkoutRequest(
                merge.pick("date", base.date(), server.date(), edited.date()),
                merge.pick("workoutType", base.workoutType(), server.workoutType(), edited.workoutType()),
                merge.pick("status", base.status(), server.status(), edited.status()),
                merge.pick("notes", base.notes(), server.notes(), edited.notes()),
                merge.pick("exercises", base.exercises(), server.exercises(), edited.exercises()),
                merge.pick(
                        "durationMinutes", base.durationMinutes(), server.durationMinutes(), edited.durationMinutes()));
    }

    static WorkoutRequest canonical(WorkoutRequest request) {
        return new WorkoutRequest(
                request.date(),
                request.workoutType(),
                request.status(),
                FieldMerge.blankToNull(request.notes()),
                nullSafe(request.exercises()).stream()
                        .map(exercise -> new WorkoutExerciseRequest(
                                exercise.exerciseName(),
                                exercise.orderIndex(),
                                nullSafe(exercise.sets()).stream()
                                        .map(set -> new ExerciseSetRequest(
                                                set.setNumber(),
                                                FieldMerge.canonical(set.weightKg()),
                                                set.reps(),
                                                set.rir(),
                                                Boolean.TRUE.equals(set.warmup())))
                                        .sorted(Comparator.comparing(ExerciseSetRequest::setNumber))
                                        .toList()))
                        .sorted(Comparator.comparing(WorkoutExerciseRequest::orderIndex))
                        .toList(),
                request.durationMinutes());
    }

    static WorkoutRequest toRequest(Workout workout) {
        return canonical(new WorkoutRequest(
                workout.getDate(),
                workout.getWorkoutType(),
                workout.getStatus(),
                workout.getNotes(),
                workout.getExercises().stream().map(WorkoutService::toRequest).toList(),
                workout.getDurationMinutes()));
    }

    private static WorkoutExerciseRequest toRequest(WorkoutExercise exercise) {
        return new WorkoutExerciseRequest(
                exercise.getExerciseName(),
                exercise.getOrderIndex(),
                exercise.getSets().stream().map(WorkoutService::toRequest).toList());
    }

    private static ExerciseSetRequest toRequest(ExerciseSet set) {
        return new ExerciseSetRequest(
                set.getSetNumber(), set.getWeightKg(), set.getReps(), set.getRir(), set.isWarmup());
    }

    /** Replaces everything except the status, which has its own update path. */
    void replaceDetails(Workout workout, WorkoutRequest request) {
        workout.setEditedAt(Instant.now());
        workout.getExercises().clear();
        workout.setDate(request.date());
        workout.setWorkoutType(request.workoutType());
        workout.setNotes(request.notes());
        workout.setDurationMinutes(request.durationMinutes());

        for (WorkoutExerciseRequest exerciseRequest : nullSafe(request.exercises())) {
            WorkoutExercise exercise = toExercise(exerciseRequest);
            workout.addExercise(exercise);
        }
    }

    private WorkoutExercise toExercise(WorkoutExerciseRequest request) {
        WorkoutExercise exercise = new WorkoutExercise();
        exercise.setExerciseName(request.exerciseName());
        exercise.setOrderIndex(request.orderIndex());

        for (ExerciseSetRequest setRequest : nullSafe(request.sets())) {
            exercise.addSet(toSet(setRequest));
        }

        return exercise;
    }

    private ExerciseSet toSet(ExerciseSetRequest request) {
        ExerciseSet set = new ExerciseSet();
        set.setSetNumber(request.setNumber());
        set.setWeightKg(request.weightKg());
        set.setReps(request.reps());
        set.setRir(request.rir());
        set.setWarmup(Boolean.TRUE.equals(request.warmup()));
        return set;
    }

    private WorkoutResponse toResponse(Workout workout) {
        return toResponses(List.of(workout)).getFirst();
    }

    private List<WorkoutResponse> toResponses(List<Workout> workouts) {
        Map<Long, Integer> newRecords = analytics.newRecordCounts();
        return workouts.stream()
                .map(workout -> toResponse(workout, newRecords.getOrDefault(workout.getId(), 0)))
                .toList();
    }

    private WorkoutResponse toResponse(Workout workout, int newRecords) {
        return new WorkoutResponse(
                workout.getId(),
                workout.getDate(),
                workout.getWorkoutType(),
                workout.getStatus(),
                workout.getNotes(),
                workout.getExercises().stream()
                        .sorted(Comparator.comparing(WorkoutExercise::getOrderIndex))
                        .map(this::toExerciseResponse)
                        .toList(),
                workout.getCreatedAt(),
                workout.getUpdatedAt(),
                workout.getDurationMinutes(),
                workout.getExercises().stream()
                        .mapToInt(exercise -> exercise.getSets().size())
                        .sum(),
                analytics.workoutVolume(workout),
                newRecords);
    }

    /**
     * Most recent completed workout before {@code before} that logged sets for an exercise,
     * matched by trimmed, case-insensitive name. {@code excludeId} skips the workout being edited.
     */
    @Transactional(readOnly = true)
    public Optional<LastExerciseResponse> findLastExercise(String exerciseName, LocalDate before, Long excludeId) {
        String normalizedName = exerciseName.trim().toLowerCase(Locale.ROOT);
        if (normalizedName.isEmpty()) {
            throw new InvalidRequestException("Exercise name must not be blank");
        }
        return workoutRepository
                .findLatestCompletedExercise(
                        normalizedName, before, excludeId, WorkoutStatus.COMPLETED, PageRequest.of(0, 1))
                .stream()
                .findFirst()
                .map(exercise -> new LastExerciseResponse(
                        exercise.getWorkout().getId(),
                        exercise.getWorkout().getDate(),
                        toExerciseResponse(exercise).sets()));
    }

    private WorkoutExerciseResponse toExerciseResponse(WorkoutExercise exercise) {
        return new WorkoutExerciseResponse(
                exercise.getId(),
                exercise.getExerciseName(),
                exercise.getOrderIndex(),
                exercise.getSets().stream()
                        .sorted(Comparator.comparing(ExerciseSet::getSetNumber))
                        .map(this::toSetResponse)
                        .toList());
    }

    private ExerciseSetResponse toSetResponse(ExerciseSet set) {
        return new ExerciseSetResponse(
                set.getId(), set.getSetNumber(), set.getWeightKg(), set.getReps(), set.getRir(), set.isWarmup());
    }
}
