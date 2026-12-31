"use strict";

// Application state and user interactions.
// Every action follows the same path: update "state", then call the matching ui.js function.
// Everything is kept in memory only, so refreshing the page starts over.

const UPDATE_INTERVAL_MS = 2000;
const MAX_FAILED_UPDATES = 3;
const MAX_SEGMENTS = 2000;         // More than 4 hours. Older segments are removed.

const state = {
    channelId: null,                // Null only while there are no channels.
    editedChannelId: null,          // The channel in the open form, or null when adding a new one.
    formLogo: null,                 // { logo, lightBackground } in the open form.
    keywords: [],
    segments: [],                   // Results of the latest transcription, oldest first.
    detections: [],                 // { id, term, segment, previous, text }, newest first.
    history: [],                    // Transcriptions that ended, newest first.
    activeTab: "transcript",
    activeDetectionId: null,
    filter: { term: "", text: "" },

    // The possible statuses are listed in TRANSCRIPTION_VIEWS in ui.js.
    transcription: {
        status: "IDLE",
        error: "",
        sessionId: null,            // Given by the backend for every transcription.
        lastSegmentIndex: -1,
        startedAt: null,
        elapsedSeconds: 0
    }
};


/* ---------- Data for the selected channel ---------- */

function getSelectedSegments() {
    return state.segments.filter(segment => segment.channelId === state.channelId);
}

function getSelectedDetections() {
    return state.detections.filter(detection => detection.segment.channelId === state.channelId);
}

function matchesFilter(detection) {
    const { term, text } = state.filter;

    return (term === "" || detection.term === term)
        && detection.text.toLowerCase().includes(text.trim().toLowerCase());
}


/* ---------- Refreshing parts of the screen ---------- */

function refreshTranscript() {
    const active = state.detections.find(detection => detection.id === state.activeDetectionId);

    renderTranscript(getSelectedSegments(), state.keywords, findChannel(state.channelId),
        active ? active.segment.id : null);
}

function refreshDetections() {
    const all = getSelectedDetections();
    const terms = [...new Set(all.map(detection => detection.term))];

    renderFilterTerms(terms, state.filter.term);
    renderDetections(all.filter(matchesFilter), all.length, findChannel(state.channelId), state.activeDetectionId);
    markFilterActive(state.filter.term !== "" || state.filter.text.trim() !== "");
}

function refreshTranscription() {
    renderTranscription(state.transcription, findChannel(state.channelId));
}

// Everything that shows the selected channel or its results.
function refreshSelectedChannel() {
    renderPlayerChannel(findChannel(state.channelId));
    renderSegments(getSelectedSegments());
    refreshTranscript();
    refreshDetections();
    refreshTranscription();
}


/* ---------- Channels ---------- */

function selectChannel(channelId) {
    state.channelId = channelId;
    state.activeDetectionId = null;
    clearFilter();
    refreshSelectedChannel();
    playSelectedChannel();
}

function playSelectedChannel() {
    const channel = findChannel(state.channelId);

    hideRecording();
    if (channel === null) {
        releaseStream();
    } else {
        playStream(channel.streamUrl);
    }
}

const NO_LOGO = { logo: null, lightBackground: false };

function openForm(channelId) {
    if (channelId !== null && isLocked(channelId)) return;

    const channel = findChannel(channelId);

    state.editedChannelId = channelId;
    openChannelForm(channel);
    setFormLogo(channel || NO_LOGO);
}

function setFormLogo({ logo, lightBackground }) {
    state.formLogo = { logo, lightBackground };
    showFieldError("channelLogoFile", "");
    refreshLogoPreview();
}

function refreshLogoPreview() {
    renderLogoPreview({ ...readChannelForm(), ...state.formLogo });
}

async function chooseLogo(file) {
    const previous = state.formLogo;
    let chosen;

    try {
        chosen = await readLogo(file);
    } catch (error) {
        showFieldError("channelLogoFile", error.message);
        return;
    }
    if (state.formLogo === previous) setFormLogo(chosen);   // Not if the form was reopened.
}

function submitChannelForm() {
    const id = state.editedChannelId;
    const fields = cleanChannelFields({ ...readChannelForm(), ...state.formLogo });
    const errors = validateChannel(fields, id);

    showChannelErrors(errors);
    if (Object.keys(errors).length > 0) return;

    byId("channelDialog").close();

    if (id === null) {
        saveNewChannel(fields);
    } else {
        saveEditedChannel(id, fields);
    }
}

