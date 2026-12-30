"use strict";

// Text functions for tracked keywords. This file never touches the page.

const MAX_KEYWORD_LENGTH = 120;

// Commas and new lines separate keywords, so "בנק ישראל" stays one expression.
// Repeated spaces are collapsed, so the same expression is always stored the same way.
function splitKeywords(text) {
    return text
        .split(/[,\n]/)
        .map(part => part.trim().replace(/\s+/g, " "))
        .filter(part => part !== "");
}

function includesKeyword(keywords, keyword) {
    return keywords.some(existing => existing.toLowerCase() === keyword.toLowerCase());
}

// Returns the keywords that appear in the text.
function findKeywords(text, keywords) {
    return keywords.filter(keyword => createKeywordPattern([keyword]).test(text));
}

// Builds one pattern that finds any of the keywords exactly as written, ignoring letter case.
// Matching is literal: "בנק" is also found inside "לבנק" and "בנקים".
function createKeywordPattern(keywords) {
    const alternatives = [...keywords]
        .sort((a, b) => b.length - a.length)    // Prefer the longest matching expression.
        .map(keyword => keyword
            .replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")
            .replace(/\s+/g, "\\s+"));

    return new RegExp(alternatives.join("|"), "giu");
}
