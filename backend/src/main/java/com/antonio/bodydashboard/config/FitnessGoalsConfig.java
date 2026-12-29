package com.antonio.bodydashboard.config;

import com.antonio.bodydashboard.service.analytics.FitnessGoals;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;

@Configuration
@EnableConfigurationProperties(FitnessGoals.class)
public class FitnessGoalsConfig {}
