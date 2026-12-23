package media;

import java.io.IOException;
import java.util.List;
import java.util.logging.Logger;


public class MediaExtractor
{
    private static final String NETWORK_TIMEOUT = "15000000";

    private static final Logger LOGGER = Logger.getLogger(MediaExtractor.class.getName());
    private final FFmpegManager ffmpegManager;

    public MediaExtractor()
    {
        this.ffmpegManager = new FFmpegManager();
    }

    public void startExtraction(String url) throws IOException
    {
        if(url == null || url.isBlank())
        {
            throw new IllegalArgumentException("URL cannot be null or empty.");
        }

        if(ffmpegManager.isRunning())
        {
            throw new IllegalStateException("Extraction is already running.");
        }

        ffmpegManager.start(buildCommand(url));

        LOGGER.info("FFmpeg audio extraction process started.");
    }

    public void stopExtraction() throws InterruptedException
    {
        ffmpegManager.stop();   
    }

    public boolean isExtracting()
    {
        return ffmpegManager.isRunning();
    }

    public int getExitCode()
    {
        return ffmpegManager.getExitCode();
    }

    private List<String> buildCommand(String url)
    {
        return List.of(
            "ffmpeg",
            "-loglevel", "warning",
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