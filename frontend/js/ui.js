"use strict";

// Everything that draws on the screen. These functions receive data and render it.
// They never change the application state and do not know where the data came from.
// Text is always inserted as text, never as HTML, so user input cannot inject markup.


/* ---------- Small helpers ---------- */

function byId(id) {
    return document.getElementById(id);
}

function createElement(tag, className, text) {
    const element = document.createElement(tag);

    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;

    return element;
}

function createIcon(name) {
    const SVG_NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(SVG_NS, "svg");
    const use = document.createElementNS(SVG_NS, "use");

    svg.setAttribute("class", "icon");
    svg.setAttribute("aria-hidden", "true");
    use.setAttribute("href", "#icon-" + name);
    svg.append(use);

    return svg;
}

function createIconButton(className, iconName, label) {
    const button = createElement("button", className);

    button.type = "button";
    button.setAttribute("aria-label", label);
    button.append(createIcon(iconName));

    return button;
}

// Times, durations and file names stay left-to-right inside the RTL page.
function createLtrText(className, text) {
    const element = createElement("span", className, text);
    element.dir = "ltr";
    return element;
}

function createEmptyState(iconName, title, description) {
    const box = createElement("div", "empty-state");

    box.append(
        createIcon(iconName),
        createElement("p", "empty-state__title", title),
        createElement("p", "empty-state__text", description)
    );

    return box;
}


/* ---------- Formatting ---------- */

function twoDigits(number) {
    return String(number).padStart(2, "0");
}

// 222 -> "00:03:42"
function formatElapsed(totalSeconds) {
    const seconds = Math.floor(totalSeconds);

    return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(twoDigits).join(":");
}

// Date -> "21:45"
function formatClock(date) {
    return twoDigits(date.getHours()) + ":" + twoDigits(date.getMinutes());
}


/* ---------- Highlighting and quoting ---------- */

// highlights come from findHighlights() in keywords.js.
function appendHighlightedText(parent, text, highlights, className) {
    let position = 0;

    for (const { start, end } of highlights) {
        parent.append(text.slice(position, start), createElement("mark", className, text.slice(start, end)));
        position = end;
    }

    parent.append(text.slice(position));
}

// The invisible isolation marks keep English text in place inside a Hebrew sentence.
function quoteIsolated(text) {
    return "\u2068" + text + "\u2069";
}

function quoteList(keywords) {
    return keywords.map(keyword => quoteIsolated("\"" + keyword + "\"")).join(", ");
}


/* ---------- Channel bar ---------- */

function renderChannels(channels, selectedId) {
    byId("channelList").replaceChildren(...channels.map(channel => createChannelCard(channel, channel.id === selectedId)));
    byId("channelEmpty").hidden = channels.length > 0;
    updateChannelScroll();
}

function createChannelCard(channel, isSelected) {
    const card = createElement("div", "channel");
    const label = createElement("label", "channel__label");
    const input = createElement("input", "visually-hidden");
    const face = createElement("span", "channel__face");
    const check = createElement("span", "channel__check");
    const actions = createElement("div", "channel__actions");
    const edit = createIconButton("channel__action", "edit", "עריכת הערוץ " + channel.name);
    const remove = createIconButton("channel__action channel__action--remove", "trash", "הסרת הערוץ " + channel.name);

    card.dataset.channel = channel.id;
    label.title = getChannelTitle(channel);

    input.type = "radio";
    input.name = "channel";
    input.value = channel.id;
    input.checked = isSelected;
    input.setAttribute("aria-label", getChannelTitle(channel));

    check.append(createIcon("check"));
    renderLogo(face, channel);
    face.append(check);
    label.append(input, face);

    // Outside the label, so clicking them never selects the channel.
    edit.dataset.editChannel = channel.id;
    remove.dataset.removeChannel = channel.id;
    actions.append(edit, remove);
    card.append(label, actions);

    return card;
}

