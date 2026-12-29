package com.antonio.bodydashboard.repository;

import com.antonio.bodydashboard.entity.DailyLog;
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

public interface DailyLogRepository extends JpaRepository<DailyLog, Long> {

    boolean existsByCreatedAtAfterOrUpdatedAtAfter(LocalDateTime created, LocalDateTime updated);

    Optional<DailyLog> findByDate(LocalDate date);

    List<DailyLog> findByDateBetweenOrderByDateAsc(LocalDate start, LocalDate end);

    List<DailyLog> findByOrderByDateDesc(Pageable pageable);

    /** Holds the row until commit, so a merge never works from a version another request is replacing. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select r from DailyLog r where r.date = :date")
    Optional<DailyLog> findLockedByDate(@Param("date") LocalDate date);

    List<DailyLog> findAllByOrderByDateDesc();
}
