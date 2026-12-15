package com.antonio.bodydashboard.service.ai.connector;

import static com.antonio.bodydashboard.service.ai.connector.ConnectorException.Code.CONFIGURATION;
import static com.antonio.bodydashboard.service.ai.connector.ConnectorException.Code.INVALID_SETTINGS;
import static com.antonio.bodydashboard.service.ai.connector.ConnectorSettings.Stored;

import com.antonio.bodydashboard.config.AiInterpretationProperties;
import com.antonio.bodydashboard.dto.ConnectorOptions;
import com.antonio.bodydashboard.dto.ConnectorOptions.Provider;
import com.antonio.bodydashboard.dto.ConnectorSettingsRequest;
import com.antonio.bodydashboard.dto.ConnectorSettingsResponse;
import com.antonio.bodydashboard.exception.InvalidRequestException;
import java.io.IOException;
import java.net.URI;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.attribute.PosixFilePermissions;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import tools.jackson.databind.ObjectMapper;

@Service
public class ConnectorSettingsService {
    private static final int MAX_SETTINGS_BYTES = 32768;
    private static final int DEFAULT_CLI_TIMEOUT_SECONDS = 180;
    private final ObjectMapper mapper;
    private final jakarta.validation.Validator validator;
    private final AiInterpretationProperties environment;
    private final Path file;

    public ConnectorSettingsService(
            ObjectMapper mapper,
            jakarta.validation.Validator validator,
            AiInterpretationProperties environment,
            @Value("${body-dashboard.ai.connectors.settings-file:}") String configuredFile) {
        this.mapper = mapper;
        this.validator = validator;
        this.environment = environment;
        this.file = configuredFile.isBlank()
                ? Path.of(System.getProperty("user.home"), ".local", "share", "body-dashboard", "ai-connectors.json")
                : Path.of(configuredFile).toAbsolutePath();
    }

    public synchronized ConnectorSettingsResponse view() {
        Stored current = snapshot();
        return new ConnectorSettingsResponse(
                current.config(), !current.apiKey().isBlank(), Files.exists(file) ? "saved" : "environment");
    }

    public synchronized Stored snapshot() {
        if (Files.exists(file, LinkOption.NOFOLLOW_LINKS)) {
            try {
                if (Files.isSymbolicLink(file) || !Files.isRegularFile(file) || Files.size(file) > MAX_SETTINGS_BYTES) {
                    throw new IOException();
                }
                Files.setPosixFilePermissions(file, PosixFilePermissions.fromString("rw-------"));
                Stored stored = mapper.readValue(Files.readString(file), Stored.class);
                validate(stored);
                return stored;
            } catch (Exception exception) {
                throw new ConnectorException(CONFIGURATION);
            }
        }
        ConnectorOptions options = new ConnectorOptions(
                environment.getProvider() == AiInterpretationProperties.Provider.OPENAI_COMPATIBLE
                        ? Provider.OPENAI_COMPATIBLE
                        : Provider.NONE,
                "",
                "",
                environment.getModel(),
                environment.getBaseUrl().toString(),
                (int) environment.getTimeout().toSeconds(),
                DEFAULT_CLI_TIMEOUT_SECONDS);
        return new Stored(options, environment.getApiKey());
    }

    public synchronized Stored draft(ConnectorSettingsRequest update) {
        if (update == null || !validator.validate(update).isEmpty()) {
            throw new ConnectorException(INVALID_SETTINGS);
        }
        if (update.clearApiKey() && update.apiKey() != null && !update.apiKey().isBlank()) {
            throw new InvalidRequestException("Enter a replacement API key or remove it, not both.");
        }
        String key = update.clearApiKey()
                ? ""
                : update.apiKey() == null || update.apiKey().isBlank()
                        ? snapshot().apiKey()
                        : update.apiKey().trim();
        Stored stored = new Stored(update.config(), key);
        validate(stored);
        return stored;
    }

    public synchronized ConnectorSettingsResponse save(ConnectorSettingsRequest update) {
        Stored stored = draft(update);
        Path temporary = null;
        try {
            Path directory = file.getParent();
            if (Files.isSymbolicLink(directory)) {
                throw new IOException();
            }
            Files.createDirectories(
                    directory, PosixFilePermissions.asFileAttribute(PosixFilePermissions.fromString("rwx------")));
            Files.setPosixFilePermissions(directory, PosixFilePermissions.fromString("rwx------"));
            if (Files.isSymbolicLink(file)) {
                throw new IOException();
            }
            temporary = Files.createTempFile(
                    directory,
                    ".ai-connectors-",
                    ".tmp",
                    PosixFilePermissions.asFileAttribute(PosixFilePermissions.fromString("rw-------")));
            Files.writeString(temporary, mapper.writeValueAsString(stored));
            Files.move(temporary, file, StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
            return new ConnectorSettingsResponse(
                    stored.config(), !stored.apiKey().isBlank(), "saved");
        } catch (Exception exception) {
            throw new ConnectorException(CONFIGURATION);
        } finally {
            if (temporary != null) {
                try {
                    Files.deleteIfExists(temporary);
                } catch (IOException ignored) {
                }
            }
        }
    }

    private void validate(Stored stored) {
        if (stored == null
                || !validator.validate(stored).isEmpty()
                || stored.apiKey().chars().anyMatch(Character::isISOControl)) {
            throw new ConnectorException(INVALID_SETTINGS);
        }
        var config = stored.config();
        for (String model : new String[] {config.claudeModel(), config.codexModel(), config.apiModel()}) {
            if (model.trim().startsWith("-") || model.chars().anyMatch(Character::isISOControl)) {
                throw new ConnectorException(INVALID_SETTINGS);
            }
        }
        try {
            URI uri = URI.create(config.apiBaseUrl());
            if (!"https".equalsIgnoreCase(uri.getScheme())
                    || uri.getHost() == null
                    || uri.getUserInfo() != null
                    || uri.getFragment() != null
                    || uri.getQuery() != null) {
                throw new IllegalArgumentException();
            }
        } catch (Exception exception) {
            throw new ConnectorException(INVALID_SETTINGS);
        }
        if (config.provider() == Provider.OPENAI_COMPATIBLE
                && (config.apiModel().isBlank() || stored.apiKey().isBlank())) {
            throw new InvalidRequestException("The API connector requires a model and an API key.");
        }
    }
}
