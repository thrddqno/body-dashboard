package com.antonio.bodydashboard.mcp;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.antonio.bodydashboard.dto.HabitsResponse;
import com.antonio.bodydashboard.dto.SleepTimingResponse;
import com.antonio.bodydashboard.dto.WeeklyAiAnalysisResponse;
import com.antonio.bodydashboard.service.ai.WeeklyAiAnalysisService;
import com.antonio.bodydashboard.service.analytics.HabitService;
import com.antonio.bodydashboard.service.analytics.RecoveryAnalyticsService;
import com.antonio.bodydashboard.service.analytics.WorkoutAnalyticsService;
import com.antonio.bodydashboard.service.analytics.WorkoutAnalyticsSummary;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;

class AnalyticsMcpToolsTest {

    private final WorkoutAnalyticsService analyticsService = mock(WorkoutAnalyticsService.class);
    private final WeeklyAiAnalysisService analysisService = mock(WeeklyAiAnalysisService.class);
    private final RecoveryAnalyticsService recoveryService = mock(RecoveryAnalyticsService.class);
    private final HabitService habitService = mock(HabitService.class);
    private final AnalyticsMcpTools tools =
            new AnalyticsMcpTools(analyticsService, analysisService, recoveryService, habitService);

    @Test
    void delegatesDeterministicMondayToSundaySummary() {
        LocalDate start = LocalDate.of(2026, 8, 31);
        LocalDate end = LocalDate.of(2026, 9, 6);
        WorkoutAnalyticsSummary summary = new WorkoutAnalyticsSummary(
                start, end, 4, 3, 1, 1, 0, Optional.of(new BigDecimal("75.00")), List.of(), List.of());
        when(analyticsService.summarizeWeek(start, end)).thenReturn(summary);

        AnalyticsMcpTools.WeeklyWorkoutSummaryResult result = tools.getWeeklyWorkoutSummary("2026-08-31");

        assertThat(result.completedWorkouts()).isEqualTo(3);
        assertThat(result.madeUpWorkouts()).isEqualTo(1);
        assertThat(result.adherencePercentage()).isEqualByComparingTo("75.00");
        verify(analyticsService).summarizeWeek(start, end);
    }

    @Test
    void rejectsNonMondayWeekStart() {
        assertThatIllegalArgumentException()
                .isThrownBy(() -> tools.getWeeklyWorkoutSummary("2026-09-01"))
                .withMessage("Invalid 'weekStart': date must be a Monday");
        verifyNoInteractions(analyticsService);
    }

    @Test
    void readsSleepTimingFromTheSharedServiceWithinABoundedRange() {
        LocalDate from = LocalDate.of(2026, 8, 17);
        LocalDate to = LocalDate.of(2026, 8, 30);
        var timing = new SleepTimingResponse(from, to, List.of(), null, null, null, 14);
        when(recoveryService.sleepTiming(from, to)).thenReturn(timing);

        assertThat(tools.getSleepTiming("2026-08-17", "2026-08-30")).isSameAs(timing);
        assertThatIllegalArgumentException().isThrownBy(() -> tools.getSleepTiming("2025-08-17", "2026-08-30"));
        assertThatIllegalArgumentException().isThrownBy(() -> tools.getSleepTiming("2026-08-30", "2026-08-17"));
    }

    @Test
    void readsHabitsFromTheSharedService() {
        LocalDate date = LocalDate.of(2026, 8, 30);
        var habits = new HabitsResponse(date, List.of());
        when(habitService.find(date)).thenReturn(habits);

        assertThat(tools.getHabitFlags("2026-08-30")).isSameAs(habits);
        assertThatIllegalArgumentException().isThrownBy(() -> tools.getHabitFlags("yesterday"));
    }

    @Test
    void returnsLatestStoredAnalysisWithoutGenerating() {
        WeeklyAiAnalysisResponse analysis = new WeeklyAiAnalysisResponse(
                "Stored", List.of(), List.of(), List.of(), List.of(), List.of(), List.of(), Instant.EPOCH);
        when(analysisService.latest()).thenReturn(Optional.of(analysis));

        AnalyticsMcpTools.LatestAnalysisResult result = tools.getLatestAnalysis();

        assertThat(result.available()).isTrue();
        assertThat(result.analysis()).isSameAs(analysis);
        verify(analysisService).latest();
    }

    @Test
    void returnsClearResultWhenNoAnalysisExists() {
        when(analysisService.latest()).thenReturn(Optional.empty());

        assertThat(tools.getLatestAnalysis().available()).isFalse();
    }
}
