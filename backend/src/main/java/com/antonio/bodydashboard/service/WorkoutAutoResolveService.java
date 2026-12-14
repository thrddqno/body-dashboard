package com.antonio.bodydashboard.service;

import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.antonio.bodydashboard.entity.WorkoutStatus;
import com.antonio.bodydashboard.repository.WorkoutRepository;

@Service
public class WorkoutAutoResolveService {
	public static final String TIME_ZONE = "Asia/Manila";

	private final WorkoutRepository workoutRepository;
	private final Clock clock;

	public WorkoutAutoResolveService(WorkoutRepository workoutRepository, Clock clock) {
		this.workoutRepository = workoutRepository;
		this.clock = clock.withZone(ZoneId.of(TIME_ZONE));
	}

	@Transactional
	public ResolutionResult resolvePastWorkouts() {
		LocalDateTime now = LocalDateTime.now(clock);
		LocalDate today = now.toLocalDate();
		int missedTraining = workoutRepository.markOverdueTrainingMissed(
				today, now, WorkoutStatus.PLANNED, WorkoutStatus.MISSED);
		int completedRest = workoutRepository.completePastRestDays(
				today, now, WorkoutStatus.PLANNED, WorkoutStatus.MISSED, WorkoutStatus.COMPLETED);
		return new ResolutionResult(today, missedTraining, completedRest);
	}

	public record ResolutionResult(LocalDate cutoffDate, int missedTraining, int completedRest) {
	}
}
