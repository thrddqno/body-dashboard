package com.antonio.bodydashboard.service.analytics;

import com.antonio.bodydashboard.dto.HabitTargetsResponse;
import com.antonio.bodydashboard.dto.HabitsResponse;
import com.antonio.bodydashboard.dto.HabitsResponse.Day;
import com.antonio.bodydashboard.dto.HabitsResponse.Habit;
import com.antonio.bodydashboard.dto.HabitsResponse.Status;
import com.antonio.bodydashboard.dto.HabitsResponse.Trend;
import com.antonio.bodydashboard.dto.HabitsResponse.Type;
import com.antonio.bodydashboard.dto.HabitsResponse.Week;
import com.antonio.bodydashboard.entity.DailyLog;
import com.antonio.bodydashboard.entity.SleepTarget;
import com.antonio.bodydashboard.entity.Workout;
import com.antonio.bodydashboard.exception.InvalidRequestException;
import com.antonio.bodydashboard.repository.DailyLogRepository;
import com.antonio.bodydashboard.repository.WorkoutRepository;
import com.antonio.bodydashboard.service.HabitTargetsService;
import com.antonio.bodydashboard.service.TrainingPlanService;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Finds repeated habits. A day without a value or a target is unknown, and never counts as bad. */
@Service
public class HabitService {

    private static final int WINDOW_DAYS = 7;
    private static final int MIN_DAYS_WITH_DATA = 4;
    private static final int MINUTES_OFF = 60;

    private static final int LATE_BEDTIMES = 3;
    private static final int IRREGULAR_WAKES = 3;
    private static final int LOW_STEP_DAYS = 4;
    private static final int MISSED_WORKOUTS = 2;
    private static final int SHORT_SLEEP_MINUTES = 360;

    private final Clock clock;
    private final DailyLogRepository dailyLogRepository;
    private final WorkoutRepository workoutRepository;
    private final TrainingPlanService trainingPlanService;
    private final HabitTargetsService habitTargetsService;

    public HabitService(
            Clock clock,
            DailyLogRepository dailyLogRepository,
            WorkoutRepository workoutRepository,
            TrainingPlanService trainingPlanService,
            HabitTargetsService habitTargetsService) {
        this.clock = clock;
        this.dailyLogRepository = dailyLogRepository;
        this.workoutRepository = workoutRepository;
        this.trainingPlanService = trainingPlanService;
        this.habitTargetsService = habitTargetsService;
    }

    @Transactional(readOnly = true)
    public HabitsResponse today() {
        return find(LocalDate.now(clock));
    }

    @Transactional(readOnly = true)
    public HabitsResponse find(LocalDate date) {
        LocalDate today = LocalDate.now(clock);
        if (date.isAfter(today)) {
            throw new InvalidRequestException("date must not be after today, " + today);
        }
        LocalDate first = date.minusDays(2 * WINDOW_DAYS - 1);
        LocalDate firstMonday = WeekRange.containing(first).start();
        return find(
                date,
                today,
                dailyLogRepository.findByDateBetweenOrderByDateAsc(first, date),
                habitTargetsService.getAll(),
                trainingPlanService.scheduledWorkoutTypes(firstMonday, date),
                workoutRepository.findByDateBetweenOrderByDateAscCreatedAtAsc(firstMonday, date));
    }

