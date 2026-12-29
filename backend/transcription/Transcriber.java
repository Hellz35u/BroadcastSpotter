package backend.transcription;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

// Runs whisper.cpp on a wav file and returns the words
public class Transcriber {
    // matches: "offsets": {"from": 0, "to": 420}, "text": " word"
    private static final Pattern WORD = Pattern.compile(
        "\"from\"\\s*:\\s*(\\d+)\\s*,\\s*\"to\"\\s*:\\s*(\\d+)\\s*\\}\\s*,\\s*\"text\"\\s*:\\s*\"([^\"]*)\"");

    private final String whisperExe;
    private final String model;

    public Transcriber(String whisperExe, String model) {
        this.whisperExe = whisperExe;
        this.model = model;
    }

    // offsetMs = where this wav starts in the broadcast
    public List<Word> transcribe(Path wav, long offsetMs) throws IOException, InterruptedException {
        Path out = Files.createTempFile("whisper", "");
        Path json = Path.of(out + ".json");
        try {
            // -ml 1 -sow = one word per segment
            Process p = new ProcessBuilder(whisperExe, "-m", model, "-f", wav.toString(),
                "-l", "he", "-oj", "-ml", "1", "-sow", "-of", out.toString())
                .redirectErrorStream(true).start();
            p.getInputStream().readAllBytes();
            if (p.waitFor() != 0) {
                throw new IOException("whisper failed");
            }
            return parse(Files.readString(json), offsetMs);
        } finally {
            Files.deleteIfExists(out);
            Files.deleteIfExists(json);
        }
    }

    public static List<Word> parse(String json, long offsetMs) {
        List<Word> words = new ArrayList<>();
        Matcher m = WORD.matcher(json);
        while (m.find()) {
            String text = m.group(3).trim();
            if (text.isEmpty()) continue;
            long start = offsetMs + Long.parseLong(m.group(1));
            long end = offsetMs + Long.parseLong(m.group(2));
            words.add(new Word(text, start, end));
        }
        return words;
    }
}
