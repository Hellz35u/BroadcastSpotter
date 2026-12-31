"use strict";

// The channel list and its validation. This file never touches the page.
// The list lives only in memory, so refreshing the page restores these five channels.
//
// logo:            image address, or null to show the channel name instead.
// lightBackground: puts a light plate behind a logo that is too dark for the dark theme.
const channels = [
    { id: "kan11",     name: "כאן 11",   number: 11, logo: "assets/logos/kan11.png",    lightBackground: true,
      streamUrl: "https://kancdn.medonecdn.net/livehls/oil/kancdn-live/live/kan11/live.livx/playlist.m3u8" },
    { id: "keshet12",  name: "קשת 12",   number: 12, logo: "assets/logos/keshet12.png", lightBackground: false,
      streamUrl: "https://r.il.cdn-redge.media/livehls/oil/freetv/live/keshet_12/live.livx/playlist.m3u8" },
    { id: "reshet13",  name: "רשת 13",   number: 13, logo: "assets/logos/reshet13.png", lightBackground: false,
      streamUrl: "https://r.il.cdn-redge.media/livehls/oil/freetv/live/reshet_13/live.livx/playlist.m3u8" },
    { id: "now14",     name: "עכשיו 14", number: 14, logo: "assets/logos/now14.png",    lightBackground: true,
      streamUrl: "https://r.il.cdn-redge.media/livehls/oil/ch14/live/ch14/live.livx/playlist.m3u8" },
    { id: "channel24", name: "i24NEWS",  number: 24, logo: "assets/logos/i24news.png",  lightBackground: false,
      streamUrl: "https://i24newshebrew-cdn.encoders.immergo.tv/master.m3u8" }
];

const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"];
const MAX_LOGO_FILE_BYTES = 5 * 1024 * 1024;
const MAX_LOGO_SIZE = 256;          // Pixels. Larger images are reduced.

let nextCustomId = 1;

function findChannel(id) {
    return channels.find(channel => channel.id === id) || null;
}

// "fields" is { name, number, streamUrl, logo, lightBackground } from cleanChannelFields(), already validated.
function addChannel(fields) {
    const channel = { id: "custom-" + nextCustomId++, ...fields };

    channels.push(channel);
    return channel;
}

// The id never changes, so existing transcription results stay connected.
function updateChannel(id, fields) {
    Object.assign(findChannel(id), fields);
}

function removeChannel(id) {
    channels.splice(channels.findIndex(channel => channel.id === id), 1);
}


/* ---------- Form values ---------- */

// Converts the text typed in the form to channel values. The logo is already checked by readLogo().
function cleanChannelFields(form) {
    return {
        ...form,
        name: form.name.trim().replace(/\s+/g, " "),
        number: Number(form.number.trim()),
        streamUrl: form.streamUrl.trim()
    };
}

// Returns an error message for each invalid field. An empty object means everything is valid.
// editedId is the channel being edited, or null for a new one.
function validateChannel(fields, editedId) {
    const errors = {};
    const sameNumber = channels.find(channel => channel.number === fields.number && channel.id !== editedId);

    if (fields.name === "") errors.name = "יש להזין שם ערוץ.";

    if (!Number.isInteger(fields.number) || fields.number < 1 || fields.number > 9999) {
        errors.number = "יש להזין מספר שלם בין 1 ל-9999.";
    } else if (sameNumber) {
        errors.number = "המספר הזה כבר שייך לערוץ " + sameNumber.name + ".";
    }

    if (fields.streamUrl === "") {
        errors.streamUrl = "יש להזין כתובת שידור.";
    } else if (!isHttpUrl(fields.streamUrl)) {
        errors.streamUrl = "הכתובת אינה תקינה. יש להזין כתובת מלאה שמתחילה ב-http או https.";
    }

    return errors;
}

// Checks the syntax only. A valid address is not necessarily a working stream.
function isHttpUrl(text) {
    return /^https?:\/\/[^\s\/?#]\S*$/i.test(text) && URL.canParse(text);
}


/* ---------- Logo files ---------- */

// Resolves to { logo, lightBackground }, or rejects with a message for the user.
async function readLogo(file) {
    if (!LOGO_TYPES.includes(file.type)) throw new Error("אפשר לבחור תמונת PNG, JPG או WebP בלבד.");
    if (file.size > MAX_LOGO_FILE_BYTES) throw new Error("התמונה גדולה מדי. הגודל המרבי הוא 5MB.");

    const image = new Image();
    image.src = URL.createObjectURL(file);

    try {
        await image.decode();
        return copyLogo(image);
    } catch (error) {
        throw new Error("לא ניתן לקרוא את התמונה. כדאי לנסות קובץ אחר.");
    } finally {
        URL.revokeObjectURL(image.src);
    }
}

// A small copy inside the page's memory, so the file itself is not needed anymore.
function copyLogo(image) {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    const scale = Math.min(1, MAX_LOGO_SIZE / Math.max(image.naturalWidth, image.naturalHeight));

    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    return { logo: canvas.toDataURL(), lightBackground: isDarkOnTransparent(pixels) };
}

// A dark logo without a background would disappear on the dark cards.
// Every pixel is four numbers: red, green, blue and opacity.
function isDarkOnTransparent(pixels) {
    const total = pixels.length / 4;
    let visible = 0;
    let dark = 0;

    for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i + 3] < 128) continue;

        visible++;
        if (pixels[i] * 0.3 + pixels[i + 1] * 0.6 + pixels[i + 2] * 0.1 < 70) dark++;
    }
    return visible < total * 0.95 && dark > visible * 0.3;
}
