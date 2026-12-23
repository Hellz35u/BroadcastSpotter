package media;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.logging.Logger;
import java.util.logging.Level;
import java.util.UUID;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;

public class MediaExtractor
{
    private static final String NETWORK_TIMEOUT = "15000000";
    private static final String OUTPUT_DIRECTORY = "backend/output";

    private static final Logger LOGGER = Logger.getLogger(MediaExtractor.class.getName());
    private final FFmpegManager ffmpegManager;
    private String currentRunDirectory;

    public MediaExtractor()
    {
        this.ffmpegManager = new FFmpegManager();
    }

    public void startExtraction(String url, boolean extractAudio, boolean extractVideo) throws IOException, InterruptedException
    {
        if(url == null || url.isBlank())
        {
            throw new IllegalArgumentException("URL cannot be null or empty.");
        }

        if(!extractVideo && !extractAudio)
        {
            throw new IllegalArgumentException("At least one media type must be selected.");
        }

        if(ffmpegManager.isRunning())
        {
            throw new IllegalStateException("Extraction is already running.");
        }

        try
        {
            String mediaType;
            if (extractAudio && extractVideo)
            {
                mediaType = "both";
            }
            else if (extractAudio)
            {
                mediaType = "audio";
            }
            else
            {
                mediaType = "video";
            }

            String timestamp = LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyy-MM-dd_HH-mm-ss"));
            String runId = UUID.randomUUID().toString().substring(0, 8);

            this.currentRunDirectory = OUTPUT_DIRECTORY + "/" + mediaType + "_" + timestamp + "_" + runId;
            if(extractAudio)
            {
                Files.createDirectories(Path.of(currentRunDirectory, "audio"));
            }
    
            if(extractVideo)
            {
                Files.createDirectories(Path.of(currentRunDirectory, "video"));
            }
        }
        catch (IOException e)
        {
            LOGGER.log(Level.SEVERE, "Failed to create output directories.", e);
            throw e;
        }

        List<String> command = buildCommand(url, extractAudio, extractVideo);

        ffmpegManager.start(command);

        LOGGER.info("Extraction process started. Audio: " + extractAudio
            + ", Video: " + extractVideo
            + ", Directory: " + currentRunDirectory);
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

    private List<String> buildCommand(String url, boolean extractAudio, boolean extractVideo)
    {
        List<String> command = new ArrayList<>();

        command.addAll(List.of(
            "ffmpeg",
            "-loglevel", "warning",
            "-nostats",
            "-rw_timeout", NETWORK_TIMEOUT,
            "-i", url
        ));
        
        if(extractAudio)
        {
            command.addAll(List.of(
            "-map", "0:a:0",
            "-c:a", "pcm_s16le",
            "-ac", "1",
            "-ar", String.valueOf(AudioConfig.SAMPLE_RATE),
            "-f", "segment",
            "-segment_time", String.valueOf(AudioConfig.SEGMENT_DURATION),
            currentRunDirectory + "/audio/audio_%05d.wav"
            ));
        }

        if (extractVideo)
        {
            command.addAll(List.of(
            "-map", "0:v:0",
            "-c:v", "copy",
            "-f", "segment",
            "-segment_time", String.valueOf(AudioConfig.SEGMENT_DURATION),
            "-reset_timestamps", "1",
            currentRunDirectory + "/video/video_%05d.mp4"
            ));
        }

        return command;
    }

    public String getCurrentRunDirectory()
    {
        return this.currentRunDirectory;
    }


}