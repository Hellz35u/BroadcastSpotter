package backend.transcription;

// One transcribed word with its time in the broadcast (ms)
public class Word {
    public final String text;
    public final long startMs;
    public final long endMs;

    public Word(String text, long startMs, long endMs) {
        this.text = text;
        this.startMs = startMs;
        this.endMs = endMs;
    }

    @Override
    public String toString() {
        return text + " [" + startMs + "-" + endMs + "]";
    }
}
