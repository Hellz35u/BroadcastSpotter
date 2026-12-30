package backend.transcription;

import java.nio.file.Path;
import java.util.List;
import java.util.stream.Collectors;

// Usage: WhisperRun <file.wav> [more.wav ...]
public class WhisperRun {
    public static void main(String[] args) throws Exception {
        if (args.length == 0) {
            System.err.println("Usage: WhisperRun <file.wav> [more.wav ...]");
            System.exit(1);
        }

        WhisperServerManager server = new WhisperServerManager();
        try {
            server.start();
            Transcriber transcriber = new Transcriber();

            for (String file : args) {
                long started = System.nanoTime();
                List<Word> words = transcriber.transcribe(Path.of(file), 0);
                double seconds = (System.nanoTime() - started) / 1e9;

                System.out.printf("%n%s (%.1f s)%n", file, seconds);
                System.out.println(words.stream().map(w -> w.text).collect(Collectors.joining(" ")));
                for (Word w : words) {
                    System.out.println(w.startMs + "\t" + w.endMs + "\t" + w.text);
                }
            }
        } finally {
            server.stop();
        }
    }
}
