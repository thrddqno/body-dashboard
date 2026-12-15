package com.antonio.bodydashboard.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.antonio.bodydashboard.entity.WorkoutStatus;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.testcontainers.postgresql.PostgreSQLContainer;

@Import(WorkoutAutoResolvePostgresIT.ContainerConfiguration.class)
class WorkoutAutoResolvePostgresIT extends WorkoutAutoResolveServiceTest {
    @Autowired
    private JdbcTemplate jdbc;

    @Test
    void rollsBackTrainingUpdateWhenRestUpdateFails() {
        var date = LocalDate.of(2026, 12, 13);
        var training = save(date, "PUSH", WorkoutStatus.PLANNED);
        var rest = save(date, "REST", WorkoutStatus.MISSED);
        jdbc.execute("""
				create function reject_rest_completion() returns trigger language plpgsql as $$
				begin
				  if new.workout_type = 'REST' then
				    raise exception 'Intentional rest update failure';
				  end if;
				  return new;
				end $$
				""");
        jdbc.execute(
                "create trigger reject_rest before update on workouts for each row execute function reject_rest_completion()");
        try {
            assertThatThrownBy(() -> service.resolvePastWorkouts()).isInstanceOf(RuntimeException.class);
            assertThat(repository.findById(training.getId()).orElseThrow().getStatus())
                    .isEqualTo(WorkoutStatus.PLANNED);
            assertThat(repository.findById(rest.getId()).orElseThrow().getStatus())
                    .isEqualTo(WorkoutStatus.MISSED);
        } finally {
            jdbc.execute("drop trigger reject_rest on workouts");
            jdbc.execute("drop function reject_rest_completion()");
        }
        assertThat(service.resolvePastWorkouts().missedTraining()).isEqualTo(1);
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
