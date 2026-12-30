import java.util.logging.Logger;

import media.MediaExtractor;
import media.MediaLogger;

import java.util.logging.Level;

public class Main
{
    private static final Logger LOGGER = Logger.getLogger("media.Main");

    public static void main(String[] args) throws Exception
    {
        MediaLogger.initialize();

        LOGGER.info("BroadcastSpotter application started.");

        try
        {
            MediaExtractor extractor = new MediaExtractor();

            String url = "https://n-121-6.il.cdn-redge.media/livehls/oil/freetv/live/keshet_12/live.livx/playlist.m3u8";

            LOGGER.info("Starting audio extraction.");

            extractor.startExtraction(url);

            System.out.println("Press Enter to stop extraction.");

            System.in.read();

            LOGGER.info("Stop requested by user.");

            extractor.stopExtraction();

            LOGGER.info("Audio extraction stopped.");

            System.out.println("Extraction stopped.");
        }
        catch (Exception e)
        {
            LOGGER.log(Level.SEVERE, "Application error.", e);
            throw e;
        }
        finally
        {
            LOGGER.info("BroadcastSpotter application finished.");
        }
    }
}

// https://i24newshebrew-cdn.encoders.immergo.tv/master.m3u8 (24 news)
// https://r.il.cdn-redge.media/livehls/oil/ch14/live/ch14/live.livx/playlist.m3u8 (14 news)
// https://r.il.cdn-redge.media/livehls/oil/freetv/live/reshet_13/live.livx/playlist.m3u8 (13 new)
// https://n-121-6.il.cdn-redge.media/livehls/oil/freetv/live/keshet_12/live.livx/playlist.m3u8 (12 news)
// https://kancdn.medonecdn.net/livehls/oil/kancdn-live/live/kan11/live.livx/playlist.m3u8 (kan 11)