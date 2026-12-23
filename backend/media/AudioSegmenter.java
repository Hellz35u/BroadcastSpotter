package media;

import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.channels.Channels;
import java.nio.channels.ReadableByteChannel;
import java.nio.file.Files;
import java.nio.file.Path;

import javax.sound.sampled.AudioFileFormat;
import javax.sound.sampled.AudioFormat;
import javax.sound.sampled.AudioInputStream;
import javax.sound.sampled.AudioSystem;

import java.io.ByteArrayInputStream;
import java.io.IOException;

public class AudioSegmenter 
{
    private final ByteBuffer buffer;
    private final ReadableByteChannel channel;

    private long segmentIndex;

    public AudioSegmenter(InputStream audioStream)
    {
        if (audioStream == null)
        {
            throw new NullPointerException("Audio stream cannot be null.");
        }

        this.buffer = ByteBuffer.allocate(AudioConfig.BUFFER_SIZE);
        this.channel = Channels.newChannel(audioStream);
        this.segmentIndex = 0;
    }

   private AudioSegment createSegment()
    {
        byte[] audioData = new byte[buffer.remaining()];

        buffer.get(audioData);

        long startTimeMs = (segmentIndex * AudioConfig.STEP_SIZE * 1000L) / AudioConfig.BYTES_PER_SECOND;

        long endTimeMs = startTimeMs + (audioData.length * 1000L / AudioConfig.BYTES_PER_SECOND);

        return new AudioSegment(segmentIndex, audioData, startTimeMs, endTimeMs);
    }

    public void processStream() throws IOException
    {
        while(channel.read(buffer) != -1)
        {
            if(!buffer.hasRemaining())
            {
                buffer.flip();

                AudioSegment segment = createSegment();

                saveSegment(segment);

                System.out.println(
                "Segment: " + segment.getSegmentIndex()
                + " | Start: " + segment.getStartTimeMs()
                + " | End: " + segment.getEndTimeMs()
                + " | Bytes: " + segment.getAudioData().length
            );

                buffer.position(AudioConfig.STEP_SIZE);
                buffer.compact();
                
                segmentIndex++;
            }
        }
    }

    // no needed it just for test the overlap (save extracted audio on disk)
    private void saveSegment(AudioSegment segment) throws IOException
    {
        Path directory = Path.of("backend", "output", "audio");
        Files.createDirectories(directory);

        Path file = directory.resolve(String.format("audio_%05d.wav", segment.getSegmentIndex()));

        AudioFormat format = new AudioFormat(AudioConfig.SAMPLE_RATE, AudioConfig.BIT_DEPTH, AudioConfig.CHANNELS, true, false);

        byte[] data = segment.getAudioData();

        try (AudioInputStream audio = new AudioInputStream(new ByteArrayInputStream(data), format, data.length / format.getFrameSize()))
        {
            AudioSystem.write(audio, AudioFileFormat.Type.WAVE, file.toFile());
        }
    }
}
