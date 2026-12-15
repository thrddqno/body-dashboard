package com.antonio.bodydashboard.service.ai.connector;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class CliProcessRunnerTest {
    @TempDir
    Path directory;

    private final CliProcessRunner runner = new CliProcessRunner();

    @Test
    void sendsInputLiterallyAndCapturesBothStreams() {
        String input = "$(touch should-not-exist)\nfitness context";
        var result = runner.run(
                List.of("/bin/sh", "-c", "cat; printf diagnostic >&2"), input, directory, Duration.ofSeconds(3));
        assertThat(result.exitCode()).isZero();
        assertThat(result.stdout()).isEqualTo(input);
        assertThat(result.stderr()).isEqualTo("diagnostic");
        assertThat(directory.resolve("should-not-exist")).doesNotExist();
    }

    @Test
    void timesOutAndKillsDescendants() throws Exception {
        var pidFile = directory.resolve("child.pid");
        long start = System.nanoTime();
        assertThatThrownBy(() -> runner.run(
                        List.of("/bin/sh", "-c", "sleep 20 & echo $! > child.pid; wait"),
                        "",
                        directory,
                        Duration.ofMillis(200)))
                .isInstanceOf(ConnectorException.class)
                .extracting(error -> ((ConnectorException) error).code())
                .isEqualTo(ConnectorException.Code.TIMEOUT);
        long pid = Long.parseLong(Files.readString(pidFile).trim());
        Thread.sleep(100);
        assertThat(ProcessHandle.of(pid).map(ProcessHandle::isAlive).orElse(false))
                .isFalse();
        assertThat(Duration.ofNanos(System.nanoTime() - start)).isLessThan(Duration.ofSeconds(3));
    }

    @Test
    void cleansUpChildEvenWhenParentExitsImmediately() throws Exception {
        long start = System.nanoTime();
        var result = runner.run(
                List.of("/bin/sh", "-c", "sleep 20 & echo $! > orphan.pid; exit 0"),
                "",
                directory,
                Duration.ofSeconds(3));
        assertThat(result.exitCode()).isZero();
        long pid =
                Long.parseLong(Files.readString(directory.resolve("orphan.pid")).trim());
        Thread.sleep(100);
        // An orphan can briefly remain as a zombie until the host's init reaps it.
        Path stat = Path.of("/proc", Long.toString(pid), "stat");
        assertThat(!Files.exists(stat) || Files.readString(stat).split(" ")[2].equals("Z"))
                .isTrue();
        assertThat(Duration.ofNanos(System.nanoTime() - start)).isLessThan(Duration.ofSeconds(3));
    }

    @Test
    void boundsOutputAndReportsMissingExecutable() {
        assertThatThrownBy(() -> runner.run(
                        List.of("/usr/bin/python3", "-c", "print('x' * 1100000)"),
                        "",
                        directory,
                        Duration.ofSeconds(3)))
                .isInstanceOf(ConnectorException.class);
        assertThatThrownBy(() -> runner.run(
                        List.of(directory.resolve("missing").toString()), "", directory, Duration.ofSeconds(1)))
                .isInstanceOf(ConnectorException.class)
                .extracting(error -> ((ConnectorException) error).code())
                .isEqualTo(ConnectorException.Code.NOT_INSTALLED);
    }
}
