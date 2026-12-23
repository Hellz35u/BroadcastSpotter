package media;

public final class AudioSegment
{
    private final long segmentIndex;
    private final byte[] audioData;
    private final long startTimeMs;
    private final long endTimeMs;

    public AudioSegment(long segmentIndex, byte[] audioData, long startTimeMs, long endTimeMs)
    {
        this.segmentIndex = segmentIndex;
        this.audioData = audioData;
        this.startTimeMs = startTimeMs;
        this.endTimeMs = endTimeMs;
    }

    public long getSegmentIndex()
    {
        return segmentIndex;
    }

    public byte[] getAudioData()
    {
        return audioData;
    }

    public long getStartTimeMs()
    {
        return startTimeMs;
    }

    public long getEndTimeMs()
    {
        return endTimeMs;
    }
}