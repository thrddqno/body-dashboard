package com.antonio.bodydashboard.repository;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import com.antonio.bodydashboard.entity.Workout;
import com.antonio.bodydashboard.entity.WorkoutStatus;

public interface WorkoutRepository extends JpaRepository<Workout, Long> {

	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query("""
			update Workout w set w.status = :missed, w.updatedAt = :updatedAt
			where w.date < :today and w.status = :planned
			and upper(trim(w.workoutType)) <> 'REST'
			""")
	int markOverdueTrainingMissed(@Param("today") LocalDate today,
			@Param("updatedAt") LocalDateTime updatedAt,
			@Param("planned") WorkoutStatus planned, @Param("missed") WorkoutStatus missed);

	@Modifying(flushAutomatically = true, clearAutomatically = true)
	@Query("""
			update Workout w set w.status = :completed, w.updatedAt = :updatedAt
			where w.date < :today and (w.status = :planned or w.status = :missed)
			and upper(trim(w.workoutType)) = 'REST'
			""")
	int completePastRestDays(@Param("today") LocalDate today,
			@Param("updatedAt") LocalDateTime updatedAt,
			@Param("planned") WorkoutStatus planned, @Param("missed") WorkoutStatus missed,
			@Param("completed") WorkoutStatus completed);

	List<Workout> findAllByOrderByDateDescCreatedAtDesc();

	Page<Workout> findAllByOrderByDateDescCreatedAtDescIdDesc(Pageable pageable);

	List<Workout> findByOrderByDateDescCreatedAtDesc(Pageable pageable);

	Optional<Workout> findFirstByOrderByDateDescIdDesc();

	long countByDateBetweenAndStatus(LocalDate start, LocalDate end, WorkoutStatus status);

	List<Workout> findByDateBetweenOrderByDateAscCreatedAtAsc(LocalDate start, LocalDate end);
}
