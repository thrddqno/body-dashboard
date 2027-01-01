package com.antonio.bodydashboard.service.analytics;

import static org.assertj.core.api.Assertions.assertThat;

import com.antonio.bodydashboard.dto.HabitTargetsResponse;
import com.antonio.bodydashboard.dto.HabitsResponse.Day;
import com.antonio.bodydashboard.dto.HabitsResponse.Habit;
import com.antonio.bodydashboard.dto.HabitsResponse.Status;
import com.antonio.bodydashboard.dto.HabitsResponse.Trend;
import com.antonio.bodydashboard.dto.HabitsResponse.Type;
import com.antonio.bodydashboard.entity.DailyLog;
import com.antonio.bodydashboard.entity.LateReason;
import com.antonio.bodydashboard.entity.SleepTarget;
import com.antonio.bodydashboard.entity.Workout;
import com.antonio.bodydashboard.entity.WorkoutStatus;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.BiConsumer;
import org.junit.jupiter.api.Test;

class HabitServiceTest {

    /** A Sunday, so the last 7 days are one training week. */
    private static final LocalDate DATE = LocalDate.of(2026, 3, 15);

    private static final LocalDate TOMORROW = DATE.plusDays(1);

    private final Map<LocalDate, DailyLog> logs = new HashMap<>();
    private final List<HabitTargetsResponse> targets =
            new ArrayList<>(List.of(targets(LocalDate.of(2026, 1, 1), everyDay("23:00", "06:30"), 8000)));
    private final Map<LocalDate, String> schedule = new HashMap<>();
    private final List<Workout> workouts = new ArrayList<>();
    private LocalDate today = TOMORROW;

    @Test
    void aBedtimeIsLateOnlyPast60MinutesAndActiveFrom3Nights() {
        bedtimes(0, "00:01", "00:01", "00:00", "23:00");
        assertThat(habit(Type.LATE_BEDTIME).status()).isEqualTo(Status.CLEAR);
        assertThat(habit(Type.LATE_BEDTIME).current().days()).hasSize(2);

        bedtimes(0, "00:01", "00:01", "00:01", "23:00");
        logs.get(DATE).setLateReason(LateReason.CODING);
        Habit habit = habit(Type.LATE_BEDTIME);
        assertThat(habit.status()).isEqualTo(Status.ACTIVE);
        assertThat(habit.current().daysWithData()).isEqualTo(4);
        assertThat(habit.current().days().getLast())
                .isEqualTo(
                        Day.bedtime(DATE, DATE.atTime(0, 1), DATE.minusDays(1).atTime(23, 0), 61, LateReason.CODING));
        assertThat(habit.current().days().getFirst().lateReason()).isNull();
    }

    @Test
    void aBedtimeTargetAfterMidnightIsOnTheDayOfWakingUp() {
        targets.set(0, targets(LocalDate.of(2026, 1, 1), everyDay("00:30", "08:00"), null));
        // Before midnight is early, not 23 hours late.
        bedtimes(0, "23:30", "23:30", "01:30", "01:31");
        Habit habit = habit(Type.LATE_BEDTIME);
        assertThat(habit.status()).isEqualTo(Status.CLEAR);
        assertThat(habit.current().days()).extracting(Day::date).containsExactly(DATE.minusDays(3));
        assertThat(habit.current().days().getFirst().targetBedtime())
                .isEqualTo(DATE.minusDays(3).atTime(0, 30));
    }

    @Test
    void wakingEarlyOrLateIsIrregularFrom3Days() {
        wakes(0, "05:29", "07:31", "07:30", "05:30");
        assertThat(habit(Type.IRREGULAR_WAKE).status()).isEqualTo(Status.CLEAR);

        wakes(0, "05:29", "07:31", "07:31", "05:30");
        Habit habit = habit(Type.IRREGULAR_WAKE);
        assertThat(habit.status()).isEqualTo(Status.ACTIVE);
        assertThat(habit.current().days()).extracting(Day::minutesOff).containsExactly(61, 61, -61);
    }

