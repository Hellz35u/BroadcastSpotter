"use strict";

// The channel list: validation, changes and local storage. This file never touches the page.
//
// The original channels stay in config.js and are never modified. Only the differences
// from them are saved, so later updates to config.js still reach existing users:
//
//   customChannels     channels added by the user
//   removedDefaultIds  original channels the user removed
//   changedDefaults    { channelId: only the fields the user changed }
//
// A channel offered to the rest of the application looks like this:
//
//   id, name, streamUrl (or null), logo (or null), isDefault, lightBackground,
//   isModified    an original channel that differs from config.js
//   isUrlSaved    the stream URL is kept in localStorage
//   isUrlMissing  a URL was entered but not saved, and the page was refreshed since
const Channels = (() => {
    const CHANNELS_STORAGE_KEY = "broadcastspotter.channels";
    const SELECTED_STORAGE_KEY = "broadcastspotter.selectedChannel";

    const MAX_NAME_LENGTH = 40;
    const MAX_URL_LENGTH = 2000;
    const MAX_LOGO_FILE_BYTES = 5 * 1024 * 1024;
    const MAX_SAVED_LOGO_LENGTH = 140000;       // About 100KB of image data.
    const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"];

    // Matches parameter names such as "token", "api_key", "passphrase" or "Signature".
    const SECRET_PARAMETER = /token|key|auth|sig|pass|pwd|secret|credential|session|policy|jwt|hdn|streamid/i;
    const JSON_WEB_TOKEN = /eyJ[\w-]+\.[\w-]+/;

    // URLs the user did not ask to save, or that contain secrets. They live only in memory.
    const sessionUrls = new Map();

    let saveFailed = false;
    let saved = load();


    /* ---------- Reading the list ---------- */

    function getAll() {
        const defaults = DEFAULT_CHANNELS
            .filter(channel => !saved.removedDefaultIds.includes(channel.id))
            .map(channel => createChannel(channel, saved.changedDefaults[channel.id] || {}));
        const custom = saved.customChannels.map(record => createChannel({ id: record.id, isDefault: false }, record));

        return [...defaults, ...custom];
    }

    // Combines the original values with the ones the user changed.
    function createChannel(original, record) {
        const values = { name: "", streamUrl: null, logo: null, lightBackground: false, ...original, ...record };
        const streamUrl = sessionUrls.get(original.id) || values.streamUrl;

        return {
            id: original.id,
            name: values.name,
            streamUrl,
            logo: values.logo,
            isDefault: original.isDefault,
            lightBackground: values.lightBackground,
            isModified: original.isDefault && Object.keys(record).length > 0,
            isUrlSaved: Boolean(record.streamUrl),
            isUrlMissing: Boolean(record.urlOmitted) && !streamUrl
        };
    }

    function find(id) {
        return getAll().find(channel => channel.id === id) || null;
    }

    function getRemovedDefaultCount() {
        return saved.removedDefaultIds.length;
    }


    /* ---------- Changing the list ---------- */

    // "fields" is { name, streamUrl, saveUrl, logo, lightBackground }, already validated.
    function add(fields) {
        const id = createId();

        saved.customChannels.push({ id, ...createRecord(id, fields) });
        save();

        return id;
    }

    // The id never changes, so transcripts, detections and history stay connected.
    function update(id, fields) {
        const index = saved.customChannels.findIndex(record => record.id === id);

        if (index >= 0) {
            const wasOmitted = saved.customChannels[index].urlOmitted;
            saved.customChannels[index] = { id, ...createRecord(id, fields, wasOmitted) };
        } else {
            const original = DEFAULT_CHANNELS.find(channel => channel.id === id);
            const wasOmitted = (saved.changedDefaults[id] || {}).urlOmitted;
            const changes = keepDifferences(createRecord(id, fields, wasOmitted), original);

            if (Object.keys(changes).length > 0) {
                saved.changedDefaults[id] = changes;
            } else {
                delete saved.changedDefaults[id];
            }
        }

        save();
    }

    function remove(id) {
        if (DEFAULT_CHANNELS.some(channel => channel.id === id)) {
            saved.removedDefaultIds.push(id);
            delete saved.changedDefaults[id];
        } else {
            saved.customChannels = saved.customChannels.filter(record => record.id !== id);
        }

        sessionUrls.delete(id);
        save();
    }

    function restoreRemovedDefaults() {
        saved.removedDefaultIds = [];
        save();
    }

    // Drops every change the user made to an original channel.
    function restoreOriginal(id) {
        delete saved.changedDefaults[id];
        sessionUrls.delete(id);
        save();
    }

    // Builds what will be written to localStorage. A URL that must not be saved
    // goes to sessionUrls, and the record only notes that it was left out.
    function createRecord(id, fields, wasUrlOmitted) {
        const record = {
            name: normalizeName(fields.name),
            logo: fields.logo,
            lightBackground: fields.lightBackground
        };
        const streamUrl = fields.streamUrl.trim();

        sessionUrls.delete(id);

        if (streamUrl === "") {
            if (wasUrlOmitted) record.urlOmitted = true;    // Still missing.
        } else if (fields.saveUrl && !isSensitiveUrl(streamUrl)) {
            record.streamUrl = streamUrl;
        } else {
            record.urlOmitted = true;
            sessionUrls.set(id, streamUrl);
        }

        return record;
    }

    function keepDifferences(record, original) {
        const changes = {};

        if (record.name !== original.name) changes.name = record.name;
        if (record.logo !== original.logo) {
            changes.logo = record.logo;
            changes.lightBackground = record.lightBackground;
        }

        // Nothing to keep when the user left the original URL as it was.
        const enteredUrl = record.streamUrl || sessionUrls.get(original.id);
        if (enteredUrl && enteredUrl === original.streamUrl) {
            sessionUrls.delete(original.id);
        } else {
            if (record.streamUrl) changes.streamUrl = record.streamUrl;
            if (record.urlOmitted) changes.urlOmitted = true;
        }

        return changes;
    }

    function createId() {
        return "custom-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
    }


    /* ---------- Validation ---------- */

    // Returns { name, streamUrl } with an error message for each invalid field.
    // editedId is the channel being edited, or null for a new one.
    function validate(fields, editedId) {
        const errors = {};
        const nameError = validateName(normalizeName(fields.name), editedId);
        const urlError = validateUrl(fields.streamUrl.trim(), editedId);

        if (nameError) errors.name = nameError;
        if (urlError) errors.streamUrl = urlError;

        return errors;
    }

    function validateName(name, editedId) {
        const isSame = channel => channel.id !== editedId && channel.name.toLowerCase() === name.toLowerCase();

        if (name === "") return "יש להזין שם ערוץ.";
        if (name.length > MAX_NAME_LENGTH) return "שם הערוץ יכול להכיל עד " + MAX_NAME_LENGTH + " תווים.";
        if (getAll().some(isSame)) return "כבר קיים ערוץ בשם הזה.";

        // Original names stay reserved, so restoring a channel never creates a duplicate.
        const original = DEFAULT_CHANNELS.find(isSame);
        if (original) {
            return saved.removedDefaultIds.includes(original.id)
                ? "זה שם של ערוץ ברירת מחדל שהוסר. אפשר לשחזר אותו במקום להוסיף ערוץ חדש."
                : "השם הזה שמור לערוץ ברירת מחדל.";
        }

        return "";
    }

    // Checks the syntax only. A valid URL is not necessarily a working stream.
    function validateUrl(text, editedId) {
        if (text === "") {
            // A channel that has no URL right now can still have its name or logo edited.
            const edited = find(editedId);
            return edited && !edited.streamUrl ? "" : "יש להזין כתובת שידור.";
        }

        if (text.length > MAX_URL_LENGTH) return "הכתובת ארוכה מדי.";
        if (parseStreamUrl(text) === null) {
            return "הכתובת אינה תקינה. יש להזין כתובת מלאה, כולל פרוטוקול ושם שרת.";
        }

        const key = createUrlKey(text);
        const isSame = channel => channel.id !== editedId && channel.streamUrl && createUrlKey(channel.streamUrl) === key;
        if (getAll().some(isSame) || DEFAULT_CHANNELS.some(isSame)) return "כתובת השידור כבר משויכת לערוץ אחר.";

        return "";
    }

    // Accepts any protocol, port, parameters and file extension: protocol://server...
    function parseStreamUrl(text) {
        if (!/^[a-z][a-z0-9+.-]*:\/\/[^\s\/?#]\S*$/i.test(text)) return null;

        try {
            const url = new URL(text);
            return url.hostname === "" ? null : url;
        } catch (error) {
            return null;
        }
    }

    // Server names ignore letter case, but paths and parameters do not.
    function createUrlKey(text) {
        const url = parseStreamUrl(text);
        return [url.protocol, url.username, url.password, url.host.toLowerCase(), url.pathname, url.search].join("|");
    }

    // Recognizes common forms of credentials. It cannot recognize a secret
    // that is simply part of the path.
    function isSensitiveUrl(text) {
        const url = parseStreamUrl(text.trim());
        if (url === null) return false;

        const parameters = [
            ...new URLSearchParams(url.search).keys(),
            ...new URLSearchParams(url.hash.slice(1)).keys()
        ];

        return url.username !== "" || url.password !== ""
            || parameters.some(name => SECRET_PARAMETER.test(name))
            || JSON_WEB_TOKEN.test(text);
    }

    function normalizeName(name) {
        return name.trim().replace(/\s+/g, " ");
    }


    /* ---------- Logo files ---------- */

    // Resolves to { logo, lightBackground }, or rejects with a message for the user.
    // The image is redrawn at a small size, so it fits in localStorage.
    async function readLogo(file) {
        if (!LOGO_TYPES.includes(file.type)) throw new Error("אפשר לבחור תמונת PNG, JPG או WebP בלבד.");
        if (file.size > MAX_LOGO_FILE_BYTES) throw new Error("התמונה גדולה מדי. הגודל המרבי הוא 5MB.");

        const fileUrl = URL.createObjectURL(file);

        try {
            const image = new Image();
            image.src = fileUrl;
            await image.decode();
            return shrinkLogo(image);
        } catch (error) {
            throw new Error("לא ניתן לקרוא את התמונה. כדאי לנסות קובץ אחר.");
        } finally {
            URL.revokeObjectURL(fileUrl);
        }
    }

    function shrinkLogo(image) {
        const canvas = document.createElement("canvas");
        const context = canvas.getContext("2d");
        let logo = "";

        for (const maxSize of [256, 160, 96]) {
            const scale = Math.min(1, maxSize / Math.max(image.naturalWidth, image.naturalHeight));

            canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
            canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
            context.drawImage(image, 0, 0, canvas.width, canvas.height);
            logo = canvas.toDataURL("image/webp", 0.9);

            if (logo.length <= MAX_SAVED_LOGO_LENGTH) break;
        }

        return { logo, lightBackground: isDarkOnTransparent(context, canvas) };
    }

    // A dark logo without a background would disappear on the dark cards.
    function isDarkOnTransparent(context, canvas) {
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
        let visible = 0;
        let dark = 0;

        for (let i = 0; i < pixels.length; i += 4) {
            if (pixels[i + 3] < 128) continue;

            visible++;
            if (pixels[i] * 0.3 + pixels[i + 1] * 0.6 + pixels[i + 2] * 0.1 < 70) dark++;
        }

        const total = pixels.length / 4;
        return visible < total * 0.95 && dark > visible * 0.3;
    }


    /* ---------- localStorage ---------- */

    // Storage may be blocked, full or hold invalid content. The list must work either way.
    function load() {
        let content = null;

        try {
            content = JSON.parse(localStorage.getItem(CHANNELS_STORAGE_KEY));
        } catch (error) {
            console.warn("Saved channels are unavailable.", error);
        }

        return cleanSavedContent(content || {});
    }

    // Keeps every valid part and drops the rest, one channel at a time.
    function cleanSavedContent(content) {
        const isDefaultId = id => DEFAULT_CHANNELS.some(channel => channel.id === id);
        const customIds = new Set();
        const result = { customChannels: [], removedDefaultIds: [], changedDefaults: {} };

        for (const item of Array.isArray(content.customChannels) ? content.customChannels : []) {
            const record = cleanRecord(item);

            if (!record.name || typeof item.id !== "string" || !item.id.startsWith("custom-") || customIds.has(item.id)) continue;

            customIds.add(item.id);
            result.customChannels.push({ id: item.id, ...record });
        }

        if (Array.isArray(content.removedDefaultIds)) {
            result.removedDefaultIds = [...new Set(content.removedDefaultIds)].filter(isDefaultId);
        }

        for (const [id, item] of Object.entries(content.changedDefaults || {})) {
            const record = cleanRecord(item);

            if (isDefaultId(id) && !result.removedDefaultIds.includes(id) && Object.keys(record).length > 0) {
                result.changedDefaults[id] = record;
            }
        }

        return result;
    }

    function cleanRecord(item) {
        const record = {};
        if (item === null || typeof item !== "object") return record;

        if (typeof item.name === "string" && normalizeName(item.name) !== "") {
            record.name = normalizeName(item.name).slice(0, MAX_NAME_LENGTH);
        }

        // Only embedded images are accepted, so saved content can never cause a network request.
        const isEmbeddedImage = typeof item.logo === "string" && /^data:image\/(png|jpeg|webp);base64,/.test(item.logo);
        if (isEmbeddedImage || item.logo === null) {
            record.logo = item.logo;
            record.lightBackground = item.lightBackground === true;
        }

        if (typeof item.streamUrl === "string" && parseStreamUrl(item.streamUrl) && !isSensitiveUrl(item.streamUrl)) {
            record.streamUrl = item.streamUrl;
        } else if (item.streamUrl || item.urlOmitted === true) {
            record.urlOmitted = true;
        }

        return record;
    }

    function save() {
        try {
            localStorage.setItem(CHANNELS_STORAGE_KEY, JSON.stringify(saved));
            saveFailed = false;
        } catch (error) {
            console.warn("Channels could not be saved.", error);
            saveFailed = true;
        }
    }

    // True when the latest change exists only until the page is refreshed.
    function hasUnsavedChanges() {
        return saveFailed;
    }

    function loadSelectedId() {
        try {
            return localStorage.getItem(SELECTED_STORAGE_KEY);
        } catch (error) {
            return null;
        }
    }

    function saveSelectedId(id) {
        try {
            localStorage.setItem(SELECTED_STORAGE_KEY, id === null ? "" : id);
        } catch (error) {
            console.warn("The selected channel could not be saved.", error);
        }
    }

    return {
        getAll, find, getRemovedDefaultCount,
        add, update, remove, restoreRemovedDefaults, restoreOriginal,
        validate, isSensitiveUrl, readLogo,
        hasUnsavedChanges, loadSelectedId, saveSelectedId
    };
})();
