package backend.transcription;

// Hebrew text cleanup for matching
public class HebrewNormalizer {

    // remove niqqud and punctuation, final letters to regular
    public static String normalize(String s) {
        String finals = "ךםןףץ";
        String regular = "כמנפצ";
        StringBuilder sb = new StringBuilder();
        for (char c : s.toCharArray()) {
            if (c >= '\u0591' && c <= '\u05C7') continue; // niqqud
            if (!Character.isLetterOrDigit(c)) continue;
            int i = finals.indexOf(c);
            sb.append(i >= 0 ? regular.charAt(i) : c);
        }
        return sb.toString();
    }

    // match: exact, or with a prefix
    public static boolean matches(String word, String keyword) {
        String w = normalize(word);
        String k = normalize(keyword);
        if (w.equals(k)) return true;
        if (!w.endsWith(k) || w.length() - k.length() > 2) return false;
        String prefix = w.substring(0, w.length() - k.length());
        for (char c : prefix.toCharArray()) {
            if ("הבלמשוכ".indexOf(c) < 0) return false;
        }
        return true;
    }
}
