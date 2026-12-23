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
    const hours = Math.floor(totalSeconds / 3600);
    return twoDigits(hours) + ":" + formatDuration(totalSeconds % 3600);
}

// 10 -> "00:10"
function formatDuration(totalSeconds) {
    return twoDigits(Math.floor(totalSeconds / 60)) + ":" + twoDigits(Math.floor(totalSeconds % 60));
}

// Date -> "21:45"
function formatClock(date) {
    return twoDigits(date.getHours()) + ":" + twoDigits(date.getMinutes());
}


/* ---------- Term highlighting ---------- */

// Builds one pattern that finds any of the terms as whole words.
// Hebrew attaches short words to the next one, so "לבנק ישראל" also matches "בנק ישראל".
function createTermPattern(terms) {
    const alternatives = [...terms]
        .sort((a, b) => b.length - a.length)    // Prefer the longest matching phrase.
        .map(term => term
            .replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")
            .replace(/\s+/g, "\\s+"))
        .join("|");

    return new RegExp("(?<![\\p{L}\\p{N}])([ובלהמשכ]{0,3})(" + alternatives + ")(?![\\p{L}\\p{N}])", "giu");
}

function appendHighlightedText(parent, text, terms, className) {
    let position = 0;

    if (terms.length > 0) {
        for (const match of text.matchAll(createTermPattern(terms))) {
            const termStart = match.index + match[1].length;

            parent.append(text.slice(position, termStart), createElement("mark", className, match[2]));
            position = termStart + match[2].length;
        }
    }

    parent.append(text.slice(position));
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
    label.title = channel.name;

    input.type = "radio";
    input.name = "channel";
    input.value = channel.id;
    input.checked = isSelected;
    input.setAttribute("aria-label", channel.name + (channel.isUrlMissing ? ", חסרה כתובת שידור" : ""));

    check.append(createIcon("check"));
    renderLogo(face, channel);
    face.append(check);
    if (channel.isUrlMissing) face.append(createElement("span", "channel__missing", "חסרה כתובת"));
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
    const name = createChannelName(channel.name);
    container.replaceChildren(name);

    if (channel.logo === null) return;

    const logo = new Image();
    logo.className = "channel__logo";
    logo.classList.toggle("channel__logo--plate", channel.lightBackground);
    logo.alt = "";
    logo.addEventListener("load", () => name.replaceWith(logo));
    logo.src = channel.logo;
}

// Text used in place of a logo. A trailing number gets the accent color.
function createChannelName(name) {
    const element = createElement("span", "channel__name");
    const parts = name.match(/^(.*\S)\s+(\d+)$/);

    element.dir = "auto";
    element.classList.toggle("channel__name--long", name.length > 10);

    if (parts) {
        element.append(parts[1] + " ", createElement("span", "channel__number", parts[2]));
    } else {
        element.textContent = name;
    }

    return element;
}

