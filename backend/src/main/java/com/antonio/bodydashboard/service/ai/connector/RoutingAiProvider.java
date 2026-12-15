package com.antonio.bodydashboard.service.ai.connector;

import static com.antonio.bodydashboard.service.ai.connector.ConnectorException.Code.BUSY;
import static com.antonio.bodydashboard.service.ai.connector.ConnectorException.Code.DISABLED;
import static com.antonio.bodydashboard.service.ai.connector.ConnectorException.Code.INVALID_SETTINGS;
import static com.antonio.bodydashboard.service.ai.connector.ConnectorSettings.Stored;

import com.antonio.bodydashboard.config.AiInterpretationConfig;
import com.antonio.bodydashboard.config.AiInterpretationProperties;
import com.antonio.bodydashboard.dto.ConnectorCheckResponse;
import com.antonio.bodydashboard.dto.ConnectorOptions.Provider;
import com.antonio.bodydashboard.dto.ConnectorSettingsRequest;
import com.antonio.bodydashboard.exception.AiProviderException;
import com.antonio.bodydashboard.service.ai.AiProvider;
import com.antonio.bodydashboard.service.ai.AnalysisContext;
import com.antonio.bodydashboard.service.ai.AnalysisResult;
import com.antonio.bodydashboard.service.ai.DashboardAiInterpretation;
import com.antonio.bodydashboard.service.ai.DashboardAnalysisContext;
import com.antonio.bodydashboard.service.ai.NoopAiInterpretationProvider;
import com.antonio.bodydashboard.service.ai.OpenAiCompatibleAiInterpretationProvider;
import java.net.URI;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.Semaphore;
import java.util.function.Supplier;
import tools.jackson.databind.ObjectMapper;

public class RoutingAiProvider implements AiProvider {
    private final ConnectorSettingsService settings;
    private final CliAiProvider cli;
    private final ObjectMapper mapper;
    private final Semaphore generation = new Semaphore(1);

    public RoutingAiProvider(ConnectorSettingsService settings, CliAiProvider cli, ObjectMapper mapper) {
        this.settings = settings;
        this.cli = cli;
        this.mapper = mapper;
    }

    @Override
    public AnalysisResult analyze(AnalysisContext context) {
        Stored snapshot = settings.snapshot();
        return exclusive(() -> switch (snapshot.config().provider()) {
            case NONE -> new NoopAiInterpretationProvider().analyze(context);
            case OPENAI_COMPATIBLE -> api(snapshot).analyze(context);
            case CLAUDE_CODE, CODEX -> cli.analyze(snapshot.config(), context);
        });
    }

    @Override
    public DashboardAiInterpretation interpretDashboard(DashboardAnalysisContext context) {
        Stored snapshot = settings.snapshot();
        return exclusive(() -> switch (snapshot.config().provider()) {
            case NONE -> new NoopAiInterpretationProvider().interpretDashboard(context);
            case OPENAI_COMPATIBLE -> api(snapshot).interpretDashboard(context);
            case CLAUDE_CODE, CODEX -> cli.interpretDashboard(snapshot.config(), context);
        });
    }

    public ConnectorCheckResponse test(ConnectorSettingsRequest update) {
        Stored draft = settings.draft(update);
        return exclusive(() -> {
            if (draft.config().provider() == Provider.NONE) {
                return new ConnectorCheckResponse("NONE", "DISABLED", DISABLED.message);
            }
            try {
                if (draft.config().provider() == Provider.OPENAI_COMPATIBLE) {
                    // Synthetic context only; no repository reads or saved analysis.
                    api(draft).interpretDashboard(new DashboardAnalysisContext(null, null, null, null, List.of()));
                } else {
                    cli.test(draft.config());
                }
                return new ConnectorCheckResponse(
                        draft.config().provider().name(),
                        "READY",
                        "Connection test passed. No fitness records were sent or changed.");
            } catch (ConnectorException exception) {
                return new ConnectorCheckResponse(
                        draft.config().provider().name(), exception.code().name(), exception.getMessage());
            } catch (AiProviderException exception) {
                return new ConnectorCheckResponse(
                        draft.config().provider().name(),
                        exception.getReason().name(),
                        "API connection failed. ConnectorCheckResponse the URL, key, model access, and usage limits.");
            }
        });
    }

    private <T> T exclusive(Supplier<T> action) {
        if (!generation.tryAcquire()) {
            throw new ConnectorException(BUSY);
        }
        try {
            return action.get();
        } finally {
            generation.release();
        }
    }

    private OpenAiCompatibleAiInterpretationProvider api(Stored stored) {
        var config = stored.config();
        AiInterpretationProperties properties = new AiInterpretationProperties();
        properties.setProvider(AiInterpretationProperties.Provider.OPENAI_COMPATIBLE);
        properties.setBaseUrl(URI.create(config.apiBaseUrl()));
        properties.setApiKey(stored.apiKey());
        properties.setModel(config.apiModel());
        properties.setTimeout(Duration.ofSeconds(config.apiTimeoutSeconds()));
        try {
            properties.validate();
        } catch (IllegalStateException exception) {
            throw new ConnectorException(INVALID_SETTINGS);
        }
        return AiInterpretationConfig.openAiCompatibleAiInterpretationProvider(properties, mapper);
    }
}