// Shows the name, and replaces it with the logo only after the logo has loaded.
// This way a missing file never shows a broken image.
function renderLogo(container, channel) {
    const name = createChannelName(channel);
    container.replaceChildren(name);

    if (channel.logo === null) return;

    const logo = new Image();
    logo.className = "channel__logo";
    logo.classList.toggle("channel__logo--plate", channel.lightBackground);
    logo.alt = "";
    logo.addEventListener("load", () => name.replaceWith(logo));
    logo.src = channel.logo;
}

// Text used in place of a logo. The channel number gets the accent color.
function createChannelName(channel) {
    const title = getChannelTitle(channel);
    const number = String(channel.number);
    const element = createElement("span", "channel__name");

    element.dir = "auto";
    element.classList.toggle("channel__name--long", title.length > 10);

    if (title.endsWith(" " + number)) {
        element.append(title.slice(0, -number.length), createElement("span", "channel__number", number));
    } else {
        element.textContent = title;
    }

    return element;
}

// "BBC" with number 50 -> "BBC 50". Names that already include the number stay as they are.
function getChannelTitle(channel) {
    return channel.name.includes(channel.number) ? channel.name : channel.name + " " + channel.number;
}

// Only one channel can be transcribed. Until it stops, the selection is locked
// and that channel cannot be edited or removed. null unlocks everything.
function lockChannels(activeId) {
    for (const card of byId("channelList").children) {
        const isActive = card.dataset.channel === activeId;

        card.querySelector("input").disabled = activeId !== null;
        for (const button of card.querySelectorAll(".channel__action")) {
            button.disabled = isActive;
            button.title = isActive ? "יש לעצור את התמלול לפני עריכה או הסרה" : "";
        }
    }
}

function findChannelCard(id) {
    return [...byId("channelList").children].find(card => card.dataset.channel === id);
}

function scrollToChannel(id) {
    const card = findChannelCard(id);
    if (card) card.scrollIntoView({ block: "nearest", inline: "nearest" });
}

// Fades the edges that hide more channels.
function updateChannelScroll() {
    const list = byId("channelList");
    const hidden = list.scrollWidth - list.clientWidth;
    const scrolled = Math.abs(list.scrollLeft);     // Negative in RTL pages.

    list.classList.toggle("channels__list--more-before", hidden > 1 && scrolled > 1);
    list.classList.toggle("channels__list--more-after", hidden > 1 && scrolled < hidden - 1);
}

/* ---------- Channel form ---------- */

// channel is null when adding a new one.
function openChannelForm(channel) {
    const values = channel || { name: "", number: "", streamUrl: "" };

    byId("channelFormTitle").textContent = channel ? "עריכת ערוץ" : "הוספת ערוץ חדש";
    byId("channelFormSubmit").textContent = channel ? "שמור שינויים" : "הוסף ערוץ";
    byId("channelName").value = values.name;
    byId("channelNumber").value = values.number;
    byId("channelUrl").value = values.streamUrl;

    showChannelErrors({});
    byId("channelDialog").showModal();
    byId("channelName").focus();
}

function readChannelForm() {
    return {
        name: byId("channelName").value,
        number: byId("channelNumber").value,
        streamUrl: byId("channelUrl").value
    };
}

function renderLogoPreview(channel) {
    const hasLogo = channel.logo !== null;

    renderLogo(byId("logoPreview"), { ...channel, name: channel.name.trim() || "שם הערוץ" });
    byId("logoChoose").textContent = hasLogo ? "החלפת תמונה" : "בחירת תמונה";
    byId("logoRemove").hidden = !hasLogo;
}

// Also moves the focus to the first invalid field.
function showChannelErrors(errors) {
    showFieldError("channelName", errors.name);
    showFieldError("channelNumber", errors.number);
    showFieldError("channelUrl", errors.streamUrl);

    const firstInvalid = byId("channelForm").querySelector("[aria-invalid='true']");
    if (firstInvalid) firstInvalid.focus();
}