function saveNewChannel(fields) {
    const channel = addChannel(fields);

    // During transcription, the new channel is added without leaving the current one.
    if (!isTranscriptionActive()) selectChannel(channel.id);
    renderChannels(channels, state.channelId);
    refreshTranscription();
    scrollToChannel(channel.id);
}

function saveEditedChannel(id, fields) {
    const isNewUrl = fields.streamUrl !== findChannel(id).streamUrl;

    updateChannel(id, fields);
    renderChannels(channels, state.channelId);
    refreshSelectedChannel();
    if (id === state.channelId && isNewUrl) playSelectedChannel();
}

function confirmRemoveChannel(id) {
    if (isLocked(id)) return;

    openConfirmation("הסרת ערוץ",
        "להסיר את הערוץ " + quoteIsolated(findChannel(id).name) + "?\nרענון הדף מחזיר את ערוצי ברירת המחדל.",
        "הסר ערוץ", () => removeSelectedOrOther(id));
}

function removeSelectedOrOther(id) {
    const index = channels.findIndex(channel => channel.id === id);

    removeChannel(id);
    if (state.channelId === id) {
        const neighbor = channels[index] || channels[index - 1];
        selectChannel(neighbor ? neighbor.id : null);
    }
    renderChannels(channels, state.channelId);
    refreshTranscription();
}

// The channel being transcribed cannot be edited or removed.
function isLocked(id) {
    return isTranscriptionActive() && state.channelId === id;
}


/* ---------- Transcription ---------- */

const ACTIVE_STATUSES = ["STARTING", "TRANSCRIBING", "STOPPING"];

function isTranscriptionActive() {
    return ACTIVE_STATUSES.includes(state.transcription.status);
}

async function beginTranscription() {
    const channel = findChannel(state.channelId);
    if (channel === null || isTranscriptionActive()) return;

    setTranscriptionStatus("STARTING");

    try {
        const { sessionId } = await startTranscription(channel);
        clearResults();         // Only now, so a rejected request keeps the previous results.
        state.transcription.sessionId = sessionId;
        receiveUpdates(sessionId);
    } catch (error) {
        setTranscriptionStatus("ERROR", error.message);
    }
}

function clearResults() {
    state.segments = [];
    state.detections = [];
    state.activeDetectionId = null;
    Object.assign(state.transcription, { sessionId: null, lastSegmentIndex: -1, startedAt: null, elapsedSeconds: 0 });
    clearFilter();
    hideRecording();
    refreshSelectedChannel();
}

// After a page refresh, continues to show a transcription that is still running.
async function resumeTranscription() {
    let updates;

    try {
        updates = await fetchUpdates(-1);
    } catch (error) {
        return;         // Without the backend, channels can still be watched.
    }
    if (!ACTIVE_STATUSES.includes(updates.status) || isTranscriptionActive()) return;

    // The channel was added or edited before the refresh, so it no longer exists here.
    const channel = findChannel(updates.channelId);
    if (channel === null || channel.streamUrl !== updates.streamUrl) {
        stopTranscription().catch(() => {});
        return;
    }

    if (channel.id !== state.channelId) {
        renderChannels(channels, channel.id);
        selectChannel(channel.id);
    }
    state.transcription.sessionId = updates.sessionId;
    setTranscriptionStatus(updates.status);
    receiveUpdates(updates.sessionId);
}

// The backend finishes the segments that are already waiting, so updates continue until it is idle.
async function endTranscription() {
    if (state.transcription.status !== "TRANSCRIBING") return;
    setTranscriptionStatus("STOPPING");

    try {
        await stopTranscription();
    } catch (error) {
        setTranscriptionStatus("ERROR", error.message);
    }
}

// Asks the backend for new segments again and again, until the transcription ends.
async function receiveUpdates(sessionId, failedUpdates = 0) {
    const isCurrent = () => isTranscriptionActive() && state.transcription.sessionId === sessionId;
    if (!isCurrent()) return;

    try {
        const updates = await fetchUpdates(state.transcription.lastSegmentIndex);
        if (!isCurrent()) return;

        showUpdates(updates);
        failedUpdates = 0;
    } catch (error) {
        failedUpdates++;
        if (isCurrent() && failedUpdates === MAX_FAILED_UPDATES) setTranscriptionStatus("ERROR", error.message);
    }

    setTimeout(receiveUpdates, UPDATE_INTERVAL_MS, sessionId, failedUpdates);
}

