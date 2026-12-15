package com.antonio.bodydashboard.repository;

import com.antonio.bodydashboard.entity.DailyLog;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface DailyLogRepository extends JpaRepository<DailyLog, Long> {

    boolean existsByCreatedAtAfterOrUpdatedAtAfter(LocalDateTime created, LocalDateTime updated);

    Optional<DailyLog> findByDate(LocalDate date);

    List<DailyLog> findByDateBetweenOrderByDateAsc(LocalDate start, LocalDate end);

    List<DailyLog> findByOrderByDateDesc(Pageable pageable);
}
