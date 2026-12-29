package com.antonio.bodydashboard.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class SyncConfig {

    @Bean
    FilterRegistrationBean<SyncTokenFilter> syncTokenFilter(@Value("${body-dashboard.sync.token:}") String token) {
        FilterRegistrationBean<SyncTokenFilter> registration = new FilterRegistrationBean<>(new SyncTokenFilter(token));
        registration.addUrlPatterns("/api/sync", "/api/sync/*");
        return registration;
    }
}
