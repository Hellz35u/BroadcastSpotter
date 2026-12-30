package backend.transcription;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;

// Starts whisper-server once and sends wav files to it
public class WhisperServer {
    private final String base;
    private final HttpClient http = HttpClient.newHttpClient();
    private final Process process;

    public WhisperServer(Path serverExe, Path model, int port) throws IOException, InterruptedException {
        this.base = "http://127.0.0.1:" + port;
        this.process = new ProcessBuilder(serverExe.toString(), "-m", model.toString(),
                "-l", "he", "--port", String.valueOf(port), "-ml", "1", "-sow")
            .redirectErrorStream(true)
            .redirectOutput(ProcessBuilder.Redirect.DISCARD)
            .start();
        Runtime.getRuntime().addShutdownHook(new Thread(this::close));
        waitReady();
    }

    // returns words, times in ms
    public List<Word> transcribe(Path wav, long offsetMs) throws IOException, InterruptedException {
        String boundary = "bs" + UUID.randomUUID();
        ByteArrayOutputStream body = new ByteArrayOutputStream();
        String head = "--" + boundary + "\r\n"
            + "Content-Disposition: form-data; name=\"file\"; filename=\"" + wav.getFileName() + "\"\r\n"
            + "Content-Type: audio/wav\r\n\r\n";
        String tail = "\r\n--" + boundary + "\r\n"
            + "Content-Disposition: form-data; name=\"response_format\"\r\n\r\nverbose_json\r\n"
            + "--" + boundary + "--\r\n";
        body.write(head.getBytes(StandardCharsets.UTF_8));
        body.write(Files.readAllBytes(wav));
        body.write(tail.getBytes(StandardCharsets.UTF_8));

        HttpRequest req = HttpRequest.newBuilder(URI.create(base + "/inference"))
            .header("Content-Type", "multipart/form-data; boundary=" + boundary)
            .POST(HttpRequest.BodyPublishers.ofByteArray(body.toByteArray()))
            .build();
        HttpResponse<String> res = http.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        if (res.statusCode() >= 300) throw new IOException("server error: " + res.statusCode());
        return parseSegments((Map<?, ?>) Json.parse(res.body()), offsetMs);
    }

    // one segment per word (server started with -ml 1 -sow)
    static List<Word> parseSegments(Map<?, ?> root, long offsetMs) {
        List<Word> words = new ArrayList<>();
        for (Object o : (List<?>) root.get("segments")) {
            Map<?, ?> seg = (Map<?, ?>) o;
            String text = ((String) seg.get("text")).trim();
            if (text.isEmpty()) continue;
            long start = offsetMs + Math.round(((Number) seg.get("start")).doubleValue() * 1000);
            long end = offsetMs + Math.round(((Number) seg.get("end")).doubleValue() * 1000);
            words.add(new Word(text, start, end));
        }
        return words;
    }

    public void close() {
        process.destroy();
    }

    private void waitReady() throws IOException, InterruptedException {
        for (int i = 0; i < 120; i++) {
            try {
                HttpRequest req = HttpRequest.newBuilder(URI.create(base + "/")).GET().build();
                if (http.send(req, HttpResponse.BodyHandlers.discarding()).statusCode() == 200) return;
            } catch (IOException e) {
                // not up yet
            }
            Thread.sleep(500);
        }
        throw new IOException("whisper-server did not start");
    }
}
