package com.antonio.bodydashboard.mcp;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.antonio.bodydashboard.dto.BodyMetricRequest;
import com.antonio.bodydashboard.dto.DailyLogRequest;
import com.antonio.bodydashboard.dto.ExerciseSetRequest;
import com.antonio.bodydashboard.dto.WorkoutExerciseRequest;
import com.antonio.bodydashboard.dto.WorkoutRequest;
import com.antonio.bodydashboard.dto.WorkoutStatusUpdateRequest;
import com.antonio.bodydashboard.entity.LateReason;
import com.antonio.bodydashboard.entity.WorkoutStatus;
import io.modelcontextprotocol.server.McpSyncServer;
import java.math.BigDecimal;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpRequest.BodyPublishers;
import java.net.http.HttpResponse.BodyHandlers;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Transactional;

@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {"spring.ai.mcp.server.enabled=true", "spring.ai.mcp.server.annotation-scanner.enabled=true"})
@ActiveProfiles("test")
@Transactional
class RecordMcpToolsTest {
    @LocalServerPort
    int port;

    @Autowired
    RecordMcpTools tools;

    @Autowired
    McpSyncServer server;

    private final LocalDate date = LocalDate.of(2020, 1, 2);

    private WorkoutRequest workout(WorkoutStatus status, List<WorkoutExerciseRequest> exercises) {
        return new WorkoutRequest(date, "Upper", status, "Test", exercises, null);
    }

    @Test
    void createsReplacesAndCompletesWorkout() {
        var set = new ExerciseSetRequest(1, new BigDecimal("20"), 8, 2, false);
        var exercise = new WorkoutExerciseRequest("Press", 1, List.of(set));
        var saved = tools.createWorkout(workout(WorkoutStatus.PLANNED, List.of(exercise)));
        assertThat(saved.id()).isPositive();
        assertThat(saved.exercises()).hasSize(1);
        var updated = tools.updateWorkout(saved.id(), workout(WorkoutStatus.PLANNED, List.of()));
        assertThat(updated.exercises()).isEmpty();
        assertThat(tools.updateWorkoutStatus(saved.id(), new WorkoutStatusUpdateRequest(WorkoutStatus.COMPLETED))
                        .status())
                .isEqualTo(WorkoutStatus.COMPLETED);
        assertThatThrownBy(() -> tools.updateWorkout(saved.id(), workout(WorkoutStatus.PLANNED, List.of())))
                .hasMessage("Cannot update a workout that is already completed");
    }

    @Test
    void supportsRestDayAndRejectsMissingId() {
        var rest =
                tools.createWorkout(new WorkoutRequest(date, "Rest", WorkoutStatus.COMPLETED, null, List.of(), null));
        assertThat(rest.exercises()).isEmpty();
        assertThatThrownBy(() ->
                        tools.updateWorkoutStatus(Long.MAX_VALUE, new WorkoutStatusUpdateRequest(WorkoutStatus.MISSED)))
                .hasMessageContaining("Workout not found");
        assertThatThrownBy(() -> tools.updateWorkoutStatus(0L, new WorkoutStatusUpdateRequest(WorkoutStatus.MISSED)))
                .hasMessageContaining("positive");
    }

    @Test
    void keepsDailyFieldsItWasNotGivenAndEmptiesOnlyNamedOnes() {
        String day = date.plusDays(10).toString();
        tools.saveDailyLog(
                day, new DailyLogRequest(420, 5000, null, null, "Recovered", 2000, 120, null, null, null), null);

        var kept = tools.saveDailyLog(
                day, new DailyLogRequest(null, 0, null, null, " ", null, null, null, null, null), null);
        assertThat(kept.sleepMinutes()).isEqualTo(420);
        assertThat(kept.steps()).isZero();
        assertThat(kept.recoveryNotes()).isEqualTo("Recovered");
        assertThat(kept.estimatedCalories()).isEqualTo(2000);

        var cleared = tools.saveDailyLog(
                day,
                new DailyLogRequest(null, null, null, null, null, 1900, null, null, null, null),
                List.of("sleepMinutes", "recoveryNotes"));
        assertThat(cleared.sleepMinutes()).isNull();
        assertThat(cleared.recoveryNotes()).isNull();
        assertThat(cleared.steps()).isZero();
        assertThat(cleared.estimatedCalories()).isEqualTo(1900);
        assertThat(cleared.estimatedProteinGrams()).isEqualTo(120);
    }