    static HabitsResponse find(
            LocalDate date,
            LocalDate today,
            List<DailyLog> logs,
            List<HabitTargetsResponse> targets,
            Map<LocalDate, String> schedule,
            List<Workout> workouts) {
        Map<LocalDate, DailyLog> byDate = logs.stream().collect(Collectors.toMap(DailyLog::getDate, log -> log));
        List<Judged> bedtimes = new ArrayList<>();
        List<Judged> wakes = new ArrayList<>();
        List<Judged> nights = new ArrayList<>();
        List<Judged> steps = new ArrayList<>();
        for (LocalDate day = date.minusDays(2 * WINDOW_DAYS - 1); !day.isAfter(date); day = day.plusDays(1)) {
            DailyLog log = byDate.get(day);
            if (log == null) {
                continue;
            }
            Optional<HabitTargetsResponse> target = targetsOn(targets, day);
            SleepTarget sleep =
                    target.map(HabitTargetsResponse::sleep).orElse(Map.of()).get(day.getDayOfWeek());
            if (sleep != null && log.getSleepStart() != null) {
                bedtimes.add(bedtime(log, sleep));
            }
            if (sleep != null && log.getWakeTime() != null) {
                wakes.add(wake(log, sleep));
            }
            if (log.getSleepMinutes() != null) {
                nights.add(new Judged(
                        log.getSleepMinutes() < SHORT_SLEEP_MINUTES,
                        Day.sleep(day, log.getSleepMinutes(), SHORT_SLEEP_MINUTES)));
            }
            Integer stepTarget = target.map(HabitTargetsResponse::dailySteps).orElse(null);
            if (stepTarget != null && log.getSteps() != null) {
                boolean low = log.getSteps() < stepTarget;
                // Today is not over, so a low number says nothing yet.
                if (!low || day.isBefore(today)) {
                    steps.add(new Judged(low, Day.steps(day, log.getSteps(), stepTarget)));
                }
            }
        }
        List<Judged> training = training(date, today, schedule, workouts);
        return new HabitsResponse(
                date,
                List.of(
                        habit(Type.LATE_BEDTIME, date, window -> repeated(window, bedtimes, LATE_BEDTIMES)),
                        habit(Type.IRREGULAR_WAKE, date, window -> repeated(window, wakes, IRREGULAR_WAKES)),
                        habit(Type.SHORT_SLEEP, date, window -> shortSleep(window, nights)),
                        habit(Type.LOW_STEPS, date, window -> repeated(window, steps, LOW_STEP_DAYS)),
                        habit(Type.MISSED_WORKOUTS, date, window -> missedWorkouts(window, training))));
    }

    /** A day with a value and a target, and whether it counts toward the habit. */
    private record Judged(boolean flagged, Day day) {}

    private record Window(LocalDate from, LocalDate to) {
        List<Judged> of(List<Judged> days) {
            return days.stream()
                    .filter(item -> !item.day().date().isBefore(from)
                            && !item.day().date().isAfter(to))
                    .toList();
        }

        Week week(Status status, List<Judged> data, List<Day> flagged) {
            return new Week(from, to, status, data.size(), flagged);
        }
    }

    /** The latest set that started by that day. {@code targets} are oldest first. */
    static Optional<HabitTargetsResponse> targetsOn(List<HabitTargetsResponse> targets, LocalDate date) {
        return targets.stream().filter(item -> !item.startsOn().isAfter(date)).reduce((older, newer) -> newer);
    }

    /** The check-in asks for a reason by the same rule, in utils/sleep.ts. */
    public static boolean isLateBedtime(List<HabitTargetsResponse> targets, LocalDate date, LocalDateTime sleepStart) {
        return targetsOn(targets, date)
                .map(target -> target.sleep().get(date.getDayOfWeek()))
                .filter(sleep -> isLate(minutesAfter(sleep.bedtimeFor(date), sleepStart)))
                .isPresent();
    }

    private static boolean isLate(int minutesPastTarget) {
        return minutesPastTarget > MINUTES_OFF;
    }

    private static Judged bedtime(DailyLog log, SleepTarget sleep) {
        LocalDateTime target = sleep.bedtimeFor(log.getDate());
        int off = minutesAfter(target, log.getSleepStart());
        return new Judged(
                isLate(off), Day.bedtime(log.getDate(), log.getSleepStart(), target, off, log.getLateReason()));
    }

    private static Judged wake(DailyLog log, SleepTarget sleep) {
        LocalDateTime target = log.getDate().atTime(sleep.wakeTime());
        int off = minutesAfter(target, log.getWakeTime());
        return new Judged(Math.abs(off) > MINUTES_OFF, Day.wake(log.getDate(), log.getWakeTime(), target, off));
    }

