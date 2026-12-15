package com.antonio.bodydashboard.dto;

import java.time.LocalDate;
import java.util.List;

/** Sets from the most recent completed workout that logged an exercise before a given date. */
public record LastExerciseResponse(
		Long workoutId,
		LocalDate date,
		List<ExerciseSetResponse> sets) {
}
