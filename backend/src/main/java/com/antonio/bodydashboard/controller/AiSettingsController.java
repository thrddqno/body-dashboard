package com.antonio.bodydashboard.controller;

import com.antonio.bodydashboard.dto.ConnectorCheckResponse;
import com.antonio.bodydashboard.dto.ConnectorOptions.Provider;
import com.antonio.bodydashboard.dto.ConnectorSettingsRequest;
import com.antonio.bodydashboard.dto.ConnectorSettingsResponse;
import com.antonio.bodydashboard.service.ai.connector.CliAiProvider;
import com.antonio.bodydashboard.service.ai.connector.ConnectorSettingsService;
import com.antonio.bodydashboard.service.ai.connector.RoutingAiProvider;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/settings/ai")
public class AiSettingsController {
    private final ConnectorSettingsService settings;
    private final CliAiProvider cli;
    private final RoutingAiProvider provider;

    public AiSettingsController(ConnectorSettingsService settings, CliAiProvider cli, RoutingAiProvider provider) {
        this.settings = settings;
        this.cli = cli;
        this.provider = provider;
    }

    @GetMapping
    public ResponseEntity<ConnectorSettingsResponse> get() {
        return noStore(settings.view());
    }

    @PutMapping(consumes = "application/json")
    public ResponseEntity<ConnectorSettingsResponse> save(@Valid @RequestBody ConnectorSettingsRequest update) {
        return noStore(settings.save(update));
    }

    @GetMapping("/status")
    public ResponseEntity<List<ConnectorCheckResponse>> status() {
        return noStore(List.of(cli.status(Provider.CODEX), cli.status(Provider.CLAUDE_CODE)));
    }

    @PostMapping(value = "/test", consumes = "application/json")
    public ResponseEntity<ConnectorCheckResponse> test(@Valid @RequestBody ConnectorSettingsRequest update) {
        return noStore(provider.test(update));
    }

    private <T> ResponseEntity<T> noStore(T body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
    }
}