    @Test
    void fewerThan4DaysAreNotEnoughHoweverBad() {
        bedtimes(0, "02:00", "02:00", "02:00");
        wakes(0, "10:00", "10:00", "10:00");
        steps(0, 1, 1, 1);
        for (Type type : List.of(Type.LATE_BEDTIME, Type.IRREGULAR_WAKE, Type.LOW_STEPS)) {
            assertThat(habit(type).status()).as(type.name()).isEqualTo(Status.NOT_ENOUGH_DATA);
            assertThat(habit(type).current().daysWithData()).isEqualTo(3);
            assertThat(habit(type).trend()).isEqualTo(Trend.UNKNOWN);
        }
    }

    @Test
    void withoutLogsNothingIsKnown() {
        for (Type type : Type.values()) {
            Habit habit = habit(type);
            assertThat(habit.status()).isEqualTo(Status.NOT_ENOUGH_DATA);
            assertThat(habit.trend()).isEqualTo(Trend.UNKNOWN);
            assertThat(habit.current().days()).isEmpty();
        }
    }

    @Test
    void shortSleepNeedsTwoNightsInARowAndOnlyThose() {
        sleep(0, 359, 359);
        Habit habit = habit(Type.SHORT_SLEEP);
        assertThat(habit.status()).isEqualTo(Status.ACTIVE);
        assertThat(habit.current().days())
                .containsExactly(Day.sleep(DATE.minusDays(1), 359, 360), Day.sleep(DATE, 359, 360));

        sleep(0, 359, 360, 359);
        assertThat(habit(Type.SHORT_SLEEP).status()).isEqualTo(Status.CLEAR);

        // A missing night between two short ones is unknown.
        sleep(0, 300, null, 300);
        assertThat(habit(Type.SHORT_SLEEP).status()).isEqualTo(Status.NOT_ENOUGH_DATA);
    }

    @Test
    void lowStepsNeed4DaysBelowTheTarget() {
        steps(0, 7999, 7999, 7999, 8000);
        assertThat(habit(Type.LOW_STEPS).status()).isEqualTo(Status.CLEAR);
        steps(0, 7999, 7999, 7999, 7999);
        assertThat(habit(Type.LOW_STEPS).status()).isEqualTo(Status.ACTIVE);
        assertThat(habit(Type.LOW_STEPS).current().days().getLast()).isEqualTo(Day.steps(DATE, 7999, 8000));
    }

    @Test
    void todayIsNotALowStepDayYet() {
        today = DATE;
        steps(0, 100, 7000, 7000, 7000, 8000);
        assertThat(habit(Type.LOW_STEPS).status()).isEqualTo(Status.CLEAR);
        assertThat(habit(Type.LOW_STEPS).current().daysWithData()).isEqualTo(4);
        steps(0, 8000, 7000, 7000, 7000, 8000);
        assertThat(habit(Type.LOW_STEPS).current().daysWithData()).isEqualTo(5);
    }

    @Test
    void daysBeforeAChangeKeepTheirOldTargets() {
        targets.add(targets(DATE.minusDays(1), everyDay("21:00", "06:30"), 10000));
        steps(0, 9000, 9000, 9000, 9000, 9000);
        assertThat(habit(Type.LOW_STEPS).current().days())
                .containsExactly(Day.steps(DATE.minusDays(1), 9000, 10000), Day.steps(DATE, 9000, 10000));
        bedtimes(0, "23:00", "23:00", "23:00", "23:00");
        assertThat(habit(Type.LATE_BEDTIME).current().days())
                .extracting(Day::date)
                .containsExactly(DATE.minusDays(1), DATE);
    }

