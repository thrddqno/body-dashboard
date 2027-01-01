package com.antonio.bodydashboard.dto;

import java.time.LocalDate;

/**
 * What a day is compared with: the averages of the seven days before it.
 *
 * @param sleepMinutes null, like the steps, when too few of those days have a value
 */
public record UsualDayResponse(LocalDate from, LocalDate to, Integer sleepMinutes, Integer steps) {}