function showUpdates(updates) {
    if (updates.sessionId !== state.transcription.sessionId) {
        setTranscriptionStatus("ERROR", "התמלול הזה הסתיים. ייתכן שהתחיל תמלול אחר בחלון נוסף.");
        return;
    }

    updates.segments.forEach(addSegment);

    // An answer that was sent before the stop request must not cancel "STOPPING".
    const isLateAnswer = state.transcription.status === "STOPPING" && updates.status === "TRANSCRIBING";
    if (!isLateAnswer) setTranscriptionStatus(updates.status, updates.error);
}

function setTranscriptionStatus(status, error = "") {
    const transcription = state.transcription;

    transcription.status = status;
    transcription.error = error;
    if (status === "TRANSCRIBING" && transcription.startedAt === null) {
        transcription.startedAt = new Date(transcription.sessionId);    // The id is the starting time.
    }
    if (!isTranscriptionActive() && transcription.startedAt !== null) addToHistory();

    refreshTranscription();
}

function addToHistory() {
    const { startedAt, elapsedSeconds } = state.transcription;

    state.history.unshift({
        channelName: findChannel(state.channelId).name,
        startedAt,
        durationSeconds: elapsedSeconds,
        detectionCount: state.detections.length
    });
    state.transcription.startedAt = null;
}

function updateElapsedTime() {
    const transcription = state.transcription;
    if (transcription.startedAt === null) return;

    transcription.elapsedSeconds = Math.floor((Date.now() - transcription.startedAt) / 1000);
    renderElapsedTime(transcription.elapsedSeconds);
}


/* ---------- Transcription results ---------- */

// received: { segmentIndex, startTimeMs, endTimeMs, text, processingTimeMs }
function addSegment(received) {
    const transcription = state.transcription;
    if (received.segmentIndex <= transcription.lastSegmentIndex) return;    // Already shown.

    // The channel cannot be changed during transcription, so it is the selected one.
    const segment = { ...received, id: String(received.segmentIndex), channelId: state.channelId };

    transcription.lastSegmentIndex = segment.segmentIndex;
    state.segments.push(segment);
    addDetections(segment, state.keywords);

    if (state.segments.length > MAX_SEGMENTS) {
        removeOldestSegment();
        refreshTranscript();
    } else {
        appendTranscriptSegment(getSelectedSegments(), state.keywords, findChannel(state.channelId));
    }
    renderSegments(getSelectedSegments());
    refreshDetections();
}

function removeOldestSegment() {
    const oldest = state.segments.shift();
    state.detections = state.detections.filter(detection =>
        detection.segment !== oldest && detection.previous !== oldest);
}

// A keyword counts once per segment. This runs when a segment or a keyword is added
// and never while drawing, so drawing again cannot change the count.
function addDetections(segment, keywords) {
    const previous = state.segments.find(other => other.segmentIndex === segment.segmentIndex - 1);

    findKeywords(segment.text, keywords).forEach(term => addDetection(term, segment));

    // An expression can also be cut in the middle, between two segments.
    if (previous) {
        findKeywordsBetween(previous.text, segment.text, keywords)
            .forEach(term => addDetection(term, segment, previous));
    }
    state.detections.sort((a, b) => b.segment.segmentIndex - a.segment.segmentIndex);
}

// previous is given only when the expression begins in the previous segment.
function addDetection(term, segment, previous = null) {
    const text = previous ? previous.text + " " + segment.text : segment.text;
    const id = segment.id + "-" + term.toLowerCase();

    if (!state.detections.some(detection => detection.id === id)) {
        state.detections.push({ id, term, segment, previous, text });
    }
}


/* ---------- Recordings ---------- */

async function playSegment(segmentId) {
    const segment = findSegment(segmentId);

    renderRecording(segment, findChannel(state.channelId));
    renderRecordingMessage("טוען הקלטה...");
    try {
        const isPlaying = await playRecording(state.transcription.sessionId, segment.segmentIndex);
        if (isPlaying) renderRecordingMessage("");
    } catch (error) {
        renderRecordingMessage(error.message, true);
    }
}

