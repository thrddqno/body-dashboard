package com.antonio.bodydashboard.service.ai.connector;

import static com.antonio.bodydashboard.service.ai.connector.ConnectorException.Code.CONFIGURATION;
import static com.antonio.bodydashboard.service.ai.connector.ConnectorException.Code.INVALID_SETTINGS;
import static com.antonio.bodydashboard.service.ai.connector.ConnectorSettings.Options;
import static com.antonio.bodydashboard.service.ai.connector.ConnectorSettings.Provider;
import static com.antonio.bodydashboard.service.ai.connector.ConnectorSettings.Stored;
import static com.antonio.bodydashboard.service.ai.connector.ConnectorSettings.Update;
import static com.antonio.bodydashboard.service.ai.connector.ConnectorSettings.View;

import com.antonio.bodydashboard.config.AiInterpretationProperties;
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
    private final ObjectMapper mapper;
    private final AiInterpretationProperties environment;
    private final Path file;

    public ConnectorSettingsService(
            ObjectMapper mapper,
            AiInterpretationProperties environment,
            @Value("${body-dashboard.ai.connectors.settings-file:}") String configuredFile) {
        this.mapper = mapper;
        this.environment = environment;
        this.file = configuredFile.isBlank()
                ? Path.of(System.getProperty("user.home"), ".local", "share", "body-dashboard", "ai-connectors.json")
                : Path.of(configuredFile).toAbsolutePath();
    }

    public synchronized View view() {
        Stored current = snapshot();
        return new View(current.config(), !current.apiKey().isBlank(), Files.exists(file) ? "saved" : "environment");
    }

    public synchronized Stored snapshot() {
        if (Files.exists(file, LinkOption.NOFOLLOW_LINKS)) {
            try {
                if (Files.isSymbolicLink(file) || !Files.isRegularFile(file) || Files.size(file) > 32768) {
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
        Options options = new Options(
                environment.getProvider() == AiInterpretationProperties.Provider.OPENAI_COMPATIBLE
                        ? Provider.OPENAI_COMPATIBLE
                        : Provider.NONE,
                "",
                "",
                environment.getModel(),
                environment.getBaseUrl().toString(),
                (int) environment.getTimeout().toSeconds(),
                180);
        return new Stored(options, environment.getApiKey());
    }

    public synchronized Stored draft(Update update) {
        if (update == null || update.config() == null) {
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

    public synchronized View save(Update update) {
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
            return new View(stored.config(), !stored.apiKey().isBlank(), "saved");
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
                || stored.config() == null
                || stored.apiKey() == null
                || stored.apiKey().length() > 4096
                || stored.apiKey().chars().anyMatch(Character::isISOControl)) {
            throw new ConnectorException(INVALID_SETTINGS);
        }
        var config = stored.config();
        if (config.provider() == null
                || config.cliTimeoutSeconds() < 30
                || config.cliTimeoutSeconds() > 300
                || config.apiTimeoutSeconds() < 1
                || config.apiTimeoutSeconds() > 300) {
            throw new ConnectorException(INVALID_SETTINGS);
        }
        for (String model : new String[] {config.claudeModel(), config.codexModel(), config.apiModel()}) {
            if (model == null
                    || model.length() > 150
                    || model.trim().startsWith("-")
                    || model.chars().anyMatch(Character::isISOControl)) {
                throw new ConnectorException(INVALID_SETTINGS);
            }
        }
        try {
            URI uri = URI.create(config.apiBaseUrl());
            if (config.apiBaseUrl().length() > 2048
                    || !"https".equalsIgnoreCase(uri.getScheme())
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
