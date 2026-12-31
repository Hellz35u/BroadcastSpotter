"use strict";

// Text functions for tracked keywords. This file never touches the page.

const MAX_KEYWORD_LENGTH = 120;

// Commas and new lines separate keywords, so "בנק ישראל" stays one expression.
// Repeated spaces are collapsed, so the same expression is always stored the same way.
function splitKeywords(text) {
    return text
        .split(/[,\n]/)
        .map(part => part.trim().replace(/\s+/g, " "))
        .filter(part => /[\p{L}\p{N}]/u.test(part));
}

function includesKeyword(keywords, keyword) {
    return keywords.some(existing => existing.toLowerCase() === keyword.toLowerCase());
}

// Returns the keywords that appear in the text.
function findKeywords(text, keywords) {
    return keywords.filter(keyword => createKeywordPattern([keyword]).test(text));
}

// Returns the keywords that begin in one text and end in the next one.
function findKeywordsBetween(text, nextText, keywords) {
    const joined = text + " " + nextText;

    return keywords.filter(keyword =>
        [...joined.matchAll(createKeywordPattern([keyword]))].some(match =>
            match.index < text.length && match.index + match[0].length > text.length + 1));
}

// Returns the parts of the text to highlight, as { start, end }. The neighboring texts are needed
// for an expression that begins in the previous text or ends in the next one.
function findHighlights(text, keywords, previousText = "", nextText = "") {
    if (keywords.length === 0) return [];

    const joined = previousText + " " + text + " " + nextText;
    const textStart = previousText.length + 1;

    return [...joined.matchAll(createKeywordPattern(keywords))]
        .map(match => ({
            start: Math.max(match.index - textStart, 0),
            end: Math.min(match.index + match[0].length - textStart, text.length)
        }))
        .filter(part => part.start < part.end);
}

// Letters that Hebrew attaches to the beginning of a word, such as "ב" in "בבנק" or "ושה" in "ושהבנק".
// Every part is optional, so (?=...) first checks that there is at least one such letter.
const PREFIX = "(?=[ושכהבלמ])ו?(?:כש|ש)?(?:מה|[הבלמכ])?";
const NIQQUD = "\\u0591-\\u05BD\\u05BF-\\u05C7";
const QUOTES = "\"'״׳”“’";

// Builds one pattern that finds any of the keywords as whole words, ignoring letter case,
// niqqud and quotation marks: "צהל" also finds "בצה״ל", but "לא" does not find "מלא".
function createKeywordPattern(keywords) {
    const alternatives = [...keywords]
        .sort((a, b) => b.length - a.length)    // Prefer the longest matching expression.
        .map(createKeywordSource);

    // Quotation marks can be inside a word (צה"ל), so the letter after them is checked too.
    const wordStart = `(?<![\\p{L}\\p{N}][${QUOTES}]?)`;
    const wordEnd = `(?![${NIQQUD}${QUOTES}]*[\\p{L}\\p{N}])`;

    return new RegExp(`${wordStart}(?:${alternatives.join("|")})${wordEnd}`, "giu");
}

function createKeywordSource(keyword) {
    const words = keyword
        .replace(new RegExp(`[${NIQQUD}${QUOTES}]`, "g"), "")
        .match(/[\p{L}\p{N}]+/gu);

    // A short word with a prefix is usually another word ("של" in "משל"), unless a mark separates them.
    const separator = words[0].length > 2 ? `[${QUOTES}־-]?` : `[${QUOTES}־-]`;

    return `(?:${PREFIX}${separator})?` + words
        .map(word => [...word].join(`[${NIQQUD}${QUOTES}]*`))
        .join("[\\s־–-]+");
}
