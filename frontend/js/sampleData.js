"use strict";

// Static, invented content for evaluating the interface. This is NOT real broadcast data.
// Delete this file once the backend provides the data.
//
// The timing follows the backend: a segment starts every 8 seconds and lasts 10.
// audioAvailable tells whether the audio can still be played. The interface does not
// know where audio is stored or why it is gone. The oldest segments show that state.
const SAMPLE_DATA = {
    keywords: ["אגרת גודש", "ראש הממשלה", "בנק ישראל"],

    transcript: [
        // kan11
        { id: "t22", channelId: "kan11", segmentIndex: 22, time: "21:44:54", text: "ערב טוב, אנחנו חוזרים כעת לדיון בממשלה." },
        { id: "t23", channelId: "kan11", segmentIndex: 23, time: "21:45:02", text: "על הפרק תוכנית חדשה לשיפור התחבורה הציבורית." },
        { id: "t24", channelId: "kan11", segmentIndex: 24, time: "21:45:10", text: "ראש הממשלה צפוי להציג את התוכנית הערב." },
        { id: "t25", channelId: "kan11", segmentIndex: 25, time: "21:45:18", text: "במשרד התחבורה בוחנים כמה חלופות." },
        { id: "t26", channelId: "kan11", segmentIndex: 26, time: "21:45:26", text: "אחת ההצעות היא להטיל אגרת גודש בכניסה לתל אביב." },
        { id: "t27", channelId: "kan11", segmentIndex: 27, time: "21:45:34", text: "הדיון צפוי להימשך גם בשבוע הבא." },
        // keshet12
        { id: "k40", channelId: "keshet12", segmentIndex: 40, time: "20:12:10", text: "נעבור עכשיו לחדשות הכלכלה." },
        { id: "k41", channelId: "keshet12", segmentIndex: 41, time: "20:12:18", text: "בנק ישראל צפוי לפרסם מחר את החלטת הריבית." },
        { id: "k42", channelId: "keshet12", segmentIndex: 42, time: "20:12:26", text: "בשוק מעריכים שהריבית תישאר ללא שינוי." },
        { id: "k43", channelId: "keshet12", segmentIndex: 43, time: "20:12:34", text: "מיד אחרי הפרסומות: תחזית מזג האוויר." },
        // reshet13
        { id: "r15", channelId: "reshet13", segmentIndex: 15, time: "19:30:20", text: "בצפון הארץ נפתח היום פסטיבל המוזיקה השנתי." },
        { id: "r16", channelId: "reshet13", segmentIndex: 16, time: "19:30:28", text: "העירייה מבקשת מהמבקרים להגיע בתחבורה ציבורית." },
        { id: "r17", channelId: "reshet13", segmentIndex: 17, time: "19:30:36", text: "במקביל נמשך הדיון על אגרת גודש בכבישים." },
        { id: "r18", channelId: "reshet13", segmentIndex: 18, time: "19:30:44", text: "נחזור לשטח בהמשך המהדורה." },
        // now14
        { id: "n31", channelId: "now14", segmentIndex: 31, time: "22:05:00", text: "אנחנו ממשיכים עם סקירת הכותרות." },
        { id: "n32", channelId: "now14", segmentIndex: 32, time: "22:05:08", text: "ראש הממשלה יקיים מחר ישיבת עבודה בירושלים." },
        { id: "n33", channelId: "now14", segmentIndex: 33, time: "22:05:16", text: "על סדר היום: תקציב החינוך לשנה הבאה." },
        { id: "n34", channelId: "now14", segmentIndex: 34, time: "22:05:24", text: "נעבור לכתבה הבאה." },
        // i24news
        { id: "i8", channelId: "i24news", segmentIndex: 8, time: "18:00:40", text: "ערב טוב מאולפן i24NEWS." },
        { id: "i9", channelId: "i24news", segmentIndex: 9, time: "18:00:48", text: "בכותרות: ועידת הטכנולוגיה AI Week נפתחת בתל אביב." },
        { id: "i10", channelId: "i24news", segmentIndex: 10, time: "18:00:56", text: "נציגי בנק ישראל ישתתפו בפאנל על FinTech." },
        { id: "i11", channelId: "i24news", segmentIndex: 11, time: "18:01:04", text: "הראיון המלא ישודר בשעה הבאה." }
    ],

    segments: [
        // kan11
        { index: 22, channelId: "kan11", fileName: "audio_00022.wav", startTime: "21:44:54", endTime: "21:45:04", durationSeconds: 10, audioAvailable: false },
        { index: 23, channelId: "kan11", fileName: "audio_00023.wav", startTime: "21:45:02", endTime: "21:45:12", durationSeconds: 10, audioAvailable: false },
        { index: 24, channelId: "kan11", fileName: "audio_00024.wav", startTime: "21:45:10", endTime: "21:45:20", durationSeconds: 10, audioAvailable: false },
        { index: 25, channelId: "kan11", fileName: "audio_00025.wav", startTime: "21:45:18", endTime: "21:45:28", durationSeconds: 10, audioAvailable: true },
        { index: 26, channelId: "kan11", fileName: "audio_00026.wav", startTime: "21:45:26", endTime: "21:45:36", durationSeconds: 10, audioAvailable: true },
        { index: 27, channelId: "kan11", fileName: "audio_00027.wav", startTime: "21:45:34", endTime: "21:45:44", durationSeconds: 10, audioAvailable: true },
        // keshet12
        { index: 40, channelId: "keshet12", fileName: "audio_00040.wav", startTime: "20:12:10", endTime: "20:12:20", durationSeconds: 10, audioAvailable: false },
        { index: 41, channelId: "keshet12", fileName: "audio_00041.wav", startTime: "20:12:18", endTime: "20:12:28", durationSeconds: 10, audioAvailable: true },
        { index: 42, channelId: "keshet12", fileName: "audio_00042.wav", startTime: "20:12:26", endTime: "20:12:36", durationSeconds: 10, audioAvailable: true },
        { index: 43, channelId: "keshet12", fileName: "audio_00043.wav", startTime: "20:12:34", endTime: "20:12:44", durationSeconds: 10, audioAvailable: true },
        // reshet13
        { index: 15, channelId: "reshet13", fileName: "audio_00015.wav", startTime: "19:30:20", endTime: "19:30:30", durationSeconds: 10, audioAvailable: true },
        { index: 16, channelId: "reshet13", fileName: "audio_00016.wav", startTime: "19:30:28", endTime: "19:30:38", durationSeconds: 10, audioAvailable: true },
        { index: 17, channelId: "reshet13", fileName: "audio_00017.wav", startTime: "19:30:36", endTime: "19:30:46", durationSeconds: 10, audioAvailable: true },
        { index: 18, channelId: "reshet13", fileName: "audio_00018.wav", startTime: "19:30:44", endTime: "19:30:54", durationSeconds: 10, audioAvailable: true },
        // now14
        { index: 31, channelId: "now14", fileName: "audio_00031.wav", startTime: "22:05:00", endTime: "22:05:10", durationSeconds: 10, audioAvailable: false },
        { index: 32, channelId: "now14", fileName: "audio_00032.wav", startTime: "22:05:08", endTime: "22:05:18", durationSeconds: 10, audioAvailable: false },
        { index: 33, channelId: "now14", fileName: "audio_00033.wav", startTime: "22:05:16", endTime: "22:05:26", durationSeconds: 10, audioAvailable: true },
        { index: 34, channelId: "now14", fileName: "audio_00034.wav", startTime: "22:05:24", endTime: "22:05:34", durationSeconds: 10, audioAvailable: true },
        // i24news
        { index: 8, channelId: "i24news", fileName: "audio_00008.wav", startTime: "18:00:40", endTime: "18:00:50", durationSeconds: 10, audioAvailable: false },
        { index: 9, channelId: "i24news", fileName: "audio_00009.wav", startTime: "18:00:48", endTime: "18:00:58", durationSeconds: 10, audioAvailable: true },
        { index: 10, channelId: "i24news", fileName: "audio_00010.wav", startTime: "18:00:56", endTime: "18:01:06", durationSeconds: 10, audioAvailable: true },
        { index: 11, channelId: "i24news", fileName: "audio_00011.wav", startTime: "18:01:04", endTime: "18:01:14", durationSeconds: 10, audioAvailable: true }
    ],

    // Newest first within each channel.
    detections: [
        {
            id: "d-t26", channelId: "kan11", segmentIndex: 26, transcriptId: "t26", time: "21:45:26",
            term: "אגרת גודש", matchType: "ביטוי מדויק",
            excerpt: "אחת ההצעות היא להטיל אגרת גודש בכניסה לתל אביב."
        },
        {
            id: "d-t24", channelId: "kan11", segmentIndex: 24, transcriptId: "t24", time: "21:45:10",
            term: "ראש הממשלה", matchType: "ביטוי מדויק",
            excerpt: "ראש הממשלה צפוי להציג את התוכנית הערב."
        },
        {
            id: "d-k41", channelId: "keshet12", segmentIndex: 41, transcriptId: "k41", time: "20:12:18",
            term: "בנק ישראל", matchType: "ביטוי מדויק",
            excerpt: "בנק ישראל צפוי לפרסם מחר את החלטת הריבית."
        },
        {
            id: "d-r17", channelId: "reshet13", segmentIndex: 17, transcriptId: "r17", time: "19:30:36",
            term: "אגרת גודש", matchType: "ביטוי מדויק",
            excerpt: "במקביל נמשך הדיון על אגרת גודש בכבישים."
        },
        {
            id: "d-n32", channelId: "now14", segmentIndex: 32, transcriptId: "n32", time: "22:05:08",
            term: "ראש הממשלה", matchType: "ביטוי מדויק",
            excerpt: "ראש הממשלה יקיים מחר ישיבת עבודה בירושלים."
        },
        {
            id: "d-i10", channelId: "i24news", segmentIndex: 10, transcriptId: "i10", time: "18:00:56",
            term: "בנק ישראל", matchType: "ביטוי מדויק",
            excerpt: "נציגי בנק ישראל ישתתפו בפאנל על FinTech."
        }
    ],

    // Previous monitoring sessions, newest first. Each keeps the channel name of its time,
    // so later changes to the channel list do not affect it.
    history: [
        { channelId: "kan11", channelName: "כאן 11", date: "22/12/2026", startTime: "21:00", durationSeconds: 3725, detectionCount: 6 },
        { channelId: "i24news", channelName: "i24NEWS", date: "22/12/2026", startTime: "18:30", durationSeconds: 1810, detectionCount: 2 },
        { channelId: "keshet12", channelName: "קשת 12", date: "21/12/2026", startTime: "20:00", durationSeconds: 5400, detectionCount: 9 },
        { channelId: "now14", channelName: "עכשיו 14", date: "20/12/2026", startTime: "22:00", durationSeconds: 2712, detectionCount: 4 },
        { channelId: "reshet13", channelName: "רשת 13", date: "20/12/2026", startTime: "19:00", durationSeconds: 905, detectionCount: 0 }
    ]
};
