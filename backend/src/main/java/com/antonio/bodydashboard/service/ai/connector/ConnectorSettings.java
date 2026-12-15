package com.antonio.bodydashboard.service.ai.connector;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public final class ConnectorSettings {
    private ConnectorSettings() {}

    public enum Provider {
        NONE,
        CLAUDE_CODE,
        CODEX,
        OPENAI_COMPATIBLE
    }

    public record Options(
            @NotNull Provider provider,
            @NotNull @Size(max = 150) String claudeModel,
            @NotNull @Size(max = 150) String codexModel,
            @NotNull @Size(max = 150) String apiModel,
            @NotNull @Size(max = 2048) String apiBaseUrl,
            @Min(1) @Max(300) int apiTimeoutSeconds,
            @Min(30) @Max(300) int cliTimeoutSeconds) {}

    public record Update(
            @NotNull @Valid Options config,
            @Size(max = 4096) String apiKey,
            boolean clearApiKey) {
        @Override
        public String toString() {
            return "ConnectorSettings.Update[credentials redacted]";
        }
    }

    public record Stored(Options config, String apiKey) {
        @Override
        public String toString() {
            return "ConnectorSettings.Stored[credentials redacted]";
        }
    }

    public record View(Options config, boolean apiKeyConfigured, String source) {}

    public record Check(String provider, String status, String message) {}
}
