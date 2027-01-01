package com.antonio.bodydashboard.controller;

import com.antonio.bodydashboard.dto.DayTrendsResponse;
import com.antonio.bodydashboard.dto.SleepTimingResponse;
import com.antonio.bodydashboard.dto.TrainingDaysResponse;
import com.antonio.bodydashboard.dto.UsualDayResponse;
import com.antonio.bodydashboard.dto.WeeklyAnalyticsResponse;
import com.antonio.bodydashboard.service.WeeklyAnalyticsService;
import com.antonio.bodydashboard.service.analytics.DayTrendsService;
import com.antonio.bodydashboard.service.analytics.RecoveryAnalyticsService;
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
    private final RecoveryAnalyticsService recoveryAnalyticsService;
    private final DayTrendsService dayTrendsService;

    public AnalyticsController(
            WeeklyAnalyticsService weeklyAnalyticsService,
            WorkoutAnalyticsService workoutAnalyticsService,
            RecoveryAnalyticsService recoveryAnalyticsService,
            DayTrendsService dayTrendsService) {
        this.weeklyAnalyticsService = weeklyAnalyticsService;
        this.workoutAnalyticsService = workoutAnalyticsService;
        this.recoveryAnalyticsService = recoveryAnalyticsService;
        this.dayTrendsService = dayTrendsService;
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

    /** When each night was, with the average, earliest and latest wake time. */
    @GetMapping("/sleep-timing")
    public SleepTimingResponse getSleepTiming(
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return recoveryAnalyticsService.sleepTiming(from, to);
    }

    /** The averages of the seven days before a date, to compare that day with. */
    @GetMapping("/usual")
    public UsualDayResponse getUsual(@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return recoveryAnalyticsService.usual(date);
    }

    /** Weight, nights and steps as they stood on a date. */
    @GetMapping("/trends")
    public DayTrendsResponse getTrends(@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
        return dayTrendsService.trends(date);
    }
}
