"use strict";

// Application state and user interactions.
// Every action follows the same path: update "state", then call the matching ui.js function.

const KEYWORDS_STORAGE_KEY = "broadcastspotter.keywords";
const MAX_KEYWORD_LENGTH = 120;
const SKIP_SECONDS = 2;

// The single source of all displayed content. In the future it will be filled by the backend.
const data = USE_SAMPLE_DATA
    ? SAMPLE_DATA
    : { keywords: [], transcript: [], segments: [], detections: [], history: [] };

// Performs monitoring and playback. In the future: api.js and player.js.
// While it is null, monitoring stays disabled.
const service = USE_SAMPLE_DATA ? DEMO : null;

const state = {
    channelId: null,                // Set at startup. Stays null while there are no channels.
    keywords: loadKeywords(),
    chatMessages: [],               // { sender: "user" | "assistant", text, time }
    activeTab: "transcript",
    activeDetectionId: null,
    filter: { term: "", text: "" },

    // The possible statuses are listed in MONITORING_VIEWS in ui.js.
    monitoring: { status: "IDLE", elapsedSeconds: 0, available: service !== null },

    // One shared player, so only one segment can play at a time.
    player: { segmentIndex: null, position: 0, isPlaying: false },

    // The open channel form. channelId is null when adding a new channel.
    channelForm: { channelId: null, logo: null, lightBackground: false }
};


/* ---------- Data for the selected channel ---------- */

function forSelectedChannel(items) {
    return items.filter(item => item.channelId === state.channelId);
}

function findDetection(id) {
    return data.detections.find(detection => detection.id === id) || null;
}

function findSegment(index) {
    return forSelectedChannel(data.segments).find(segment => segment.index === index);
}

function matchesFilter(detection) {
    const { term, text } = state.filter;

    return (term === "" || detection.term === term)
        && detection.excerpt.toLowerCase().includes(text.trim().toLowerCase());
}


/* ---------- Refreshing parts of the screen ---------- */

function refreshTranscript() {
    renderTranscript(forSelectedChannel(data.transcript), state.keywords, findDetection(state.activeDetectionId));
}

function refreshDetections() {
    const all = forSelectedChannel(data.detections);

    renderDetections(all.filter(matchesFilter), all.length, forSelectedChannel(data.segments),
        Channels.getAll(), findDetection(state.activeDetectionId));
    markFilterActive(state.filter.term !== "" || state.filter.text.trim() !== "");
    updatePlayback(state.player);
}

// Call after the channel list itself has changed.
function refreshChannels() {
    renderChannels(Channels.getAll(), state.channelId);
    renderChannelNotices(Channels.getRemovedDefaultCount(), Channels.hasUnsavedChanges());
    refreshDetections();        // Cards show the channel name.
    refreshMonitoring();
}

function refreshMonitoring() {
    renderMonitoring(state.monitoring, Channels.find(state.channelId), USE_SAMPLE_DATA);
}


/* ---------- Channels ---------- */

function selectChannel(channelId) {
    const channelChanged = channelId !== state.channelId;

    state.channelId = channelId;
    Channels.saveSelectedId(channelId);

    // Open the newest detection of the channel, as detections are sorted newest first.
    const detections = forSelectedChannel(data.detections);
    state.activeDetectionId = detections.length > 0 ? detections[0].id : null;

    if (channelChanged) clearFilter();

    renderFilterTerms([...new Set(detections.map(detection => detection.term))], state.filter.term);
    renderSegments(forSelectedChannel(data.segments));
    selectSegment(null);
    refreshTranscript();
    refreshDetections();
    refreshMonitoring();
}


/* ---------- Managing channels ---------- */

function openAddChannel() {
    state.channelForm = { channelId: null, logo: null, lightBackground: false };
    openChannelForm(null);
    refreshChannelForm();
}

function openEditChannel(id) {
    if (isMonitored(id)) return;

    const channel = Channels.find(id);

    state.channelForm = { channelId: id, logo: channel.logo, lightBackground: channel.lightBackground };
    openChannelForm(channel);
    refreshChannelForm();
}

// The parts of the form that depend on what was typed or chosen so far.
function refreshChannelForm() {
    renderLogoPreview({ ...state.channelForm, name: byId("channelName").value });
    renderUrlSaving(Channels.isSensitiveUrl(byId("channelUrl").value));
}

