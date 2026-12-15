package com.antonio.bodydashboard.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record ConnectorOptions(
        @NotNull Provider provider,
        @NotNull @Size(max = 150) String claudeModel,
        @NotNull @Size(max = 150) String codexModel,
        @NotNull @Size(max = 150) String apiModel,
        @NotNull @Size(max = 2048) String apiBaseUrl,
        @Min(1) @Max(300) int apiTimeoutSeconds,
        @Min(30) @Max(300) int cliTimeoutSeconds) {
    public enum Provider {
        NONE,
        CLAUDE_CODE,
        CODEX,
        OPENAI_COMPATIBLE
    }
}
