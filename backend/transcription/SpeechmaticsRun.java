package backend.transcription;

import java.nio.file.Path;
import java.util.List;

// Usage: SpeechmaticsRun <file.wav>
public class SpeechmaticsRun {
    public static void main(String[] args) throws Exception {
        SpeechmaticsTranscriber t = new SpeechmaticsTranscriber();
        List<Word> words = t.transcribe(Path.of(args[0]), 0);
        for (Word w : words) {
            System.out.println(w.startMs + "\t" + w.endMs + "\t" + w.text);
        }
    }
}
