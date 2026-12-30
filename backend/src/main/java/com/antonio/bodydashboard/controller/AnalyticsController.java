package com.antonio.bodydashboard.controller;

import com.antonio.bodydashboard.dto.TrainingDaysResponse;
import com.antonio.bodydashboard.dto.WeeklyAnalyticsResponse;
import com.antonio.bodydashboard.service.WeeklyAnalyticsService;
import com.antonio.bodydashboard.service.analytics.WorkoutAnalyticsService;
import java.time.LocalDate;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/analytics")
public class AnalyticsController {

    private final WeeklyAnalyticsService weeklyAnalyticsService;
    private final WorkoutAnalyticsService workoutAnalyticsService;

    public AnalyticsController(
            WeeklyAnalyticsService weeklyAnalyticsService, WorkoutAnalyticsService workoutAnalyticsService) {
        this.weeklyAnalyticsService = weeklyAnalyticsService;
        this.workoutAnalyticsService = workoutAnalyticsService;
    }

    /** The week containing the date, or this week without one. */
    @GetMapping("/weekly")
    public WeeklyAnalyticsResponse getWeeklySummary(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return date == null
                ? weeklyAnalyticsService.getCurrentWeekSummary()
                : weeklyAnalyticsService.getWeekSummary(date);
    }

    /** Sets and kg per training day, for the year heatmap. */
    @GetMapping("/training-days")
    public TrainingDaysResponse getTrainingDays(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return workoutAnalyticsService.trainingDays(from, to);
    }
}
