package com.antonio.bodydashboard.service.ai;

import com.antonio.bodydashboard.config.AiInterpretationProperties;
import com.antonio.bodydashboard.exception.AiProviderException;
import com.antonio.bodydashboard.exception.AiProviderException.FailureReason;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestClientResponseException;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.ObjectMapper;

public class OpenAiCompatibleAiInterpretationProvider implements AiProvider {
    private static final double TEMPERATURE = 0.2;
    private static final int DASHBOARD_MAX_OUTPUT_TOKENS = 1200;

    private final AiInterpretationProperties properties;
    private final RestClient restClient;
    private final ObjectMapper objectMapper;

    public OpenAiCompatibleAiInterpretationProvider(
            AiInterpretationProperties properties, RestClient restClient, ObjectMapper objectMapper) {
        this.properties = properties;
        this.restClient = restClient;
        this.objectMapper = objectMapper;
    }

    @Override
    public DashboardAiInterpretation interpretDashboard(DashboardAnalysisContext context) {
        try {
            OpenAiChatResponse response = sendChatCompletion(buildDashboardRequest(context));
            return toInterpretation(response);
        } catch (RestClientResponseException ex) {
            throw httpFailure("AI dashboard interpretation failed", ex);
        } catch (RestClientException ex) {
            throw new AiProviderException("AI dashboard interpretation failed", ex);
        } catch (JacksonException ex) {
            throw new AiProviderException(
                    "AI dashboard interpretation failed", ex, FailureReason.INVALID_RESPONSE, null);
        }
    }

    @Override
    public AnalysisResult analyze(AnalysisContext context) {
        try {
            OpenAiChatResponse response = sendChatCompletion(buildAnalysisRequest(context));
            String content = extractContent(response);
            if (content.isBlank()) {
                throw new AiProviderException(
                        "AI analysis returned an empty response", null, FailureReason.INVALID_RESPONSE, null);
            }
            StructuredAnalysis structured = objectMapper.readValue(content, StructuredAnalysis.class);
            if (structured.summary() == null || structured.summary().isBlank()) {
                throw new AiProviderException(
                        "AI analysis returned an invalid response", null, FailureReason.INVALID_RESPONSE, null);
            }

            return new AnalysisResult(
                    true,
                    structured.summary(),
                    structured.interpretation(),
                    structured.strengths(),
                    structured.concerns(),
                    structured.recommendations(),
                    Instant.now());
        } catch (RestClientResponseException ex) {
            throw httpFailure("AI analysis failed", ex);
        } catch (RestClientException ex) {
            throw new AiProviderException("AI analysis failed", ex);
        } catch (JacksonException ex) {
            throw new AiProviderException("AI analysis failed", ex, FailureReason.INVALID_RESPONSE, null);
        }
    }

    private AiProviderException httpFailure(String message, RestClientResponseException exception) {
        int status = exception.getStatusCode().value();
        FailureReason reason = status == 429 ? FailureReason.RATE_LIMITED : FailureReason.REJECTED;
        return new AiProviderException(message, exception, reason, status);
    }

    private OpenAiChatResponse sendChatCompletion(Map<String, Object> request) {
        return restClient
                .post()
                .uri("/chat/completions")
                .body(request)
                .retrieve()
                .body(OpenAiChatResponse.class);
    }

    private Map<String, Object> buildDashboardRequest(DashboardAnalysisContext context) throws JacksonException {
        String contextJson = objectMapper.writerWithDefaultPrettyPrinter().writeValueAsString(context);

        return Map.of(
                "model",
                properties.getModel(),
                "temperature",
                TEMPERATURE,
                "max_tokens",
                DASHBOARD_MAX_OUTPUT_TOKENS,
                "messages",
                List.of(
                        Map.of("role", "system", "content", AiPrompts.dashboardSystemInstruction()),
                        Map.of(
                                "role",
                                "user",
                                "content",
                                "Interpret this deterministic dashboard context. Do not calculate new facts or invent missing data.\n\n"
                                        + contextJson)));
    }

    private Map<String, Object> buildAnalysisRequest(AnalysisContext context) throws JacksonException {
        String contextJson = objectMapper.writerWithDefaultPrettyPrinter().writeValueAsString(context);

        return Map.of(
                "model", properties.getModel(),
                "temperature", TEMPERATURE,
                "max_tokens", AiPrompts.WEEKLY_MAX_OUTPUT_TOKENS,
                "response_format", Map.of("type", "json_object"),
                "messages",
                        List.of(
                                Map.of("role", "system", "content", AiPrompts.analysisSystemInstruction()),
                                Map.of("role", "user", "content", AiPrompts.weeklyUserPrompt(contextJson))));
    }

    private DashboardAiInterpretation toInterpretation(OpenAiChatResponse response) {
        String content = extractContent(response);
        if (content.isBlank()) {
            throw new AiProviderException(
                    "AI dashboard interpretation returned an empty response",
                    null,
                    FailureReason.INVALID_RESPONSE,
                    null);
        }

        return new DashboardAiInterpretation(true, content, List.of(), List.of(), Instant.now());
    }

    private String extractContent(OpenAiChatResponse response) {
        if (response == null || response.choices() == null || response.choices().isEmpty()) {
            return "";
        }

        OpenAiMessage message = response.choices().getFirst().message();
        if (message == null || message.content() == null) {
            return "";
        }

        return message.content().trim();
    }

    private record OpenAiChatResponse(List<OpenAiChoice> choices) {}

    private record OpenAiChoice(OpenAiMessage message) {}

    private record OpenAiMessage(String role, String content) {}

    private record StructuredAnalysis(
            String summary,
            List<String> interpretation,
            List<String> strengths,
            List<String> concerns,
            List<String> recommendations) {
        StructuredAnalysis {
            interpretation = interpretation == null ? List.of() : List.copyOf(interpretation);
            strengths = strengths == null ? List.of() : List.copyOf(strengths);
            concerns = concerns == null ? List.of() : List.copyOf(concerns);
            recommendations = recommendations == null ? List.of() : List.copyOf(recommendations);
        }
    }
}
