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

let nextCustomId = 1;

function findChannel(id) {
    return channels.find(channel => channel.id === id) || null;
}

// "fields" is { name, number, streamUrl, logo } from cleanChannelFields(), already validated.
function addChannel(fields) {
    const channel = { id: "custom-" + nextCustomId++, ...fields, lightBackground: false };

    channels.push(channel);
    return channel;
}

// The id never changes, so existing transcription results stay connected.
function updateChannel(id, fields) {
    const channel = findChannel(id);

    if (fields.logo !== channel.logo) channel.lightBackground = false;
    Object.assign(channel, fields);
}

function removeChannel(id) {
    channels.splice(channels.findIndex(channel => channel.id === id), 1);
}


/* ---------- Form values ---------- */

// Converts the text typed in the form to channel values.
function cleanChannelFields(form) {
    return {
        name: form.name.trim().replace(/\s+/g, " "),
        number: Number(form.number.trim()),
        streamUrl: form.streamUrl.trim(),
        logo: form.logo.trim() || null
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

    if (fields.logo !== null && !isHttpUrl(fields.logo) && !isLocalLogo(fields.logo)) {
        errors.logo = "כתובת הלוגו אינה תקינה.";
    }

    return errors;
}

// Checks the syntax only. A valid address is not necessarily a working stream.
function isHttpUrl(text) {
    return /^https?:\/\/[^\s\/?#]\S*$/i.test(text) && URL.canParse(text);
}

function isLocalLogo(text) {
    return /^assets\/logos\/[\w.-]+$/.test(text);
}
