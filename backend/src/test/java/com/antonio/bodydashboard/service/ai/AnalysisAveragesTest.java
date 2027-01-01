package com.antonio.bodydashboard.service.ai;

import static org.assertj.core.api.Assertions.assertThat;

import com.antonio.bodydashboard.entity.DailyLog;
import com.antonio.bodydashboard.repository.DailyLogRepository;
import com.antonio.bodydashboard.service.WeeklyAnalyticsService;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.test.context.ActiveProfiles;

/** In the middle of a week, when "the last 7 days" and "this week" are different days. */
@SpringBootTest
@ActiveProfiles("test")
class AnalysisAveragesTest {

    private static final LocalDate FRIDAY = LocalDate.of(2027, 1, 1);

    @Autowired
    private AnalysisContextBuilder analysisContextBuilder;

    @Autowired
    private WeeklyAnalyticsService weeklyAnalyticsService;

    @Autowired
    private DailyLogRepository dailyLogRepository;

    @BeforeEach
    void setUp() {
        dailyLogRepository.deleteAll();
    }

    @Test
    void theAnalysisAveragesTheSameDaysAsToday() {
        save(FRIDAY.minusDays(5), 600, 20_000);
        save(FRIDAY.minusDays(4), 440, 3000);
        save(FRIDAY, 240, 5000);

        AnalysisContext.RecoveryFacts analysis =
                analysisContextBuilder.buildCurrentDashboardContext().recovery();
        var today = weeklyAnalyticsService.getCurrentWeekSummary().recovery();

        assertThat(analysis.periodStart()).isEqualTo(LocalDate.of(2026, 12, 28));
        assertThat(analysis.periodEnd()).isEqualTo(FRIDAY);
        assertThat(analysis.averageSteps()).isEqualTo(4000).isEqualTo(today.averageSteps());
        assertThat(analysis.averageSleepHours())
                .isEqualByComparingTo("5.7")
                .isEqualByComparingTo(today.averageSleepHours());
    }

    private void save(LocalDate date, int sleepMinutes, int steps) {
        DailyLog log = new DailyLog();
        log.setDate(date);
        log.setSleepMinutes(sleepMinutes);
        log.setSteps(steps);
        dailyLogRepository.save(log);
    }

    @TestConfiguration
    static class FixedClockConfig {

        @Bean
        @Primary
        Clock fixedClock() {
            return Clock.fixed(Instant.parse("2027-01-01T12:00:00Z"), ZoneOffset.UTC);
        }
    }
}