// A failed download does not interrupt another recording that is being played.
async function downloadSegment(segmentId) {
    const { segmentIndex } = findSegment(segmentId);
    const { sessionId } = state.transcription;
    const fileName = [state.channelId, sessionId, segmentIndex].join("_") + ".wav";

    try {
        await downloadRecording(sessionId, segmentIndex, fileName);
    } catch (error) {
        if (byId("recordingBar").hidden) renderRecording(findSegment(segmentId), findChannel(state.channelId));
        renderRecordingMessage("הורדת מקטע " + segmentIndex + ": " + error.message, true);
    }
}

function findSegment(id) {
    return state.segments.find(segment => segment.id === id);
}

function hideRecording() {
    closeRecording();
    renderRecording(null);
}


/* ---------- Monitoring assistant and keywords ---------- */

function sendChatMessage(text) {
    if (text.trim() === "") return;

    appendChatMessage("user", text.trim());
    appendChatMessage("assistant", addKeywords(text));
}

// Adds every new keyword in the text and returns a reply that describes the result.
// This is plain text splitting, not language understanding.
function addKeywords(text) {
    const added = [];
    const existing = [];
    const tooLong = [];

    for (const keyword of splitKeywords(text)) {
        if (keyword.length > MAX_KEYWORD_LENGTH) {
            tooLong.push(keyword.slice(0, 30) + "...");
        } else if (includesKeyword(state.keywords, keyword)) {
            existing.push(keyword);
        } else if (!includesKeyword(added, keyword)) {
            added.push(keyword);
        }
    }

    if (added.length > 0) {
        state.keywords.push(...added);
        state.segments.forEach(segment => addDetections(segment, added));
        refreshKeywords();
    }

    const reply = [];
    if (added.length > 0) reply.push("הוספתי למעקב: " + quoteList(added) + ".");
    if (existing.length > 0) reply.push("כבר במעקב: " + quoteList(existing) + ".");
    if (tooLong.length > 0) reply.push("ארוך מדי (עד " + MAX_KEYWORD_LENGTH + " תווים): " + quoteList(tooLong) + ".");

    return reply.join("\n") || "לא מצאתי ביטוי להוספה. אפשר לכתוב מילה, ביטוי או משפט.";
}

// Detections that were already found stay in the list.
function removeKeyword(keyword) {
    state.keywords = state.keywords.filter(existing => existing !== keyword);
    refreshKeywords();
    appendChatMessage("assistant", "הסרתי מהמעקב: " + quoteList([keyword]) + ".");
}

function refreshKeywords() {
    renderKeywords(state.keywords);
    refreshTranscript();
    refreshDetections();
}


/* ---------- Tabs, detections and filter ---------- */

function selectTab(tabName) {
    state.activeTab = tabName;
    renderTabs(state.activeTab);
}

function toggleDetection(id) {
    state.activeDetectionId = state.activeDetectionId === id ? null : id;
    refreshDetections();
    refreshTranscript();
    focusDetection(id);
}

function clearFilter() {
    state.filter = { term: "", text: "" };
    byId("filterText").value = "";
}


/* ---------- Event listeners ---------- */

function registerEvents() {
    registerChannelEvents();
    registerChannelFormEvents();
    registerChatEvents();
    registerTabEvents();
    registerDetectionEvents();
    registerRecordingEvents();
    registerHistoryEvents();

    byId("retryButton").addEventListener("click", playSelectedChannel);
    byId("transcriptionButton").addEventListener("click", () => {
        if (isTranscriptionActive()) {
            endTranscription();
        } else {
            beginTranscription();
        }
    });
}

function registerChannelEvents() {
    const list = byId("channelList");

    list.addEventListener("change", event => selectChannel(event.target.value));
    list.addEventListener("click", event => {
        const button = event.target.closest("button");
        if (button === null) return;

        if (button.dataset.editChannel) openForm(button.dataset.editChannel);
        if (button.dataset.removeChannel) confirmRemoveChannel(button.dataset.removeChannel);
    });
    list.addEventListener("scroll", updateChannelScroll);
    new ResizeObserver(updateChannelScroll).observe(list);

    byId("addChannelButton").addEventListener("click", () => openForm(null));
}