// Each field has an error element named after it, for example channelNameError.
function showFieldError(fieldId, message) {
    byId(fieldId + "Error").textContent = message || "";
    byId(fieldId).setAttribute("aria-invalid", String(Boolean(message)));
}

function openConfirmation(title, text, buttonLabel, onAccept) {
    byId("confirmTitle").textContent = title;
    byId("confirmText").textContent = text;
    byId("confirmAccept").textContent = buttonLabel;
    byId("confirmAccept").onclick = () => {
        byId("confirmDialog").close();
        onAccept();
    };
    byId("confirmDialog").showModal();
    byId("confirmCancel").focus();
}


/* ---------- Live video ---------- */

// channel is null when the list is empty.
function renderPlayerChannel(channel) {
    const logo = byId("playerLogo");

    byId("playerChannel").textContent = channel ? getChannelTitle(channel) : "לא נבחר ערוץ";

    logo.hidden = true;
    logo.onload = () => logo.hidden = false;     // A missing image is never shown.
    logo.classList.toggle("player__logo--plate", channel !== null && channel.lightBackground);
    logo.removeAttribute("src");
    if (channel && channel.logo) logo.src = channel.logo;
}

const PLAYER_MESSAGES = {
    EMPTY: "אין ערוץ להצגה",
    LOADING: "טוען שידור...",
    ERROR: "לא ניתן לנגן את השידור. אפשר לנסות שוב או לבחור ערוץ אחר."
};

// status is one of the values listed in player.js.
function renderPlayerStatus(status) {
    byId("playerOverlay").hidden = !(status in PLAYER_MESSAGES);
    byId("playerOverlay").dataset.status = status;
    byId("playerMessage").textContent = PLAYER_MESSAGES[status] || "";
    byId("retryButton").hidden = status !== "ERROR";
    byId("liveBadge").hidden = status !== "PLAYING";
}


/* ---------- Monitoring assistant ---------- */

// sender is "user" or "assistant".
function appendChatMessage(sender, message) {
    const list = byId("chatMessages");
    const row = createElement("li", "message message--" + sender);
    const text = createElement("p", "message__text", message);

    text.dir = "auto";      // Hebrew and English messages each follow their own direction.
    row.append(
        createElement("span", "visually-hidden", sender === "user" ? "אני:" : "עוזר הניטור:"),
        text,
        createLtrText("message__time", formatClock(new Date()))
    );

    list.append(row);
    list.scrollTop = list.scrollHeight;
}

// Grows the input with its content. The maximum height is set in CSS.
function fitChatInput() {
    const input = byId("chatInput");

    input.style.height = "auto";
    input.style.height = input.scrollHeight + 2 + "px";     // 2px for the borders.
}

function renderKeywords(keywords) {
    const chips = keywords.map(keyword => {
        const chip = createElement("li", "chip");
        const text = createElement("span", "chip__text", keyword);
        const remove = createIconButton("chip__remove", "close", "הסרת " + keyword);

        text.dir = "auto";
        text.title = keyword;
        remove.dataset.keyword = keyword;
        chip.append(text, remove);

        return chip;
    });

    byId("keywordCount").textContent = "(" + keywords.length + ")";
    byId("keywordList").replaceChildren(...chips);
    byId("keywordEmpty").hidden = keywords.length > 0;
}


/* ---------- Transcription toolbar ---------- */

// "tone" selects the color in CSS. "active" decides between the start and stop button.
const TRANSCRIPTION_VIEWS = {
    IDLE:         { label: "לא פעיל", tone: "idle",    active: false },
    STARTING:     { label: "מתחיל...", tone: "pending", active: true },
    TRANSCRIBING: { label: "מתמלל",   tone: "live",    active: true },
    STOPPING:     { label: "עוצר...", tone: "pending", active: true },
    ERROR:        { label: "שגיאה",   tone: "error",   active: false }
};

