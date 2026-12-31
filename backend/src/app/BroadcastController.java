package app;

import java.io.IOException;
import java.net.URI;
import java.net.URISyntaxException;
import java.nio.file.DirectoryStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;
import java.util.logging.Level;
import java.util.logging.Logger;
import media.MediaExtractor;
import transcription.Transcriber;
import transcription.TranscriptionConfig;
import transcription.TranscriptionResult;
import transcription.TranscriptionService;
import transcription.WhisperServerManager;

// Starts and stops the transcription of one channel, and keeps its status and results in memory
public final class BroadcastController {
    private enum Status { IDLE, STARTING, TRANSCRIBING, STOPPING, ERROR }

    private static final Set<String> APPROVED_HOSTS = Set.of(
        "kancdn.medonecdn.net", "r.il.cdn-redge.media", "i24newshebrew-cdn.encoders.immergo.tv");

    // AudioSegmenter writes every recording here, always with the same file names
    private static final Path AUDIO_DIRECTORY = Path.of("backend", "output", "audio");
    private static final DateTimeFormatter SESSION_NAME = DateTimeFormatter.ofPattern("yyyy-MM-dd_HH-mm-ss");

    private static final int MAX_RESULTS = 2000; // more than 4 hours
    private static final int CHECK_INTERVAL_SECONDS = 2;
    private static final long AUDIO_TIMEOUT_MS = 45_000;
    private static final long PAGE_TIMEOUT_MS = 180_000; // browsers slow down hidden pages to one request a minute
    private static final Logger LOGGER = Logger.getLogger(BroadcastController.class.getName());

    // Starting, stopping and checking all run on this one thread, so they never overlap
    private final ScheduledExecutorService worker = Executors.newSingleThreadScheduledExecutor();
    private final MediaExtractor extractor = new MediaExtractor();
    private final WhisperServerManager whisperServer = new WhisperServerManager();
    private TranscriptionService transcriptionService; // used only by the worker thread

    private volatile long lastAudioAt;
    private volatile long lastPageRequestAt;

    // Shared between threads, so used only inside synchronized methods
    private final Deque<TranscriptionResult> results = new ArrayDeque<>();
    private Status status = Status.IDLE;
    private String error = "";
    private long sessionId; // the time the session started
    private String channelId = "";
    private String streamUrl = "";

    public BroadcastController() {
        worker.scheduleWithFixedDelay(
            this::checkSession, CHECK_INTERVAL_SECONDS, CHECK_INTERVAL_SECONDS, TimeUnit.SECONDS);
    }


    // ---------- Called by ApiServer. These methods return immediately. ----------

    public synchronized long start(String channelId, String streamUrl) {
        if (status != Status.IDLE && status != Status.ERROR) {
            throw new IllegalStateException("כבר מתבצע תמלול. יש לעצור אותו לפני שמתחילים תמלול חדש.");
        }
        if (!channelId.matches("[\\w-]{1,50}")) { // it is also a directory name
            throw new IllegalArgumentException("מזהה הערוץ אינו תקין.");
        }
        requireApprovedUrl(streamUrl);

        this.channelId = channelId;
        this.streamUrl = streamUrl;
        results.clear();
        error = "";
        sessionId = System.currentTimeMillis();
        lastPageRequestAt = sessionId;
        status = Status.STARTING;

        worker.execute(() -> startComponents(channelId, streamUrl));
        return sessionId;
    }

    // Does nothing unless a channel is being transcribed
    public void stop() {
        if (beginStopping()) {
            worker.execute(() -> stopComponents(""));
        }
    }

    // The current status, with only the results after the given segment
    public synchronized Map<String, Object> getUpdates(long afterSegmentIndex) {
        lastPageRequestAt = System.currentTimeMillis();

        List<Object> segments = new ArrayList<>();
        for (TranscriptionResult result : results) {
            if (result.segmentIndex > afterSegmentIndex) {
                segments.add(Map.of(
                    "segmentIndex", result.segmentIndex,
                    "startTimeMs", result.startTimeMs,
                    "endTimeMs", result.endTimeMs,
                    "text", result.text,
                    "processingTimeMs", result.processingTimeMs));
            }
        }

        return Map.of(
            "sessionId", sessionId,
            "status", status,
            "error", error,
            "channelId", channelId,
            "streamUrl", streamUrl,
            "segments", segments);
    }


    // ---------- Run on the worker thread ----------

