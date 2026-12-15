package com.antonio.bodydashboard.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.antonio.bodydashboard.dto.ConnectorCheckResponse;
import com.antonio.bodydashboard.service.ai.connector.CliAiProvider;
import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest(
        properties = {
            "body-dashboard.ai.interpretation.provider=openai-compatible",
            "body-dashboard.ai.interpretation.model=",
            "body-dashboard.ai.interpretation.api-key="
        })
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AiSettingsControllerTest {
    @TempDir
    static Path directory;

    @Autowired
    MockMvc mvc;

    @MockitoBean
    CliAiProvider cli;

    @DynamicPropertySource
    static void settingsPath(DynamicPropertyRegistry registry) {
        registry.add(
                "body-dashboard.ai.connectors.settings-file",
                () -> directory.resolve("settings.json").toString());
    }

    @BeforeEach
    void clean() throws Exception {
        Files.deleteIfExists(directory.resolve("settings.json"));
    }

    private String request(String provider, String key) {
        return """
            {"config":{"provider":"%s","claudeModel":"","codexModel":"","apiModel":"model",
            "apiBaseUrl":"https://example.com/v1","apiTimeoutSeconds":30,"cliTimeoutSeconds":180},
            "apiKey":"%s","clearApiKey":false}
            """.formatted(provider, key);
    }

    @Test
    void incompleteEnvironmentConfigurationDoesNotPreventOpeningSettings() throws Exception {
        mvc.perform(get("/api/settings/ai"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.source").value("environment"))
                .andExpect(jsonPath("$.apiKeyConfigured").value(false));
    }

    @Test
    void saveReadAndTestNeverReturnSecretAndTestDoesNotPersist() throws Exception {
        String response = mvc.perform(put("/api/settings/ai")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(request("CODEX", "private-test-key")))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.apiKeyConfigured").value(true))
                .andReturn()
                .getResponse()
                .getContentAsString();
        assertThat(response).doesNotContain("private-test-key");
        mvc.perform(post("/api/settings/ai/test")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(request("CLAUDE_CODE", "")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("READY"));
        verify(cli).test(argThat(config -> config.provider().name().equals("CLAUDE_CODE")));
        mvc.perform(get("/api/settings/ai"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.config.provider").value("CODEX"));
    }

    @Test
    void validatesIncomingSettingsAndOnlyUsesLocalAuthStatusForChecks() throws Exception {
        mvc.perform(put("/api/settings/ai")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(request("CODEX", "").replace("180", "999")))
                .andExpect(status().isBadRequest());
        when(cli.status(any()))
                .thenAnswer(call -> new ConnectorCheckResponse(
                        call.getArgument(0).toString(), "SIGN_IN_REQUIRED", "Sign in through the CLI."));
        mvc.perform(get("/api/settings/ai/status"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].status").value("SIGN_IN_REQUIRED"));
        verify(cli, never()).test(any());
        verify(cli, never()).analyze(any(), any());
    }
}
