package transcription;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Consumer;
import java.util.logging.Level;
import java.util.logging.Logger;
import javax.sound.sampled.AudioFileFormat;
import javax.sound.sampled.AudioFormat;
import javax.sound.sampled.AudioInputStream;
import javax.sound.sampled.AudioSystem;
import media.AudioConfig;
import media.AudioSegment;

// Transcribes audio segments on its own thread, so audio extraction never waits
public final class TranscriptionService {
    private static final int QUEUE_CAPACITY = 5;
    private static final int QUEUE_POLL_MS = 500;
    private static final int STOP_TIMEOUT_MS = 30_000;
    private static final long HALF_OVERLAP_MS =
        AudioConfig.OVERLAP_SIZE * 1000L / AudioConfig.BYTES_PER_SECOND / 2;
    private static final Logger LOGGER = Logger.getLogger(TranscriptionService.class.getName());

    private final Transcriber transcriber;
    private final Consumer<TranscriptionResult> resultConsumer;
    private final BlockingQueue<AudioSegment> queue = new ArrayBlockingQueue<>(QUEUE_CAPACITY);
    private final AtomicInteger droppedSegments = new AtomicInteger();
    private final Thread worker = new Thread(this::processQueue, "transcription-worker");
    private volatile boolean running;

    // resultConsumer is called by the worker thread after each transcribed segment
    public TranscriptionService(Transcriber transcriber, Consumer<TranscriptionResult> resultConsumer) {
        this.transcriber = transcriber;
        this.resultConsumer = resultConsumer;
    }

    public void start() {
        running = true;
        worker.start();
    }

    // Called by the audio thread. Never waits: when the queue is full, the oldest segment is dropped.
    public void submit(AudioSegment segment) {
        while (!queue.offer(segment)) {
            AudioSegment oldest = queue.poll();
            if (oldest != null) {
                droppedSegments.incrementAndGet();
                LOGGER.warning("Queue is full. Dropped segment " + oldest.getSegmentIndex()
                    + " (" + formatTime(oldest.getStartTimeMs()) + ")");
            }
        }
    }

    // Call after audio extraction has stopped. Finishes the waiting segments first.
    public void stop() throws InterruptedException {
        running = false;
        worker.join(STOP_TIMEOUT_MS);
        if (worker.isAlive()) {
            LOGGER.warning("Transcription did not finish in time. Segments left: " + queue.size());
            worker.interrupt();
            worker.join();
        }
    }

    private void processQueue() {
        try {
            while (running || !queue.isEmpty()) {
                AudioSegment segment = queue.poll(QUEUE_POLL_MS, TimeUnit.MILLISECONDS);
                if (segment != null) {
                    transcribeSegment(segment);
                }
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt(); // stop() gave up waiting, so the thread ends here
        }
    }

    private void transcribeSegment(AudioSegment segment) throws InterruptedException {
        long startedAt = System.nanoTime();
        try {
            byte[] wavData = toWav(segment.getAudioData());
            List<Word> words = transcriber.transcribe(wavData, segment.getStartTimeMs());
            long processingTimeMs = (System.nanoTime() - startedAt) / 1_000_000;

            TranscriptionResult result = new TranscriptionResult(
                segment.getSegmentIndex(), segment.getStartTimeMs(), segment.getEndTimeMs(),
                joinText(withoutOverlap(segment, words)), processingTimeMs);
            printResult(result);
            resultConsumer.accept(result);
        } catch (IOException | RuntimeException e) {
            LOGGER.log(Level.SEVERE, "Failed to transcribe segment " + segment.getSegmentIndex(), e);
        }
    }

    // Adds a wav header to the raw PCM audio, in memory
    private static byte[] toWav(byte[] pcmData) throws IOException {
        AudioFormat format = new AudioFormat(
            AudioConfig.SAMPLE_RATE, AudioConfig.BIT_DEPTH, AudioConfig.CHANNELS, true, false);
        long frameCount = pcmData.length / format.getFrameSize();

        ByteArrayOutputStream wav = new ByteArrayOutputStream();
        try (AudioInputStream audio =
                new AudioInputStream(new ByteArrayInputStream(pcmData), format, frameCount)) {
            AudioSystem.write(audio, AudioFileFormat.Type.WAVE, wav);
        }
        return wav.toByteArray();
    }

    private static String joinText(List<Word> words) {
        List<String> texts = new ArrayList<>();
        for (Word word : words) {
            texts.add(word.text);
        }
        return String.join(" ", texts);
    }

    private void printResult(TranscriptionResult result) {
        System.out.printf("%n[Segment %d | %s - %s | took %.1fs | queue: %d | dropped: %d]%n%s%n",
            result.segmentIndex,
            formatTime(result.startTimeMs),
            formatTime(result.endTimeMs),
            result.processingTimeMs / 1000.0,
            queue.size(),
            droppedSegments.get(),
            result.text.isEmpty() ? "(no speech)" : result.text);
    }

    // Neighbouring segments share 2 seconds. Each one shows the half that is closer to it.
    private static List<Word> withoutOverlap(AudioSegment segment, List<Word> words) {
        boolean isFirstSegment = segment.getSegmentIndex() == 0;
        long from = isFirstSegment ? 0 : segment.getStartTimeMs() + HALF_OVERLAP_MS;
        long to = segment.getEndTimeMs() - HALF_OVERLAP_MS;

        List<Word> visibleWords = new ArrayList<>();
        for (Word word : words) {
            long middle = (word.startMs + word.endMs) / 2;
            if (middle >= from && middle < to) {
                visibleWords.add(word);
            }
        }
        return visibleWords;
    }

    private static String formatTime(long ms) {
        long seconds = ms / 1000;
        return String.format("%02d:%02d:%02d", seconds / 3600, seconds / 60 % 60, seconds % 60);
    }
}
