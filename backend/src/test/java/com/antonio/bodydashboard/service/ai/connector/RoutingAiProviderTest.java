package com.antonio.bodydashboard.service.ai.connector;

import static com.antonio.bodydashboard.service.ai.connector.ConnectorSettings.*;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.antonio.bodydashboard.service.ai.AnalysisResult;
import java.time.Instant;
import java.util.List;
import java.util.concurrent.*;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

class RoutingAiProviderTest {
    private final ConnectorSettingsService settings = mock(ConnectorSettingsService.class);
    private final CliAiProvider cli = mock(CliAiProvider.class);
    private final RoutingAiProvider provider =
            new RoutingAiProvider(settings, cli, JsonMapper.builder().build());

    private Options config(Provider selected) {
        return new Options(selected, "", "", "", "https://example.com", 30, 180);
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
            assertThatThrownBy(() -> provider.test(new Update(config, null, false)))
                    .isInstanceOf(ConnectorException.class)
                    .extracting(error -> ((ConnectorException) error).code())
                    .isEqualTo(ConnectorException.Code.BUSY);
            release.countDown();
            assertThat(running.get(3, TimeUnit.SECONDS).available()).isTrue();
        }
        assertThat(provider.test(new Update(config, null, false)).status()).isEqualTo("READY");
    }
}
