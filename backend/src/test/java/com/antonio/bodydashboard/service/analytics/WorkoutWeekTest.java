package com.antonio.bodydashboard.service.analytics;

import static org.assertj.core.api.Assertions.assertThat;

import com.antonio.bodydashboard.dto.DashboardResponse.DayStatus;
import com.antonio.bodydashboard.entity.Workout;
import com.antonio.bodydashboard.entity.WorkoutStatus;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.Test;

class WorkoutWeekTest {

    private static final LocalDate TODAY = LocalDate.of(2026, 9, 9);
    private static final LocalDate PAST = TODAY.minusDays(1);
    private static final LocalDate FUTURE = TODAY.plusDays(1);

    @Test
    void recordedTrainingWinsOverSchedule() {
        assertThat(status(PAST, "REST", workout("UPPER_A", WorkoutStatus.COMPLETED)))
                .isEqualTo(DayStatus.DONE);
        assertThat(status(FUTURE, "UPPER_A", workout("UPPER_A", WorkoutStatus.MISSED)))
                .isEqualTo(DayStatus.MISSED);
        assertThat(status(TODAY, null, workout("UPPER_A", WorkoutStatus.PLANNED)))
                .isEqualTo(DayStatus.TODAY);
    }

    @Test
    void pastPlannedTrainingIsMissed() {
        assertThat(status(PAST, null, workout("UPPER_A", WorkoutStatus.PLANNED)))
                .isEqualTo(DayStatus.MISSED);
        assertThat(status(PAST, "UPPER_A")).isEqualTo(DayStatus.MISSED);
    }

    @Test
    void restPlanOrRestRecordIsRestIgnoringCaseAndWhitespace() {
        assertThat(status(PAST, " rest ")).isEqualTo(DayStatus.REST);
        assertThat(status(PAST, "ACTIVE_RECOVERY", workout("ACTIVE_RECOVERY", WorkoutStatus.PLANNED)))
                .isEqualTo(DayStatus.REST);
        assertThat(status(FUTURE, null, workout("Rest", WorkoutStatus.COMPLETED)))
                .isEqualTo(DayStatus.REST);
    }

    @Test
    void unscheduledDayWithoutRecordsHasNoPlan() {
        assertThat(status(TODAY, null)).isEqualTo(DayStatus.NO_PLAN);
    }

    @Test
    void scheduledTrainingIsTodayOrPlannedByDate() {
        assertThat(status(TODAY, "LOWER_A")).isEqualTo(DayStatus.TODAY);
        assertThat(status(FUTURE, "LOWER_A")).isEqualTo(DayStatus.PLANNED);
    }

    private static DayStatus status(LocalDate date, String scheduledType, Workout... records) {
        return WorkoutWeek.status(date, TODAY, scheduledType, List.of(records));
    }

    private static Workout workout(String type, WorkoutStatus status) {
        Workout workout = new Workout();
        workout.setWorkoutType(type);
        workout.setStatus(status);
        return workout;
    }
}
