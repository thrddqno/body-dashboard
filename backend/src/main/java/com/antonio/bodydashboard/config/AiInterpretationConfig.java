package com.antonio.bodydashboard.config;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.web.client.RestClient;

import com.antonio.bodydashboard.service.ai.OpenAiCompatibleAiInterpretationProvider;
import com.antonio.bodydashboard.service.ai.connector.ConnectorSettingsService;
import com.antonio.bodydashboard.service.ai.connector.CliAiProvider;
import com.antonio.bodydashboard.service.ai.connector.RoutingAiProvider;
import tools.jackson.databind.ObjectMapper;

@Configuration
@EnableConfigurationProperties(AiInterpretationProperties.class)
public class AiInterpretationConfig {

    @Bean
    RoutingAiProvider routingAiProvider(
            ConnectorSettingsService settings,
            CliAiProvider cli, ObjectMapper mapper) {
        return new RoutingAiProvider(settings, cli, mapper);
    }

    public static OpenAiCompatibleAiInterpretationProvider openAiCompatibleAiInterpretationProvider(
            AiInterpretationProperties properties,
            ObjectMapper objectMapper) {
        SimpleClientHttpRequestFactory requestFactory = new SimpleClientHttpRequestFactory();
        requestFactory.setConnectTimeout(properties.getTimeout());
        requestFactory.setReadTimeout(properties.getTimeout());

        RestClient restClient = RestClient.builder()
                .baseUrl(trimTrailingSlash(properties.getBaseUrl().toString()))
                .requestFactory(requestFactory)
                .defaultHeader("Authorization", "Bearer " + properties.getApiKey())
                .build();

        return new OpenAiCompatibleAiInterpretationProvider(properties, restClient, objectMapper);
    }

    private static String trimTrailingSlash(String value) {
        if (value.endsWith("/")) {
            return value.substring(0, value.length() - 1);
        }
        return value;
    }
}
