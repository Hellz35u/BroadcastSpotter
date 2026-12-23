"use strict";

// true:  show the static content from sampleData.js and simulate actions with demo.js.
// false: start empty, with monitoring disabled until the backend is connected.
const USE_SAMPLE_DATA = true;

// The original channels. Changes made by the user are kept separately by channels.js.
// While a logo file is missing, the channel name is shown instead.
// streamUrl: null until a verified address is provided.
// lightBackground: true puts a light plate behind a logo that is too dark for the dark theme.
const DEFAULT_CHANNELS = [
    { id: "kan11",    name: "כאן 11",   streamUrl: null, logo: "assets/logos/kan11.png",    lightBackground: true,  isDefault: true },
    { id: "keshet12", name: "קשת 12",   streamUrl: null, logo: "assets/logos/keshet12.png", lightBackground: false, isDefault: true },
    { id: "reshet13", name: "רשת 13",   streamUrl: null, logo: "assets/logos/reshet13.png", lightBackground: false, isDefault: true },
    { id: "now14",    name: "עכשיו 14", streamUrl: null, logo: "assets/logos/now14.png",    lightBackground: true,  isDefault: true },
    { id: "i24news",  name: "i24NEWS",  streamUrl: null, logo: "assets/logos/i24news.png",  lightBackground: false, isDefault: true }
];
