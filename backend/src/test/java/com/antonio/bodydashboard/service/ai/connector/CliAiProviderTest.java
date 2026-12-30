package com.antonio.bodydashboard.service.ai.connector;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.antonio.bodydashboard.dto.ConnectorOptions;
import com.antonio.bodydashboard.dto.ConnectorOptions.Provider;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

class CliAiProviderTest {
    private final CliProcessRunner runner = mock(CliProcessRunner.class);
    private final CliAiProvider cli =
            new CliAiProvider(runner, JsonMapper.builder().build(), "/fixed/codex", "/fixed/claude");

    private ConnectorOptions config(Provider provider) {
        return new ConnectorOptions(provider, "claude-model", "codex-model", "", "https://example.com", 30, 180);
    }

    @Test
    void codexUsesIsolatedArgumentsStdinSchemaAndCleansDirectory() {
        AtomicReference<Path> workingDirectory = new AtomicReference<>();
        when(runner.run(anyList(), anyString(), any(), any())).thenAnswer(call -> {
            List<String> args = call.getArgument(0);
            Path directory = call.getArgument(2);
            workingDirectory.set(directory);
            assertThat(args)
                    .contains(
                            "--ignore-user-config",
                            "--ignore-rules",
                            "--ephemeral",
                            "read-only",
                            "shell_tool",
                            "mcp_servers={}",
                            "codex-model");
            assertThat(call.<String>getArgument(1)).contains("Connection test only");
            assertThat(Files.readString(directory.resolve("response.schema.json")))
                    .contains("status");
            Files.writeString(directory.resolve("response.json"), "{\"status\":\"ok\"}");
            return new CliProcessRunner.Result(0, "diagnostic", "");
        });
        cli.test(config(Provider.CODEX));
        assertThat(workingDirectory.get()).doesNotExist();
    }

    @Test
    void weeklyAnalysisAsksForAShortPlanAndKeepsOnlyTheFirstItems() {
        when(runner.run(anyList(), anyString(), any(), any())).thenAnswer(call -> {
            String prompt = call.getArgument(1);
            assertThat(prompt)
                    .contains(
                            "2-3 actions, at most 30 words each",
                            "one if-then plan",
                            "week-to-date snapshot",
                            "Do not calculate averages",
                            "does not establish fatigue");
            Files.writeString(
                    call.<Path>getArgument(2).resolve("response.json"),
                    "{\"summary\":\"Evidence-based summary.\",\"interpretation\":[\"A\",\"B\",\"C\"],\"strengths\":[\"D\",\"E\"],\"concerns\":[],\"recommendations\":[\"1\",\"2\",\"3\",\"4\"]}");
            return new CliProcessRunner.Result(0, "", "");
        });
        var result = cli.analyze(config(Provider.CODEX), null);
        assertThat(result.summary()).isEqualTo("Evidence-based summary.");
        assertThat(result.recommendations()).containsExactly("1", "2", "3");
        assertThat(result.interpretation()).containsExactly("A", "B");
        assertThat(result.strengths()).containsExactly("D");
    }

    @Test
    void claudeUsesNativeLoginCompatibleFlagsAndStructuredEnvelope() {
        when(runner.run(anyList(), anyString(), any(), any())).thenAnswer(call -> {
            List<String> args = call.getArgument(0);
            assertThat(args)
                    .contains(
                            "--print", "--safe-mode", "--tools", "", "--strict-mcp-config", "--no-session-persistence")
                    .doesNotContain("--bare");
            return new CliProcessRunner.Result(0, "{\"structured_output\":{\"status\":\"ok\"}}", "");
        });
        cli.test(config(Provider.CLAUDE_CODE));
    }

    @Test
    void rejectsRefusalMissingStructuredOutputAndInvalidAnalysis() {
        when(runner.run(anyList(), anyString(), any(), any()))
                .thenReturn(new CliProcessRunner.Result(0, "{\"result\":\"refusal\"}", ""));
        assertThatThrownBy(() -> cli.test(config(Provider.CLAUDE_CODE))).isInstanceOf(ConnectorException.class);
        when(runner.run(anyList(), anyString(), any(), any()))
                .thenReturn(new CliProcessRunner.Result(1, "Please run /login", ""));
        assertThatThrownBy(() -> cli.test(config(Provider.CLAUDE_CODE)))
                .isInstanceOf(ConnectorException.class)
                .extracting(error -> ((ConnectorException) error).code())
                .isEqualTo(ConnectorException.Code.SIGN_IN_REQUIRED);
    }

    @Test
    void distinguishesInstalledButSignedOut() {
        when(runner.run(anyList(), anyString(), any(), any()))
                .thenReturn(new CliProcessRunner.Result(1, "{\"loggedIn\":false}", ""));
        assertThat(cli.status(Provider.CLAUDE_CODE).status()).isEqualTo("SIGN_IN_REQUIRED");
    }
}
