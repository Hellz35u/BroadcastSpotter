"use strict";

// HTTP communication with the Java backend. This file never touches the page.
// The same server also serves this page, so the address has no host.

const API_URL = "/api/transcription";
const REQUEST_TIMEOUT_MS = 10000;
const SERVICE_UNAVAILABLE = "שירות התמלול אינו זמין. יש להפעיל את RUN.bat ולפתוח את האתר בכתובת http://127.0.0.1:8090";

// Resolves to { sessionId }.
function startTranscription(channel) {
    return sendRequest("/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channelId: channel.id, streamUrl: channel.streamUrl })
    });
}

function stopTranscription() {
    return sendRequest("/stop", { method: "POST" });
}

// Resolves to { sessionId, status, error, channelId, streamUrl, segments },
// with only the segments after the given index.
function fetchUpdates(afterSegmentIndex) {
    return sendRequest("/updates?after=" + afterSegmentIndex);
}

// Resolves to the WAV file.
function fetchRecording(sessionId, segmentIndex) {
    return sendRequest("/audio?sessionId=" + sessionId + "&segmentIndex=" + segmentIndex, {}, response => response.blob());
}

// Resolves to the answer, or rejects with a message that can be shown to the user.
async function sendRequest(path, options = {}, readAnswer = response => response.json()) {
    let response;
    let answer;

    try {
        response = await fetch(API_URL + path, { ...options, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
        answer = response.ok ? await readAnswer(response) : await response.json();
    } catch (error) {
        throw new Error(SERVICE_UNAVAILABLE);
    }

    if (!response.ok) throw new Error(answer.error || "שירות התמלול החזיר שגיאה.");
    return answer;
}
