package com.antonio.bodydashboard.service;

import static org.assertj.core.api.Assertions.assertThat;

import com.antonio.bodydashboard.entity.ExerciseSet;
import com.antonio.bodydashboard.entity.Workout;
import com.antonio.bodydashboard.entity.WorkoutExercise;
import com.antonio.bodydashboard.entity.WorkoutStatus;
import com.antonio.bodydashboard.repository.WorkoutRepository;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.support.TransactionTemplate;

@SpringBootTest
@ActiveProfiles("test")
@Import(WorkoutAutoResolveServiceTest.FixedClockConfig.class)
class WorkoutAutoResolveServiceTest {
    private static final ZoneId MANILA = ZoneId.of("Asia/Manila");
    private static final LocalDate TODAY = LocalDate.of(2026, 12, 14);
    private static final LocalDateTime ORIGINAL_TIMESTAMP = LocalDateTime.of(2026, 1, 1, 12, 0);

    @Autowired
    protected WorkoutRepository repository;

    @Autowired
    protected WorkoutAutoResolveService service;

    @Autowired
    private WorkoutService workoutService;

    @Autowired
    private TransactionTemplate transactions;

    @BeforeEach
    void cleanWorkouts() {
        repository.deleteAll();
    }

    @Test
    void resolvesOnlyEligiblePastRecordsAndIsIdempotent() {
        Workout training = save(TODAY.minusDays(1), "UPPER_A", WorkoutStatus.PLANNED);
        Workout plannedRest = save(TODAY.minusDays(3), "REST", WorkoutStatus.PLANNED);
        Workout missedRest = save(TODAY.minusDays(2), " rest ", WorkoutStatus.MISSED);
        Workout mixedRest = save(TODAY.minusDays(1), "ReSt", WorkoutStatus.PLANNED);
        Workout completedTraining = save(TODAY.minusDays(1), "UPPER_A", WorkoutStatus.COMPLETED);
        Workout missedTraining = save(TODAY.minusDays(1), "LOWER_A", WorkoutStatus.MISSED);
        Workout completedRest = save(TODAY.minusDays(1), "REST", WorkoutStatus.COMPLETED);
        Workout todayTraining = save(TODAY, "UPPER_A", WorkoutStatus.PLANNED);
        Workout todayRest = save(TODAY, "REST", WorkoutStatus.PLANNED);
        Workout todayMissedRest = save(TODAY, "REST", WorkoutStatus.MISSED);
        Workout futureTraining = save(TODAY.plusDays(1), "LOWER_A", WorkoutStatus.PLANNED);
        Workout futureRest = save(TODAY.plusDays(1), "REST", WorkoutStatus.MISSED);

        // Nobody knows whether the walk was done, so it stays as it is.
        Workout pastWalk = save(TODAY.minusDays(1), "ACTIVE_RECOVERY", WorkoutStatus.PLANNED);

        var result = service.resolvePastWorkouts();

        assertThat(result.cutoffDate()).isEqualTo(TODAY);
        assertThat(result.missedTraining()).isEqualTo(1);
        assertThat(result.completedRest()).isEqualTo(3);
        assertStatus(training, WorkoutStatus.MISSED);
        for (Workout rest : new Workout[] {plannedRest, missedRest, mixedRest}) {
            assertStatus(rest, WorkoutStatus.COMPLETED);
        }
        for (Workout unchanged : new Workout[] {
            completedTraining,
            missedTraining,
            completedRest,
            todayTraining,
            todayRest,
            todayMissedRest,
            futureTraining,
            futureRest,
            pastWalk
        }) {
            assertStatus(unchanged, unchanged.getStatus());
            assertThat(reload(unchanged).getUpdatedAt()).isEqualTo(ORIGINAL_TIMESTAMP);
        }

        var second = service.resolvePastWorkouts();
        assertThat(second.missedTraining()).isZero();
        assertThat(second.completedRest()).isZero();
        assertThat(repository.count()).isEqualTo(13);
    }

    @Test
    void preservesWorkoutContentsAndExplicitlyUpdatesTimestamp() {
        Workout workout = new Workout();
        workout.setDate(TODAY.minusDays(1));
        workout.setWorkoutType("PUSH");
        workout.setStatus(WorkoutStatus.PLANNED);
        workout.setNotes("Keep these notes");
        workout.setCreatedAt(ORIGINAL_TIMESTAMP);
        workout.setUpdatedAt(ORIGINAL_TIMESTAMP);
        WorkoutExercise exercise = new WorkoutExercise();
        exercise.setExerciseName("Bench Press");
        exercise.setOrderIndex(1);
        ExerciseSet set = new ExerciseSet();
        set.setSetNumber(1);
        set.setWeightKg(new BigDecimal("40.00"));
        set.setReps(8);
        set.setRir(2);
        set.setWarmup(false);
        exercise.addSet(set);
        workout.addExercise(exercise);
        repository.saveAndFlush(workout);
        var before = workoutService.getById(workout.getId());

        service.resolvePastWorkouts();

        var after = workoutService.getById(workout.getId());
        assertThat(after)
                .usingRecursiveComparison()
                .ignoringFields("status", "updatedAt")
                .isEqualTo(before);
        assertThat(after.status()).isEqualTo(WorkoutStatus.MISSED);
        assertThat(after.updatedAt()).isEqualTo(LocalDateTime.of(2026, 12, 14, 0, 0));
    }

    @Test
    void usesTheApplicationClockZoneForMidnight() {
        save(TODAY.minusDays(1), "PUSH", WorkoutStatus.PLANNED);
        Clock beforeMidnight = Clock.fixed(Instant.parse("2026-12-13T15:59:59Z"), MANILA);
        var before = transactions.execute(
                status -> new WorkoutAutoResolveService(repository, beforeMidnight).resolvePastWorkouts());
        assertThat(before.cutoffDate()).isEqualTo(TODAY.minusDays(1));
        assertThat(before.missedTraining()).isZero();
        assertThat(service.resolvePastWorkouts().missedTraining()).isEqualTo(1);
    }

    protected Workout save(LocalDate date, String type, WorkoutStatus status) {
        Workout workout = new Workout();
        workout.setDate(date);
        workout.setWorkoutType(type);
        workout.setStatus(status);
        workout.setCreatedAt(ORIGINAL_TIMESTAMP);
        workout.setUpdatedAt(ORIGINAL_TIMESTAMP);
        return repository.saveAndFlush(workout);
    }

    private Workout reload(Workout workout) {
        return repository.findById(workout.getId()).orElseThrow();
    }

    private void assertStatus(Workout workout, WorkoutStatus expected) {
        assertThat(reload(workout).getStatus()).isEqualTo(expected);
    }

    @TestConfiguration(proxyBeanMethods = false)
    static class FixedClockConfig {
        @Bean
        @Primary
        Clock fixedClock() {
            return Clock.fixed(Instant.parse("2026-12-13T16:00:00Z"), MANILA);
        }
    }
}
