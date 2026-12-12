package media;

import java.io.File;
import java.io.IOException;
import java.util.List;
import java.util.concurrent.TimeUnit;
import java.util.logging.Logger;
import java.util.logging.Level;

public class FFmpegManager {

    private static final int STARTUP_TIMEOUT_SECONDS = 5;

    private static final Logger LOGGER = Logger.getLogger(FFmpegManager.class.getName());
    private volatile boolean stopRequested = false;
    private volatile Process process;

    public FFmpegManager()
    {
        this.process = null;

        Runtime.getRuntime().addShutdownHook(new Thread(() -> {
            try
            {
                stop();
            }
            catch (InterruptedException e)
            {
                Thread.currentThread().interrupt();
                LOGGER.log(Level.WARNING, "FFmpeg shutdown was interrupted.", e);
            }
        }));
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

    public void start(List<String> command) throws IOException, InterruptedException
    {
        if(!isFFmpegAvailable())
        {
            throw new IllegalStateException("FFmpeg is not available.");
        }
        if(isRunning())
        {
            throw new IllegalStateException("FFmpeg already running!");
        }

        ProcessBuilder builder = new ProcessBuilder(command);
        builder.redirectOutput(ProcessBuilder.Redirect.INHERIT);
        builder.redirectError(ProcessBuilder.Redirect.appendTo(new File("backend/logs/ffmpeg.log")));

        try
        {
            this.stopRequested = false;
            this.process = builder.start();

            if (this.process.waitFor(STARTUP_TIMEOUT_SECONDS, TimeUnit.SECONDS))
            {
                throw new IOException("FFmpeg terminated during startup. Exit code: " + this.process.exitValue());
            }

            LOGGER.info("FFmpeg process is running after " + STARTUP_TIMEOUT_SECONDS
                + "s startup check. PID: " + this.process.pid());

            this.process.onExit().thenAccept(finishedProcess -> {

                int exitCode = finishedProcess.exitValue();

                if (stopRequested)
                {
                    LOGGER.info("FFmpeg stop was requested. Exit code: " + exitCode);
                }
                else
                {
                    LOGGER.severe("FFmpeg terminated unexpectedly. Exit code: " + exitCode);
                }
            });
        }
        catch (IOException e)
        {
            LOGGER.log(Level.SEVERE, "Failed to start FFmpeg process.", e);
            throw e;
        }
        catch (InterruptedException e)
        {
            this.stopRequested = true;

            if (isRunning())
            {
                this.process.destroyForcibly();
            }

            Thread.currentThread().interrupt();
            LOGGER.log(Level.WARNING, "FFmpeg startup was interrupted.", e);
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
            this.stopRequested = true;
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
            throw new IllegalStateException("FFmpeg is still running!");
        }

        return this.process.exitValue();
    }

}
