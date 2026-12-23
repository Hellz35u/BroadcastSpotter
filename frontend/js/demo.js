"use strict";

// Simulated behavior, used only when USE_SAMPLE_DATA is true.
// Nothing here contacts a broadcast or plays sound: these are timers that report progress.
//
// All simulated timers live in this file. It never touches the page or the application
// state, it only calls the functions it was given. In the future, api.js and player.js
// can offer the same functions and replace it.
const DEMO = (() => {
    const UPDATE_INTERVAL_MS = 100;

    let monitoringTimer = null;
    let playbackTimer = null;

    // Calls onTick(elapsedSeconds) until stopMonitoring() is called.
    // The channel is ignored here. A real service will need its streamUrl.
    function startMonitoring(channel, onTick) {
        stopMonitoring();       // Never leave two timers running.

        const startedAt = Date.now();
        monitoringTimer = setInterval(() => onTick(secondsSince(startedAt)), UPDATE_INTERVAL_MS);
    }

    function stopMonitoring() {
        clearInterval(monitoringTimer);
        monitoringTimer = null;
    }

    // Calls onProgress(positionSeconds) while "playing", then onEnd() once.
    function play(fromSeconds, durationSeconds, onProgress, onEnd) {
        pause();                // Only one segment can play at a time.

        const startedAt = Date.now();
        playbackTimer = setInterval(() => {
            const position = Math.min(fromSeconds + secondsSince(startedAt), durationSeconds);

            onProgress(position);

            if (position >= durationSeconds) {
                pause();
                onEnd();
            }
        }, UPDATE_INTERVAL_MS);
    }

    function pause() {
        clearInterval(playbackTimer);
        playbackTimer = null;
    }

    function secondsSince(timestamp) {
        return (Date.now() - timestamp) / 1000;
    }

    return { startMonitoring, stopMonitoring, play, pause };
})();