// channel is null when the list is empty.
function renderTranscription(transcription, channel) {
    const view = TRANSCRIPTION_VIEWS[transcription.status];
    const button = byId("transcriptionButton");

    byId("monitoring").dataset.tone = view.tone;
    byId("transcriptionLabel").textContent = view.label;
    byId("transcriptionError").textContent = transcription.error;
    byId("selectedChannel").textContent = channel ? getChannelTitle(channel) : "לא נבחר ערוץ";
    renderElapsedTime(transcription.elapsedSeconds);

    button.classList.toggle("monitor-button--stop", view.active);
    button.replaceChildren(
        createIcon(view.active ? "stop" : "play"),
        view.active ? "עצור תמלול" : "התחל לתמלל"
    );
    button.disabled = channel === null || ["STARTING", "STOPPING"].includes(transcription.status);

    lockChannels(view.active ? channel.id : null);
    byId("channelHint").hidden = !view.active;
}

function renderElapsedTime(elapsedSeconds) {
    byId("transcriptionTime").textContent = formatElapsed(elapsedSeconds);
}


/* ---------- Tabs ---------- */

function renderTabs(activeTab) {
    for (const tab of document.querySelectorAll(".tab")) {
        const isActive = tab.dataset.tab === activeTab;

        tab.setAttribute("aria-selected", String(isActive));
        tab.tabIndex = isActive ? 0 : -1;
        byId(tab.getAttribute("aria-controls")).hidden = !isActive;
    }
}


/* ---------- Transcript ---------- */

function renderTranscript(segments, keywords, channel, activeSegmentId) {
    const panel = byId("transcriptPanel");

    byId("segmentCount").textContent = segments.length;

    if (segments.length === 0) {
        panel.replaceChildren(createEmptyState("wave", "אין תמלול להצגה", "הטקסט הראשון יופיע כאן כ-20 שניות אחרי תחילת התמלול."));
        return;
    }

    const previousScroll = panel.scrollTop;
    const list = createElement("ol", "transcript");

    list.append(...segments.map((segment, index) =>
        createTranscriptRow(segments, index, keywords, channel, segment.id === activeSegmentId)));
    panel.replaceChildren(list);
    panel.scrollTop = previousScroll;
}

// Adds the last segment below the existing ones.
function appendTranscriptSegment(segments, keywords, channel) {
    const panel = byId("transcriptPanel");
    const list = panel.querySelector(".transcript");

    if (list === null) {
        renderTranscript(segments, keywords, channel, null);
        return;
    }

    // Follow new segments, unless the user scrolled up to read older ones.
    const shouldFollow = panel.scrollHeight - panel.scrollTop - panel.clientHeight < 60;

    // The previous row is drawn again, because an expression may continue from it to the new one.
    const previousRow = list.lastElementChild;
    const isActive = previousRow.classList.contains("transcript__row--active");

    previousRow.replaceWith(createTranscriptRow(segments, segments.length - 2, keywords, channel, isActive));
    list.append(createTranscriptRow(segments, segments.length - 1, keywords, channel, false));
    byId("segmentCount").textContent = list.children.length;
    if (shouldFollow) panel.scrollTop = panel.scrollHeight;
}

function createTranscriptRow(segments, index, keywords, channel, isActive) {
    const segment = segments[index];
    const row = createElement("li", "transcript__row");
    const details = createElement("div", "transcript__details");
    const text = createElement("p", "transcript__text");

    row.dataset.segment = segment.id;
    row.tabIndex = -1;      // Lets showTranscriptSegment() move the focus here.
    row.classList.toggle("transcript__row--active", isActive);

    details.append(
        createLtrText("transcript__time", formatElapsed(segment.startTimeMs / 1000)),
        createElement("span", "transcript__channel", getChannelTitle(channel))
    );

    text.dir = "auto";
    if (segment.text.trim() === "") {
        text.append(createElement("span", "transcript__silence", "(ללא דיבור)"));
    } else {
        const highlights = findHighlights(segment.text, keywords,
            getAdjacentText(segment, segments[index - 1]), getAdjacentText(segment, segments[index + 1]));
        appendHighlightedText(text, segment.text, highlights, "match");
    }

    row.append(details, text, createPlayButton(segment));
    return row;
}

