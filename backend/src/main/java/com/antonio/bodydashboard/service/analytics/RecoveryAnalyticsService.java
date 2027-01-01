package com.antonio.bodydashboard.service.analytics;

import static com.antonio.bodydashboard.service.Lists.nullSafe;

import com.antonio.bodydashboard.dto.SleepTimingResponse;
import com.antonio.bodydashboard.dto.UsualDayResponse;
import com.antonio.bodydashboard.entity.DailyLog;
import com.antonio.bodydashboard.repository.DailyLogRepository;
import com.antonio.bodydashboard.service.DateRanges;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.OptionalDouble;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class RecoveryAnalyticsService {

    private static final int RECOVERY_WINDOW_DAYS = 7;
    private static final int MIN_USUAL_DAYS = 3;

    private final Clock clock;
    private final DailyLogRepository dailyLogRepository;

    public RecoveryAnalyticsService(Clock clock, DailyLogRepository dailyLogRepository) {
        this.clock = clock;
        this.dailyLogRepository = dailyLogRepository;
    }

    @Transactional(readOnly = true)
    public RecoveryAnalyticsSummary summarizeLastSevenDays(LocalDate periodEnd) {
        return summarizePeriod(periodEnd.minusDays(RECOVERY_WINDOW_DAYS - 1L), periodEnd);
    }

    @Transactional(readOnly = true)
    public RecoveryAnalyticsSummary summarizePeriod(LocalDate periodStart, LocalDate periodEnd) {
        return summarize(
                periodStart, periodEnd, dailyLogRepository.findByDateBetweenOrderByDateAsc(periodStart, periodEnd));
    }

    /** The averages of the seven days before a date. The date itself is not part of what it is compared with. */
    @Transactional(readOnly = true)
    public UsualDayResponse usual(LocalDate date) {
        RecoveryAnalyticsSummary before = summarizeLastSevenDays(date.minusDays(1));
        return new UsualDayResponse(
                before.periodStart(),
                before.periodEnd(),
                before.averageSleepMinutes()
                        .filter(average -> before.sleepDaysLogged() >= MIN_USUAL_DAYS)
                        .map(average ->
                                average.setScale(0, RoundingMode.HALF_UP).intValueExact())
                        .orElse(null),
                before.averageSteps()
                        .filter(average -> before.stepsDaysLogged() >= MIN_USUAL_DAYS)
                        .orElse(null));
    }

    /** Wake times are compared as clock times, because every one is on its log's own date. */
    @Transactional(readOnly = true)
    public SleepTimingResponse sleepTiming(LocalDate from, LocalDate to) {
        DateRanges.requireValid("Sleep timing", from, to);
        List<SleepTimingResponse.Night> nights = dailyLogRepository.findByDateBetweenOrderByDateAsc(from, to).stream()
                .filter(log -> log.getSleepStart() != null || log.getWakeTime() != null)
                .map(log -> new SleepTimingResponse.Night(
                        log.getDate(), log.getSleepStart(), log.getWakeTime(), log.getSleepMinutes()))
                .toList();
        List<LocalTime> wakeTimes = nights.stream()
                .filter(night -> night.wakeTime() != null)
                .map(night -> night.wakeTime().toLocalTime())
                .sorted()
                .toList();
        OptionalDouble average =
                wakeTimes.stream().mapToInt(time -> time.toSecondOfDay() / 60).average();
        LocalDate today = LocalDate.now(clock);
        LocalDate last = to.isAfter(today) ? today : to;
        long complete = nights.stream()
                .filter(night -> night.sleepStart() != null && night.wakeTime() != null)
                .filter(night -> !night.date().isAfter(last))
                .count();
        return new SleepTimingResponse(
                from,
                to,
                nights,
                average.isEmpty() ? null : LocalTime.ofSecondOfDay(Math.round(average.getAsDouble()) * 60),
                wakeTimes.isEmpty() ? null : wakeTimes.getFirst(),
                wakeTimes.isEmpty() ? null : wakeTimes.getLast(),
                (int) (Math.max(0, ChronoUnit.DAYS.between(from, last) + 1) - complete));
    }

    public RecoveryAnalyticsSummary summarize(LocalDate periodStart, LocalDate periodEnd, List<DailyLog> logs) {
        List<DailyLog> logsInPeriod = nullSafe(logs).stream()
                .filter(log ->
                        !log.getDate().isBefore(periodStart) && !log.getDate().isAfter(periodEnd))
                .toList();

        return new RecoveryAnalyticsSummary(
                periodStart,
                periodEnd,
                averageSleepMinutes(logsInPeriod),
                averageSteps(logsInPeriod),
                logsInPeriod.stream().filter(log -> log.getEnergy() != null).count(),
                logsInPeriod.stream()
                        .filter(log -> log.getSleepMinutes() != null)
                        .count(),
                logsInPeriod.stream().filter(log -> log.getSteps() != null).count());
    }

    private Optional<BigDecimal> averageSleepMinutes(List<DailyLog> logs) {
        List<Integer> sleepValues = logs.stream()
                .map(DailyLog::getSleepMinutes)
                .filter(value -> value != null)
                .toList();
        if (sleepValues.isEmpty()) {
            return Optional.empty();
        }

        BigDecimal total = sleepValues.stream().map(BigDecimal::valueOf).reduce(BigDecimal.ZERO, BigDecimal::add);
        return Optional.of(total.divide(BigDecimal.valueOf(sleepValues.size()), 2, RoundingMode.HALF_UP));
    }

    private Optional<Integer> averageSteps(List<DailyLog> logs) {
        List<Integer> stepValues = logs.stream()
                .map(DailyLog::getSteps)
                .filter(value -> value != null)
                .toList();
        if (stepValues.isEmpty()) {
            return Optional.empty();
        }

        BigDecimal total = stepValues.stream().map(BigDecimal::valueOf).reduce(BigDecimal.ZERO, BigDecimal::add);
        return Optional.of(total.divide(BigDecimal.valueOf(stepValues.size()), 0, RoundingMode.HALF_UP)
                .intValueExact());
    }
}
