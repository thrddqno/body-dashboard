package com.antonio.bodydashboard.service.analytics;

import static org.assertj.core.api.Assertions.assertThat;

import com.antonio.bodydashboard.config.FitnessGoalsConfig;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.ConfigDataApplicationContextInitializer;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;

class FitnessGoalsTest {

    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withInitializer(new ConfigDataApplicationContextInitializer())
            .withUserConfiguration(FitnessGoalsConfig.class);

    @Test
    void readsGoalsFromConfiguration() {
        runner.run(context -> {
            FitnessGoals goals = context.getBean(FitnessGoals.class);
            assertThat(goals.baselineDate()).isEqualTo(LocalDate.of(2026, 1, 5));
            assertThat(goals.activeTargetKg()).isEqualByComparingTo("82");
            assertThat(goals.calorieTargetKcal()).isEqualTo(2200);
        });
    }

    @Test
    void refusesToStartWhenAGoalIsMissing() {
        // An unset variable reaches the application as an empty value.
        runner.withPropertyValues("body-dashboard.goals.stage1-target-kg=")
                .run(context -> assertThat(context).getFailure().rootCause().hasMessageContaining("stage1TargetKg"));
    }
}
