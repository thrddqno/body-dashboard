package com.antonio.bodydashboard.controller;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.antonio.bodydashboard.entity.BodyMetric;
import com.antonio.bodydashboard.entity.DailyLog;
import com.antonio.bodydashboard.entity.Workout;
import com.antonio.bodydashboard.entity.WorkoutStatus;
import com.antonio.bodydashboard.repository.BodyMetricRepository;
import com.antonio.bodydashboard.repository.DailyLogRepository;
import com.antonio.bodydashboard.repository.WorkoutRepository;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AnalyticsControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private BodyMetricRepository bodyMetricRepository;

    @Autowired
    private DailyLogRepository dailyLogRepository;

    @Autowired
    private WorkoutRepository workoutRepository;

    @BeforeEach
    void setUp() {
        workoutRepository.deleteAll();
        dailyLogRepository.deleteAll();
        bodyMetricRepository.deleteAll();
    }

    @Test
    void returnsWeeklyAnalyticsSummary() throws Exception {
        saveBodyMetric(LocalDate.of(2026, 8, 24), "112.25");
        saveBodyMetric(LocalDate.of(2026, 8, 30), "111.75");
        saveDailyLog(LocalDate.of(2026, 8, 24), 360, 4600);
        saveDailyLog(LocalDate.of(2026, 8, 25), 390, 5000);
        saveDailyLog(LocalDate.of(2026, 8, 26), 366, 4800);
        saveWorkout(LocalDate.of(2026, 8, 24), WorkoutStatus.COMPLETED);
        saveWorkout(LocalDate.of(2026, 8, 25), WorkoutStatus.COMPLETED);
        saveWorkout(LocalDate.of(2026, 8, 26), WorkoutStatus.COMPLETED);
        saveWorkout(LocalDate.of(2026, 8, 27), WorkoutStatus.MISSED);

        // The schedule the database starts with has Monday, Tuesday, Saturday and Sunday. Today is Sunday.
        mockMvc.perform(get("/api/analytics/weekly"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.period.start").value("2026-08-24"))
                .andExpect(jsonPath("$.period.end").value("2026-08-30"))
                .andExpect(jsonPath("$.body.latestWeightKg").value(111.75))
                .andExpect(jsonPath("$.body.weightChangeKg").value(-0.50))
                .andExpect(jsonPath("$.recovery.averageSleepHours").value(6.2))
                .andExpect(jsonPath("$.recovery.averageSteps").value(4800))
                .andExpect(jsonPath("$.recovery.sleepDaysLogged").value(3))
                .andExpect(jsonPath("$.recovery.stepsDaysLogged").value(3))
                .andExpect(jsonPath("$.training.completedWorkouts").value(2))
                .andExpect(jsonPath("$.training.missedWorkouts").value(2))
                .andExpect(jsonPath("$.training.adherencePercentage").value(50.0))
                .andExpect(jsonPath("$.training.extraWorkouts").value(1));
    }

    @Test
    void returnsTheWeekContainingADate() throws Exception {
        saveDailyLog(LocalDate.of(2026, 8, 17), 420, 7000);
        saveDailyLog(LocalDate.of(2026, 8, 24), 360, 4600);

        mockMvc.perform(get("/api/analytics/weekly").param("date", "2026-08-23"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.period.start").value("2026-08-17"))
                .andExpect(jsonPath("$.recovery.averageSteps").value(7000))
                .andExpect(jsonPath("$.recovery.stepsDaysLogged").value(1));
        mockMvc.perform(get("/api/analytics/weekly").param("date", "soon")).andExpect(status().isBadRequest());
    }

    @Test
    void returnsWhenEachNightWas() throws Exception {
        DailyLog log = saveDailyLog(LocalDate.of(2026, 8, 29), 380, null);
        log.setSleepStart(LocalDate.of(2026, 8, 28).atTime(23, 30));
        log.setWakeTime(LocalDate.of(2026, 8, 29).atTime(6, 0));
        dailyLogRepository.save(log);

        mockMvc.perform(get("/api/analytics/sleep-timing")
                        .param("from", "2026-08-28")
                        .param("to", "2026-08-30"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.nights.length()").value(1))
                .andExpect(jsonPath("$.nights[0].sleepStart").value("2026-08-28T23:30:00"))
                .andExpect(jsonPath("$.averageWakeTime").value("06:00:00"))
                .andExpect(jsonPath("$.nightsMissingTimes").value(2));
        mockMvc.perform(get("/api/analytics/sleep-timing")
                        .param("from", "2026-08-30")
                        .param("to", "2026-08-28"))
                .andExpect(status().isBadRequest());
    }

    @Test
    void returnsTheUsualDayFromTheSevenDaysBefore() throws Exception {
        LocalDate date = LocalDate.of(2026, 8, 30);
        saveDailyLog(date, 60, 20_000);
        saveDailyLog(date.minusDays(1), 400, 1000);
        saveDailyLog(date.minusDays(3), 421, 2000);
        saveDailyLog(date.minusDays(8), 900, 30_000);

        // Two days are too few, and neither the day itself nor the eighth day before counts.
        mockMvc.perform(get("/api/analytics/usual").param("date", "2026-08-30"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.from").value("2026-08-23"))
                .andExpect(jsonPath("$.to").value("2026-08-29"))
                .andExpect(jsonPath("$.sleepMinutes").isEmpty())
                .andExpect(jsonPath("$.steps").isEmpty());

        // The seventh day before counts, and sleep and steps are counted apart.
        saveDailyLog(date.minusDays(7), 430, null);
        mockMvc.perform(get("/api/analytics/usual").param("date", "2026-08-30"))
                .andExpect(jsonPath("$.sleepMinutes").value(417))
                .andExpect(jsonPath("$.steps").isEmpty());
        saveDailyLog(date.minusDays(2), null, 3001);
        mockMvc.perform(get("/api/analytics/usual").param("date", "2026-08-30"))
                .andExpect(jsonPath("$.sleepMinutes").value(417))
                .andExpect(jsonPath("$.steps").value(2000));

        mockMvc.perform(get("/api/analytics/usual").param("date", "2020-01-01"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sleepMinutes").isEmpty());
        mockMvc.perform(get("/api/analytics/usual").param("date", "soon")).andExpect(status().isBadRequest());
        mockMvc.perform(get("/api/analytics/usual")).andExpect(status().isBadRequest());
    }

    private BodyMetric saveBodyMetric(LocalDate date, String weightKg) {
        BodyMetric bodyMetric = new BodyMetric();
        bodyMetric.setDate(date);
        bodyMetric.setWeightKg(new BigDecimal(weightKg));
        return bodyMetricRepository.save(bodyMetric);
    }

    private DailyLog saveDailyLog(LocalDate date, Integer sleepMinutes, Integer steps) {
        DailyLog dailyLog = new DailyLog();
        dailyLog.setDate(date);
        dailyLog.setSleepMinutes(sleepMinutes);
        dailyLog.setSteps(steps);
        return dailyLogRepository.save(dailyLog);
    }

    private Workout saveWorkout(LocalDate date, WorkoutStatus status) {
        Workout workout = new Workout();
        workout.setDate(date);
        workout.setWorkoutType("Strength");
        workout.setStatus(status);
        return workoutRepository.save(workout);
    }

    @TestConfiguration
    static class FixedClockConfig {

        @Bean
        @Primary
        Clock fixedClock() {
            return Clock.fixed(Instant.parse("2026-08-30T12:00:00Z"), ZoneOffset.UTC);
        }
    }
}
