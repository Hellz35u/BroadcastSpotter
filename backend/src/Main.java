import java.util.logging.Logger;

import media.MediaExtractor;
import media.MediaLogger;
import transcription.Transcriber;
import transcription.TranscriptionService;
import transcription.WhisperServerManager;

import java.util.logging.Level;

public class Main
{
    private static final Logger LOGGER = Logger.getLogger("media.Main");

    public static void main(String[] args) throws Exception
    {
        MediaLogger.initialize();

        LOGGER.info("BroadcastSpotter application started.");

        WhisperServerManager whisperServer = new WhisperServerManager();
        TranscriptionService transcriptionService = new TranscriptionService(new Transcriber());
        MediaExtractor extractor = new MediaExtractor();

        try
        {
            String url = "https://n-121-6.il.cdn-redge.media/livehls/oil/freetv/live/keshet_12/live.livx/playlist.m3u8";

            System.out.println("Loading the transcription model...");

            whisperServer.start();
            transcriptionService.start();

            LOGGER.info("Starting audio extraction.");

            extractor.startExtraction(url, transcriptionService::submit);

            System.out.println("Press Enter to stop extraction.");

            System.in.read();

            LOGGER.info("Stop requested by user.");
        }
        catch (Exception e)
        {
            LOGGER.log(Level.SEVERE, "Application error.", e);
            throw e;
        }
        finally
        {
            extractor.stopExtraction();

            LOGGER.info("Audio extraction stopped.");

            transcriptionService.stop();
            whisperServer.stop();

            System.out.println("Extraction stopped.");

            LOGGER.info("BroadcastSpotter application finished.");
        }
    }
}

// https://i24newshebrew-cdn.encoders.immergo.tv/master.m3u8 (24 news)
// https://r.il.cdn-redge.media/livehls/oil/ch14/live/ch14/live.livx/playlist.m3u8 (14 news)
// https://r.il.cdn-redge.media/livehls/oil/freetv/live/reshet_13/live.livx/playlist.m3u8 (13 new)
// https://n-121-6.il.cdn-redge.media/livehls/oil/freetv/live/keshet_12/live.livx/playlist.m3u8 (12 news)
// https://kancdn.medonecdn.net/livehls/oil/kancdn-live/live/kan11/live.livx/playlist.m3u8 (kan 11)