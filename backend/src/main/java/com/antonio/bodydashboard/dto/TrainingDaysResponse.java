package com.antonio.bodydashboard.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

/**
 * @param firstDate the first completed training ever, or null
 * @param days completed training days in the range, oldest first
 */
public record TrainingDaysResponse(LocalDate firstDate, List<Day> days) {

    public record Day(LocalDate date, int sets, BigDecimal volumeKg) {}
}
