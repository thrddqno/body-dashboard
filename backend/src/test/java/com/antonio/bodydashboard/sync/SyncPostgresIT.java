package com.antonio.bodydashboard.sync;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.testcontainers.postgresql.PostgreSQLContainer;
import tools.jackson.databind.JsonNode;

class SyncPostgresIT extends SyncScenarios {

    @Test
    void theSameChangeSentManyTimesAtOnceIsAppliedOnce() throws Exception {
        var op = workout(null, UUID.randomUUID(), workoutBody("COMPLETED", "22.5", 10), null, Instant.now());
        assertThat(atOnce(IntStream.range(0, 8)
                        .<Callable<JsonNode>>mapToObj(i -> () -> sync(op))
                        .toList()))
                .allSatisfy(reply -> assertThat(status(reply)).isEqualTo("APPLIED"));
        assertThat(workoutRepository.count()).isEqualTo(1);
    }

    @Test
    void differentFieldsSavedAtOnceForANewDayAreAllKept() throws Exception {
        assertThat(atOnce(List.of(
                        () -> sync(log(Map.of("steps", 5000), null, Instant.now())),
                        () -> sync(log(Map.of("sleepMinutes", 450), null, Instant.now())))))
                .allSatisfy(reply -> assertThat(status(reply)).isEqualTo("APPLIED"));
        assertThat(dailyLogs.getByDate(DAY).steps()).isEqualTo(5000);
        assertThat(dailyLogs.getByDate(DAY).sleepMinutes()).isEqualTo(450);
    }

    private static List<JsonNode> atOnce(List<Callable<JsonNode>> calls) throws Exception {
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            List<JsonNode> replies = new java.util.ArrayList<>();
            for (var future : executor.invokeAll(calls)) {
                replies.add(future.get());
            }
            return replies;
        }
    }

    @TestConfiguration(proxyBeanMethods = false)
    static class ContainerConfiguration {
        @Bean
        @ServiceConnection
        PostgreSQLContainer postgresContainer() {
            return new PostgreSQLContainer("postgres:16-alpine");
        }
    }
}
