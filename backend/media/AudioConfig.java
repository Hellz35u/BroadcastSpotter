package media;

public final class AudioConfig 
{
    //Audio Format
    public static final int SAMPLE_RATE = 16000;
    public static final int BIT_DEPTH = 16;
    public static final int CHANNELS = 1;
    public static final String AUDIO_CODEC = "pcm_s16le";
    public static final String AUDIO_FORMAT = "s16le";

    //Audio Segmentation
    public static final int SEGMENT_DURATION = 10;
    public static final int OVERLAP_PRECENT = 20;

    //Memory Calculations
    public static final int BYTES_PER_SAMPLE = BIT_DEPTH / Byte.SIZE;
    public static final int BYTES_PER_SECOND = SAMPLE_RATE * BYTES_PER_SAMPLE * CHANNELS;

    public static final int BUFFER_SIZE = BYTES_PER_SECOND * SEGMENT_DURATION;
}