    private static int minutesAfter(LocalDateTime target, LocalDateTime actual) {
        return (int) Duration.between(target, actual).toMinutes();
    }

    /** Scheduled days that are over, by the same make-up rule as the weekly numbers, with what is known by {@code date}. */
    private static List<Judged> training(
            LocalDate date, LocalDate today, Map<LocalDate, String> schedule, List<Workout> workouts) {
        List<Judged> days = new ArrayList<>();
        LocalDate monday =
                WeekRange.containing(date.minusDays(2 * WINDOW_DAYS - 1)).start();
        for (; !monday.isAfter(date); monday = monday.plusWeeks(1)) {
            LocalDate sunday = monday.plusDays(6);
            WorkoutWeek.Counts counts =
                    WorkoutWeek.count(monday, sunday.isAfter(date) ? date : sunday, today, schedule, workouts);
            counts.due()
                    .forEach((day, type) -> days.add(new Judged(counts.open().contains(day), Day.workout(day, type))));
        }
        return days;
    }

    private static Week repeated(Window window, List<Judged> all, int limit) {
        List<Judged> data = window.of(all);
        List<Day> flagged = flagged(data);
        Status status = data.size() < MIN_DAYS_WITH_DATA
                ? Status.NOT_ENOUGH_DATA
                : flagged.size() >= limit ? Status.ACTIVE : Status.CLEAR;
        return window.week(status, data, flagged);
    }

    /** Two nights in a row are enough, so it can be judged as soon as two neighbouring nights are recorded. */
    private static Week shortSleep(Window window, List<Judged> all) {
        List<Judged> data = window.of(all);
        Set<LocalDate> inARow = new HashSet<>();
        boolean neighbours = false;
        for (int i = 1; i < data.size(); i++) {
            Judged before = data.get(i - 1);
            Judged night = data.get(i);
            if (!before.day().date().plusDays(1).equals(night.day().date())) {
                continue;
            }
            neighbours = true;
            if (before.flagged() && night.flagged()) {
                inARow.add(before.day().date());
                inARow.add(night.day().date());
            }
        }
        List<Day> flagged = data.stream()
                .map(Judged::day)
                .filter(day -> inARow.contains(day.date()))
                .toList();
        Status status = !neighbours ? Status.NOT_ENOUGH_DATA : flagged.isEmpty() ? Status.CLEAR : Status.ACTIVE;
        return window.week(status, data, flagged);
    }

    private static Week missedWorkouts(Window window, List<Judged> all) {
        List<Judged> due = window.of(all);
        List<Day> missed = flagged(due);
        Status status = due.isEmpty()
                ? Status.NOT_ENOUGH_DATA
                : missed.size() >= MISSED_WORKOUTS ? Status.ACTIVE : Status.CLEAR;
        return window.week(status, due, missed);
    }

    private static List<Day> flagged(List<Judged> data) {
        return data.stream().filter(Judged::flagged).map(Judged::day).toList();
    }

    private static Habit habit(Type type, LocalDate date, Function<Window, Week> judge) {
        LocalDate from = date.minusDays(WINDOW_DAYS - 1);
        Week current = judge.apply(new Window(from, date));
        Week previous = judge.apply(new Window(from.minusDays(WINDOW_DAYS), from.minusDays(1)));
        return new Habit(type, current.status(), trend(previous, current), current, previous);
    }

    private static Trend trend(Week previous, Week current) {
        if (previous.status() == Status.NOT_ENOUGH_DATA || current.status() == Status.NOT_ENOUGH_DATA) {
            return Trend.UNKNOWN;
        }
        boolean was = previous.status() == Status.ACTIVE;
        if (current.status() == Status.CLEAR) {
            return was ? Trend.RESOLVED : null;
        }
        if (!was) {
            return Trend.NEW;
        }
        int before = previous.days().size();
        int now = current.days().size();
        // The share too, so a week with fewer recorded days does not look better than it was.
        return now < before && now * previous.daysWithData() < before * current.daysWithData()
                ? Trend.IMPROVING
                : Trend.CONTINUING;
    }
}
