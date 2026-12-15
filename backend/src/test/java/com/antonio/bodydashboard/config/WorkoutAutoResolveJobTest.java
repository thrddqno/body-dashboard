package com.antonio.bodydashboard.config;

import static java.time.ZoneOffset.UTC;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.antonio.bodydashboard.service.WorkoutAutoResolveService;
import com.antonio.bodydashboard.service.WorkoutAutoResolveService.ResolutionResult;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import org.junit.jupiter.api.Test;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.scheduling.config.CronTask;
import org.springframework.scheduling.config.ScheduledTaskHolder;
import org.springframework.scheduling.support.CronTrigger;
import org.springframework.scheduling.support.SimpleTriggerContext;

class WorkoutAutoResolveJobTest {
    private final WorkoutAutoResolveService service = mock(WorkoutAutoResolveService.class);
    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withUserConfiguration(WorkoutAutoResolveJob.class)
            .withBean(WorkoutAutoResolveService.class, () -> service);

    @Test
    void startupAndMidnightScheduleCallTheService() {
        when(service.resolvePastWorkouts()).thenReturn(new ResolutionResult(LocalDate.of(2026, 12, 14), 2, 1));
        runner.run(context -> {
            context.publishEvent(new ApplicationReadyEvent(
                    new SpringApplication(), new String[0], context.getSourceApplicationContext(), Duration.ZERO));
            verify(service).resolvePastWorkouts();

            var tasks = context.getBean(ScheduledTaskHolder.class).getScheduledTasks();
            assertThat(tasks).hasSize(1);
            var task = tasks.iterator().next().getTask();
            var cronTask = (CronTask) task;
            var trigger = (CronTrigger) cronTask.getTrigger();
            var clock = Clock.fixed(Instant.parse("2026-12-14T15:59:59Z"), UTC);
            assertThat(trigger.nextExecution(new SimpleTriggerContext(clock)))
                    .isEqualTo(ZonedDateTime.of(2026, 12, 15, 0, 0, 0, 0, ZoneId.of("Asia/Manila"))
                            .toInstant());
            task.getRunnable().run();
            verify(service, times(2)).resolvePastWorkouts();
        });
    }

    @Test
    void disabledPropertyRemovesBothTriggers() {
        runner.withPropertyValues("body-dashboard.workouts.auto-resolve.enabled=false")
                .run(context -> {
                    assertThat(context).doesNotHaveBean(WorkoutAutoResolveJob.class);
                    assertThat(context).doesNotHaveBean(ScheduledTaskHolder.class);
                    context.publishEvent(new ApplicationReadyEvent(
                            new SpringApplication(),
                            new String[0],
                            context.getSourceApplicationContext(),
                            Duration.ZERO));
                    verifyNoInteractions(service);
                });
    }

    @Test
    void failureDoesNotEscapeAndNextInvocationRetries() {
        when(service.resolvePastWorkouts())
                .thenThrow(new IllegalStateException("Database unavailable"))
                .thenReturn(new ResolutionResult(LocalDate.of(2026, 12, 14), 0, 0));
        var job = new WorkoutAutoResolveJob(service);
        assertThatCode(job::resolvePastWorkouts).doesNotThrowAnyException();
        assertThatCode(job::resolvePastWorkouts).doesNotThrowAnyException();
        verify(service, times(2)).resolvePastWorkouts();
    }
}
