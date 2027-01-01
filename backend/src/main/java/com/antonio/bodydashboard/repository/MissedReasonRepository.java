package com.antonio.bodydashboard.repository;

import com.antonio.bodydashboard.entity.MissedWorkoutReason;
import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface MissedReasonRepository extends JpaRepository<MissedWorkoutReason, LocalDate> {

    List<MissedWorkoutReason> findByReasonNotNullOrderByDateAsc();

    List<MissedWorkoutReason> findByDateBetweenAndReasonNotNull(LocalDate start, LocalDate end);

    boolean existsByUpdatedAtAfter(Instant at);

    /** Holds the row until commit, so a change never works from a version another request is replacing. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from MissedWorkoutReason r where r.date = :date")
    Optional<MissedWorkoutReason> findLockedByDate(@Param("date") LocalDate date);
}
