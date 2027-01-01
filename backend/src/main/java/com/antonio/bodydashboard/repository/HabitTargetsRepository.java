package com.antonio.bodydashboard.repository;

import com.antonio.bodydashboard.entity.HabitTargets;
import java.time.LocalDate;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface HabitTargetsRepository extends JpaRepository<HabitTargets, LocalDate> {

    List<HabitTargets> findAllByOrderByStartsOnAsc();
}
