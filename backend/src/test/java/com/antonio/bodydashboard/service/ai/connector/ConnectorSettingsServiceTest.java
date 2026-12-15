package com.antonio.bodydashboard.service.ai.connector;

import static com.antonio.bodydashboard.service.ai.connector.ConnectorSettings.Options;
import static com.antonio.bodydashboard.service.ai.connector.ConnectorSettings.Provider;
import static com.antonio.bodydashboard.service.ai.connector.ConnectorSettings.Update;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.antonio.bodydashboard.config.AiInterpretationProperties;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.PosixFilePermissions;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import tools.jackson.databind.json.JsonMapper;

class ConnectorSettingsServiceTest {
    @TempDir
    Path directory;

    private final JsonMapper mapper = JsonMapper.builder().build();

    private Options options(Provider provider) {
        return new Options(provider, "", "", "example-model", "https://api.example.com/v1", 30, 180);
    }

    private ConnectorSettingsService service() {
        return new ConnectorSettingsService(
                mapper,
                new AiInterpretationProperties(),
                directory.resolve("private/settings.json").toString());
    }

    @Test
    void savesPrivatelyMasksKeyAndPreservesItOnBlankUpdate() throws Exception {
        var service = service();
        assertThat(service.view().source()).isEqualTo("environment");
        var saved = service.save(new Update(options(Provider.OPENAI_COMPATIBLE), "secret-test-value", false));
        assertThat(saved.apiKeyConfigured()).isTrue();
        assertThat(mapper.writeValueAsString(saved)).doesNotContain("secret-test-value");
        var file = directory.resolve("private/settings.json");
        assertThat(Files.getPosixFilePermissions(file)).isEqualTo(PosixFilePermissions.fromString("rw-------"));
        assertThat(Files.getPosixFilePermissions(file.getParent()))
                .isEqualTo(PosixFilePermissions.fromString("rwx------"));
        service.save(new Update(options(Provider.CODEX), "", false));
        assertThat(service().snapshot().apiKey()).isEqualTo("secret-test-value");
        service.save(new Update(options(Provider.NONE), null, true));
        assertThat(service().view().apiKeyConfigured()).isFalse();
    }

    @Test
    void testDraftDoesNotWriteOrReplaceSavedSettings() {
        var service = service();
        service.save(new Update(options(Provider.CODEX), null, false));
        assertThat(service.draft(new Update(options(Provider.CLAUDE_CODE), "draft-only", false))
                        .config()
                        .provider())
                .isEqualTo(Provider.CLAUDE_CODE);
        assertThat(service.view().config().provider()).isEqualTo(Provider.CODEX);
        assertThat(service.snapshot().apiKey()).isEmpty();
    }

    @Test
    void rejectsUnsafeUrlsModelsAndInvalidTimeoutWithoutChangingSavedFile() throws Exception {
        var service = service();
        service.save(new Update(options(Provider.CODEX), null, false));
        String before = Files.readString(directory.resolve("private/settings.json"));
        for (String url :
                new String[] {"http://example.com", "https://key@example.com", "https://example.com/?token=secret"}) {
            var bad = new Options(Provider.NONE, "", "", "", url, 30, 180);
            assertThatThrownBy(() -> service.save(new Update(bad, null, false))).isInstanceOf(ConnectorException.class);
        }
        assertThatThrownBy(() -> service.save(new Update(
                        new Options(Provider.CODEX, "", "--dangerous", "", "https://example.com", 30, 180),
                        null,
                        false)))
                .isInstanceOf(ConnectorException.class);
        assertThatThrownBy(() -> service.save(new Update(
                        new Options(Provider.CODEX, "", "", "", "https://example.com", 30, 301), null, false)))
                .isInstanceOf(ConnectorException.class);
        assertThat(Files.readString(directory.resolve("private/settings.json"))).isEqualTo(before);
    }

    @Test
    void corruptFileAndSymlinksFailWithoutFallingBackToEnvironment() throws Exception {
        var service = service();
        Files.createDirectories(directory.resolve("private"));
        Files.writeString(directory.resolve("private/settings.json"), "{invalid");
        assertThatThrownBy(service::snapshot).isInstanceOf(ConnectorException.class);
        Files.delete(directory.resolve("private/settings.json"));
        var outside = directory.resolve("untouched");
        Files.writeString(outside, "not a configuration");
        Files.createSymbolicLink(directory.resolve("private/settings.json"), outside);
        assertThatThrownBy(() -> service.save(new Update(options(Provider.CODEX), null, false)))
                .isInstanceOf(ConnectorException.class);
        assertThat(Files.readString(outside)).isEqualTo("not a configuration");
    }

    @Test
    void environmentSuppliesDefaultsUntilFirstSave() {
        var env = new AiInterpretationProperties();
        env.setProvider(AiInterpretationProperties.Provider.OPENAI_COMPATIBLE);
        env.setApiKey("environment-key");
        env.setModel("environment-model");
        var service = new ConnectorSettingsService(
                mapper, env, directory.resolve("settings.json").toString());
        assertThat(service.view().config().apiModel()).isEqualTo("environment-model");
        service.save(new Update(options(Provider.NONE), null, true));
        assertThat(service.snapshot().apiKey()).isEmpty();
        assertThat(service.view().source()).isEqualTo("saved");
    }
}
