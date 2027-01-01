package com.antonio.bodydashboard.mcp;

import static org.assertj.core.api.Assertions.assertThat;

import com.antonio.bodydashboard.entity.ExerciseSet;
import com.antonio.bodydashboard.entity.MissedReason;
import com.antonio.bodydashboard.entity.Workout;
import com.antonio.bodydashboard.entity.WorkoutExercise;
import com.antonio.bodydashboard.entity.WorkoutStatus;
import com.antonio.bodydashboard.repository.MissedReasonRepository;
import com.antonio.bodydashboard.repository.WeeklyAiAnalysisRepository;
import com.antonio.bodydashboard.repository.WorkoutRepository;
import com.antonio.bodydashboard.service.MissedReasonService;
import io.modelcontextprotocol.client.McpClient;
import io.modelcontextprotocol.client.McpSyncClient;
import io.modelcontextprotocol.client.transport.HttpClientStreamableHttpTransport;
import io.modelcontextprotocol.spec.McpSchema;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.ActiveProfiles;

/** Calls the tools over HTTP, because only the server itself checks an answer against the tool's output schema. */
@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {"spring.ai.mcp.server.enabled=true", "spring.ai.mcp.server.annotation-scanner.enabled=true"})
@ActiveProfiles("test")
class McpNullFieldsTest {

    @LocalServerPort
    private int port;

    @Autowired
    private WorkoutRepository workoutRepository;

    @Autowired
    private WeeklyAiAnalysisRepository analysisRepository;

    @Autowired
    private MissedReasonRepository missedReasonRepository;

    @Autowired
    private MissedReasonService missedReasonService;

    @BeforeEach
    void setUp() {
        missedReasonRepository.deleteAll();
        workoutRepository.deleteAll();
        analysisRepository.deleteAll();
    }

    @Test
    void workoutsWithoutDurationNotesOrRirAreReadAsNull() {
        Workout workout = new Workout();
        workout.setDate(LocalDate.of(2026, 9, 6));
        workout.setWorkoutType("FULLBODY");
        workout.setStatus(WorkoutStatus.COMPLETED);
        WorkoutExercise exercise = new WorkoutExercise();
        exercise.setExerciseName("Leg Press");
        exercise.setOrderIndex(1);
        ExerciseSet set = new ExerciseSet();
        set.setSetNumber(1);
        set.setWeightKg(new BigDecimal("175"));
        set.setReps(12);
        exercise.addSet(set);
        workout.addExercise(exercise);
        workoutRepository.save(workout);

        Map<String, Object> range = call("get_workouts", Map.of("from", "2026-08-31", "to", "2026-09-06"));
        Map<String, Object> day = call("get_workout_by_date", Map.of("date", "2026-09-06"));

        assertThat(range.get("workouts")).isEqualTo(day.get("workouts"));
        Map<String, Object> read = first(range, "workouts");
        assertThat(read).containsEntry("durationMinutes", null).containsEntry("notes", null);
        assertThat(first(first(read, "exercises"), "sets")).containsEntry("rir", null);
    }

    @Test
    void missedDaysGiveTheirReasonWithOrWithoutARecord() {
        // A Monday, a gym day in the schedule the database starts with.
        missedReasonService.save(LocalDate.of(2026, 8, 31), MissedReason.NO_TIME);

        Map<String, Object> range = call("get_workouts", Map.of("from", "2026-08-31", "to", "2026-09-01"));
        assertThat(range.get("workouts")).isEqualTo(List.of());
        assertThat(range.get("missedReasons"))
                .isEqualTo(List.of(Map.of("date", "2026-08-31", "workoutType", "UPPER_A", "reason", "NO_TIME")));
        assertThat(call("get_workout_by_date", Map.of("date", "2026-08-31"))).containsEntry("missedReason", "NO_TIME");
        assertThat(call("get_workout_by_date", Map.of("date", "2026-09-01"))).containsEntry("missedReason", null);
    }

    @Test
    void planExercisesWithoutDetailsAreReadAsNull() {
        // A Tuesday of the schedule the database starts with.
        Map<String, Object> plan = map(call("get_training_plan", Map.of("date", "2026-09-01")), "plan");

        assertThat(first(plan, "exercises"))
                .containsEntry("setPrescription", "3 sets")
                .containsEntry("sets", null)
                .containsEntry("reps", null)
                .containsEntry("rest", null)
                .containsEntry("rir", null)
                .containsEntry("notes", null);
    }

    @Test
    void answersWithNothingRecordedAreReadAsNull() {
        assertThat(call("get_latest_analysis", Map.of())).containsEntry("analysis", null);
        assertThat(call("get_training_plan", Map.of("date", "1960-01-01"))).containsEntry("plan", null);
        assertThat(call("get_weekly_workout_summary", Map.of("weekStart", "2199-01-07")))
                .containsEntry("adherencePercentage", null);
    }

    private Map<String, Object> call(String tool, Map<String, Object> arguments) {
        try (McpSyncClient client = McpClient.sync(HttpClientStreamableHttpTransport.builder("http://localhost:" + port)
                        .endpoint("/mcp")
                        .build())
                .build()) {
            client.initialize();
            McpSchema.CallToolResult result = client.callTool(
                    McpSchema.CallToolRequest.builder(tool).arguments(arguments).build());
            assertThat(result.isError()).as("%s: %s", tool, result.content()).isNotEqualTo(true);
            return asMap(result.structuredContent());
        }
    }

    private static Map<String, Object> first(Map<String, Object> parent, String field) {
        return asMap(((List<?>) parent.get(field)).getFirst());
    }

    private static Map<String, Object> map(Map<String, Object> parent, String field) {
        return asMap(parent.get(field));
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> asMap(Object value) {
        return (Map<String, Object>) value;
    }
}