function registerChannelFormEvents() {
    const dialog = byId("channelDialog");

    byId("channelForm").addEventListener("submit", event => {
        event.preventDefault();
        submitChannelForm();
    });
    byId("channelForm").addEventListener("input", event => {
        showFieldError(event.target.id, "");
        refreshLogoPreview();       // Without a logo, the preview shows the typed name.
    });
    byId("logoChoose").addEventListener("click", () => byId("channelLogoFile").click());
    byId("logoRemove").addEventListener("click", () => setFormLogo(NO_LOGO));
    byId("channelLogoFile").addEventListener("change", event => {
        const [file] = event.target.files;
        if (file) chooseLogo(file);
        event.target.value = "";    // Allows choosing the same file again.
    });
    byId("channelFormClose").addEventListener("click", () => dialog.close());
    byId("channelFormCancel").addEventListener("click", () => dialog.close());
    byId("confirmCancel").addEventListener("click", () => byId("confirmDialog").close());
}

function registerChatEvents() {
    const form = byId("chatForm");
    const input = byId("chatInput");

    form.addEventListener("submit", event => {
        event.preventDefault();
        sendChatMessage(input.value);
        input.value = "";
        fitChatInput();
        input.focus();
    });
    input.addEventListener("input", fitChatInput);
    input.addEventListener("keydown", event => {
        // Shift+Enter keeps its normal behavior and starts a new line.
        if (event.key === "Enter" && !event.shiftKey && !event.isComposing) {
            event.preventDefault();
            form.requestSubmit();
        }
    });
    byId("keywordList").addEventListener("click", event => {
        const button = event.target.closest("[data-keyword]");
        if (button) removeKeyword(button.dataset.keyword);
    });
}

function registerTabEvents() {
    for (const tab of document.querySelectorAll(".tab")) {
        tab.addEventListener("click", () => selectTab(tab.dataset.tab));
        tab.addEventListener("keydown", event => {
            // There are two tabs, so either arrow moves to the other one.
            if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
                const other = document.querySelector(".tab:not([data-tab='" + tab.dataset.tab + "'])");
                selectTab(other.dataset.tab);
                other.focus();
            }
        });
    }
}

function registerDetectionEvents() {
    // "Show in transcript" links appear in the detection cards and in the segments tab.
    document.addEventListener("click", event => {
        const link = event.target.closest("[data-show-segment]");
        if (link === null) return;

        selectTab("transcript");
        showTranscriptSegment(link.dataset.showSegment);
    });
    byId("detectionList").addEventListener("click", event => {
        const toggle = event.target.closest("[data-toggle-detection]");
        if (toggle) toggleDetection(toggle.dataset.toggleDetection);
    });

    byId("filterButton").addEventListener("click", () => showFilterBar(byId("filterBar").hidden));
    byId("filterTerm").addEventListener("change", event => {
        state.filter.term = event.target.value;
        refreshDetections();
    });
    byId("filterText").addEventListener("input", event => {
        state.filter.text = event.target.value;
        refreshDetections();
    });
    byId("filterClear").addEventListener("click", () => {
        clearFilter();
        refreshDetections();
    });
}

function registerRecordingEvents() {
    // These buttons appear in the transcript, in the segments tab, in the detection cards and in the player.
    document.addEventListener("click", event => {
        const button = event.target.closest("[data-play-segment], [data-download-segment]");
        if (button === null) return;

        if (button.dataset.playSegment) playSegment(button.dataset.playSegment);
        if (button.dataset.downloadSegment) downloadSegment(button.dataset.downloadSegment);
    });
    byId("recordingRestart").addEventListener("click", restartRecording);
    byId("recordingClose").addEventListener("click", hideRecording);
}

function registerHistoryEvents() {
    const dialog = byId("historyDialog");

    byId("historyButton").addEventListener("click", () => {
        renderHistory(state.history);
        dialog.showModal();     // The browser handles Escape and returns the focus.
    });
    byId("historyClose").addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", event => {
        if (event.target === dialog) dialog.close();    // A click on the backdrop.
    });
}


/* ---------- Startup ---------- */

registerEvents();
initPlayer(renderPlayerStatus);
initRecordingPlayer();
setInterval(updateElapsedTime, 1000);
renderKeywords(state.keywords);
renderTabs(state.activeTab);
renderChannels(channels, channels[0].id);
selectChannel(channels[0].id);
appendChatMessage("assistant", "שלום, מה תרצה שאחפש בשידור?");
resumeTranscription();
