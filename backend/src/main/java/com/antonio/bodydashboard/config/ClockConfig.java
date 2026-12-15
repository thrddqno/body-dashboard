package com.antonio.bodydashboard.config;

import java.time.Clock;
import java.time.ZoneId;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class ClockConfig {

    /** Property placeholder shared by the clock and the scheduled jobs so they agree on "today". */
    public static final String TIME_ZONE_PROPERTY = "${body-dashboard.time-zone:Asia/Manila}";

    @Bean
    Clock applicationClock(@Value(TIME_ZONE_PROPERTY) String timeZone) {
        return Clock.system(ZoneId.of(timeZone));
    }
}