    @Test
    void daysWithoutATargetAreUnknown() {
        targets.set(0, targets(DATE.minusDays(2), everyDay("23:00", "06:30"), 8000));
        steps(0, 100, 100, 100, 100, 100, 100, 100);
        assertThat(habit(Type.LOW_STEPS).current().daysWithData()).isEqualTo(3);
        assertThat(habit(Type.LOW_STEPS).status()).isEqualTo(Status.NOT_ENOUGH_DATA);
        targets.add(targets(DATE, Map.of(), null));
        assertThat(habit(Type.LOW_STEPS).current().daysWithData()).isEqualTo(2);
    }

    @Test
    void eachWeekdayHasItsOwnTarget() {
        Map<DayOfWeek, SleepTarget> sleep = everyDay("23:00", "06:30");
        sleep.put(DayOfWeek.SUNDAY, target("01:00", "09:00"));
        sleep.remove(DayOfWeek.SATURDAY);
        targets.set(0, targets(LocalDate.of(2026, 1, 1), sleep, null));
        bedtimes(0, "01:30", "01:30", "01:30", "01:30", "01:30");
        Habit habit = habit(Type.LATE_BEDTIME);
        assertThat(habit.current().daysWithData()).isEqualTo(4);
        assertThat(habit.current().days())
                .extracting(day -> day.date().getDayOfWeek())
                .containsExactly(DayOfWeek.WEDNESDAY, DayOfWeek.THURSDAY, DayOfWeek.FRIDAY);
    }

    @Test
    void missedWorkoutsCountUnlessMadeUpThatWeek() {
        LocalDate monday = DATE.minusDays(6);
        schedule.put(monday, "UPPER_A");
        schedule.put(monday.plusDays(1), "LOWER_A");
        schedule.put(monday.plusDays(2), "REST");
        schedule.put(monday.plusDays(3), "UPPER_B");
        workout(monday.plusDays(3), "UPPER_B", WorkoutStatus.COMPLETED);
        Habit habit = habit(Type.MISSED_WORKOUTS);
        assertThat(habit.status()).isEqualTo(Status.ACTIVE);
        assertThat(habit.trend()).isEqualTo(Trend.UNKNOWN);
        assertThat(habit.current().daysWithData()).isEqualTo(3);
        assertThat(habit.current().days())
                .containsExactly(Day.workout(monday, "UPPER_A"), Day.workout(monday.plusDays(1), "LOWER_A"));

        workout(monday.plusDays(4), "Upper A", WorkoutStatus.COMPLETED);
        assertThat(habit(Type.MISSED_WORKOUTS).status()).isEqualTo(Status.CLEAR);
        assertThat(habit(Type.MISSED_WORKOUTS).current().days())
                .containsExactly(Day.workout(monday.plusDays(1), "LOWER_A"));
    }

    @Test
    void aMakeUpCountsAcrossTheTwoWindowsButNotTheNextWeek() {
        // Wednesday, so the previous 7 days end on the Wednesday before.
        LocalDate wednesday = DATE.minusDays(4);
        LocalDate lastMonday = wednesday.minusDays(9);
        schedule.put(lastMonday, "UPPER_A");
        schedule.put(lastMonday.plusDays(1), "LOWER_A");
        workout(lastMonday.plusDays(4), "UPPER_A", WorkoutStatus.COMPLETED);
        workout(lastMonday.plusDays(7), "LOWER_A", WorkoutStatus.COMPLETED);
        Habit habit = HabitService.find(
                        wednesday, TOMORROW, List.of(), targets, new WorkoutSchedule(schedule, Map.of()), workouts)
                .habits()
                .getLast();
        assertThat(habit.previous().days()).containsExactly(Day.workout(lastMonday.plusDays(1), "LOWER_A"));
    }

    @Test
    void aWorkoutStillDueTodayIsNotMissed() {
        today = DATE;
        schedule.put(DATE, "UPPER_A");
        assertThat(habit(Type.MISSED_WORKOUTS).status()).isEqualTo(Status.NOT_ENOUGH_DATA);
    }

