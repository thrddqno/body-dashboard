package com.antonio.bodydashboard.dto;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.util.UUID;

public record ScheduleChangeResponse(DayOfWeek dayOfWeek, LocalDate startsOn, UUID routineId) {}
