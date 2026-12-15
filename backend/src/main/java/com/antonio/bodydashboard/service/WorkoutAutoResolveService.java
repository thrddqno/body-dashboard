package com.antonio.bodydashboard.service;

import com.antonio.bodydashboard.entity.WorkoutStatus;
import com.antonio.bodydashboard.repository.WorkoutRepository;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class WorkoutAutoResolveService {
    private final WorkoutRepository workoutRepository;
    private final Clock clock;

    public WorkoutAutoResolveService(WorkoutRepository workoutRepository, Clock clock) {
        this.workoutRepository = workoutRepository;
        this.clock = clock;
    }

    @Transactional
    public ResolutionResult resolvePastWorkouts() {
        LocalDateTime now = LocalDateTime.now(clock);
        LocalDate today = now.toLocalDate();
        int missedTraining =
                workoutRepository.markOverdueTrainingMissed(today, now, WorkoutStatus.PLANNED, WorkoutStatus.MISSED);
        int completedRest = workoutRepository.completePastRestDays(
                today, now, WorkoutStatus.PLANNED, WorkoutStatus.MISSED, WorkoutStatus.COMPLETED);
        return new ResolutionResult(today, missedTraining, completedRest);
    }

    public record ResolutionResult(LocalDate cutoffDate, int missedTraining, int completedRest) {}
}
