package com.antonio.bodydashboard.dto;

import java.time.LocalDate;

public record WorkoutMoveResponse(LocalDate fromDate, LocalDate toDate, String workoutType) {}
