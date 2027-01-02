package com.antonio.bodydashboard.repository;

import com.antonio.bodydashboard.entity.Workout;
import com.antonio.bodydashboard.entity.WorkoutExercise;
import com.antonio.bodydashboard.entity.WorkoutStatus;
import jakarta.persistence.LockModeType;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface WorkoutRepository extends JpaRepository<Workout, Long> {

    boolean existsByCreatedAtAfterOrUpdatedAtAfter(LocalDateTime created, LocalDateTime updated);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
			update Workout w set w.status = :missed, w.updatedAt = :updatedAt
			where w.date < :today and w.status = :planned
			and upper(trim(w.workoutType)) not in ('REST', 'ACTIVE_RECOVERY')
			""")
    int markOverdueTrainingMissed(
            @Param("today") LocalDate today,
            @Param("updatedAt") LocalDateTime updatedAt,
            @Param("planned") WorkoutStatus planned,
            @Param("missed") WorkoutStatus missed);

    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query("""
			update Workout w set w.status = :completed, w.updatedAt = :updatedAt
			where w.date < :today and (w.status = :planned or w.status = :missed)
			and upper(trim(w.workoutType)) = 'REST'
			""")
    int completePastRestDays(
            @Param("today") LocalDate today,
            @Param("updatedAt") LocalDateTime updatedAt,
            @Param("planned") WorkoutStatus planned,
            @Param("missed") WorkoutStatus missed,
            @Param("completed") WorkoutStatus completed);

    /** Holds the row until commit, so a merge never works from a version another request is replacing. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select w from Workout w where w.id = :id")
    Optional<Workout> findLockedById(@Param("id") Long id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select w from Workout w where w.clientId = :clientId")
    Optional<Workout> findLockedByClientId(@Param("clientId") UUID clientId);

    List<Workout> findByClientIdNotNull();

    List<Workout> findAllByOrderByDateDescCreatedAtDesc();

    Page<Workout> findAllByOrderByDateDescCreatedAtDescIdDesc(Pageable pageable);

    List<Workout> findByOrderByDateDescCreatedAtDesc(Pageable pageable);

    Optional<Workout> findFirstByOrderByDateDescIdDesc();

    @Query("""
			select e from WorkoutExercise e join e.workout w
			where w.status = :completed and w.date < :before
			and (:excludeId is null or w.id <> :excludeId)
			and lower(trim(e.exerciseName)) = :normalizedName
			and size(e.sets) > 0
			order by w.date desc, w.createdAt desc, w.id desc, e.orderIndex asc
			""")
    List<WorkoutExercise> findLatestCompletedExercise(
            @Param("normalizedName") String normalizedName,
            @Param("before") LocalDate before,
            @Param("excludeId") Long excludeId,
            @Param("completed") WorkoutStatus completed,
            Pageable limit);

    record LoggedSet(Long workoutId, String workoutType, String exerciseName, BigDecimal weightKg, Integer reps) {}

    /** Every set of the workouts with this status, oldest workout first. */
    @Query("""
			select new com.antonio.bodydashboard.repository.WorkoutRepository$LoggedSet(
			w.id, w.workoutType, e.exerciseName, s.weightKg, s.reps)
			from Workout w join w.exercises e join e.sets s
			where w.status = :status
			order by w.date, w.createdAt, w.id
			""")
    List<LoggedSet> findSetsByStatus(@Param("status") WorkoutStatus status);

    List<Workout> findByDateBetweenOrderByDateAscCreatedAtAsc(LocalDate start, LocalDate end);
}
