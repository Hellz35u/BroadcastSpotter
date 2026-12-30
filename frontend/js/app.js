"use strict";

// Application state and user interactions.
// Every action follows the same path: update "state", then call the matching ui.js function.
// Everything is kept in memory only, so refreshing the page starts over.

const UPDATE_INTERVAL_MS = 2000;

const state = {
    channelId: null,                // Null only while there are no channels.
    editedChannelId: null,          // The channel in the open form, or null when adding a new one.
    keywords: [],
    segments: [],                   // Transcription results of all channels, oldest first.
    detections: [],                 // { id, term, segment }, newest first.
    history: [],                    // Transcriptions that ended, newest first.
    activeTab: "transcript",
    activeDetectionId: null,
    filter: { term: "", text: "" },

    // The possible statuses are listed in TRANSCRIPTION_VIEWS in ui.js.
    transcription: {
        status: "IDLE",
        error: "",
        sessionNumber: 0,           // Tells apart segments of different runs, which all start from 0.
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
        && detection.segment.text.toLowerCase().includes(text.trim().toLowerCase());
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

    if (channel === null) {
        releaseStream();
    } else {
        playStream(channel.streamUrl);
    }
}

function openForm(channelId) {
    if (channelId !== null && isLocked(channelId)) return;

    state.editedChannelId = channelId;
    openChannelForm(findChannel(channelId));
}

function submitChannelForm() {
    const id = state.editedChannelId;
    const fields = cleanChannelFields(readChannelForm());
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

function isTranscriptionActive() {
    return ["STARTING", "TRANSCRIBING", "STOPPING"].includes(state.transcription.status);
}

async function beginTranscription() {
    const channel = findChannel(state.channelId);
    if (channel === null || isTranscriptionActive()) return;

    Object.assign(state.transcription, {
        status: "STARTING",
        error: "",
        sessionNumber: state.transcription.sessionNumber + 1,
        lastSegmentIndex: -1,
        startedAt: null,
        elapsedSeconds: 0
    });
    refreshTranscription();

    try {
        await startTranscription(channel, state.keywords);
        receiveUpdates(state.transcription.sessionNumber);
    } catch (error) {
        setTranscriptionStatus("ERROR", error.message);
    }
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
async function receiveUpdates(sessionNumber) {
    const isCurrent = () => isTranscriptionActive() && state.transcription.sessionNumber === sessionNumber;
    if (!isCurrent()) return;

    try {
        const updates = await fetchUpdates(state.transcription.lastSegmentIndex);
        if (!isCurrent()) return;

        updates.segments.forEach(addSegment);

        // An answer that was sent before the stop request must not cancel "STOPPING".
        const isLateAnswer = state.transcription.status === "STOPPING" && updates.status === "TRANSCRIBING";
        if (!isLateAnswer) setTranscriptionStatus(updates.status, updates.error);
    } catch (error) {
        if (isCurrent()) setTranscriptionStatus("ERROR", error.message);
    }

    setTimeout(receiveUpdates, UPDATE_INTERVAL_MS, sessionNumber);
}

function setTranscriptionStatus(status, error = "") {
    const transcription = state.transcription;

    transcription.status = status;
    transcription.error = error;
    if (status === "TRANSCRIBING" && transcription.startedAt === null) transcription.startedAt = new Date();
    if (!isTranscriptionActive() && transcription.startedAt !== null) addToHistory();

    refreshTranscription();
}

function addToHistory() {
    const { startedAt, elapsedSeconds, sessionNumber } = state.transcription;

    state.history.unshift({
        channelName: findChannel(state.channelId).name,
        startedAt,
        durationSeconds: elapsedSeconds,
        detectionCount: state.detections.filter(item => item.segment.sessionNumber === sessionNumber).length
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

// received: { channelId, segmentIndex, startTimeMs, endTimeMs, text, processingTimeMs }
function addSegment(received) {
    const { sessionNumber } = state.transcription;
    const id = [sessionNumber, received.channelId, received.segmentIndex].join("-");
    if (state.segments.some(segment => segment.id === id)) return;

    const segment = { ...received, id, sessionNumber, order: state.segments.length };

    state.segments.push(segment);
    state.transcription.lastSegmentIndex = Math.max(state.transcription.lastSegmentIndex, segment.segmentIndex);
    addDetections(segment, state.keywords);

    if (segment.channelId === state.channelId) {
        appendTranscriptSegment(segment, state.keywords, findChannel(state.channelId));
        renderSegments(getSelectedSegments());
        refreshDetections();
    }
}

// A keyword counts once per segment. This runs when a segment or a keyword is added
// and never while drawing, so drawing again cannot change the count.
function addDetections(segment, keywords) {
    for (const term of findKeywords(segment.text, keywords)) {
        const id = segment.id + "-" + term.toLowerCase();

        if (!state.detections.some(detection => detection.id === id)) {
            state.detections.push({ id, term, segment });
        }
    }
    state.detections.sort((a, b) => b.segment.order - a.segment.order);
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
    byId("channelForm").addEventListener("input", event => showFieldError(event.target.id, ""));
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
setInterval(updateElapsedTime, 1000);
renderKeywords(state.keywords);
renderTabs(state.activeTab);
renderChannels(channels, channels[0].id);
selectChannel(channels[0].id);
appendChatMessage("assistant", "שלום, מה תרצה שאחפש בשידור?");
