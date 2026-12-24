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

// Pick the best available voice for a UI language. Exact locale wins, then
// a language-prefix match (en-SG -> en-US), following speechVoiceCandidates.
export function pickSpeechVoice(voices, lang) {
  const list = Array.isArray(voices) ? voices : [];
  if (!list.length) return null;
  const normalized = list.map((voice) => ({
    voice,
    lang: String(voice?.lang || "").replace("_", "-").toLowerCase(),
  }));
  const candidates = speechVoiceCandidates(lang).map((candidate) => candidate.toLowerCase());
  for (const candidate of candidates) {
    const exact = normalized.find((entry) => entry.lang === candidate);
    if (exact) return exact.voice;
  }
  for (const candidate of candidates) {
    const prefix = normalized.find((entry) => entry.lang.startsWith(candidate));
    if (prefix) return prefix.voice;
  }
  return null;
}

// Split long text into sentence-sized chunks. Mobile engines (notably
// Chrome on Android) pause or drop utterances longer than roughly 15
// seconds, so read-aloud queues short chunks instead of one long utterance.
export function chunkSpeech(text, maxChars = 180) {
  const clean = String(text || "").replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const limit = Math.max(40, maxChars);
  const sentences = clean.match(/[^.!?。！？]+[.!?。！？]*/g) || [clean];
  const chunks = [];
  let current = "";
  const push = (piece) => {
    const value = piece.trim();
    if (!value) return;
    if (value.length > limit) {
      if (current) { chunks.push(current); current = ""; }
      for (let i = 0; i < value.length; i += limit) chunks.push(value.slice(i, i + limit));
      return;
    }
    if (!current) current = value;
    else if (current.length + 1 + value.length <= limit) current += " " + value;
    else { chunks.push(current); current = value; }
  };
  for (const sentence of sentences) {
    const trimmed = sentence.trim();
    if (!trimmed) continue;
    if (trimmed.length <= limit) { push(trimmed); continue; }
    // Long sentence: split on clause punctuation, then fall back to words.
    const clauses = trimmed.match(/[^,;:，；：]+[,;:，；：]?/g) || [trimmed];
    for (const clause of clauses) {
      const part = clause.trim();
      if (!part) continue;
      if (part.length <= limit) { push(part); continue; }
      for (const word of part.split(" ")) {
        if (word.length > limit) {
          push(word);
        } else {
          push(word);
        }
      }
    }
  }
  if (current) chunks.push(current);
  return chunks;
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
