package backend.transcription;

import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.Callable;

// Simple offline tests. Run main to check. WhisperRun tests the real server.
public class SelfTest {
    static int failed = 0;

    // Shortened whisper-server response
    static final String RESPONSE = "{\"task\":\"transcribe\",\"language\":\"hebrew\",\"duration\":10.0,\"segments\":["
        + "{\"id\":0,\"text\":\"\",\"start\":0.0,\"end\":0.01,\"avg_logprob\":0.0,\"no_speech_prob\":1.9e-05},"
        + "{\"id\":1,\"text\":\" שנעשה,\",\"start\":0.01,\"end\":0.52,\"tokens\":[30222,7924,26953,11],\"words\":["
        + "{\"word\":\" שנ\",\"start\":0.01,\"end\":0.14,\"t_dtw\":-1,\"probability\":0.81},"
        + "{\"word\":\"ע\",\"start\":0.14,\"end\":0.21,\"t_dtw\":-1,\"probability\":0.99},"
        + "{\"word\":\"שה\",\"start\":0.21,\"end\":0.35000000000000003,\"t_dtw\":-1,\"probability\":0.98},"
        + "{\"word\":\",\",\"start\":0.35000000000000003,\"end\":0.52,\"t_dtw\":-1,\"probability\":0.37}]},"
        + "{\"id\":2,\"text\":\" צה\\\"ל\",\"start\":4.8500000000000005,\"end\":5.12},"
        + "{\"id\":3,\"text\":\" בירושלים\",\"start\":5.12,\"end\":5.6}]}";

    static void check(boolean ok, String name) {
        System.out.println((ok ? "PASS " : "FAIL ") + name);
        if (!ok) failed++;
    }

    static void checkFails(Callable<?> action, String message, String name) throws Exception {
        try {
            action.call();
            check(false, name);
        } catch (IOException e) {
            check(e.getMessage().contains(message), name);
        }
    }

    public static void main(String[] args) throws Exception {
        List<Word> words = Transcriber.parse(RESPONSE, 10000);
        check(words.size() == 3, "parse: empty segment skipped, tokens not split");
        check(words.get(0).text.equals("שנעשה,"), "parse: hebrew text and punctuation");
        check(words.get(1).text.equals("צה\"ל"), "parse: quotation mark inside a word");
        check(words.get(0).startMs == 10010 && words.get(0).endMs == 10520, "parse: offset added");
        check(Transcriber.parse(RESPONSE, 0).get(1).startMs == 4850, "parse: seconds to ms");
        check(Transcriber.parse("{\"segments\":[]}", 0).isEmpty(), "parse: silence");

        String badResponse = "Unexpected whisper-server response";
        checkFails(() -> Transcriber.parse(RESPONSE.substring(0, 200), 0), badResponse, "parse: cut JSON");
        checkFails(() -> Transcriber.parse("Invalid request", 0), badResponse, "parse: not JSON");
        checkFails(() -> Transcriber.parse("{\"text\":\"\"}", 0), badResponse, "parse: missing segments");
        checkFails(() -> Transcriber.parse("{\"segments\":[{\"text\":\" שלום\"}]}", 0), badResponse, "parse: missing times");

        testHttp();

        List<String> models = List.of(TranscriptionConfig.IVRIT_TURBO_MODEL,
            TranscriptionConfig.WHISPER_SMALL_MODEL, TranscriptionConfig.WHISPER_BASE_MODEL);
        check(models.contains(TranscriptionConfig.ACTIVE_MODEL), "config: active model is a known model");
        check(TranscriptionConfig.MODEL_PATH.endsWith("models/" + TranscriptionConfig.ACTIVE_MODEL),
            "config: model path uses the active model");

        check(HebrewNormalizer.normalize("שָׁלוֹם!").equals("שלומ"), "normalize");
        check(HebrewNormalizer.matches("בירושלים", "ירושלים"), "prefix ב");
        check(HebrewNormalizer.matches("והממשלה", "ממשלה"), "prefix וה");
        check(!HebrewNormalizer.matches("שירושלים", "שלום"), "no false match");

        WordSpotter spotter = new WordSpotter(List.of("ירושלים"));
        check(spotter.spot(words).size() == 1, "spotter: one hit");

        System.exit(failed == 0 ? 0 : 1);
    }

    // Transcriber against a fake local server
    static void testHttp() throws Exception {
        String[] received = new String[1];
        HttpServer server = HttpServer.create(new InetSocketAddress(InetAddress.getLoopbackAddress(), 0), 0);
        server.createContext("/ok/inference", exchange -> {
            received[0] = new String(exchange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            byte[] body = RESPONSE.getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(200, body.length);
            exchange.getResponseBody().write(body);
            exchange.close();
        });
        server.createContext("/error/inference", exchange -> {
            exchange.sendResponseHeaders(500, -1);
            exchange.close();
        });
        server.createContext("/slow/inference", exchange -> {
            try {
                Thread.sleep(1500);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
            exchange.close();
        });
        server.start();
        String url = "http://127.0.0.1:" + server.getAddress().getPort();
        byte[] wav = "WAVDATA".getBytes(StandardCharsets.UTF_8);
        Duration timeout = Duration.ofSeconds(10);

        check(new Transcriber(url + "/ok", timeout).transcribe(wav, 8000).get(0).startMs == 8010, "http: words from byte[]");
        check(received[0].contains("name=\"file\"; filename=\"audio.wav\"\r\nContent-Type: audio/wav\r\n\r\nWAVDATA\r\n--"),
            "http: audio sent");
        check(received[0].contains("name=\"language\"\r\n\r\nhe\r\n")
            && received[0].contains("name=\"response_format\"\r\n\r\nverbose_json\r\n"), "http: fields sent");
        check(received[0].contains("name=\"audio_ctx\"") == (TranscriptionConfig.AUDIO_CONTEXT > 0),
            "http: audio_ctx only when set");
        checkFails(() -> new Transcriber(url + "/error", timeout).transcribe(wav, 0), "returned 500", "http: server error");
        checkFails(() -> new Transcriber(url + "/slow", Duration.ofMillis(300)).transcribe(wav, 0),
            "did not answer", "http: timeout");
        server.stop(0);
        checkFails(() -> new Transcriber(url + "/ok", timeout).transcribe(wav, 0), "not reachable", "http: no server");
    }
}