    @Test
    void savesClearsAndChecksSleepTimes() {
        LocalDate day = date.plusDays(12);
        var start = day.minusDays(1).atTime(23, 30);
        var saved = tools.saveDailyLog(day.toString(), times(start, day.atTime(6, 0)), null);
        assertThat(saved.sleepMinutes()).isEqualTo(390);
        assertThat(tools.getDailyLogs(day.toString(), day.toString()).getFirst().sleepStart())
                .isEqualTo(start);

        assertThatThrownBy(() -> tools.saveDailyLog(day.toString(), times(null, start), null))
                .hasMessageContaining("wakeTime must be on 2020-01-14");
        assertThatThrownBy(() -> tools.saveDailyLog(day.toString(), times(day.atTime(6, 0), null), null))
                .hasMessage("wakeTime must be after sleepStart");

        var cleared = tools.saveDailyLog(day.toString(), times(null, null), List.of("sleepStart", "wakeTime"));
        assertThat(cleared.sleepStart()).isNull();
        assertThat(cleared.wakeTime()).isNull();
        assertThat(cleared.sleepMinutes()).isEqualTo(390);
    }

    @Test
    void savesAndClearsWhyABedtimeWasLate() {
        String day = date.plusDays(13).toString();
        var coding = new DailyLogRequest(null, null, null, null, null, null, null, null, null, LateReason.CODING);
        assertThat(tools.saveDailyLog(day, coding, null).lateReason()).isEqualTo(LateReason.CODING);
        assertThat(tools.saveDailyLog(day, times(null, null), null).lateReason())
                .isEqualTo(LateReason.CODING);
        assertThat(tools.getDailyLogs(day, day).getFirst().lateReason()).isEqualTo(LateReason.CODING);
        assertThat(tools.saveDailyLog(day, times(null, null), List.of("lateReason"))
                        .lateReason())
                .isNull();
    }

    private static DailyLogRequest times(LocalDateTime start, LocalDateTime wake) {
        return new DailyLogRequest(null, null, null, null, null, null, null, start, wake, null);
    }

    @Test
    void refusesUnclearDailyFieldsWithoutWriting() {
        String day = date.plusDays(11).toString();
        var steps = new DailyLogRequest(null, 5000, null, null, null, null, null, null, null, null);
        assertThatThrownBy(() -> tools.saveDailyLog(day, steps, List.of("steps")))
                .hasMessageContaining("both set and cleared");
        assertThatThrownBy(() -> tools.saveDailyLog(day, steps, List.of("sleep")))
                .hasMessageContaining("Unknown field in 'clear': sleep");
        assertThat(tools.getDailyLogs(day, day)).isEmpty();
    }

    @Test
    void createsAndReadsMeasurement() {
        var saved = tools.addBodyMetric(new BodyMetricRequest(date, new BigDecimal("75"), null, null));
        assertThat(saved.id()).isPositive();
        assertThat(tools.getBodyMetrics(date.toString(), date.toString())).hasSize(1);
        assertThatThrownBy(() -> tools.addBodyMetric(new BodyMetricRequest(date.plusDays(1), null, null, null)))
                .hasMessageContaining("weightKg");
    }

    @Test
    void validatesNestedSetsAndDailyLogsBeforeWriting() {
        var invalidSet = new ExerciseSetRequest(1, BigDecimal.ONE, -2, 2, false);
        assertThatThrownBy(() -> tools.createWorkout(workout(
                        WorkoutStatus.PLANNED, List.of(new WorkoutExerciseRequest("Press", 1, List.of(invalidSet))))))
                .hasMessageContaining("reps");
        assertThatThrownBy(() -> tools.saveDailyLog(
                        date.toString(),
                        new DailyLogRequest(-1, null, null, null, null, null, null, null, null, null),
                        null))
                .hasMessageContaining("sleepMinutes");
        assertThatThrownBy(() -> tools.getDailyLogs("bad", date.toString())).hasMessageContaining("YYYY-MM-DD");
        assertThatThrownBy(() ->
                        tools.getBodyMetrics(date.toString(), date.minusDays(1).toString()))
                .hasMessageContaining("date range 'from' must not be after 'to'");
    }