async function chooseLogo(file) {
    const form = state.channelForm;

    try {
        const result = await Channels.readLogo(file);
        if (form !== state.channelForm) return;     // The form was closed meanwhile.

        Object.assign(form, result);
        showFieldError("channelLogoFile", "");
        refreshChannelForm();
    } catch (error) {
        if (form === state.channelForm) showFieldError("channelLogoFile", error.message);
    }
}

function removeLogo() {
    state.channelForm.logo = null;
    state.channelForm.lightBackground = false;
    showFieldError("channelLogoFile", "");
    refreshChannelForm();
    byId("logoChoose").focus();
}

function submitChannelForm() {
    const { channelId, logo, lightBackground } = state.channelForm;
    const fields = {
        name: byId("channelName").value,
        streamUrl: byId("channelUrl").value,
        saveUrl: byId("channelSaveUrl").checked,
        logo,
        lightBackground
    };
    const errors = Channels.validate(fields, channelId);

    renderChannelErrors(errors);
    if (errors.name || errors.streamUrl) {
        byId(errors.name ? "channelName" : "channelUrl").focus();
        return;
    }

    byId("channelDialog").close();

    if (channelId === null) {
        addChannel(fields);
    } else {
        Channels.update(channelId, fields);
        refreshChannels();
        focusChannel(channelId, "[data-edit-channel]");
    }
}

function addChannel(fields) {
    const id = Channels.add(fields);

    // While monitoring, the new channel is added without leaving the monitored one.
    if (!isMonitoring()) selectChannel(id);
    refreshChannels();
    focusChannel(id, isMonitoring() ? "[data-edit-channel]" : "input");
}

function confirmRemoveChannel(id) {
    if (isMonitored(id)) return;

    askConfirmation("הסרת ערוץ",
        "האם אתה בטוח שברצונך להסיר את הערוץ " + quoteIsolated(Channels.find(id).name) + "?\n"
            + "ההקלטות, התמלולים, הזיהויים וההיסטוריה לא יימחקו.",
        "הסר ערוץ", () => removeChannel(id));
}

function removeChannel(id) {
    if (isMonitored(id)) return;

    const channels = Channels.getAll();
    const index = channels.findIndex(channel => channel.id === id);
    const neighbor = channels[index + 1] || channels[index - 1] || null;

    Channels.remove(id);
    if (state.channelId === id) selectChannel(neighbor ? neighbor.id : null);
    refreshChannels();

    if (neighbor) {
        focusChannel(neighbor.id, "[data-remove-channel]");
    } else {
        byId("addChannelButton").focus();
    }
}

function restoreRemovedChannels() {
    Channels.restoreRemovedDefaults();
    if (state.channelId === null) selectChannel(Channels.getAll()[0].id);
    refreshChannels();
    byId("channelDialog").close();
    byId("addChannelButton").focus();
}

function confirmRestoreOriginal() {
    const { channelId } = state.channelForm;
    const original = DEFAULT_CHANNELS.find(channel => channel.id === channelId);

    askConfirmation("שחזור הגדרות מקוריות",
        "השם, הכתובת והלוגו של הערוץ " + quoteIsolated(original.name) + " יחזרו למצבם המקורי.",
        "שחזר הגדרות", () => {
            Channels.restoreOriginal(channelId);
            byId("channelDialog").close();
            refreshChannels();
            focusChannel(channelId, "[data-edit-channel]");
        });
}

function focusChannel(id, selector) {
    scrollToChannel(id);
    findChannelCard(id).querySelector(selector).focus({ preventScroll: true });
}

function isMonitored(id) {
    return isMonitoring() && state.channelId === id;
}

let onConfirm = null;

function askConfirmation(title, text, buttonLabel, action) {
    onConfirm = action;
    openConfirmation(title, text, buttonLabel);
}


/* ---------- Monitoring ---------- */

function isMonitoring() {
    return state.monitoring.status === "MONITORING";
}

function startMonitoring() {
    if (service === null || state.channelId === null || isMonitoring()) return;

    state.monitoring.status = "MONITORING";
    state.monitoring.elapsedSeconds = 0;
    refreshMonitoring();

    service.startMonitoring(Channels.find(state.channelId), elapsedSeconds => {
        state.monitoring.elapsedSeconds = elapsedSeconds;
        updateMonitoringTime(elapsedSeconds);
    });
}

