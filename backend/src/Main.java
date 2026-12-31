import java.awt.Desktop;
import java.net.BindException;
import java.net.URI;
import java.util.logging.Logger;

import app.ApiServer;
import app.BroadcastController;
import media.MediaLogger;

public class Main
{
    private static final Logger LOGGER = Logger.getLogger("media.Main");
    private static final String WEBSITE = "http://" + ApiServer.HOST + ":" + ApiServer.PORT;

    public static void main(String[] args) throws Exception
    {
        MediaLogger.initialize();

        try
        {
            new ApiServer(new BroadcastController()).start();
        }
        catch (BindException e)
        {
            System.out.println("Port " + ApiServer.PORT + " is in use. BroadcastSpotter may already be running: " + WEBSITE);
            System.exit(1);
        }

        LOGGER.info("BroadcastSpotter application started.");
        System.out.println("BroadcastSpotter is running at " + WEBSITE);
        System.out.println("Press Ctrl+C to exit.");

        if (Desktop.isDesktopSupported())
        {
            Desktop.getDesktop().browse(URI.create(WEBSITE));
        }
    }
}
