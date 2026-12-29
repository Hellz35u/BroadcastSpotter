package backend.transcription;

import java.util.ArrayList;
import java.util.List;

// Finds keywords in words
public class WordSpotter {
    private final List<String> keywords;

    public WordSpotter(List<String> keywords) {
        this.keywords = keywords;
    }


    public List<Word> spot(List<Word> words) {
        List<Word> hits = new ArrayList<>();
        for (Word w : words) {
            for (String k : keywords) {
                if (HebrewNormalizer.matches(w.text, k)) {
                    hits.add(w);
                    break;
                }
            }
        }
        return hits;
    }
}
