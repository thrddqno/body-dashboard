package com.antonio.bodydashboard.repository;

import com.antonio.bodydashboard.entity.WorkoutMove;
import jakarta.persistence.LockModeType;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface WorkoutMoveRepository extends JpaRepository<WorkoutMove, LocalDate> {

    List<WorkoutMove> findByToDateNotNullOrderByFromDateAsc();

    List<WorkoutMove> findByFromDateBetweenAndToDateNotNull(LocalDate start, LocalDate end);

    Optional<WorkoutMove> findByToDate(LocalDate toDate);

    /** Holds the row until commit, so a change never works from a version another request is replacing. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select m from WorkoutMove m where m.fromDate = :fromDate")
    Optional<WorkoutMove> findLockedByFromDate(@Param("fromDate") LocalDate fromDate);
}
