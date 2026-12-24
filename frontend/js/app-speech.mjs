// Pure speech helpers shared by read-aloud and microphone input.
// Active audio languages: English (Singapore), Malay, Mandarin, Tagalog.
export function speechLocale(lang) {
  return lang === "ms" ? "ms-MY" : lang === "zh" ? "zh-CN" : lang === "fil" ? "fil-PH" : "en-SG";
}

// Voice matching order for read-aloud. Tagalog falls back through tl and
// Philippine English before the browser's default voice when the device has
// no dedicated fil-PH voice.
export function speechVoiceCandidates(lang) {
  if (lang === "ms") return ["ms-MY", "ms"];
  if (lang === "zh") return ["zh-CN", "zh-Hans", "zh"];
  if (lang === "fil") return ["fil-PH", "fil", "tl-PH", "tl", "en-PH"];
  return ["en-SG", "en"];
}

export function speechFriendly(text) {
  return String(text || "")
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/\s*[.。!?！？]{2,}\s*/g, ". ")
    .replace(/\s+/g, " ")
    .trim();
}

// Collapse SpeechRecognitionResultList-style results into the current
// transcript and whether any segment has finalized.
export function speechTranscript(results) {
  let text = "";
  let hasFinal = false;
  for (const result of results || []) {
    const piece = String(result?.[0]?.transcript || "").trim();
    if (piece) text += (text ? " " : "") + piece;
    if (result?.isFinal) hasFinal = true;
  }
  return { text, hasFinal };
}