// The final duration stays on screen until the next start.
function stopMonitoring() {
    if (!isMonitoring()) return;

    service.stopMonitoring();
    state.monitoring.status = "IDLE";
    refreshMonitoring();
}


/* ---------- Monitoring assistant ---------- */

function addChatMessage(sender, text) {
    const message = { sender, text, time: new Date() };

    state.chatMessages.push(message);
    appendChatMessage(message);
}

function sendChatMessage(text) {
    if (text.trim() === "") return;

    addChatMessage("user", text.trim());
    addChatMessage("assistant", trackKeywords(text));
}

// Adds every new expression in the text and returns a reply that describes the result.
// This is plain text splitting, not language understanding.
function trackKeywords(text) {
    const added = [];
    const existing = [];
    const tooLong = [];

    for (const keyword of splitKeywords(text)) {
        if (keyword.length > MAX_KEYWORD_LENGTH) {
            tooLong.push(keyword.slice(0, 30) + "...");
        } else if (includesKeyword(added, keyword)) {
            continue;       // Written twice in the same message.
        } else if (includesKeyword(state.keywords, keyword)) {
            existing.push(keyword);
        } else {
            added.push(keyword);
        }
    }

    if (added.length > 0) updateKeywords([...state.keywords, ...added]);

    const reply = [];
    if (added.length > 0) reply.push("הוספתי למעקב: " + quoteList(added) + ".");
    if (existing.length > 0) reply.push("כבר במעקב: " + quoteList(existing) + ".");
    if (tooLong.length > 0) reply.push("ארוך מדי (עד " + MAX_KEYWORD_LENGTH + " תווים): " + quoteList(tooLong) + ".");

    return reply.join("\n") || "לא מצאתי ביטוי להוספה. אפשר לכתוב מילה, ביטוי או משפט.";
}

// Commas and new lines separate expressions. Repeated spaces are collapsed,
// so the same phrase is always stored the same way.
function splitKeywords(text) {
    return text
        .split(/[,\n]/)
        .map(part => part.trim().replace(/\s+/g, " "))
        .filter(part => part !== "");
}

function includesKeyword(keywords, keyword) {
    return keywords.some(existing => existing.toLowerCase() === keyword.toLowerCase());
}

// The invisible isolation marks keep English expressions in place inside a Hebrew sentence.
function quoteList(keywords) {
    return keywords.map(keyword => quoteIsolated("\"" + keyword + "\"")).join(", ");
}

function quoteIsolated(text) {
    return "\u2068" + text + "\u2069";
}


/* ---------- Tracked expressions ---------- */

function removeKeyword(keyword) {
    updateKeywords(state.keywords.filter(existing => existing !== keyword));
    addChatMessage("assistant", "הסרתי מהמעקב: " + quoteList([keyword]) + ".");
    byId("keywordSummary").focus();
}

function updateKeywords(keywords) {
    state.keywords = keywords;
    saveKeywords();
    renderKeywords(state.keywords);
    refreshTranscript();
}

// localStorage may be blocked or hold invalid content. The page must work either way.
function loadKeywords() {
    try {
        const saved = JSON.parse(localStorage.getItem(KEYWORDS_STORAGE_KEY));

        if (Array.isArray(saved)) {
            return saved.filter(item => typeof item === "string" && item.trim() !== "");
        }
    } catch (error) {
        console.warn("Saved keywords are unavailable.", error);
    }

    return [...data.keywords];
}

function saveKeywords() {
    try {
        localStorage.setItem(KEYWORDS_STORAGE_KEY, JSON.stringify(state.keywords));
    } catch (error) {
        console.warn("Keywords could not be saved.", error);
    }
}


/* ---------- Tabs ---------- */

function selectTab(tabName) {
    state.activeTab = tabName;
    renderTabs(state.activeTab);
}

function showInTranscript(entryId) {
    selectTab("transcript");
    showTranscriptEntry(entryId);
}


/* ---------- Audio player ---------- */

// Selecting a segment also stops the one that was playing. null selects nothing.
function selectSegment(index) {
    if (service !== null) service.pause();

    state.player = { segmentIndex: index, position: 0, isPlaying: false };
    renderSelectedSegment(index === null ? null : findSegment(index));
    updatePlayback(state.player);
}