    @Test
    void theTrendComparesTheTwoWeeks() {
        int low = 100;
        int fine = 9000;
        steps(7, fine, fine, fine, fine);
        steps(0, fine, fine, fine, fine);
        assertThat(habit(Type.LOW_STEPS).trend()).isNull();

        steps(0, low, low, low, low);
        assertThat(habit(Type.LOW_STEPS).trend()).isEqualTo(Trend.NEW);

        steps(7, low, low, low, low);
        assertThat(habit(Type.LOW_STEPS).trend()).isEqualTo(Trend.CONTINUING);

        steps(7, low, low, low, low, low, low);
        steps(0, low, low, low, low, fine, fine);
        assertThat(habit(Type.LOW_STEPS).trend()).isEqualTo(Trend.IMPROVING);

        // Fewer low days only because fewer were recorded.
        steps(0, low, low, low, low);
        assertThat(habit(Type.LOW_STEPS).trend()).isEqualTo(Trend.CONTINUING);

        steps(0, fine, fine, fine, fine);
        assertThat(habit(Type.LOW_STEPS).trend()).isEqualTo(Trend.RESOLVED);
        assertThat(habit(Type.LOW_STEPS).previous().days()).hasSize(6);

        steps(0, fine, fine, fine);
        assertThat(habit(Type.LOW_STEPS).trend()).isEqualTo(Trend.UNKNOWN);
    }

    private Habit habit(Type type) {
        List<DailyLog> sorted = logs.values().stream()
                .sorted((a, b) -> a.getDate().compareTo(b.getDate()))
                .toList();
        return HabitService.find(DATE, today, sorted, targets, new WorkoutSchedule(schedule, Map.of()), workouts)
                .habits()
                .stream()
                .filter(habit -> habit.type() == type)
                .findFirst()
                .orElseThrow();
    }

    private void bedtimes(int daysAgo, String... clocks) {
        fill(daysAgo, clocks, (log, clock) -> {
            LocalTime time = LocalTime.parse(clock);
            LocalDate night = time.isAfter(LocalTime.NOON) ? log.getDate().minusDays(1) : log.getDate();
            log.setSleepStart(night.atTime(time));
        });
    }

    private void wakes(int daysAgo, String... clocks) {
        fill(daysAgo, clocks, (log, clock) -> log.setWakeTime(log.getDate().atTime(LocalTime.parse(clock))));
    }

    private void sleep(int daysAgo, Integer... minutes) {
        fill(daysAgo, minutes, DailyLog::setSleepMinutes);
    }

    private void steps(int daysAgo, Integer... steps) {
        fill(daysAgo, Arrays.copyOf(steps, 7), DailyLog::setSteps);
    }

    /** Newest first, starting that many days before {@code DATE}. */
    private <T> void fill(int daysAgo, T[] values, BiConsumer<DailyLog, T> set) {
        for (int i = 0; i < values.length; i++) {
            DailyLog log = logs.computeIfAbsent(DATE.minusDays(daysAgo + i), HabitServiceTest::log);
            set.accept(log, values[i]);
        }
    }

    private static DailyLog log(LocalDate date) {
        DailyLog log = new DailyLog();
        log.setDate(date);
        return log;
    }

    private void workout(LocalDate date, String type, WorkoutStatus status) {
        Workout workout = new Workout();
        workout.setDate(date);
        workout.setWorkoutType(type);
        workout.setStatus(status);
        workouts.add(workout);
    }

    private static HabitTargetsResponse targets(
            LocalDate startsOn, Map<DayOfWeek, SleepTarget> sleep, Integer dailySteps) {
        return new HabitTargetsResponse(startsOn, sleep, dailySteps);
    }

    private static SleepTarget target(String bedtime, String wakeTime) {
        return new SleepTarget(LocalTime.parse(bedtime), LocalTime.parse(wakeTime));
    }

    private static Map<DayOfWeek, SleepTarget> everyDay(String bedtime, String wakeTime) {
        Map<DayOfWeek, SleepTarget> sleep = new EnumMap<>(DayOfWeek.class);
        Arrays.stream(DayOfWeek.values()).forEach(day -> sleep.put(day, target(bedtime, wakeTime)));
        return sleep;
    }
}
