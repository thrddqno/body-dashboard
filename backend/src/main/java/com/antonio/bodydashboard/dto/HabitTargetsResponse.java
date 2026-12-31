package com.antonio.bodydashboard.dto;

import com.antonio.bodydashboard.entity.SleepTarget;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.Map;

/** Targets from {@code startsOn} until the next set starts. */
public record HabitTargetsResponse(LocalDate startsOn, Map<DayOfWeek, SleepTarget> sleep, Integer dailySteps) {}
