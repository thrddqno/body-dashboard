package com.antonio.bodydashboard.service.ai.connector;

import com.antonio.bodydashboard.dto.ConnectorOptions;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public final class ConnectorSettings {
    private ConnectorSettings() {}

    public record Stored(
            @NotNull @Valid ConnectorOptions config,
            @NotNull @Size(max = 4096) String apiKey) {
        @Override
        public String toString() {
            return "ConnectorSettings.Stored[credentials redacted]";
        }
    }
}
