package backend.transcription;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.concurrent.TimeUnit;
import java.util.logging.Logger;

// Owns one whisper-server process. The model stays loaded until stop().
public final class WhisperServerManager {
    private static final int SHUTDOWN_TIMEOUT_SECONDS = 5;
    private static final int READY_CHECK_INTERVAL_MS = 200;
    private static final int PORT_CHECK_TIMEOUT_MS = 500;
    private static final Logger LOGGER = Logger.getLogger(WhisperServerManager.class.getName());

    private final HttpClient httpClient = HttpClient.newHttpClient();
    private volatile Process process;
    private volatile boolean stopRequested;

    public WhisperServerManager() {
        Runtime.getRuntime().addShutdownHook(new Thread(this::stop));
    }

    // Returns when the model is loaded. Does nothing if our server is already running.
    public synchronized void start() throws IOException, InterruptedException {
        if (isRunning()) {
            return;
        }

        requireFile(TranscriptionConfig.SERVER_EXECUTABLE);
        requireFile(TranscriptionConfig.MODEL_PATH);
        if (isPortInUse()) {
            throw new IOException("Port " + TranscriptionConfig.SERVER_PORT
                + " is already in use, maybe by an earlier whisper-server. Close that program and try again.");
        }

        stopRequested = false;
        process = launchProcess();
        try {
            waitUntilReady();
        } catch (IOException | InterruptedException e) {
            stop();
            throw e;
        }

        LOGGER.info("whisper-server is ready. PID: " + process.pid() + ", model: " + TranscriptionConfig.ACTIVE_MODEL);
        process.onExit().thenAccept(this::logUnexpectedExit);
    }

    // Not synchronized: the shutdown hook must be able to stop a server that is still loading.
    public void stop() {
        if (!isRunning()) {
            return;
        }

        stopRequested = true;
        process.destroyForcibly();
        try {
            process.waitFor(SHUTDOWN_TIMEOUT_SECONDS, TimeUnit.SECONDS);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        }
    }

    public boolean isRunning() {
        return process != null && process.isAlive();
    }

    private static Process launchProcess() throws IOException {
        Files.createDirectories(TranscriptionConfig.SERVER_LOG.getParent());

        ProcessBuilder builder = new ProcessBuilder(
            TranscriptionConfig.SERVER_EXECUTABLE.toString(),
            "-m", TranscriptionConfig.MODEL_PATH.toString(),
            "-l", TranscriptionConfig.LANGUAGE,
            "-t", String.valueOf(TranscriptionConfig.THREADS),
            "--host", TranscriptionConfig.SERVER_HOST,
            "--port", String.valueOf(TranscriptionConfig.SERVER_PORT));
        builder.redirectErrorStream(true);
        builder.redirectOutput(TranscriptionConfig.SERVER_LOG.toFile());
        return builder.start();
    }

    private void waitUntilReady() throws IOException, InterruptedException {
        long deadline = System.nanoTime() + TranscriptionConfig.STARTUP_TIMEOUT.toNanos();

        while (!isReady()) {
            if (!process.isAlive()) {
                throw new IOException("whisper-server stopped during startup. Exit code: " + process.exitValue()
                    + ". See " + TranscriptionConfig.SERVER_LOG);
            }
            if (System.nanoTime() > deadline) {
                throw new IOException("whisper-server took too long to start. See " + TranscriptionConfig.SERVER_LOG);
            }
            Thread.sleep(READY_CHECK_INTERVAL_MS);
        }
    }

    private boolean isReady() throws InterruptedException {
        HttpRequest request = HttpRequest.newBuilder(URI.create(TranscriptionConfig.SERVER_URL + "/health"))
            .timeout(TranscriptionConfig.CONNECT_TIMEOUT)
            .build();
        try {
            return httpClient.send(request, HttpResponse.BodyHandlers.discarding()).statusCode() == 200;
        } catch (IOException e) {
            return false; // the port opens only after the model is loaded
        }
    }

    private void logUnexpectedExit(Process finishedProcess) {
        if (!stopRequested) {
            LOGGER.severe("whisper-server terminated unexpectedly. Exit code: " + finishedProcess.exitValue());
        }
    }

    private static void requireFile(Path file) throws IOException {
        if (!Files.isRegularFile(file)) {
            throw new IOException("File not found: " + file);
        }
    }

    // whisper-server can start on a busy port on Windows, so we look for a listener ourselves.
    private static boolean isPortInUse() {
        InetSocketAddress address =
            new InetSocketAddress(TranscriptionConfig.SERVER_HOST, TranscriptionConfig.SERVER_PORT);
        try (Socket socket = new Socket()) {
            socket.connect(address, PORT_CHECK_TIMEOUT_MS);
            return true;
        } catch (IOException e) {
            return false;
        }
    }
}
