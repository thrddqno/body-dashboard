package com.antonio.bodydashboard.service.ai.connector;

import static com.antonio.bodydashboard.service.ai.connector.ConnectorSettings.Stored;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;
import static org.mockito.Mockito.when;

import com.antonio.bodydashboard.dto.ConnectorOptions;
import com.antonio.bodydashboard.dto.ConnectorOptions.Provider;
import com.antonio.bodydashboard.dto.ConnectorSettingsRequest;
import com.antonio.bodydashboard.service.ai.AnalysisResult;
import java.time.Instant;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

class RoutingAiProviderTest {
    private final ConnectorSettingsService settings = mock(ConnectorSettingsService.class);
    private final CliAiProvider cli = mock(CliAiProvider.class);
    private final RoutingAiProvider provider =
            new RoutingAiProvider(settings, cli, JsonMapper.builder().build());

    private ConnectorOptions config(Provider selected) {
        return new ConnectorOptions(selected, "", "", "", "https://example.com", 30, 180);
    }

    private AnalysisResult result() {
        return new AnalysisResult(true, "Supported advice.", List.of(), List.of(), List.of(), List.of(), Instant.EPOCH);
    }

    @Test
    void eachRequestUsesItsOwnSettingsSnapshotWithoutRestartingOrFallback() {
        var oldConfig = config(Provider.CODEX);
        when(settings.snapshot()).thenReturn(new Stored(oldConfig, ""), new Stored(config(Provider.CLAUDE_CODE), ""));
        when(cli.analyze(any(), isNull()))
                .thenReturn(result())
                .thenThrow(new ConnectorException(ConnectorException.Code.FAILED));
        assertThat(provider.analyze(null).summary()).isEqualTo("Supported advice.");
        assertThatThrownBy(() -> provider.analyze(null)).isInstanceOf(ConnectorException.class);
        verify(cli).analyze(eq(oldConfig), isNull());
        verify(cli).analyze(eq(config(Provider.CLAUDE_CODE)), isNull());
        verifyNoMoreInteractions(cli);
    }

    @Test
    void overlappingAnalysisAndTestAreRejectedAndGateIsReleased() throws Exception {
        var config = config(Provider.CODEX);
        when(settings.snapshot()).thenReturn(new Stored(config, ""));
        when(settings.draft(any())).thenReturn(new Stored(config, ""));
        CountDownLatch entered = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        when(cli.analyze(any(), isNull())).thenAnswer(call -> {
            entered.countDown();
            release.await(3, TimeUnit.SECONDS);
            return result();
        });
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            var running = executor.submit(() -> provider.analyze(null));
            assertThat(entered.await(2, TimeUnit.SECONDS)).isTrue();
            assertThatThrownBy(() -> provider.test(new ConnectorSettingsRequest(config, null, false)))
                    .isInstanceOf(ConnectorException.class)
                    .extracting(error -> ((ConnectorException) error).code())
                    .isEqualTo(ConnectorException.Code.BUSY);
            release.countDown();
            assertThat(running.get(3, TimeUnit.SECONDS).available()).isTrue();
        }
        assertThat(provider.test(new ConnectorSettingsRequest(config, null, false))
                        .status())
                .isEqualTo("READY");
    }
}