    @Test
    void publishesWritableAnnotationsAndNestedRequestSchema() {
        var create = server.listTools().stream()
                .filter(t -> t.name().equals("create_workout"))
                .findFirst()
                .orElseThrow();
        assertThat(create.annotations().readOnlyHint()).isFalse();
        assertThat(create.annotations().idempotentHint()).isFalse();
        assertThat(create.inputSchema().toString()).contains("request", "exercises", "sets", "weightKg");
        var update = server.listTools().stream()
                .filter(t -> t.name().equals("save_daily_log"))
                .findFirst()
                .orElseThrow();
        assertThat(update.annotations().destructiveHint()).isTrue();
    }

    @Test
    void acceptsWritesAndReportsValidationErrorsOverMcpTransport() throws Exception {
        var client = HttpClient.newHttpClient();
        var init = client.send(
                HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/mcp"))
                        .header("Content-Type", "application/json")
                        .header("Accept", "application/json, text/event-stream")
                        .POST(BodyPublishers.ofString("""
                {"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"write-test","version":"1"}}}
                """))
                        .build(),
                BodyHandlers.ofString());
        assertThat(init.statusCode()).isEqualTo(200);
        String session = init.headers().firstValue("mcp-session-id").orElseThrow();
        try {
            var result = call(client, session, """
                {"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"create_workout","arguments":{"request":{"date":"2040-01-01","workoutType":"Rest","status":"COMPLETED","exercises":[]}}}}
                """);
            assertThat(result).contains("2040-01-01", "COMPLETED").doesNotContain("\"isError\":true");
            assertThat(call(client, session, """
                {"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"save_daily_log","arguments":{"date":"2040-01-01","request":{"steps":-1}}}}
                """)).contains("isError", "steps");
            call(client, session, """
                {"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"save_daily_log","arguments":{"date":"2040-01-02","request":{"steps":5000,"sleepMinutes":400}}}}
                """);
            assertThat(call(client, session, """
                {"jsonrpc":"2.0","id":5,"method":"tools/call","params":{"name":"save_daily_log","arguments":{"date":"2040-01-02","request":{},"clear":["sleepMinutes"]}}}
                """))
                    .contains("5000")
                    .doesNotContain("400,")
                    .doesNotContain("\"isError\":true");
            assertThat(call(client, session, """
                {"jsonrpc":"2.0","id":6,"method":"tools/call","params":{"name":"save_daily_log","arguments":{"date":"2040-01-03","request":{"sleepStart":"2040-01-02T23:30","wakeTime":"2040-01-03T06:00"}}}}
                """))
                    .contains("2040-01-02T23:30:00", "390")
                    .doesNotContain("\"isError\":true");
            assertThat(call(client, session, """
                {"jsonrpc":"2.0","id":7,"method":"tools/call","params":{"name":"save_daily_log","arguments":{"date":"2040-01-03","request":{"sleepStart":"2040-01-02T15:30:00Z"}}}}
                """)).contains("rror", "offset");
            assertThat(call(client, session, """
                {"jsonrpc":"2.0","id":8,"method":"tools/call","params":{"name":"get_sleep_timing","arguments":{"from":"2040-01-03","to":"2040-01-03"}}}
                """)).contains("06:00:00").doesNotContain("\"isError\":true");
        } finally {
            client.send(
                    HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/mcp"))
                            .header("mcp-session-id", session)
                            .DELETE()
                            .build(),
                    BodyHandlers.discarding());
        }
    }

    private String call(HttpClient client, String session, String body) throws Exception {
        var response = client.send(
                HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + "/mcp"))
                        .header("Content-Type", "application/json")
                        .header("Accept", "application/json, text/event-stream")
                        .header("mcp-session-id", session)
                        .header("MCP-Protocol-Version", "2025-03-26")
                        .POST(BodyPublishers.ofString(body))
                        .build(),
                BodyHandlers.ofString());
        assertThat(response.statusCode()).isEqualTo(200);
        return response.body();
    }
}
