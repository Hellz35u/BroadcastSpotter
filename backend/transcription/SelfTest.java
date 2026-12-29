package backend.transcription;

import java.util.List;

// Simple tests. Run main to check.
public class SelfTest {
    static int failed = 0;

    static void check(boolean ok, String name) {
        System.out.println((ok ? "PASS " : "FAIL ") + name);
        if (!ok) failed++;
    }

    public static void main(String[] args) {
        String json = "{\"transcription\":["
            + "{\"offsets\":{\"from\":0,\"to\":420},\"text\":\" שלום\"},"
            + "{\"offsets\":{\"from\":420,\"to\":900},\"text\":\" בירושלים\"}]}";
        List<Word> words = Transcriber.parse(json, 10000);
        check(words.size() == 2, "parse: two words");
        check(words.get(0).text.equals("שלום"), "parse: text");
        check(words.get(0).startMs == 10000, "parse: offset added");

        check(HebrewNormalizer.normalize("שָׁלוֹם!").equals("שלומ"), "normalize");
        check(HebrewNormalizer.matches("בירושלים", "ירושלים"), "prefix ב");
        check(HebrewNormalizer.matches("והממשלה", "ממשלה"), "prefix וה");
        check(!HebrewNormalizer.matches("שירושלים", "שלום"), "no false match");

        WordSpotter spotter = new WordSpotter(List.of("ירושלים"));
        check(spotter.spot(words).size() == 1, "spotter: one hit");

        System.exit(failed == 0 ? 0 : 1);
    }
}
