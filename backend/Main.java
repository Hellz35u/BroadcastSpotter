import media.MediaExtractor;
import media.MediaLogger;

public class Main
{
    public static void main(String[] args) throws Exception
    {
        MediaLogger.initialize();
        MediaExtractor extractor = new MediaExtractor();

        String url = "https://www.mako.co.il/mako-vod-live-tv/VOD-6540b8dcb64fd31006.htm";

        extractor.startExtraction(url, true, false);

        System.out.println("Extraction started.");

        Thread.sleep(30000);

        System.out.println("Stopping extraction...");

        extractor.stopExtraction();

        System.out.println("Extraction stopped.");
        System.out.println("Is running: " + extractor.isExtracting());
    }
}