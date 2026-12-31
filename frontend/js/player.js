"use strict";

// Plays one live stream at a time in the page's <video> element.
// Play, pause, volume, mute and fullscreen are the browser's own video controls.

const HLS_TYPE = "application/vnd.apple.mpegurl";
const liveVideo = document.getElementById("liveVideo");

let hlsPlayer = null;           // Exists only while hls.js is playing the stream.
let currentStreamUrl = null;
let hasPlaybackFailed = false;
let isMutedByBrowser = false;   // Sound was blocked before the first click on the page.
let mutedBeforeRecording = null;    // Exists only while a recording is heard.
let onPlayerStatus = null;

// onStatus receives "EMPTY", "LOADING", "PLAYING", "PAUSED" or "ERROR" after every change.
function initPlayer(onStatus) {
    onPlayerStatus = onStatus;

    for (const eventName of ["play", "playing", "waiting", "pause"]) {
        liveVideo.addEventListener(eventName, reportPlayerStatus);
    }
    liveVideo.addEventListener("error", handleVideoError);
}

function playStream(url) {
    releaseStream();
    currentStreamUrl = url;

    if (isMutedByBrowser) {
        liveVideo.muted = false;
        isMutedByBrowser = false;
    }

    if (liveVideo.canPlayType(HLS_TYPE)) {
        liveVideo.src = url;
    } else {
        loadWithHlsJs(url);
    }

    startPlayback();
    reportPlayerStatus();
}

// Stops the download of the current stream and frees its memory.
function releaseStream() {
    if (hlsPlayer !== null) hlsPlayer.destroy();

    hlsPlayer = null;
    currentStreamUrl = null;
    hasPlaybackFailed = false;
    liveVideo.removeAttribute("src");
    liveVideo.load();
    reportPlayerStatus();
}

function loadWithHlsJs(url) {
    if (!Hls.isSupported()) {
        failPlayback();
        return;
    }

    let hasRecovered = false;
    hlsPlayer = new Hls();
    hlsPlayer.on(Hls.Events.ERROR, (event, error) => {
        if (!error.fatal) return;       // hls.js handles these by itself.

        if (error.type === Hls.ErrorTypes.MEDIA_ERROR && !hasRecovered) {
            hasRecovered = true;
            hlsPlayer.recoverMediaError();
        } else {
            failPlayback();
        }
    });
    hlsPlayer.loadSource(url);
    hlsPlayer.attachMedia(liveVideo);
}

// Browsers block sound until the user interacts with the page. In that case start muted.
async function startPlayback() {
    try {
        await liveVideo.play();
    } catch (error) {
        if (error.name === "NotAllowedError" && !liveVideo.muted) {
            liveVideo.muted = true;
            isMutedByBrowser = true;
            startPlayback();
        }
        // Other failures arrive through the "error" event, or mean the channel was switched.
    }
}

// When the browser's own HLS support fails, try hls.js before giving up.
function handleVideoError() {
    if (currentStreamUrl === null || hlsPlayer !== null || hasPlaybackFailed) return;

    liveVideo.removeAttribute("src");
    loadWithHlsJs(currentStreamUrl);
    startPlayback();
}

function failPlayback() {
    if (hlsPlayer !== null) hlsPlayer.destroy();

    hlsPlayer = null;
    hasPlaybackFailed = true;
    reportPlayerStatus();
}

// Used while a recording is heard. The live video itself continues.
function muteLiveVideo() {
    if (mutedBeforeRecording === null) mutedBeforeRecording = liveVideo.muted;
    liveVideo.muted = true;
}

function restoreLiveVideo() {
    if (mutedBeforeRecording === null) return;

    liveVideo.muted = mutedBeforeRecording;
    mutedBeforeRecording = null;
}

function reportPlayerStatus() {
    onPlayerStatus(getPlayerStatus());
}

function getPlayerStatus() {
    if (currentStreamUrl === null) return "EMPTY";
    if (hasPlaybackFailed) return "ERROR";
    if (liveVideo.paused) return "PAUSED";

    return liveVideo.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA ? "PLAYING" : "LOADING";
}
