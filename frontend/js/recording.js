"use strict";

// Plays one recorded audio segment at a time, separately from the live video in player.js.
// Play, pause, seek and volume are the browser's own audio controls.

const recordingAudio = document.getElementById("recordingAudio");

let recordingRequest = 0;       // Changes with every click, so a late answer can be recognized.

// The live video is silent only while a recording is heard.
function initRecordingPlayer() {
    recordingAudio.addEventListener("play", muteLiveVideo);
    recordingAudio.addEventListener("pause", restoreLiveVideo);     // Also sent when the recording ends.
    recordingAudio.addEventListener("error", restoreLiveVideo);
}

// Resolves to false when the user has already closed this recording or chosen another one.
async function playRecording(sessionId, segmentIndex) {
    closeRecording();
    const request = recordingRequest;

    try {
        const file = await fetchRecording(sessionId, segmentIndex);
        if (request !== recordingRequest) return false;

        recordingAudio.src = URL.createObjectURL(file);
        await recordingAudio.play().catch(() => {
            throw new Error("לא ניתן לנגן את ההקלטה.");
        });
    } catch (error) {
        if (request !== recordingRequest) return false;
        throw error;
    }
    return true;
}

function restartRecording() {
    recordingAudio.currentTime = 0;
    return recordingAudio.play();
}

// Stops the recording and frees its memory.
function closeRecording() {
    recordingRequest++;
    recordingAudio.pause();
    URL.revokeObjectURL(recordingAudio.src);
    recordingAudio.removeAttribute("src");
    recordingAudio.load();
    restoreLiveVideo();
}

async function downloadRecording(sessionId, segmentIndex, fileName) {
    const link = document.createElement("a");

    link.href = URL.createObjectURL(await fetchRecording(sessionId, segmentIndex));
    link.download = fileName;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);     // The browser needs a moment to start saving.
}
