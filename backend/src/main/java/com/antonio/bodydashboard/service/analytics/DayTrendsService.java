package com.antonio.bodydashboard.service.analytics;

import com.antonio.bodydashboard.dto.DayTrendsResponse;
import com.antonio.bodydashboard.entity.BodyMetric;
import com.antonio.bodydashboard.entity.DailyLog;
import com.antonio.bodydashboard.repository.BodyMetricRepository;
import com.antonio.bodydashboard.repository.DailyLogRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** The three trends under a day. The phone repeats them in rules.ts. */
@Service
public class DayTrendsService {

    private static final int AVERAGE_DAYS = 7;
    private static final int POINT_DAYS = 21;
    private static final int NIGHTS = 3;

    private final BodyMetricRepository bodyMetricRepository;
    private final DailyLogRepository dailyLogRepository;
    private final RecoveryAnalyticsService recovery;

    public DayTrendsService(
            BodyMetricRepository bodyMetricRepository,
            DailyLogRepository dailyLogRepository,
            RecoveryAnalyticsService recovery) {
        this.bodyMetricRepository = bodyMetricRepository;
        this.dailyLogRepository = dailyLogRepository;
        this.recovery = recovery;
    }

    @Transactional(readOnly = true)
    public DayTrendsResponse trends(LocalDate date) {
        LocalDate monday = WeekRange.containing(date).start();
        LocalDate lastMonday = monday.minusDays(7);
        LocalDate firstNight = date.minusDays(NIGHTS - 1L);
        List<DailyLog> logs = dailyLogRepository.findByDateBetweenOrderByDateAsc(
                lastMonday.isBefore(firstNight) ? lastMonday : firstNight, date);
        Map<LocalDate, DailyLog> byDate =
                logs.stream().collect(Collectors.toMap(DailyLog::getDate, Function.identity()));
        RecoveryAnalyticsSummary week = recovery.summarize(monday, date, logs);
        RecoveryAnalyticsSummary weekBefore = recovery.summarize(lastMonday, monday.minusDays(1), logs);

        return new DayTrendsResponse(
                date,
                weight(date),
                firstNight
                        .datesUntil(date.plusDays(1))
                        .map(day -> night(day, byDate.get(day)))
                        .toList(),
                week.averageSleepMinutes()
                        .map(average ->
                                average.setScale(0, RoundingMode.HALF_UP).intValueExact())
                        .orElse(null),
                new DayTrendsResponse.Steps(
                        week.averageSteps().orElse(null),
                        weekBefore.averageSteps().orElse(null),
                        monday.datesUntil(date.plusDays(1))
                                .map(day -> new DayTrendsResponse.Day(
                                        day,
                                        byDate.containsKey(day)
                                                ? byDate.get(day).getSteps()
                                                : null))
                                .toList()));
    }

    private DayTrendsResponse.Weight weight(LocalDate date) {
        LocalDate firstPoint = date.minusDays(POINT_DAYS - 1L);
        List<BodyMetric> metrics =
                bodyMetricRepository
                        .findByDateBetweenOrderByDateAsc(firstPoint.minusDays(AVERAGE_DAYS - 1L), date)
                        .stream()
                        .filter(metric -> metric.getWeightKg() != null)
                        .toList();
        return new DayTrendsResponse.Weight(
                averageOn(date, metrics),
                averageOn(date.minusDays(AVERAGE_DAYS), metrics),
                metrics.stream()
                        .filter(metric -> !metric.getDate().isBefore(firstPoint))
                        .map(metric -> new DayTrendsResponse.Point(
                                metric.getDate(), metric.getWeightKg(), averageOn(metric.getDate(), metrics)))
                        .toList());
    }

    private static BigDecimal averageOn(LocalDate date, List<BodyMetric> metrics) {
        List<BigDecimal> weights = metrics.stream()
                .filter(metric ->
                        !metric.getDate().isAfter(date) && metric.getDate().isAfter(date.minusDays(AVERAGE_DAYS)))
                .map(BodyMetric::getWeightKg)
                .toList();
        return weights.isEmpty()
                ? null
                : weights.stream()
                        .reduce(BigDecimal.ZERO, BigDecimal::add)
                        .divide(BigDecimal.valueOf(weights.size()), 1, RoundingMode.HALF_UP);
    }

    private static DayTrendsResponse.Night night(LocalDate date, DailyLog log) {
        return log == null
                ? new DayTrendsResponse.Night(date, null, null, null)
                : new DayTrendsResponse.Night(date, log.getSleepStart(), log.getWakeTime(), log.getSleepMinutes());
    }
}
