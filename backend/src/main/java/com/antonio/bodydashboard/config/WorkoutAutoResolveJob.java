package com.antonio.bodydashboard.config;

import com.antonio.bodydashboard.service.WorkoutAutoResolveService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@EnableScheduling
@ConditionalOnProperty(
        prefix = "body-dashboard.workouts.auto-resolve",
        name = "enabled",
        havingValue = "true",
        matchIfMissing = true)
public class WorkoutAutoResolveJob {
    private static final Logger log = LoggerFactory.getLogger(WorkoutAutoResolveJob.class);

    private final WorkoutAutoResolveService service;

    public WorkoutAutoResolveJob(WorkoutAutoResolveService service) {
        this.service = service;
    }

    @EventListener(ApplicationReadyEvent.class)
    @Scheduled(cron = "0 0 0 * * *", zone = ClockConfig.TIME_ZONE_PROPERTY)
    public void resolvePastWorkouts() {
        try {
            var result = service.resolvePastWorkouts();
            log.info(
                    "Resolved workouts before {}: training marked missed={}, rest marked completed={}",
                    result.cutoffDate(),
                    result.missedTraining(),
                    result.completedRest());
        } catch (RuntimeException exception) {
            log.error("Workout auto-resolution failed; will retry at next local midnight or restart", exception);
        }
    }
}