// Only one channel can be monitored. Until it stops, the selection is locked
// and the monitored channel cannot be edited or removed. null unlocks everything.
function lockChannels(monitoredId) {
    for (const card of byId("channelList").children) {
        const isMonitored = card.dataset.channel === monitoredId;

        card.querySelector("input").disabled = monitoredId !== null;
        for (const button of card.querySelectorAll(".channel__action")) {
            button.disabled = isMonitored;
            button.title = isMonitored ? "יש לעצור את הניטור לפני עריכה או הסרה" : "";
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

function renderChannelNotices(removedDefaultCount, hasUnsavedChanges) {
    for (const button of document.querySelectorAll("[data-restore-defaults]")) {
        button.hidden = removedDefaultCount === 0;
        button.textContent = "שחזור ערוצי ברירת המחדל (" + removedDefaultCount + ")";
    }
    byId("unsavedNotice").hidden = !hasUnsavedChanges;
}


/* ---------- Channel form ---------- */

// channel is null when adding a new one.
function openChannelForm(channel) {
    const isEditing = channel !== null;

    byId("channelFormTitle").textContent = isEditing ? "עריכת ערוץ" : "הוספת ערוץ חדש";
    byId("channelFormSubmit").textContent = isEditing ? "שמור שינויים" : "הוסף ערוץ";
    byId("channelName").value = isEditing ? channel.name : "";
    byId("channelUrl").value = isEditing && channel.streamUrl ? channel.streamUrl : "";
    byId("channelSaveUrl").checked = isEditing && channel.isUrlSaved;
    byId("channelLogoFile").value = "";
    byId("restoreDefaultsRow").hidden = isEditing;
    byId("restoreOriginalButton").hidden = !isEditing || !channel.isModified;

    renderChannelErrors({});
    byId("channelDialog").showModal();
    byId("channelName").focus();
}

function renderChannelErrors(errors) {
    showFieldError("channelName", errors.name);
    showFieldError("channelUrl", errors.streamUrl);
    showFieldError("channelLogoFile", errors.logo);
}

// Each field has an error element named after it, for example channelNameError.
function showFieldError(fieldId, message) {
    byId(fieldId + "Error").textContent = message || "";
    byId(fieldId).setAttribute("aria-invalid", String(Boolean(message)));
}

function renderLogoPreview(channel) {
    const hasLogo = channel.logo !== null;

    renderLogo(byId("logoPreview"), { ...channel, name: channel.name.trim() || "שם הערוץ" });
    byId("logoChoose").textContent = hasLogo ? "החלפת תמונה" : "בחירת תמונה";
    byId("logoRemove").hidden = !hasLogo;
}

function renderUrlSaving(isSensitive) {
    const checkbox = byId("channelSaveUrl");

    checkbox.disabled = isSensitive;
    if (isSensitive) checkbox.checked = false;
    byId("sensitiveUrlNote").hidden = !isSensitive;
}

function openConfirmation(title, text, buttonLabel) {
    byId("confirmTitle").textContent = title;
    byId("confirmText").textContent = text;
    byId("confirmAccept").textContent = buttonLabel;
    byId("confirmDialog").showModal();
    byId("confirmCancel").focus();
}


/* ---------- Stream URL help ---------- */

function isUrlHelpOpen() {
    return byId("urlHelp").matches(":popover-open");
}

function showUrlHelp() {
    const MARGIN = 8;
    const help = byId("urlHelp");
    const button = byId("urlHelpButton");

    help.style.maxHeight = "";
    if (!isUrlHelpOpen()) help.showPopover();
    button.setAttribute("aria-expanded", "true");

    const anchor = button.getBoundingClientRect();
    const box = help.getBoundingClientRect();
    const spaceBelow = innerHeight - anchor.bottom - 2 * MARGIN;
    const spaceAbove = anchor.top - 2 * MARGIN;
    const spaceLeft = anchor.left - 2 * MARGIN;

    // Below the icon, or to its left when the screen is too short. If neither has
    // room, the larger side is used and the content scrolls. The icon is never covered.
    let top = anchor.bottom + MARGIN;
    let left = anchor.left + anchor.width / 2 - box.width / 2;

    if (box.height > spaceBelow) {
        if (box.width <= spaceLeft && box.height <= innerHeight - 2 * MARGIN) {
            top = anchor.top;
            left = anchor.left - MARGIN - box.width;
        } else {
            const height = Math.min(box.height, Math.max(spaceBelow, spaceAbove));

            help.style.maxHeight = height + "px";
            if (spaceAbove > spaceBelow) top = anchor.top - MARGIN - height;
        }
    }

    const height = help.getBoundingClientRect().height;
    help.style.top = clamp(top, MARGIN, innerHeight - height - MARGIN) + "px";
    help.style.left = clamp(left, MARGIN, innerWidth - box.width - MARGIN) + "px";
}

function hideUrlHelp() {
    if (isUrlHelpOpen()) byId("urlHelp").hidePopover();
    byId("urlHelpButton").setAttribute("aria-expanded", "false");
}

function clamp(value, min, max) {
    return Math.max(min, Math.min(value, max));
}


/* ---------- Monitoring assistant ---------- */

function appendChatMessage(message) {
    const list = byId("chatMessages");
    const row = createElement("li", "message message--" + message.sender);
    const text = createElement("p", "message__text", message.text);

    text.dir = "auto";      // Hebrew and English messages each follow their own direction.
    row.append(
        createElement("span", "visually-hidden", message.sender === "user" ? "אני:" : "עוזר הניטור:"),
        text,
        createLtrText("message__time", formatClock(message.time))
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


/* ---------- Monitoring toolbar ---------- */

// "tone" selects the color in CSS. "active" decides between the start and stop button.
const MONITORING_VIEWS = {
    IDLE:       { label: "לא פעיל",  tone: "idle",    active: false },
    CONNECTING: { label: "מתחבר...", tone: "pending", active: true },
    MONITORING: { label: "מנטר",     tone: "live",    active: true },
    STOPPING:   { label: "עוצר...",  tone: "pending", active: true },
    ERROR:      { label: "שגיאה",    tone: "error",   active: false }
};

// channel is null when the list is empty.
function renderMonitoring(monitoring, channel, isSampleData) {
    const view = MONITORING_VIEWS[monitoring.status];
    const button = byId("monitorButton");
    const badge = byId("feedBadge");
    const isLive = monitoring.status === "MONITORING" && !isSampleData;

    byId("monitoring").dataset.tone = view.tone;
    byId("monitoringLabel").textContent = view.label;
    byId("selectedChannel").textContent = channel ? channel.name : "לא נבחר ערוץ";
    byId("demoLabel").hidden = !isSampleData;
    updateMonitoringTime(monitoring.elapsedSeconds);

    button.classList.toggle("monitor-button--stop", view.active);
    button.replaceChildren(
        createIcon(view.active ? "stop" : "play"),
        view.active ? "עצור ניטור" : "התחל ניטור"
    );
    button.disabled = !monitoring.available || channel === null || monitoring.status === "STOPPING";
    button.title = "";
    if (!monitoring.available) button.title = "הניטור יופעל לאחר החיבור לשרת";
    if (channel === null) button.title = "יש להוסיף ערוץ כדי להתחיל בניטור";

    lockChannels(view.active ? channel.id : null);
    byId("channelHint").hidden = !view.active;
    byId("missingUrlButton").hidden = view.active || channel === null || !channel.isUrlMissing;

    // The red LIVE badge is reserved for a real broadcast.
    badge.hidden = !isLive && !isSampleData;
    badge.textContent = isLive ? "LIVE" : "נתוני דוגמה";
    badge.classList.toggle("badge--live", isLive);
}

function updateMonitoringTime(elapsedSeconds) {
    byId("monitoringTime").textContent = formatElapsed(elapsedSeconds);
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

function renderTranscript(entries, keywords, activeDetection) {
    const panel = byId("transcriptPanel");

    if (entries.length === 0) {
        panel.replaceChildren(createEmptyState("wave", "אין תמלול להצגה", "התמלול יופיע כאן כאשר יתקבלו נתונים מהערוץ שנבחר."));
        return;
    }

    // Follow new entries, unless the user scrolled up to read older ones.
    const distanceFromEnd = panel.scrollHeight - panel.scrollTop - panel.clientHeight;
    const shouldFollow = distanceFromEnd < 60;
    const previousScroll = panel.scrollTop;
    const list = createElement("ol", "transcript");

    for (const entry of entries) {
        const isActive = activeDetection !== null && activeDetection.transcriptId === entry.id;
        const row = createElement("li", "transcript__row");
        const text = createElement("p", "transcript__text");

        row.dataset.entryId = entry.id;
        row.tabIndex = -1;      // Lets showTranscriptEntry() move the focus here.
        row.classList.toggle("transcript__row--active", isActive);

        appendHighlightedText(text, entry.text, keywords, "match");
        row.append(createLtrText("transcript__time", entry.time), text);
        list.append(row);
    }

    panel.replaceChildren(list);
    panel.scrollTop = shouldFollow ? panel.scrollHeight : previousScroll;
}

function showTranscriptEntry(entryId) {
    const rows = [...byId("transcriptPanel").querySelectorAll(".transcript__row")];
    const row = rows.find(item => item.dataset.entryId === entryId);

    if (row) {
        row.scrollIntoView({ block: "center" });
        row.focus({ preventScroll: true });
    }
}


/* ---------- Audio segments ---------- */

function renderSegments(segments) {
    const panel = byId("segmentsPanel");

    if (segments.length === 0) {
        panel.replaceChildren(createEmptyState("wave", "אין מקטעי שמע", "מקטעים שיופקו מהשידור יופיעו כאן."));
        return;
    }

    const list = createElement("ul", "segments");

    // Newest first.
    for (const segment of [...segments].reverse()) {
        const row = createElement("li", "segment");
        const header = createElement("div", "segment__header");
        const select = createElement("button", "segment__select");
        const details = createElement("span", "segment__details");
        const body = createElement("div", "segment__body");

        row.dataset.segment = segment.index;
        body.hidden = true;

        select.type = "button";
        select.dataset.selectSegment = segment.index;
        details.append(
            createElement("span", "segment__title", "מקטע " + segment.index),
            createLtrText("segment__file", segment.fileName)
        );
        select.append(
            details,
            createLtrText("segment__range", segment.startTime + " – " + segment.endTime),
            createLtrText("segment__duration", formatDuration(segment.durationSeconds)),
            createIcon("chevron")
        );

        header.append(createPlayButton(segment, "play-button"), select);
        row.append(header, body);
        list.append(row);
    }

    panel.replaceChildren(list);
}

// Opens the player inside the row of the selected segment and closes the others.
function renderSelectedSegment(segment) {
    for (const row of document.querySelectorAll(".segment")) {
        const isSelected = segment !== null && Number(row.dataset.segment) === segment.index;
        const body = row.querySelector(".segment__body");

        row.classList.toggle("segment--selected", isSelected);
        row.querySelector(".segment__select").setAttribute("aria-expanded", String(isSelected));
        body.hidden = !isSelected;

        if (isSelected) {
            const link = createTranscriptLink();
            link.dataset.showSegment = segment.index;
            body.replaceChildren(createPlayer(segment), link);
        } else {
            body.replaceChildren();
        }
    }
}

function createTranscriptLink() {
    const link = createElement("button", "text-button transcript-link", "הצג בתמלול");

    link.type = "button";
    link.append(createIcon("arrow"));

    return link;
}


/* ---------- Audio player ---------- */

const NO_AUDIO_MESSAGE = "האודיו אינו זמין עוד";
const WAVE_BARS = 48;

function createPlayButton(segment, className) {
    const button = createIconButton(className, "play", "ניגון מקטע " + segment.index);

    button.dataset.playSegment = segment.index;
    disableWithoutAudio(button, segment);

    return button;
}

function createSkipButton(segment, direction) {
    const isForward = direction > 0;
    const button = createIconButton("icon-button player__skip", isForward ? "forward" : "backward",
        isForward ? "דילוג קדימה" : "דילוג אחורה");

    button.dataset.skipSegment = segment.index;
    button.dataset.direction = direction;
    disableWithoutAudio(button, segment);

    return button;
}

function disableWithoutAudio(control, segment) {
    if (!segment.audioAvailable) {
        control.disabled = true;
        control.title = NO_AUDIO_MESSAGE;
    }
}

// The bars are a neutral placeholder, not a waveform of real audio.
function createWave() {
    const wave = createElement("div", "player__wave");
    wave.setAttribute("aria-hidden", "true");

    for (let i = 0; i < WAVE_BARS; i++) {
        const bar = createElement("span");
        bar.style.height = 25 + Math.round(55 * Math.abs(Math.sin(i * 0.9) * Math.cos(i * 0.23))) + "%";
        wave.append(bar);
    }

    return wave;
}

function createPlayer(segment) {
    const player = createElement("div", "player");
    const track = createElement("div", "player__track");
    const seek = createElement("input", "player__seek");
    const controls = createElement("div", "player__controls");
    const note = createElement("span", "player__note", segment.audioAvailable ? "הדגמה ללא צליל" : NO_AUDIO_MESSAGE);
    const download = createIconButton("icon-button", "download", "הורדת מקטע " + segment.index);

    player.dir = "ltr";
    player.dataset.playerSegment = segment.index;
    player.classList.toggle("player--unavailable", !segment.audioAvailable);
    note.dir = "rtl";

    // An invisible slider covers the wave, so seeking works with mouse, touch and keyboard.
    seek.type = "range";
    seek.min = 0;
    seek.max = segment.durationSeconds;
    seek.step = 0.1;
    seek.value = 0;
    seek.dataset.seekSegment = segment.index;
    seek.setAttribute("aria-label", "מיקום בניגון");
    disableWithoutAudio(seek, segment);
    track.append(seek, createWave());

    // There is no file to download yet, whether or not the audio can be played.
    download.disabled = true;
    download.title = segment.audioAvailable ? "ההורדה תהיה זמינה לאחר החיבור לשרת" : NO_AUDIO_MESSAGE;

    controls.append(
        createSkipButton(segment, -1),
        createElement("span", "player__time"),
        createSkipButton(segment, 1),
        note
    );
    player.append(createPlayButton(segment, "play-button play-button--large"), track, download, controls);

    return player;
}

// Shows the player state on every play button and player currently on the page.
function updatePlayback(player) {
    for (const button of document.querySelectorAll("[data-play-segment]")) {
        const index = Number(button.dataset.playSegment);
        const isPlaying = player.isPlaying && player.segmentIndex === index;

        button.querySelector("use").setAttribute("href", isPlaying ? "#icon-pause" : "#icon-play");
        button.setAttribute("aria-label", (isPlaying ? "השהיית מקטע " : "ניגון מקטע ") + index);
    }

    for (const element of document.querySelectorAll("[data-player-segment]")) {
        const isSelected = Number(element.dataset.playerSegment) === player.segmentIndex;
        const position = isSelected ? player.position : 0;
        const seek = element.querySelector(".player__seek");
        const duration = Number(seek.max);
        const timeText = formatDuration(position) + " / " + formatDuration(duration);

        seek.value = position;
        seek.setAttribute("aria-valuetext", timeText);
        element.querySelector(".player__time").textContent = timeText;
        element.querySelectorAll(".player__wave span").forEach((bar, i) => {
            bar.classList.toggle("is-played", i < position / duration * WAVE_BARS);
        });
    }
}


/* ---------- Detections ---------- */

// "detections" are the ones to show, "totalCount" includes those hidden by the filter.
function renderDetections(detections, totalCount, segments, channels, activeDetection) {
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

    list.replaceChildren(...detections.map(detection => {
        const segment = segments.find(item => item.index === detection.segmentIndex);
        const channel = channels.find(item => item.id === detection.channelId);

        return createDetectionCard(detection, segment, channel, detection === activeDetection);
    }));
}

function createDetectionCard(detection, segment, channel, isExpanded) {
    const card = createElement("article", "detection");
    const header = createElement("div", "detection__header");
    const heading = createElement("h3", "detection__heading");
    const toggle = createElement("button", "detection__toggle");
    const segmentLabel = "מקטע " + detection.segmentIndex;

    card.classList.toggle("detection--expanded", isExpanded);

    toggle.type = "button";
    toggle.dataset.toggleDetection = detection.id;
    toggle.setAttribute("aria-expanded", String(isExpanded));
    toggle.append(
        createElement("span", "detection__term", detection.term),
        createLtrText("detection__time", detection.time),
        createIcon("chevron")
    );
    heading.append(toggle);

    // An expanded card has a full player below, so its header shows a bell instead.
    if (isExpanded || !segment) {
        const bell = createElement("span", "detection__bell");
        bell.append(createIcon("bell"));
        header.append(bell, heading);
    } else {
        header.append(createPlayButton(segment, "play-button play-button--outline"), heading);
    }

    card.append(header);

    if (!isExpanded) {
        card.append(createElement("p", "detection__meta", segmentLabel));
        return card;
    }

    const excerpt = createElement("blockquote", "detection__excerpt");
    const link = createTranscriptLink();

    excerpt.append("״");
    appendHighlightedText(excerpt, detection.excerpt, [detection.term], "excerpt-match");
    excerpt.append("״");

    link.dataset.showEntry = detection.transcriptId;

    card.append(
        createElement("p", "detection__meta", [channel.name, segmentLabel, detection.matchType].join(" • ")),
        excerpt
    );
    if (segment) card.append(createPlayer(segment));
    card.append(link);

    return card;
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

function renderHistory(sessions, isSampleData) {
    const container = byId("historyContent");

    byId("historyBadge").hidden = !isSampleData;

    if (sessions.length === 0) {
        container.replaceChildren(createEmptyState("wave", "אין היסטוריה", "ניטורים שהסתיימו יופיעו כאן."));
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
        const values = [session.date, session.startTime, formatElapsed(session.durationSeconds), session.detectionCount];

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
