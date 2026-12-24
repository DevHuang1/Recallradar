import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { speechFriendly, speechLocale } from "../js/app-speech.mjs";

test("speech locale maps every active UI language", () => {
  assert.equal(speechLocale("ms"), "ms-MY");
  assert.equal(speechLocale("zh"), "zh-CN");
  assert.equal(speechLocale("fil"), "fil-PH");
  assert.equal(speechLocale("th"), "th-TH");
  assert.equal(speechLocale("en-SG"), "en-SG");
  assert.equal(speechLocale("unknown"), "en-SG");
});

test("speechFriendly strips URLs and duplicate punctuation", () => {
  assert.equal(
    speechFriendly("  Stop using https://example.test/notice now!!  "),
    "Stop using now."
  );
  assert.equal(speechFriendly(""), "");
  assert.equal(speechFriendly(null), "");
});

test("read-aloud does not fail when voices load asynchronously", () => {
  const app = readFileSync(new URL("../js/app.js", import.meta.url), "utf8");
  assert.doesNotMatch(app, /if \(!voices\.length\)\s*\{\s*onError\?\.\("no_voices"\)/);
  assert.match(app, /const voices = synth\.getVoices\?\.\(\) \|\| \[\];/);
  assert.match(app, /let speechStartTimer = null;/);
  assert.match(app, /function stopListening\(\)/);
  assert.match(app, /recognition\.onend = finish;/);
});

test("community mic reuses the shared voice receiver", () => {
  const community = readFileSync(new URL("../js/app-community.js", import.meta.url), "utf8");
  assert.match(community, /attachVoice\(mic, \$\("community-search"\)/);
  assert.doesNotMatch(community, /new SpeechRecognition\(\)/);
});