    private void startComponents(String channelId, String streamUrl) {
        try {
            String sessionName = LocalDateTime.now().format(SESSION_NAME);
            Path sessionDirectory = AUDIO_DIRECTORY.resolve(channelId).resolve(sessionName);

            // Recordings left by an earlier run. The new session uses the same file names.
            moveRecordings(AUDIO_DIRECTORY.resolve("earlier").resolve(sessionName));

            closeLeftoverWhisper();
            whisperServer.start();

            TranscriptionService service = new TranscriptionService(new Transcriber(), this::addResult);
            transcriptionService = service;
            service.start();

            lastAudioAt = System.currentTimeMillis();
            extractor.startExtraction(streamUrl, segment -> {
                lastAudioAt = System.currentTimeMillis();
                service.submit(segment);
                keepRecording(sessionDirectory);
            });
            setStatus(Status.TRANSCRIBING, "");
        } catch (Throwable e) { // also an Error, otherwise the status would stay STARTING forever
            LOGGER.log(Level.SEVERE, "Failed to start transcription.", e);
            stopComponents("לא ניתן להתחיל את התמלול. " + e.getMessage());
        }
    }

    // Runs on the audio thread, right after AudioSegmenter wrote the file
    private static void keepRecording(Path sessionDirectory) {
        try {
            moveRecordings(sessionDirectory);
        } catch (IOException e) { // the file stays, and is moved together with the next one
            LOGGER.log(Level.WARNING, "Failed to move a recording to " + sessionDirectory, e);
        }
    }

    // Moves the files that are directly inside the audio directory. Never replaces a file.
    private static void moveRecordings(Path target) throws IOException {
        Files.createDirectories(AUDIO_DIRECTORY);
        try (DirectoryStream<Path> recordings = Files.newDirectoryStream(AUDIO_DIRECTORY, "*.wav")) {
            for (Path recording : recordings) {
                Files.createDirectories(target);
                Files.move(recording, target.resolve(recording.getFileName()));
            }
        }
    }

    // Closing the console window kills Java before it can stop whisper-server, which then keeps
    // the port busy. A whisper-server whose parent no longer exists is such a leftover.
    private static void closeLeftoverWhisper() {
        String executable = TranscriptionConfig.SERVER_EXECUTABLE.toString();
        ProcessHandle.allProcesses()
            .filter(process -> process.info().command().orElse("").equalsIgnoreCase(executable))
            .filter(process -> process.parent().isEmpty())
            .forEach(process -> {
                LOGGER.warning("Closing a whisper-server left by an earlier run. PID: " + process.pid());
                process.destroyForcibly();
                // Limited, so a process that does not close cannot block the start forever
                process.onExit().completeOnTimeout(null, 5, TimeUnit.SECONDS).join();
            });
    }

    // An empty message means a normal stop
    private void stopComponents(String errorMessage) {
        try {
            extractor.stopExtraction();
            if (transcriptionService != null) {
                transcriptionService.stop(); // finishes the waiting segments first
                transcriptionService = null;
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } finally {
            whisperServer.stop();
            setStatus(errorMessage.isEmpty() ? Status.IDLE : Status.ERROR, errorMessage);
        }
    }

    // Ends a session that cannot continue, or that no page is following anymore
    private void checkSession() {
        long now = System.currentTimeMillis();

        if (!extractor.isExtracting()) {
            endSession("קבלת השידור נפסקה. אפשר לנסות שוב או לבחור ערוץ אחר.");
        } else if (!whisperServer.isRunning()) {
            endSession("מנוע התמלול נסגר באופן לא צפוי. אפשר לנסות שוב.");
        } else if (now - lastAudioAt > AUDIO_TIMEOUT_MS) {
            endSession("לא מתקבל אודיו מהשידור. אפשר לנסות שוב או לבחור ערוץ אחר.");
        } else if (now - lastPageRequestAt > PAGE_TIMEOUT_MS) {
            LOGGER.info("No page is open. Stopping transcription.");
            endSession("");
        }
    }

    private void endSession(String errorMessage) {
        if (beginStopping()) {
            stopComponents(errorMessage);
        }
    }


    // ---------- Shared state ----------

    // Only one caller gets true, so every session is stopped exactly once
    private synchronized boolean beginStopping() {
        if (status != Status.TRANSCRIBING) {
            return false;
        }
        status = Status.STOPPING;
        return true;
    }

    private synchronized void setStatus(Status status, String error) {
        this.status = status;
        this.error = error;
    }

    private synchronized void addResult(TranscriptionResult result) {
        results.addLast(result);
        if (results.size() > MAX_RESULTS) {
            results.removeFirst();
        }
    }

    // FFmpeg opens only addresses of streaming servers we know
    private static void requireApprovedUrl(String streamUrl) {
        URI uri;
        try {
            uri = new URI(streamUrl);
        } catch (URISyntaxException e) {
            throw new IllegalArgumentException("כתובת השידור אינה תקינה.");
        }

        boolean isApproved = "https".equals(uri.getScheme())
            && uri.getUserInfo() == null
            && uri.getHost() != null
            && APPROVED_HOSTS.contains(uri.getHost());
        if (!isApproved) {
            throw new IllegalArgumentException("הערוץ הזה זמין לצפייה בלבד. אפשר לתמלל רק שידורים ממקורות מאושרים.");
        }
    }
}