// Segments that were not transcribed leave a gap, and the text around it is not continuous.
function getAdjacentText(segment, other) {
    return other && Math.abs(other.segmentIndex - segment.segmentIndex) === 1 ? other.text : "";
}

function showTranscriptSegment(segmentId) {
    const rows = [...byId("transcriptPanel").querySelectorAll(".transcript__row")];
    const row = rows.find(item => item.dataset.segment === segmentId);

    if (row) {
        row.scrollIntoView({ block: "center" });
        row.focus({ preventScroll: true });
    }
}


/* ---------- Audio segments ---------- */

function renderSegments(segments) {
    const panel = byId("segmentsPanel");

    if (segments.length === 0) {
        panel.replaceChildren(createEmptyState("wave", "אין מקטעי שמע", "מקטעים שיתומללו מהשידור יופיעו כאן."));
        return;
    }

    const list = createElement("ul", "segments");

    // Newest first.
    for (const segment of [...segments].reverse()) {
        const row = createElement("li", "segment");
        const details = createElement("div", "segment__details");
        const range = formatElapsed(segment.startTimeMs / 1000) + " – " + formatElapsed(segment.endTimeMs / 1000);

        details.append(
            createElement("span", "segment__title", "מקטע " + segment.segmentIndex),
            createElement("span", "segment__processing", "זמן עיבוד: " + (segment.processingTimeMs / 1000).toFixed(1) + " שניות")
        );
        row.append(details, createLtrText("segment__range", range),
            createPlayButton(segment), createDownloadButton(segment), createTranscriptLink(segment.id));
        list.append(row);
    }

    panel.replaceChildren(list);
}

function createTranscriptLink(segmentId) {
    const link = createElement("button", "text-button transcript-link", "הצג בתמלול");

    link.type = "button";
    link.dataset.showSegment = segmentId;
    link.append(createIcon("arrow"));

    return link;
}


/* ---------- Recordings ---------- */

function createPlayButton(segment) {
    const button = createIconButton("icon-button play-button", "play", "ניגון הקלטה של מקטע " + segment.segmentIndex);

    button.title = "ניגון ההקלטה";
    button.dataset.playSegment = segment.id;
    return button;
}

function createDownloadButton(segment) {
    const button = createIconButton("icon-button", "download", "הורדת הקלטה של מקטע " + segment.segmentIndex);

    button.title = "הורדת WAV";
    button.dataset.downloadSegment = segment.id;
    return button;
}

function getSegmentTitle(segment, channel) {
    return getChannelTitle(channel) + " • מקטע " + segment.segmentIndex;
}

// segment is null when no recording is open.
function renderRecording(segment, channel) {
    byId("recordingBar").hidden = segment === null;
    if (segment === null) return;

    byId("recordingTitle").textContent = getSegmentTitle(segment, channel);
    byId("recordingTime").textContent = formatElapsed(segment.startTimeMs / 1000);
    byId("recordingDownload").dataset.downloadSegment = segment.id;
}

function renderRecordingMessage(message, isError = false) {
    byId("recordingMessage").textContent = message;
    byId("recordingMessage").classList.toggle("recording__message--error", isError);
}


/* ---------- Detections ---------- */

// "detections" are the ones to show, "totalCount" includes those hidden by the filter.
function renderDetections(detections, totalCount, channel, activeId) {
    const list = byId("detectionList");
    const isFiltered = detections.length !== totalCount;

    byId("detectionCount").textContent = isFiltered ? detections.length + " / " + totalCount : totalCount;

    if (totalCount === 0) {
        list.replaceChildren(createEmptyState("bell", "אין זיהויים", "כאשר ביטוי מהרשימה יוזכר בשידור, הוא יופיע כאן."));
        return;
    }

    if (detections.length === 0) {
        list.replaceChildren(createEmptyState("filter", "אין תוצאות", "אף זיהוי אינו מתאים לסינון שנבחר."));
        return;
    }

    list.replaceChildren(...detections.map(detection =>
        createDetectionCard(detection, channel, detection.id === activeId)));
}

