package com.antonio.bodydashboard.repository;

import com.antonio.bodydashboard.entity.BodyMetric;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface BodyMetricRepository extends JpaRepository<BodyMetric, Long> {

    boolean existsByDate(LocalDate date);

    boolean existsByCreatedAtAfter(LocalDateTime instant);

    List<BodyMetric> findAllByOrderByDateDesc();

    List<BodyMetric> findByOrderByDateDesc(Pageable pageable);

    List<BodyMetric> findByDateBetweenOrderByDateAsc(LocalDate start, LocalDate end);
}