function canPlay(index) {
    const segment = findSegment(index);
    return service !== null && segment !== undefined && segment.audioAvailable;
}

function togglePlayback(index) {
    if (!canPlay(index)) return;

    if (state.player.isPlaying && state.player.segmentIndex === index) {
        pausePlayback();
        return;
    }

    if (state.player.segmentIndex !== index) selectSegment(index);
    startPlayback();
}

function startPlayback() {
    const player = state.player;
    const duration = findSegment(player.segmentIndex).durationSeconds;

    if (player.position >= duration) player.position = 0;
    player.isPlaying = true;
    updatePlayback(player);

    service.play(player.position, duration,
        position => {
            player.position = position;
            updatePlayback(player);
        },
        () => {
            player.isPlaying = false;
            updatePlayback(player);
        });
}

function pausePlayback() {
    service.pause();
    state.player.isPlaying = false;
    updatePlayback(state.player);
}

function seekPlayback(index, position) {
    if (!canPlay(index)) return;
    if (state.player.segmentIndex !== index) selectSegment(index);

    const duration = findSegment(index).durationSeconds;
    state.player.position = Math.min(Math.max(position, 0), duration);

    // Restart from the new position, or just show it when paused.
    if (state.player.isPlaying && state.player.position < duration) {
        startPlayback();
    } else {
        pausePlayback();
    }
}

function skipPlayback(index, seconds) {
    const position = state.player.segmentIndex === index ? state.player.position : 0;
    seekPlayback(index, position + seconds);
}


/* ---------- Detections ---------- */

function toggleDetection(id) {
    state.activeDetectionId = state.activeDetectionId === id ? null : id;
    refreshDetections();
    refreshTranscript();

    // The cards were redrawn, so return the keyboard focus to the same one.
    const toggles = [...document.querySelectorAll("[data-toggle-detection]")];
    toggles.find(toggle => toggle.dataset.toggleDetection === id).focus();
}

function clearFilter() {
    state.filter = { term: "", text: "" };
    byId("filterTerm").value = "";
    byId("filterText").value = "";
}


/* ---------- Event listeners ---------- */

function registerEvents() {
    registerChannelEvents();
    registerChannelFormEvents();
    registerUrlHelpEvents();
    registerMonitoringEvents();
    registerChatEvents();
    registerTabEvents();
    registerPlayerEvents();
    registerDetectionEvents();
    registerHistoryEvents();
}

function registerChannelEvents() {
    const list = byId("channelList");

    list.addEventListener("change", event => selectChannel(event.target.value));
    list.addEventListener("click", event => {
        const button = event.target.closest("button");
        if (button === null) return;

        if (button.dataset.editChannel) openEditChannel(button.dataset.editChannel);
        if (button.dataset.removeChannel) confirmRemoveChannel(button.dataset.removeChannel);
    });
    list.addEventListener("scroll", updateChannelScroll);
    new ResizeObserver(updateChannelScroll).observe(list);

    byId("addChannelButton").addEventListener("click", openAddChannel);
    byId("missingUrlButton").addEventListener("click", () => {
        openEditChannel(state.channelId);
        byId("channelUrl").focus();
    });
    for (const button of document.querySelectorAll("[data-restore-defaults]")) {
        button.addEventListener("click", restoreRemovedChannels);
    }
}

function registerChannelFormEvents() {
    const dialog = byId("channelDialog");
    const file = byId("channelLogoFile");

    byId("channelForm").addEventListener("submit", event => {
        event.preventDefault();
        submitChannelForm();
    });
    byId("channelName").addEventListener("input", () => {
        showFieldError("channelName", "");
        refreshChannelForm();
    });
    byId("channelUrl").addEventListener("input", () => {
        showFieldError("channelUrl", "");
        refreshChannelForm();
    });
    byId("logoChoose").addEventListener("click", () => file.click());
    byId("logoRemove").addEventListener("click", removeLogo);
    file.addEventListener("change", () => {
        if (file.files.length > 0) chooseLogo(file.files[0]);
        file.value = "";        // Allows choosing the same file again.
    });

    byId("restoreOriginalButton").addEventListener("click", confirmRestoreOriginal);
    byId("channelFormClose").addEventListener("click", () => dialog.close());
    byId("channelFormCancel").addEventListener("click", () => dialog.close());
    dialog.addEventListener("close", () => {
        hideUrlHelp();
        byId("channelUrl").value = "";      // Do not leave an address in the hidden form.
    });

    byId("confirmCancel").addEventListener("click", () => byId("confirmDialog").close());
    byId("confirmAccept").addEventListener("click", () => {
        byId("confirmDialog").close();
        onConfirm();
    });
}