function createDetectionCard(detection, channel, isExpanded) {
    const segment = detection.segment;
    const card = createElement("article", "detection");
    const header = createElement("div", "detection__header");
    const bell = createElement("span", "detection__bell");
    const heading = createElement("h3", "detection__heading");
    const toggle = createElement("button", "detection__toggle");

    card.classList.toggle("detection--expanded", isExpanded);

    toggle.type = "button";
    toggle.dataset.toggleDetection = detection.id;
    toggle.setAttribute("aria-expanded", String(isExpanded));
    toggle.append(
        createElement("span", "detection__term", detection.term),
        createLtrText("detection__time", formatElapsed(segment.startTimeMs / 1000)),
        createIcon("chevron")
    );

    bell.append(createIcon("bell"));
    heading.append(toggle);
    header.append(bell, heading);
    card.append(header, createElement("p", "detection__meta", getSegmentTitle(segment, channel)));

    // An expression that was cut between two segments can be heard in both recordings.
    const recordings = createElement("div", "detection__recordings");
    for (const recorded of detection.previous ? [detection.previous, segment] : [segment]) {
        recordings.append(createPlayButton(recorded), createElement("span", "", "מקטע " + recorded.segmentIndex),
            createDownloadButton(recorded));
    }
    card.append(recordings);

    if (isExpanded) {
        const excerpt = createElement("blockquote", "detection__excerpt");

        excerpt.append("״");
        appendHighlightedText(excerpt, detection.text, findHighlights(detection.text, [detection.term]), "excerpt-match");
        excerpt.append("״");
        card.append(excerpt, createTranscriptLink(segment.id));
    }

    return card;
}

// The cards are redrawn after a click, so the keyboard focus must be returned.
function focusDetection(id) {
    const toggles = [...byId("detectionList").querySelectorAll("[data-toggle-detection]")];
    const toggle = toggles.find(item => item.dataset.toggleDetection === id);

    if (toggle) toggle.focus();
}


/* ---------- Detection filter ---------- */

function renderFilterTerms(terms, selectedTerm) {
    const options = [new Option("כל הביטויים", "")];

    for (const term of terms) {
        options.push(new Option(term, term));
    }

    byId("filterTerm").replaceChildren(...options);
    byId("filterTerm").value = selectedTerm;
}

function showFilterBar(visible) {
    byId("filterBar").hidden = !visible;
    byId("filterButton").setAttribute("aria-expanded", String(visible));
}

function markFilterActive(isActive) {
    byId("filterButton").classList.toggle("icon-button--active", isActive);
}


/* ---------- History ---------- */

function renderHistory(sessions) {
    const container = byId("historyContent");

    if (sessions.length === 0) {
        container.replaceChildren(createEmptyState("wave", "אין היסטוריה", "תמלולים שהסתיימו יופיעו כאן."));
        return;
    }

    const table = createElement("table", "history");
    const head = createElement("tr");

    for (const title of ["ערוץ", "תאריך", "שעה", "משך", "זיהויים"]) {
        const cell = createElement("th", "", title);
        cell.scope = "col";
        head.append(cell);
    }
    table.append(head);

    for (const session of sessions) {
        const row = createElement("tr");
        const values = [
            session.startedAt.toLocaleDateString("he-IL"),
            formatClock(session.startedAt),
            formatElapsed(session.durationSeconds),
            session.detectionCount
        ];

        row.append(createElement("td", "history__channel", session.channelName));
        for (const value of values) {
            const cell = createElement("td");
            cell.append(createLtrText("history__value", value));
            row.append(cell);
        }
        table.append(row);
    }

    container.replaceChildren(table);
}
