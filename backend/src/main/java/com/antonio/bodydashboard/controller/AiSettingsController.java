package com.antonio.bodydashboard.controller;

import static com.antonio.bodydashboard.service.ai.connector.ConnectorSettings.*;

import com.antonio.bodydashboard.service.ai.connector.*;
import jakarta.validation.Valid;
import java.util.List;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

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
    public ResponseEntity<View> get() {
        return noStore(settings.view());
    }

    @PutMapping(consumes = "application/json")
    public ResponseEntity<View> save(@Valid @RequestBody Update update) {
        return noStore(settings.save(update));
    }

    @GetMapping("/status")
    public ResponseEntity<List<Check>> status() {
        return noStore(List.of(cli.status(Provider.CODEX), cli.status(Provider.CLAUDE_CODE)));
    }

    @PostMapping(value = "/test", consumes = "application/json")
    public ResponseEntity<Check> test(@Valid @RequestBody Update update) {
        return noStore(provider.test(update));
    }

    private <T> ResponseEntity<T> noStore(T body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
    }
}
