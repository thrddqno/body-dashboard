package com.antonio.bodydashboard.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record ConnectorSettingsRequest(
        @NotNull @Valid ConnectorOptions config,
        @Size(max = 4096) String apiKey,
        boolean clearApiKey) {
    @Override
    public String toString() {
        return "ConnectorSettingsRequest[credentials redacted]";
    }
}