// Hovering or focusing the icon opens the help until the pointer or focus leaves.
// A click or tap keeps it open until Escape, another click, or a click outside.
function registerUrlHelpEvents() {
    const button = byId("urlHelpButton");
    const help = byId("urlHelp");
    let isPinned = false;

    const hide = () => {
        isPinned = false;
        hideUrlHelp();
    };
    // The short delay lets the pointer travel from the icon to the help itself.
    const hideAfterLeaving = () => setTimeout(() => {
        if (!isPinned && !button.matches(":hover, :focus-visible") && !help.matches(":hover")) hide();
    }, 150);

    button.addEventListener("pointerenter", event => {
        if (event.pointerType === "mouse") showUrlHelp();
    });
    button.addEventListener("pointerleave", hideAfterLeaving);
    help.addEventListener("pointerleave", hideAfterLeaving);
    button.addEventListener("focus", () => {
        if (button.matches(":focus-visible")) showUrlHelp();
    });
    button.addEventListener("blur", () => {
        if (!help.matches(":hover")) hide();
    });
    button.addEventListener("click", () => {
        if (isPinned) {
            hide();
        } else {
            isPinned = true;
            showUrlHelp();
        }
    });

    document.addEventListener("pointerdown", event => {
        if (isUrlHelpOpen() && !help.contains(event.target) && !button.contains(event.target)) hide();
    });
    // Handled before the dialog sees it, so the first Escape closes only the help.
    document.addEventListener("keydown", event => {
        if (event.key === "Escape" && isUrlHelpOpen()) {
            event.preventDefault();
            hide();
        }
    });
    window.addEventListener("resize", hide);
    byId("channelFormBody").addEventListener("scroll", hide);
}

function registerMonitoringEvents() {
    byId("monitorButton").addEventListener("click", () => isMonitoring() ? stopMonitoring() : startMonitoring());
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

// Players appear both in detection cards and in the segments tab,
// so one listener on the page handles all of them.
function registerPlayerEvents() {
    document.addEventListener("click", event => {
        const button = event.target.closest("button");
        if (button === null) return;

        const { playSegment, skipSegment, selectSegment: rowSegment, showEntry, showSegment } = button.dataset;

        if (playSegment) togglePlayback(Number(playSegment));
        if (skipSegment) skipPlayback(Number(skipSegment), button.dataset.direction * SKIP_SECONDS);
        if (rowSegment) {
            const index = Number(rowSegment);
            selectSegment(state.player.segmentIndex === index ? null : index);
        }
        if (showEntry) showInTranscript(showEntry);
        if (showSegment) {
            const entry = forSelectedChannel(data.transcript).find(item => item.segmentIndex === Number(showSegment));
            if (entry) showInTranscript(entry.id);
        }
    });
    document.addEventListener("input", event => {
        const { seekSegment } = event.target.dataset;
        if (seekSegment) seekPlayback(Number(seekSegment), Number(event.target.value));
    });
}

function registerDetectionEvents() {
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
        renderHistory(data.history, USE_SAMPLE_DATA);
        dialog.showModal();     // The browser handles Escape and returns the focus.
    });
    byId("historyClose").addEventListener("click", () => dialog.close());
    dialog.addEventListener("click", event => {
        if (event.target === dialog) dialog.close();    // A click on the backdrop.
    });
}


/* ---------- Startup ---------- */

// The channel from the previous visit, if it still exists.
function findStartupChannelId() {
    const channels = Channels.getAll();
    const selected = Channels.find(Channels.loadSelectedId()) || channels[0];

    return selected ? selected.id : null;
}

registerEvents();
renderKeywords(state.keywords);
renderTabs(state.activeTab);
selectChannel(findStartupChannelId());
refreshChannels();
scrollToChannel(state.channelId);
addChatMessage("assistant", "שלום, מה תרצה שאחפש בשידור?");
