package media;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.logging.Logger;
import java.util.logging.Level;

public class MediaExtractor
{
    public static final String AUDIO_DIRECTORY = "backend/output/audio";
    public static final String VIDEO_DIRECTORY = "backend/output/video";
    private static final String SEGMENT_TIME = "10";

    private static final Logger LOGGER = Logger.getLogger(MediaExtractor.class.getName());
    private final FFmpegManager fFmpegManager;

    public MediaExtractor()
    {
        this.fFmpegManager = new FFmpegManager();
    }

    public void startExtraction(String url, boolean extractAuido, boolean extractVideo) throws IOException
    {
        if(url == null || url.isBlank())
        {
            throw new IllegalArgumentException("URL cannot be null or empty.");
        }

        if(!extractVideo && !extractAuido)
        {
            throw new IllegalArgumentException("At least one media type must be selected.");
        }

        if(fFmpegManager.isRunning())
        {
            throw new IllegalStateException("Extraction is already running.");
        }

        try
        {
            if(extractAuido)
            {
                Files.createDirectories(Path.of(AUDIO_DIRECTORY));
            }
    
            if(extractVideo)
            {
                Files.createDirectories(Path.of(VIDEO_DIRECTORY));
            }
        }
        catch (IOException e)
        {
            LOGGER.log(Level.SEVERE, "Failed to create output directories.", e);
            throw e;
        }

        List<String> command = buildCommand(url, extractAuido, extractVideo);

        fFmpegManager.start(command);

        LOGGER.info("Extraction process started. Audio: " + extractAuido + ", Video: " + extractVideo);
    }

    public void stopExtraction() throws InterruptedException
    {
        fFmpegManager.stop();   
    }

    public boolean isExtracting()
    {
        return fFmpegManager.isRunning();
    }

    public int getExitCode()
    {
        return fFmpegManager.getExitCode();
    }

    private List<String> buildCommand(String url, boolean extractAuido, boolean extractVideo)
    {

        if(!extractAuido && !extractVideo)
        {
            throw new IllegalArgumentException("At least one media type must be selected!");
        }

        List<String> command = new ArrayList<>();

        command.addAll(List.of("ffmpeg", "-i", url));

        
        if(extractAuido)
        {
            command.addAll(List.of(
            "-map", "0:a:0",
            "-c:a", "pcm_s16le",
            "-ac", "1",
            "-ar", "16000",
            "-f", "segment",
            "-segment_time", SEGMENT_TIME,
            AUDIO_DIRECTORY + "/audio_%05d.wav"
            ));
        }

        if (extractVideo)
        {
            command.addAll(List.of(
            "-map", "0:v:0",
            "-c:v", "copy",
            "-f", "segment",
            "-segment_time", SEGMENT_TIME,
            VIDEO_DIRECTORY + "/video_%05d.mp4"
            ));
        }

        return command;
    }


}