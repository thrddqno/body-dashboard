package com.antonio.bodydashboard.service;

import com.antonio.bodydashboard.dto.HabitTargetsRequest;
import com.antonio.bodydashboard.dto.HabitTargetsResponse;
import com.antonio.bodydashboard.entity.HabitTargets;
import com.antonio.bodydashboard.entity.SleepTarget;
import com.antonio.bodydashboard.exception.InvalidRequestException;
import com.antonio.bodydashboard.repository.HabitTargetsRepository;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class HabitTargetsService {

    private final HabitTargetsRepository repository;
    private final Clock clock;

    public HabitTargetsService(HabitTargetsRepository repository, Clock clock) {
        this.repository = repository;
        this.clock = clock;
    }

    /** Oldest first. */
    @Transactional(readOnly = true)
    public List<HabitTargetsResponse> getAll() {
        return repository.findAllByOrderByStartsOnAsc().stream()
                .map(HabitTargetsService::toResponse)
                .toList();
    }

    /** Creates or replaces the set starting that day. Days that already passed keep the targets they had. */
    @Transactional
    public HabitTargetsResponse save(LocalDate startsOn, HabitTargetsRequest request) {
        List<HabitTargets> saved = repository.findAllByOrderByStartsOnAsc();
        if (startsOn.isBefore(LocalDate.now(clock))
                && saved.stream().anyMatch(targets -> !targets.getStartsOn().isAfter(startsOn))) {
            throw new InvalidRequestException(
                    "startsOn must be today or later, because " + startsOn + " already has targets");
        }
        HabitTargets targets = saved.stream()
                .filter(item -> item.getStartsOn().equals(startsOn))
                .findFirst()
                .orElseGet(() -> new HabitTargets(startsOn));
        targets.setDailySteps(request.dailySteps());
        targets.getSleep().keySet().retainAll(request.sleep().keySet());
        request.sleep().forEach((day, sleep) -> targets.getSleep().put(day, toMinute(day, sleep)));
        return toResponse(repository.save(targets));
    }

    private static SleepTarget toMinute(DayOfWeek day, SleepTarget sleep) {
        SleepTarget target = new SleepTarget(
                sleep.bedtime().truncatedTo(ChronoUnit.MINUTES),
                sleep.wakeTime().truncatedTo(ChronoUnit.MINUTES));
        if (target.bedtime().equals(target.wakeTime())) {
            throw new InvalidRequestException("bedtime and wakeTime must differ on " + day);
        }
        return target;
    }

    private static HabitTargetsResponse toResponse(HabitTargets targets) {
        Map<DayOfWeek, SleepTarget> weekdays = new TreeMap<>(targets.getSleep());
        return new HabitTargetsResponse(targets.getStartsOn(), weekdays, targets.getDailySteps());
    }
}
