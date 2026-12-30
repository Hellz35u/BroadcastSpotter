package backend.transcription;

import java.nio.file.Path;
import java.time.Duration;

// Settings of the local whisper-server transcription
public final class TranscriptionConfig {

    // Available models
    public static final String IVRIT_TURBO_MODEL = "ivrit-turbo-ggml.bin";
    public static final String WHISPER_SMALL_MODEL = "ggml-small-q5_1.bin";
    public static final String WHISPER_BASE_MODEL = "ggml-base-q5_1.bin";

    // Change this line to use another model
    public static final String ACTIVE_MODEL = IVRIT_TURBO_MODEL;

    // Files
    public static final Path WHISPER_DIRECTORY = Path.of(System.getProperty("user.home"), "tools", "whisper");
    public static final Path SERVER_EXECUTABLE = WHISPER_DIRECTORY.resolve("Release/whisper-server.exe");
    public static final Path MODEL_PATH = WHISPER_DIRECTORY.resolve("models").resolve(ACTIVE_MODEL);
    public static final Path SERVER_LOG = Path.of("backend/logs/whisper-server.log");

    // Server
    public static final String SERVER_HOST = "127.0.0.1";
    public static final int SERVER_PORT = 8080;
    public static final String SERVER_URL = "http://" + SERVER_HOST + ":" + SERVER_PORT;
    public static final int THREADS = 4;

    // Transcription
    public static final String LANGUAGE = "he";

    // 0 = full 30 second window. 512 is faster, but only fits audio up to 10.2 seconds.
    public static final int AUDIO_CONTEXT = 0;

    // Timeouts
    public static final Duration CONNECT_TIMEOUT = Duration.ofSeconds(2);
    public static final Duration REQUEST_TIMEOUT = Duration.ofSeconds(120);
    public static final Duration STARTUP_TIMEOUT = Duration.ofSeconds(60);
}
