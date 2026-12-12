package media;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.logging.Logger;
import java.util.logging.Level;
import java.util.logging.FileHandler;
import java.util.logging.SimpleFormatter;


public class MediaLogger
{
    private static final String LOG_DIRECTORY = "backend/logs";
    private static final String LOG_FILE = LOG_DIRECTORY + "/media.log";

    public static void initialize() throws IOException
    {
        Files.createDirectories(Path.of(LOG_DIRECTORY));

        FileHandler handler = new FileHandler(LOG_FILE, true);

        handler.setFormatter(new SimpleFormatter());
        handler.setLevel(Level.ALL);

        Logger logger = Logger.getLogger("media");

        logger.setLevel(Level.INFO);
        logger.addHandler(handler);
        logger.setUseParentHandlers(false);
    }
}
