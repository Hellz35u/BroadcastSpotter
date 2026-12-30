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

// Speechmatics batch API. Key from env var.
public class SpeechmaticsTranscriber {
    private static final String JOBS = "https://asr.api.speechmatics.com/v2/jobs";
    private final String apiKey;
    private final HttpClient http = HttpClient.newHttpClient();

    public SpeechmaticsTranscriber() {
        this.apiKey = System.getenv("SPEECHMATICS_API_KEY");
        if (apiKey == null || apiKey.isBlank()) {
            throw new IllegalStateException("SPEECHMATICS_API_KEY is not set");
        }
    }

    // returns words, times in ms
    public List<Word> transcribe(Path wav, long offsetMs) throws IOException, InterruptedException {
        String jobId = submit(wav);
        waitDone(jobId);
        String json = get(JOBS + "/" + jobId + "/transcript?format=json-v2");
        return parseWords(json, offsetMs);
    }

    private String submit(Path wav) throws IOException, InterruptedException {
        String boundary = "bs" + UUID.randomUUID();
        String config = "{\"type\":\"transcription\",\"transcription_config\":{\"language\":\"he\"}}";
        ByteArrayOutputStream body = new ByteArrayOutputStream();
        String head = "--" + boundary + "\r\n"
            + "Content-Disposition: form-data; name=\"config\"\r\n\r\n" + config + "\r\n"
            + "--" + boundary + "\r\n"
            + "Content-Disposition: form-data; name=\"data_file\"; filename=\"" + wav.getFileName() + "\"\r\n"
            + "Content-Type: audio/wav\r\n\r\n";
        body.write(head.getBytes(StandardCharsets.UTF_8));
        body.write(Files.readAllBytes(wav));
        body.write(("\r\n--" + boundary + "--\r\n").getBytes(StandardCharsets.UTF_8));

        HttpRequest req = HttpRequest.newBuilder(URI.create(JOBS + "/"))
            .header("Authorization", "Bearer " + apiKey)
            .header("Content-Type", "multipart/form-data; boundary=" + boundary)
            .POST(HttpRequest.BodyPublishers.ofByteArray(body.toByteArray()))
            .build();
        HttpResponse<String> res = http.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        if (res.statusCode() >= 300) throw new IOException("submit failed: " + res.statusCode() + " " + res.body());
        Map<?, ?> m = (Map<?, ?>) Json.parse(res.body());
        return (String) m.get("id");
    }

    private void waitDone(String jobId) throws IOException, InterruptedException {
        while (true) {
            Map<?, ?> m = (Map<?, ?>) Json.parse(get(JOBS + "/" + jobId));
            Map<?, ?> job = (Map<?, ?>) m.get("job");
            String status = (String) job.get("status");
            if ("done".equals(status)) return;
            if ("rejected".equals(status) || "deleted".equals(status)) {
                throw new IOException("job " + jobId + " " + status);
            }
            Thread.sleep(3000);
        }
    }

    private String get(String url) throws IOException, InterruptedException {
        HttpRequest req = HttpRequest.newBuilder(URI.create(url))
            .header("Authorization", "Bearer " + apiKey)
            .GET().build();
        HttpResponse<String> res = http.send(req, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        if (res.statusCode() >= 300) throw new IOException("GET failed: " + res.statusCode() + " " + res.body());
        return res.body();
    }

    // parse json-v2 results
    static List<Word> parseWords(String json, long offsetMs) {
        List<Word> words = new ArrayList<>();
        Map<?, ?> root = (Map<?, ?>) Json.parse(json);
        for (Object o : (List<?>) root.get("results")) {
            Map<?, ?> r = (Map<?, ?>) o;
            if (!"word".equals(r.get("type"))) continue;
            List<?> alts = (List<?>) r.get("alternatives");
            if (alts == null || alts.isEmpty()) continue;
            String text = (String) ((Map<?, ?>) alts.get(0)).get("content");
            long start = offsetMs + Math.round(((Number) r.get("start_time")).doubleValue() * 1000);
            long end = offsetMs + Math.round(((Number) r.get("end_time")).doubleValue() * 1000);
            words.add(new Word(text, start, end));
        }
        return words;
    }
}
