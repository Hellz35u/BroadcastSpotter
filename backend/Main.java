import media.MediaExtractor;
import media.MediaLogger;

public class Main
{
    public static void main(String[] args) throws Exception
    {
        MediaLogger.initialize();
        MediaExtractor extractor = new MediaExtractor();

        String url = "https://n-160-6.cdn.avcom-bezeq.tv/webcache/redge-il/livehls/oil/kancdn-live/live/kan11/live.livx/playlist.m3u8";

        extractor.startExtraction(url, true, false);

        System.out.println("Extraction started.");

        Thread.sleep(30000);

        System.out.println("Stopping extraction...");

        extractor.stopExtraction();

        System.out.println("Extraction stopped.");
        System.out.println("Is running: " + extractor.isExtracting());
    }
}