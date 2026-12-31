package transcription;

// The final text of one audio segment, with its time in the broadcast (ms)
public final class TranscriptionResult {
    public final long segmentIndex;
    public final long startTimeMs;
    public final long endTimeMs;
    public final String text;
    public final long processingTimeMs;

    public TranscriptionResult(long segmentIndex, long startTimeMs, long endTimeMs, String text, long processingTimeMs) {
        this.segmentIndex = segmentIndex;
        this.startTimeMs = startTimeMs;
        this.endTimeMs = endTimeMs;
        this.text = text;
        this.processingTimeMs = processingTimeMs;
    }
}
