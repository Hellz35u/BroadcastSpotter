package media;
import java.util.ArrayList;
import java.util.List;

public class MediaExtractor
{
    public static final String AUDIO_DIRECTORY = "/output/audio";
    public static final String VIDEO_DIRECTORY = "/output/video";
    private FFmpegManager fFmpegManager;

    public MediaExtractor()
    {
        this.fFmpegManager = new FFmpegManager();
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
            "-segment_time", "10",
            "output/audio/audio_%05d.wav"
            ));
        }

        if (extractVideo)
        {
            command.addAll(List.of(
            "-map", "0:v:0",
            "-c:v", "copy",
            "-f", "segment",
            "-segment_time", "10",
            "output/video/video_%05d.mp4"
            ));
        }

        return command;
    }


}