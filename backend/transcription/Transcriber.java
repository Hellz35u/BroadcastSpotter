package backend.transcription;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.net.ConnectException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.HttpTimeoutException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

// Sends wav audio to a running whisper-server and returns the words
public class Transcriber {
    private static final String BOUNDARY = "BroadcastSpotterFormBoundary7d93b1";

    private final HttpClient httpClient;
    private final URI inferenceUri;
    private final Duration requestTimeout;

    public Transcriber() {
        this(TranscriptionConfig.SERVER_URL, TranscriptionConfig.REQUEST_TIMEOUT);
    }

    // Lets SelfTest use a fake server
    Transcriber(String serverUrl, Duration requestTimeout) {
        this.inferenceUri = URI.create(serverUrl + "/inference");
        this.requestTimeout = requestTimeout;
        this.httpClient = HttpClient.newBuilder()
            .version(HttpClient.Version.HTTP_1_1)
            .connectTimeout(TranscriptionConfig.CONNECT_TIMEOUT)
            .build();
    }

    // offsetMs: where this wav starts in the broadcast
    public List<Word> transcribe(Path audioFile, long offsetMs) throws IOException, InterruptedException {
        byte[] wavData = Files.readAllBytes(audioFile);
        return transcribe(wavData, offsetMs);
    }

    // wavData: a complete wav file, including its header
    public List<Word> transcribe(byte[] wavData, long offsetMs) throws IOException, InterruptedException {
        HttpRequest request = buildRequest(wavData);
        String response = sendRequest(request);
        return parse(response, offsetMs);
    }

    private HttpRequest buildRequest(byte[] wavData) {
        return HttpRequest.newBuilder(inferenceUri)
            .timeout(requestTimeout)
            .header("Content-Type", "multipart/form-data; boundary=" + BOUNDARY)
            .POST(HttpRequest.BodyPublishers.ofByteArray(multipart(wavData)))
            .build();
    }

    private String sendRequest(HttpRequest request) throws IOException, InterruptedException {
        HttpResponse<String> response;
        try {
            response = httpClient.send(request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));
        } catch (ConnectException e) {
            throw new IOException("whisper-server is not reachable at " + inferenceUri, e);
        } catch (HttpTimeoutException e) {
            throw new IOException("whisper-server did not answer within " + requestTimeout.toMillis() + " ms", e);
        }

        if (response.statusCode() != 200) {
            throw new IOException("whisper-server returned " + response.statusCode() + ": " + response.body());
        }
        return response.body();
    }

    // Request body: the settings as text fields, then the wav file
    private static byte[] multipart(byte[] wavData) {
        String fields = field("language", TranscriptionConfig.LANGUAGE)
            + field("response_format", "verbose_json")
            + field("max_len", "1") // with split_on_word: one word per segment
            + field("split_on_word", "true")
            + field("no_language_probabilities", "true"); // skips a slow extra step
        if (TranscriptionConfig.AUDIO_CONTEXT > 0) {
            fields += field("audio_ctx", String.valueOf(TranscriptionConfig.AUDIO_CONTEXT));
        }

        String fileHeader = "--" + BOUNDARY + "\r\n"
            + "Content-Disposition: form-data; name=\"file\"; filename=\"audio.wav\"\r\n"
            + "Content-Type: audio/wav\r\n\r\n";
        String ending = "\r\n--" + BOUNDARY + "--\r\n";

        ByteArrayOutputStream body = new ByteArrayOutputStream();
        body.writeBytes(fields.getBytes(StandardCharsets.UTF_8));
        body.writeBytes(fileHeader.getBytes(StandardCharsets.UTF_8));
        body.writeBytes(wavData);
        body.writeBytes(ending.getBytes(StandardCharsets.UTF_8));
        return body.toByteArray();
    }

    private static String field(String name, String value) {
        return "--" + BOUNDARY + "\r\n"
            + "Content-Disposition: form-data; name=\"" + name + "\"\r\n\r\n"
            + value + "\r\n";
    }

    // Each segment is one word. The "words" inside a segment are only word parts (tokens).
    public static List<Word> parse(String json, long offsetMs) throws IOException {
        List<Word> words = new ArrayList<>();
        try {
            Map<?, ?> root = (Map<?, ?>) Json.parse(json);
            List<?> segments = (List<?>) root.get("segments");

            for (Object item : segments) {
                Map<?, ?> segment = (Map<?, ?>) item;
                String text = ((String) segment.get("text")).trim();
                if (text.isEmpty()) {
                    continue;
                }
                long startMs = offsetMs + toMs(segment.get("start"));
                long endMs = offsetMs + toMs(segment.get("end"));
                words.add(new Word(text, startMs, endMs));
            }
        } catch (RuntimeException e) { // malformed JSON or a missing field
            throw new IOException("Unexpected whisper-server response", e);
        }
        return words;
    }

    private static long toMs(Object seconds) {
        double value = (Double) seconds;
        return Math.round(value * 1000);
    }
}
