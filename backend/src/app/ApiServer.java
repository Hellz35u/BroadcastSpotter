package app;

import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.InvalidPathException;
import java.nio.file.NoSuchFileException;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Executors;
import java.util.logging.Level;
import java.util.logging.Logger;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import transcription.Json;

// Serves the website and its API, only to this computer
public final class ApiServer {
    public static final String HOST = "127.0.0.1";
    public static final int PORT = 8090;

    private static final int THREADS = 4;
    private static final int MAX_BODY_BYTES = 4096;
    private static final Path FRONTEND_DIRECTORY = Path.of("frontend").toAbsolutePath().normalize();
    private static final Map<String, String> CONTENT_TYPES = Map.of(
        "html", "text/html; charset=utf-8",
        "css", "text/css; charset=utf-8",
        "js", "text/javascript; charset=utf-8",
        "png", "image/png");
    private static final Logger LOGGER = Logger.getLogger(ApiServer.class.getName());

    private final BroadcastController controller;
    private final HttpServer server;

    public ApiServer(BroadcastController controller) throws IOException {
        this.controller = controller;
        server = HttpServer.create(new InetSocketAddress(HOST, PORT), 0);
        server.setExecutor(Executors.newFixedThreadPool(THREADS));
        server.createContext("/", this::handleFile);
        server.createContext("/api/", this::handleApi);
    }

    public void start() {
        server.start();
    }


    // ---------- API ----------

    private void handleApi(HttpExchange exchange) throws IOException {
        if (!isFromOurPage(exchange)) {
            sendError(exchange, 403, "הבקשה נדחתה.");
            return;
        }

        try {
            switch (exchange.getRequestMethod() + " " + exchange.getRequestURI().getPath()) {
                case "POST /api/transcription/start":
                    sendJson(exchange, 202, startTranscription(exchange));
                    break;
                case "POST /api/transcription/stop":
                    controller.stop();
                    sendJson(exchange, 202, Map.of());
                    break;
                case "GET /api/transcription/updates":
                    sendJson(exchange, 200, controller.getUpdates(readAfterParameter(exchange)));
                    break;
                case "GET /api/transcription/audio":
                    sendRecording(exchange);
                    break;
                default:
                    sendError(exchange, 404, "הכתובת לא נמצאה.");
            }
        } catch (IllegalArgumentException e) {
            sendError(exchange, 400, e.getMessage());
        } catch (NoSuchFileException e) {
            sendError(exchange, 404, "ההקלטה לא נמצאה.");
        } catch (IllegalStateException e) {
            sendError(exchange, 409, e.getMessage());
        } catch (RuntimeException e) {
            LOGGER.log(Level.SEVERE, "API request failed.", e);
            sendError(exchange, 500, "אירעה שגיאה פנימית.");
        }
    }

    // Other websites must not be able to control the application through the user's browser
    private static boolean isFromOurPage(HttpExchange exchange) {
        String host = exchange.getRequestHeaders().getFirst("Host");
        String origin = exchange.getRequestHeaders().getFirst("Origin");

        boolean isOurHost = (HOST + ":" + PORT).equals(host) || ("localhost:" + PORT).equals(host);
        return isOurHost && (origin == null || origin.equals("http://" + host));
    }

    private Map<String, Object> startTranscription(HttpExchange exchange) throws IOException {
        byte[] body = exchange.getRequestBody().readNBytes(MAX_BODY_BYTES);
        String channelId;
        String streamUrl;
        try {
            Map<?, ?> request = (Map<?, ?>) Json.parse(new String(body, StandardCharsets.UTF_8));
            channelId = (String) request.get("channelId");
            streamUrl = (String) request.get("streamUrl");
        } catch (RuntimeException | StackOverflowError e) { // not JSON, too long, or a value of the wrong type
            throw new IllegalArgumentException("הבקשה אינה תקינה.");
        }

        if (channelId == null || streamUrl == null) {
            throw new IllegalArgumentException("חסרים פרטי ערוץ.");
        }
        return Map.of("sessionId", controller.start(channelId, streamUrl));
    }

