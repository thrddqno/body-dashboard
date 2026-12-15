package com.antonio.bodydashboard.repository;

import com.antonio.bodydashboard.entity.WeeklyAiAnalysis;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface WeeklyAiAnalysisRepository extends JpaRepository<WeeklyAiAnalysis, Long> {

    Optional<WeeklyAiAnalysis> findFirstByOrderByGeneratedAtDescIdDesc();
}
