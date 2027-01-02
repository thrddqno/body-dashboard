package com.antonio.bodydashboard.service.analytics;

import com.antonio.bodydashboard.dto.DashboardResponse.DayStatus;
import com.antonio.bodydashboard.entity.Workout;
import com.antonio.bodydashboard.entity.WorkoutStatus;
import com.antonio.bodydashboard.service.RoutineService;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

/** The one rule for each day's status and for what counts as done in a week. The phone repeats it in rules.ts. */
public final class WorkoutWeek {
    private static final Set<String> REST_TYPES = Set.of("rest", "activerecovery");

    private WorkoutWeek() {}

    /**
     * @param scheduled how many workouts the week holds. A moved one counts once, on its new day
     * @param done scheduled workouts done, on their day or made up later that week
     * @param missed scheduled days that passed without a workout, also when made up later
     * @param madeUp how many of the missed ones were made up. They are in both numbers above
     * @param extra finished workouts beyond the schedule
     * @param due what each scheduled day that is done or missed was meant to hold
     * @param open the missed days that were not made up
     */
    public record Counts(
            long scheduled,
            long done,
            long missed,
            long madeUp,
            long extra,
            Map<LocalDate, String> due,
            Set<LocalDate> open) {

        /** Compared with the days that are already done or missed, so days still to come do not lower it. */
        public Optional<BigDecimal> percentDone() {
            long due = done - madeUp + missed;
            return due == 0
                    ? Optional.empty()
                    : Optional.of(
                            BigDecimal.valueOf(done * 100).divide(BigDecimal.valueOf(due), 2, RoundingMode.HALF_UP));
        }
    }

    /**
     * A finished workout first counts for its own day. One its day does not need makes up the earliest missed day of
     * the same routine before it, and otherwise is an extra.
     *
     * @param workouts oldest first
     */
    public static Counts count(
            LocalDate start, LocalDate end, LocalDate today, WorkoutSchedule schedule, List<Workout> workouts) {
        Map<LocalDate, List<Workout>> byDate = workouts.stream().collect(Collectors.groupingBy(Workout::getDate));
        Map<LocalDate, String> due = new LinkedHashMap<>();
        Map<LocalDate, String> open = new LinkedHashMap<>();
        long onTheirDay = 0;
        long toDo = 0;
        long missed = 0;
        long madeUp = 0;
        long extra = 0;
        for (LocalDate date = start; !date.isAfter(end); date = date.plusDays(1)) {
            List<Workout> records = byDate.getOrDefault(date, List.of());
            String scheduledType = schedule.types().get(date);
            DayStatus status = status(date, today, schedule, records);
            if (status == DayStatus.TODAY || status == DayStatus.PLANNED) {
                toDo++;
            }
            if (status == DayStatus.MISSED) {
                missed++;
                String type = workoutType(scheduledType, records);
                due.put(date, type);
                open.put(date, routineKey(type));
            }
            if (status != DayStatus.DONE) {
                continue;
            }
            List<String> finished = records.stream()
                    .filter(record -> !isRest(record.getWorkoutType()) && record.getStatus() == WorkoutStatus.COMPLETED)
                    .map(record -> routineKey(record.getWorkoutType()))
                    .collect(Collectors.toCollection(ArrayList::new));
            String planned = plannedType(scheduledType, records);
            if (planned != null && !isRest(planned)) {
                onTheirDay++;
                due.put(date, planned);
                if (!finished.remove(routineKey(planned))) {
                    finished.removeFirst();
                }
            }
            for (String routine : finished) {
                // Removes the earliest one only.
                if (open.values().remove(routine)) {
                    madeUp++;
                } else {
                    extra++;
                }
            }
        }
        return new Counts(onTheirDay + missed + toDo, onTheirDay + madeUp, missed, madeUp, extra, due, open.keySet());
    }

    /** The missed days that can still move: gym days of the schedule that were not made up, and never a moved one. */
    public static Set<LocalDate> movable(LocalDate today, WorkoutSchedule schedule, List<Workout> workouts) {
        WeekRange week = WeekRange.containing(today);
        return count(week.start(), week.end(), today, schedule, workouts).open().stream()
                .filter(date -> schedule.types().get(date) != null
                        && !isRest(schedule.types().get(date)))
                .filter(date -> schedule.movedFrom(date) == null)
                .collect(Collectors.toSet());
    }

    /** The first rest day after today in this week with nothing recorded, where a missed workout can go. */
    public static Optional<LocalDate> freeDay(LocalDate today, WorkoutSchedule schedule, List<Workout> workouts) {
        return today.plusDays(1)
                .datesUntil(WeekRange.containing(today).end().plusDays(1))
                .filter(date -> isRest(schedule.types().get(date)))
                .filter(date -> schedule.movedTo(date) == null)
                .filter(date ->
                        workouts.stream().noneMatch(workout -> workout.getDate().equals(date)))
                .findFirst();
    }

    /** Whatever else is recorded, a day whose workout moved away is only that. */
    public static DayStatus status(LocalDate date, LocalDate today, WorkoutSchedule schedule, List<Workout> records) {
        return schedule.moves().containsKey(date)
                ? DayStatus.MOVED
                : status(date, today, schedule.types().get(date), records);
    }

    /**
     * Status of one scheduled day: recorded training wins (completed, then missed, then planned),
     * then a rest plan or rest record, then the schedule relative to today.
     */
    public static DayStatus status(LocalDate date, LocalDate today, String scheduledType, List<Workout> records) {
        if (firstTraining(records, WorkoutStatus.COMPLETED).isPresent()) {
            return DayStatus.DONE;
        }
        if (firstTraining(records, WorkoutStatus.MISSED).isPresent()) {
            return DayStatus.MISSED;
        }
        boolean hasPlannedTraining =
                firstTraining(records, WorkoutStatus.PLANNED).isPresent();
        if (!hasPlannedTraining) {
            if (isRest(scheduledType) || records.stream().anyMatch(record -> isRest(record.getWorkoutType()))) {
                return DayStatus.REST;
            }
            if (scheduledType == null) {
                return DayStatus.NO_PLAN;
            }
        }
        if (date.isBefore(today)) {
            return DayStatus.MISSED;
        }
        return date.equals(today) ? DayStatus.TODAY : DayStatus.PLANNED;
    }

    public static Optional<Workout> firstTraining(List<Workout> records, WorkoutStatus status) {
        return records.stream()
                .filter(record -> !isRest(record.getWorkoutType()) && record.getStatus() == status)
                .findFirst();
    }

    /** What the day was meant to hold: a planned record, or else the schedule. */
    public static String plannedType(String scheduledType, List<Workout> records) {
        return firstTraining(records, WorkoutStatus.PLANNED)
                .map(Workout::getWorkoutType)
                .orElse(scheduledType);
    }

    /** What the day shows: recorded training, then the schedule, then any other record. */
    public static String workoutType(String scheduledType, List<Workout> records) {
        return records.stream()
                .filter(record -> !isRest(record.getWorkoutType()))
                .findFirst()
                .map(Workout::getWorkoutType)
                .or(() -> Optional.ofNullable(scheduledType))
                .or(() -> records.stream().findFirst().map(Workout::getWorkoutType))
                .orElse(null);
    }

    /** An easy walk (ACTIVE_RECOVERY) is no gym day either, so it never counts as done or missed. */
    public static boolean isRest(String workoutType) {
        return REST_TYPES.contains(routineKey(workoutType));
    }

    private static String routineKey(String workoutType) {
        return workoutType == null ? "" : RoutineService.nameKey(workoutType);
    }
}
