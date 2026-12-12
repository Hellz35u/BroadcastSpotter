package media;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;

public class MediaExtractor
{
    public static final String AUDIO_DIRECTORY = "/output/audio";
    public static final String VIDEO_DIRECTORY = "/output/video";
    private static final String SEGMENT_TIME = "10";

    private FFmpegManager fFmpegManager;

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

        if(extractAuido)
        {
            Files.createDirectories(Path.of("output/audio"));
        }

        if(extractVideo)
        {
            Files.createDirectories(Path.of("output/video"));
        }

        List<String> command = buildCommand(url, extractAuido, extractVideo);

        fFmpegManager.start(command);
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
            "output/audio/audio_%05d.wav"
            ));
        }

        if (extractVideo)
        {
            command.addAll(List.of(
            "-map", "0:v:0",
            "-c:v", "copy",
            "-f", "segment",
            "-segment_time", SEGMENT_TIME,
            "output/video/video_%05d.mp4"
            ));
        }

        return command;
    }


}