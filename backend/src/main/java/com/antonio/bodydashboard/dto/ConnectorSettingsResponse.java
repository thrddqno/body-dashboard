package com.antonio.bodydashboard.dto;

public record ConnectorSettingsResponse(ConnectorOptions config, boolean apiKeyConfigured, String source) {}
