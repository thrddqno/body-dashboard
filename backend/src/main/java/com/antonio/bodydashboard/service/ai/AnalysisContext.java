package com.antonio.bodydashboard.service.ai;

import com.antonio.bodydashboard.dto.DataGap;
import com.antonio.bodydashboard.entity.EnergyLevel;
import com.antonio.bodydashboard.entity.MissedReason;
import com.antonio.bodydashboard.entity.WorkoutStatus;
import java.math.BigDecimal;
import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public record AnalysisContext(
        Instant generatedAt,
        Today today,
        Period currentWeek,
        BodyFacts body,
        RecoveryFacts recovery,
        TrainingFacts training,
        ReadinessFacts readiness,
        List<RecentDailyLog> recentDailyLogs,
        List<RecentWorkout> recentWorkouts,
        List<MissedWorkout> reportedMissedReasons,
        List<RecentActivity> recentActivities,
        List<UpcomingWorkout> upcomingWorkouts,
        List<DataGap> dataGaps) {

    public AnalysisContext {
        generatedAt = generatedAt == null ? Instant.now() : generatedAt;
        recentDailyLogs = recentDailyLogs == null ? List.of() : List.copyOf(recentDailyLogs);
        recentWorkouts = recentWorkouts == null ? List.of() : List.copyOf(recentWorkouts);
        reportedMissedReasons = reportedMissedReasons == null ? List.of() : List.copyOf(reportedMissedReasons);
        recentActivities = recentActivities == null ? List.of() : List.copyOf(recentActivities);
        upcomingWorkouts = upcomingWorkouts == null ? List.of() : List.copyOf(upcomingWorkouts);
        dataGaps = dataGaps == null ? List.of() : List.copyOf(dataGaps);
    }

    /** The local day. Weekdays are spelled out so the AI never has to work them out from a date. */
    public record Today(LocalDate date, DayOfWeek weekday) {}

    public record Period(LocalDate start, LocalDate end) {}

    public record BodyFacts(
            BigDecimal latestWeightKg,
            LocalDate latestWeightDate,
            BigDecimal sevenDayWeightChangeKg,
            BigDecimal thirtyDayWeightChangeKg) {}

    public record RecoveryFacts(
            LocalDate periodStart,
            LocalDate periodEnd,
            BigDecimal averageSleepHours,
            Integer averageSteps,
            long daysWithReportedEnergy) {}

    public record TrainingFacts(
            LocalDate weekStart,
            LocalDate weekEnd,
            long completedWorkoutsThisWeek,
            long missedWorkoutsThisWeek,
            long madeUpWorkoutsThisWeek,
            long extraWorkoutsThisWeek,
            BigDecimal adherencePercentage,
            List<WorkoutVolumeFact> workoutVolumes,
            List<PersonalRecordFact> personalRecords) {

        public TrainingFacts {
            workoutVolumes = workoutVolumes == null ? List.of() : List.copyOf(workoutVolumes);
            personalRecords = personalRecords == null ? List.of() : List.copyOf(personalRecords);
        }
    }

    public record WorkoutVolumeFact(Long workoutId, LocalDate date, String workoutType, BigDecimal totalVolume) {}

    public record PersonalRecordFact(
            String exerciseName,
            BigDecimal highestWeightKg,
            Integer repsAtHighestWeight,
            BigDecimal highestSetVolume,
            BigDecimal highestWorkoutExerciseVolume) {}

    public record ReadinessFacts(String verdict, boolean sufficientData, List<String> factors) {

        public ReadinessFacts {
            factors = factors == null ? List.of() : List.copyOf(factors);
        }
    }

    public record RecentDailyLog(
            LocalDate date,
            BigDecimal sleepHours,
            Integer steps,
            EnergyLevel energy,
            String painNotes,
            String recoveryNotes) {}

    public record RecentWorkout(Long id, LocalDate date, String workoutType, WorkoutStatus status, String notes) {}

    /**
     * A missed workout with the reason the user gave, beside the night before it.
     *
     * @param timesReported how often this reason is in the list
     */
    public record MissedWorkout(
            LocalDate date,
            DayOfWeek weekday,
            String workoutType,
            MissedReason reason,
            long timesReported,
            BigDecimal sleepHours,
            LocalDateTime sleepStart,
            LocalDateTime wakeTime) {}

    /** Done outside the gym, so it is in none of the workout numbers. */
    public record RecentActivity(LocalDate date, DayOfWeek weekday, String name, Integer minutes, String note) {}

    public record UpcomingWorkout(LocalDate date, DayOfWeek weekday, String workoutType) {}
}
