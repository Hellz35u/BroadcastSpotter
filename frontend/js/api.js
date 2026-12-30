"use strict";

// HTTP communication with the Java backend. This file never touches the page.
// The backend does not exist yet, so every call currently fails with SERVICE_UNAVAILABLE.

const API_URL = "http://localhost:8090/api/transcription";
const REQUEST_TIMEOUT_MS = 10000;
const SERVICE_UNAVAILABLE = "שירות התמלול עדיין אינו מחובר";

function startTranscription(channel, keywords) {
    return sendRequest("/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            channelId: channel.id,
            channelName: channel.name,
            streamUrl: channel.streamUrl,
            keywords
        })
    });
}

function stopTranscription() {
    return sendRequest("/stop", { method: "POST" });
}

// Resolves to { status, error, segments }, with only the segments after the given index.
function fetchUpdates(afterSegmentIndex) {
    return sendRequest("/updates?after=" + afterSegmentIndex);
}

// Resolves to the JSON answer, or rejects with a message that can be shown to the user.
async function sendRequest(path, options = {}) {
    let response;
    let answer;

    try {
        response = await fetch(API_URL + path, { ...options, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
        answer = await response.json();
    } catch (error) {
        throw new Error(SERVICE_UNAVAILABLE);
    }

    if (!response.ok) throw new Error(answer.error || "שירות התמלול החזיר שגיאה.");
    return answer;
}
