package media;

import java.io.IOException;
import java.util.List;
import java.util.concurrent.TimeUnit;
import java.util.logging.Logger;
import java.util.logging.Level;

public class FFmpegManager {

    private static final Logger LOGGER = Logger.getLogger(FFmpegManager.class.getName());
    private Process process;

    public FFmpegManager()
    {
        this.process = null;
    }

    public boolean isFFmpegAvailable()
    {
        try
        {
            ProcessBuilder builder = new ProcessBuilder("ffmpeg", "-version");
            builder.redirectOutput(ProcessBuilder.Redirect.DISCARD);
            builder.redirectError(ProcessBuilder.Redirect.DISCARD);
            Process process = builder.start();
            int exitCode = process.waitFor();
            
            if(exitCode != 0)
            {
                LOGGER.warning("FFmpeg check failed. Exit code: " + exitCode);
            }
            return exitCode == 0;
        }
        catch (IOException e)
        {
            LOGGER.log(Level.WARNING, "Failed to execute FFmpeg", e);
            return false;
        }
        catch (InterruptedException e)
        {
            Thread.currentThread().interrupt();

            LOGGER.log(Level.WARNING, "FFmpeg availability check interrupted", e);
            return false;
        }
    }

    public void start(List<String> command) throws IOException
    {
        if(!isFFmpegAvailable())
        {
            throw new IllegalStateException("FFmpeg is not available or its version is unsupported.");
        }
        if(isRunning())
        {
            throw new IllegalStateException("FFmpeg already running!");
        }

        ProcessBuilder builder = new ProcessBuilder(command);
        builder.redirectOutput(ProcessBuilder.Redirect.INHERIT);
        builder.redirectError(ProcessBuilder.Redirect.INHERIT);

        try
        {
            this.process = builder.start();
            LOGGER.info("FFmpeg process started successfully.");

            this.process.onExit().thenAccept(finishedProcess -> {

                int exitCode = finishedProcess.exitValue();

                if (exitCode != 0)
                {
                    LOGGER.severe("FFmpeg failed. Exit code: " + exitCode);
                }
                else
                {
                    LOGGER.info("FFmpeg exited successfully.");
                }
            });
        }
        catch (IOException e)
        {
            LOGGER.log(Level.SEVERE, "Failed to start FFmpeg process.", e);
            throw e;
        }
    }

   
    public void stop() throws InterruptedException
    {
        if (!isRunning())
        {
            return;
        }

        try
        {
            process.getOutputStream().write('q');
            process.getOutputStream().flush();

            if (process.waitFor(5, TimeUnit.SECONDS))
            {
                LOGGER.info("FFmpeg stopped gracefully.");
                return;
            }

            LOGGER.warning("Graceful shutdown timed out.");
        }
        catch (IOException e)
        {
            LOGGER.log(Level.WARNING, "Graceful shutdown failed.", e);
        }

        process.destroy();

        if (!process.waitFor(5, TimeUnit.SECONDS))
        {
            LOGGER.warning("Forcing FFmpeg shutdown.");

            process.destroyForcibly();
            process.waitFor();
        }

        LOGGER.info("FFmpeg process terminated.");
    }
    

    public boolean isRunning()
    {
        return this.process != null && this.process.isAlive();
    }

    public int getExitCode()
    {
        if(this.process == null)
        {
            throw new IllegalStateException("no process has been started");
        }

        if(isRunning())
        {
            throw new IllegalStateException("FFMpeg is still running!");
        }

        return this.process.exitValue();
    }

}