    private static long readAfterParameter(HttpExchange exchange) {
        return Long.parseLong(readQuery(exchange, "after=(-?\\d{1,9})").group(1));
    }

    // The whole file is sent, so the browser can jump to any point without asking again
    private void sendRecording(HttpExchange exchange) throws IOException {
        Matcher query = readQuery(exchange, "sessionId=(\\d{1,15})&segmentIndex=(\\d{1,9})");
        Path file = controller.getRecording(Long.parseLong(query.group(1)), Long.parseLong(query.group(2)));
        send(exchange, 200, "audio/wav", Files.readAllBytes(file));
    }

    private static Matcher readQuery(HttpExchange exchange, String pattern) {
        String query = exchange.getRequestURI().getQuery();
        Matcher matcher = Pattern.compile(pattern).matcher(query == null ? "" : query);
        if (!matcher.matches()) {
            throw new IllegalArgumentException("הפרמטרים חסרים או אינם תקינים.");
        }
        return matcher;
    }


    // ---------- Website files ----------

    private void handleFile(HttpExchange exchange) throws IOException {
        Path file = findFile(exchange.getRequestURI().getPath());
        if (file == null) {
            send(exchange, 404, "text/plain; charset=utf-8", "Not found".getBytes(StandardCharsets.UTF_8));
            return;
        }

        String name = file.getFileName().toString();
        String extension = name.substring(name.lastIndexOf('.') + 1);
        String contentType = CONTENT_TYPES.getOrDefault(extension, "application/octet-stream");
        send(exchange, 200, contentType, Files.readAllBytes(file));
    }

    // Returns null for a missing file, and for any path that leaves the frontend directory
    private static Path findFile(String urlPath) {
        String relativePath = urlPath.equals("/") ? "index.html" : urlPath.substring(1);
        try {
            Path file = FRONTEND_DIRECTORY.resolve(relativePath).normalize();
            return file.startsWith(FRONTEND_DIRECTORY) && Files.isRegularFile(file) ? file : null;
        } catch (InvalidPathException e) {
            return null;
        }
    }


    // ---------- Responses ----------

    private static void sendError(HttpExchange exchange, int status, String message) throws IOException {
        sendJson(exchange, status, Map.of("error", message));
    }

    private static void sendJson(HttpExchange exchange, int status, Object body) throws IOException {
        send(exchange, status, "application/json; charset=utf-8", toJson(body).getBytes(StandardCharsets.UTF_8));
    }

    private static void send(HttpExchange exchange, int status, String contentType, byte[] body) throws IOException {
        exchange.getResponseHeaders().set("Content-Type", contentType);
        exchange.getResponseHeaders().set("Cache-Control", "no-cache");
        exchange.sendResponseHeaders(status, body.length);
        try (OutputStream output = exchange.getResponseBody()) {
            output.write(body);
        }
    }

    // Json.java only reads JSON. This writes maps, lists, numbers and text.
    private static String toJson(Object value) {
        List<String> parts = new ArrayList<>();
        if (value instanceof Map) {
            ((Map<?, ?>) value).forEach((key, item) -> parts.add(toJson(key) + ":" + toJson(item)));
            return "{" + String.join(",", parts) + "}";
        }
        if (value instanceof List) {
            ((List<?>) value).forEach(item -> parts.add(toJson(item)));
            return "[" + String.join(",", parts) + "]";
        }
        if (value instanceof Number) {
            return value.toString();
        }
        return quote(value.toString());
    }

    private static String quote(String text) {
        StringBuilder json = new StringBuilder("\"");
        for (char c : text.toCharArray()) {
            if (c == '"' || c == '\\') {
                json.append('\\').append(c);
            } else if (c < ' ') {
                json.append(String.format("\\u%04x", (int) c));
            } else {
                json.append(c);
            }
        }
        return json.append('"').toString();
    }
}
