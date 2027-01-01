package com.antonio.bodydashboard.repository;

import com.antonio.bodydashboard.entity.Activity;
import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ActivityRepository extends JpaRepository<Activity, UUID> {

    /** By name within a day, so the website and the phone show the same one first. */
    List<Activity> findByDeletedFalseOrderByDateAscNameAscIdAsc();

    List<Activity> findByDateBetweenAndDeletedFalseOrderByDateAscNameAscIdAsc(LocalDate start, LocalDate end);

    boolean existsByUpdatedAtAfter(Instant at);

    /** Holds the row until commit, so a change never works from a version another request is replacing. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select a from Activity a where a.id = :id")
    Optional<Activity> findLockedById(@Param("id") UUID id);
}
