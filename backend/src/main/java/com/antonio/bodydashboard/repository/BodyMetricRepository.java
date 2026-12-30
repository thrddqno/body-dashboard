package com.antonio.bodydashboard.repository;

import com.antonio.bodydashboard.entity.BodyMetric;
import jakarta.persistence.LockModeType;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface BodyMetricRepository extends JpaRepository<BodyMetric, Long> {

    boolean existsByDate(LocalDate date);

    boolean existsByCreatedAtAfter(LocalDateTime instant);

    List<BodyMetric> findAllByOrderByDateDesc();

    List<BodyMetric> findByOrderByDateDesc(Pageable pageable);

    List<BodyMetric> findByDateBetweenOrderByDateAsc(LocalDate start, LocalDate end);

    /** Holds the row until commit, so a merge never works from a version another request is replacing. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from BodyMetric r where r.date = :date")
    Optional<BodyMetric> findLockedByDate(@Param("date") LocalDate date);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from BodyMetric r where r.id = :id")
    Optional<BodyMetric> findLockedById(@Param("id") Long id);
}
