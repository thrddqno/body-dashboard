package com.antonio.bodydashboard.service.ai.connector;

import static com.antonio.bodydashboard.service.ai.connector.ConnectorException.Code.FAILED;
import static com.antonio.bodydashboard.service.ai.connector.ConnectorException.Code.INVALID_RESPONSE;
import static com.antonio.bodydashboard.service.ai.connector.ConnectorException.Code.NOT_INSTALLED;
import static com.antonio.bodydashboard.service.ai.connector.ConnectorException.Code.TIMEOUT;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import org.springframework.stereotype.Component;

@Component
public class CliProcessRunner {
    public static final int MAX_OUTPUT_BYTES = 1024 * 1024;

    public record Result(int exitCode, String stdout, String stderr) {
        @Override
        public String toString() {
            return "CliProcessRunner.Result[output redacted]";
        }
    }

    public Result run(List<String> arguments, String input, Path directory, Duration timeout) {
        Process process;
        try {
            // A dedicated Linux process group also lets us terminate orphaned descendants.
            var command = new ArrayList<String>(List.of("/usr/bin/setsid", "--"));
            command.addAll(arguments);
            ProcessBuilder builder = new ProcessBuilder(command).directory(directory.toFile());
            // A connector uses the CLI's native login, never the API connector's key.
            for (String key : List.of("OPENAI_API_KEY", "CODEX_API_KEY", "ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN")) {
                builder.environment().remove(key);
            }
            process = builder.start();
        } catch (IOException exception) {
            throw new ConnectorException(NOT_INSTALLED);
        }
        var executor = Executors.newVirtualThreadPerTaskExecutor();
        var children = new HashSet<ProcessHandle>();
        var outputBytes = new AtomicInteger();
        try {
            Future<String> stdout = executor.submit(() -> readBounded(process.getInputStream(), process, outputBytes));
            Future<String> stderr = executor.submit(() -> readBounded(process.getErrorStream(), process, outputBytes));
            Future<?> writer = executor.submit(() -> {
                try (var stream = process.getOutputStream()) {
                    stream.write(input.getBytes(StandardCharsets.UTF_8));
                }
                return null;
            });
            long deadline = System.nanoTime() + timeout.toNanos();
            while (true) {
                process.descendants().forEach(children::add);
                if (process.waitFor(20, TimeUnit.MILLISECONDS)) {
                    break;
                }
                if (System.nanoTime() >= deadline) {
                    throw new ConnectorException(TIMEOUT);
                }
            }
            terminateGroup(process);
            if (process.exitValue() == 126 || process.exitValue() == 127) {
                throw new ConnectorException(NOT_INSTALLED);
            }
            writer.get(2, TimeUnit.SECONDS);
            return new Result(process.exitValue(), stdout.get(2, TimeUnit.SECONDS), stderr.get(2, TimeUnit.SECONDS));
        } catch (ConnectorException exception) {
            throw exception;
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
            throw new ConnectorException(FAILED);
        } catch (Exception exception) {
            throw new ConnectorException(INVALID_RESPONSE);
        } finally {
            children.forEach(child -> {
                if (child.isAlive()) {
                    child.destroyForcibly();
                }
            });
            terminate(process);
            executor.shutdownNow();
        }
    }

    private String readBounded(InputStream stream, Process process, AtomicInteger outputBytes) throws IOException {
        ByteArrayOutputStream output = new ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        int read;
        while ((read = stream.read(buffer)) != -1) {
            if (outputBytes.addAndGet(read) > MAX_OUTPUT_BYTES) {
                terminate(process);
                throw new IOException("CLI output limit exceeded");
            }
            output.write(buffer, 0, read);
        }
        return output.toString(StandardCharsets.UTF_8);
    }

    private void terminateGroup(Process process) {
        try {
            Process kill = new ProcessBuilder("/usr/bin/kill", "-KILL", "--", "-" + process.pid())
                    .redirectOutput(ProcessBuilder.Redirect.DISCARD)
                    .redirectError(ProcessBuilder.Redirect.DISCARD)
                    .start();
            if (!kill.waitFor(1, TimeUnit.SECONDS)) {
                kill.destroyForcibly();
            }
        } catch (IOException ignored) {
            // Descendant tracking below remains a fallback if the OS helper is unavailable.
        } catch (InterruptedException exception) {
            Thread.currentThread().interrupt();
        }
    }

    private void terminate(Process process) {
        terminateGroup(process);
        process.descendants().forEach(child -> {
            if (child.isAlive()) {
                child.destroyForcibly();
            }
        });
        if (process.isAlive()) {
            process.destroyForcibly();
        }
        try {
            process.getOutputStream().close();
            process.getInputStream().close();
            process.getErrorStream().close();
        } catch (IOException ignored) {
        }
    }
}
