import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chunkSpeech, pickSpeechVoice, speechFriendly, speechLocale, speechTranscript, speechVoiceCandidates } from "../js/app-speech.mjs";

test("speech locale maps the four active UI languages", () => {
  assert.equal(speechLocale("en-SG"), "en-SG");
  assert.equal(speechLocale("ms"), "ms-MY");
  assert.equal(speechLocale("zh"), "zh-CN");
  assert.equal(speechLocale("fil"), "fil-PH");
  assert.equal(speechLocale("th"), "en-SG");
  assert.equal(speechLocale("unknown"), "en-SG");
});

test("voice candidates cover the four languages with Tagalog fallbacks", () => {
  assert.deepEqual(speechVoiceCandidates("en-SG"), ["en-SG", "en"]);
  assert.deepEqual(speechVoiceCandidates("ms"), ["ms-MY", "ms"]);
  assert.deepEqual(speechVoiceCandidates("zh"), ["zh-CN", "zh-Hans", "zh"]);
  assert.deepEqual(speechVoiceCandidates("fil"), ["fil-PH", "fil", "tl-PH", "tl", "en-PH"]);
  assert.deepEqual(speechVoiceCandidates("th"), ["en-SG", "en"]);
});

test("speechFriendly strips URLs and duplicate punctuation", () => {
  assert.equal(
    speechFriendly("  Stop using https://example.test/notice now!!  "),
    "Stop using now."
  );
  assert.equal(speechFriendly(""), "");
  assert.equal(speechFriendly(null), "");
});

test("read-aloud primes voices, chunks long text, and cancels conditionally", () => {
  const app = readFileSync(new URL("../js/app.js", import.meta.url), "utf8");
  assert.doesNotMatch(app, /if \(!voices\.length\)\s*\{\s*onError\?\.\("no_voices"\)/);
  assert.match(app, /function primeSpeechVoices\(\)/);
  assert.match(app, /addEventListener\?\.\("voiceschanged", rememberVoices\)/);
  assert.match(app, /async function ensureVoices\(\)/);
  assert.match(app, /const chunks = chunkSpeech\(spoken\);/);
  assert.match(app, /synth\.speaking \|\| synth\.pending \|\| synth\.paused/);
  assert.match(app, /synth\.resume\(\)/);
  const about = readFileSync(new URL("../js/about-page.js", import.meta.url), "utf8");
  assert.match(about, /voiceschanged", rememberVoices/);
  assert.match(about, /listen\.failed/);
  assert.match(app, /let speechStartTimer = null;/);
  assert.match(app, /function stopListening\(\)/);
  assert.match(app, /recognition\.onend = finish;/);
});

test("pickSpeechVoice prefers exact locale then language prefix", () => {
  const voices = [{ lang: "en-US" }, { lang: "ms_MY" }, { lang: "zh-TW" }, { lang: "en-SG" }];
  assert.equal(pickSpeechVoice(voices, "en-SG"), voices[3]);
  assert.equal(pickSpeechVoice(voices, "ms"), voices[1]);
  assert.equal(pickSpeechVoice(voices, "zh"), voices[2]);
  assert.equal(pickSpeechVoice(voices, "fil"), voices[0] === voices[3] ? voices[3] : null);
  assert.equal(pickSpeechVoice([], "en-SG"), null);
});

test("chunkSpeech keeps mobile utterances short and complete", () => {
  const long = Array.from({ length: 60 }, (_, i) => `Sentence number ${i} is here.`).join(" ");
  const chunks = chunkSpeech(long);
  assert.ok(chunks.length > 1);
  assert.ok(chunks.every((chunk) => chunk.length <= 180));
  assert.equal(chunks.join(" ").replace(/\s+/g, " "), long.replace(/\s+/g, " "));
  assert.deepEqual(chunkSpeech(""), []);
  assert.deepEqual(chunkSpeech("One."), ["One."]);
});

test("unsupported browsers fall back to keyboard dictation with specific errors", () => {
  const app = readFileSync(new URL("../js/app.js", import.meta.url), "utf8");
  assert.match(app, /voice\.keyboardFallback/);
  assert.match(app, /voice\.denied/);
  assert.match(app, /voice\.network/);
  assert.match(app, /language-not-supported/);
  assert.match(app, /recognition\.stop\(\)/);
});

test("community mic reuses the shared voice receiver", () => {
  const community = readFileSync(new URL("../js/app-community.js", import.meta.url), "utf8");
  assert.match(community, /attachVoice\(mic, \$\("community-search"\)/);
  assert.doesNotMatch(community, /new SpeechRecognition\(\)/);
});

test("live transcript streams interim text and marks final", () => {
  const interim = speechTranscript([
    { 0: { transcript: "GlowPure" }, isFinal: false },
  ]);
  assert.deepEqual(interim, { text: "GlowPure", hasFinal: false });
  const fin = speechTranscript([
    { 0: { transcript: "GlowPure" }, isFinal: true },
    { 0: { transcript: "Night Cream" }, isFinal: true },
  ]);
  assert.deepEqual(fin, { text: "GlowPure Night Cream", hasFinal: true });
  assert.deepEqual(speechTranscript([]), { text: "", hasFinal: false });
});

test("microphone updates the textbox on interim results", () => {
  const app = readFileSync(new URL("../js/app.js", import.meta.url), "utf8");
  assert.match(app, /recognition\.interimResults = true;/);
  assert.match(app, /const \{ text, hasFinal \} = speechTranscript\(event\.results\);/);
  assert.match(app, /input\.value = text;/);
});
