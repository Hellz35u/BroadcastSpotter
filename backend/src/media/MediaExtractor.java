package media;

import java.io.IOException;
import java.util.List;
import java.util.function.Consumer;
import java.util.logging.Logger;
import java.io.InputStream;
import java.util.logging.Level;


public class MediaExtractor
{
    private static final String NETWORK_TIMEOUT = "15000000";

    private static final Logger LOGGER = Logger.getLogger(MediaExtractor.class.getName());
    private final FFmpegManager ffmpegManager;

    private volatile Thread audioThread;

    public MediaExtractor()
    {
        this.ffmpegManager = new FFmpegManager();
    }

    public void startExtraction(String url) throws IOException
    {
        startExtraction(url, segment -> {});
    }

    public synchronized void startExtraction(String url, Consumer<AudioSegment> segmentConsumer) throws IOException
    {
        if(url == null || url.isBlank())
        {
            throw new IllegalArgumentException("URL cannot be null or empty.");
        }

        if(isExtracting())
        {
            throw new IllegalStateException("Extraction is already running.");
        }

        ffmpegManager.start(buildCommand(url));
        InputStream audioStream = ffmpegManager.getAudioStream();
        AudioSegmenter segmenter = new AudioSegmenter(audioStream, segmentConsumer);

        audioThread = new Thread(() ->
        {
            try (audioStream)
            {
                segmenter.processStream();
            }
            catch (IOException e)
            {
                LOGGER.log(Level.SEVERE, "Audio read failed.", e);
            }

            }, "audio-reader");

            audioThread.start();
        }

    public synchronized void stopExtraction() throws InterruptedException
    {
        ffmpegManager.stop();

        if (audioThread != null)
        {
            audioThread.join();
        }

        LOGGER.info("Audio extraction stopped.");
    }

    public boolean isExtracting()
    {
        Thread reader = audioThread;

        return ffmpegManager.isRunning() || (reader != null && reader.isAlive());
    }

    public int getExitCode()
    {
        return ffmpegManager.getExitCode();
    }

    private List<String> buildCommand(String url)
    {
        return List.of(
            "ffmpeg",
            "-loglevel", "info",
            "-nostats",
            "-rw_timeout", NETWORK_TIMEOUT,
            "-i", url,
            "-map", "0:a:0",
            "-c:a", AudioConfig.AUDIO_CODEC,
            "-ac", String.valueOf(AudioConfig.CHANNELS),
            "-ar", String.valueOf(AudioConfig.SAMPLE_RATE),
            "-f", AudioConfig.AUDIO_FORMAT,
            "pipe:1"
        );
    }
}