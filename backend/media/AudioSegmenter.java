package media;

import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.channels.Channels;
import java.nio.channels.ReadableByteChannel;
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

    public void processStream() throws IOException
    {
        while(channel.read(buffer) != -1)
        {
            if(!buffer.hasRemaining())
            {
                buffer.flip();

                buffer.position(AudioConfig.STEP_SIZE);

                buffer.compact();
                
                segmentIndex++;
            }
        }
    }
}
