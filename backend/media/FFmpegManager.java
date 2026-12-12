package media;

import java.io.IOException;
import java.util.List;
import java.util.concurrent.TimeUnit;

public class FFmpegManager {

    private Process process;

    public FFmpegManager()
    {
        this.process = null;
    }

    public boolean isFFpegAvailable()
    {
        try
        {
            ProcessBuilder builder = new ProcessBuilder("ffmpeg", "-version");
            builder.inheritIO();
            Process process = builder.start();
            int exitCode = process.waitFor();
    
            return exitCode == 0;
        }
        catch (IOException e)
        {
            return false;
        }
        catch (InterruptedException e)
        {
            Thread.currentThread().interrupt();
            return false;
        }
    }

    public void start(List<String> command) throws IOException
    {
        if(!isFFpegAvailable())
        {
            throw new IllegalStateException("FFmpeg is not available or its version is unnsupported.");
        }
        if(isRunning())
        {
            throw new IllegalStateException("FFmpeg already runing!");
        }

        ProcessBuilder builder = new ProcessBuilder(command);
        builder.redirectOutput(ProcessBuilder.Redirect.INHERIT);
        builder.redirectError(ProcessBuilder.Redirect.INHERIT);

        this.process = builder.start();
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
                return;
            }
        }
        catch (IOException e)
        {
            System.err.println("Graceful shutdown failed: " + e.getMessage());
        }

        process.destroy();

        if (!process.waitFor(5, TimeUnit.SECONDS))
        {
            process.destroyForcibly();
            process.waitFor();
        }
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
