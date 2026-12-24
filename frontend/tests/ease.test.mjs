import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../recall.html", import.meta.url), "utf8");
const app = readFileSync(new URL("../js/app.js", import.meta.url), "utf8");
const css = readFileSync(new URL("../css/app.css", import.meta.url), "utf8");

test("help sheet and replayable guide/tour are wired", () => {
  assert.match(html, /id="help-btn"/);
  assert.match(app, /function buildHelp\(body\)/);
  assert.match(app, /startTour\(true\)/);
  assert.match(app, /help\.guide/);
  assert.match(app, /help\.listen/);
});

test("easy read result panel has plain verdict and three actions", () => {
  assert.match(html, /id="v-easy"/);
  assert.match(app, /function readResultAloud\(\)/);
  assert.match(app, /easy\.verdict\.red/);
  assert.match(app, /easy\.action\.red/);
  assert.match(app, /easy\.share/);
  assert.match(app, /easy\.again/);
  assert.match(css, /\.result__easy/);
});

test("text size, high contrast, auto-read, and speech rate settings exist", () => {
  for (const id of ["set-text-size", "set-high-contrast", "set-auto-read", "set-speech-rate"]) {
    assert.ok(app.includes(id), `settings row ${id}`);
  }
  assert.match(css, /html\.text-size-large/);
  assert.match(css, /html\.text-size-xlarge/);
  assert.match(css, /html\.high-contrast/);
  assert.match(app, /utterance\.rate = prefs\.speechRate === "slow"/);
});

test("scan form has microphone buttons for all three fields", () => {
  for (const id of ["mic-name", "mic-reg", "mic-batch"]) {
    assert.ok(html.includes(`id="${id}"`), `field mic ${id}`);
    assert.ok(app.includes(`attachVoice($("${id}")`), `wired ${id}`);
  }
  assert.match(css, /\.field--with-mic/);
});

test("share sheets and info pages can read aloud", () => {
  assert.match(app, /share\.readAloud/);
  assert.match(app, /buildBundleShare[\s\S]*addShareReadButton/);
  const about = readFileSync(new URL("../about.html", import.meta.url), "utf8");
  const aboutJs = readFileSync(new URL("../js/about-page.js", import.meta.url), "utf8");
  assert.match(about, /id="about-listen"/);
  assert.match(aboutJs, /about-listen/);
  const sources = readFileSync(new URL("../sources/index.html", import.meta.url), "utf8");
  const sourcesJs = readFileSync(new URL("../js/sources-page.js", import.meta.url), "utf8");
  assert.match(sources, /id="sources-listen"/);
  assert.match(sourcesJs, /sources-listen/);
});

test("same-route hash links reset/scroll instead of doing nothing", () => {
  assert.match(app, /target !== current/);
  assert.match(app, /resetScanView\(\{ focus: false \}\)/);
  assert.match(html, /href="#scan">Check a product<\/a>/);
});

test("product catalog rows and chip filters are responsive on mobile", () => {
  const base = readFileSync(new URL("../css/base.css", import.meta.url), "utf8");
  assert.match(base, /overflow-x: clip;/);
  assert.match(css, /\.community-sort \{[\s\S]*?width: 100%;/);
  assert.match(css, /@media \(max-width: 480px\)/);
  assert.match(css, /\.saved__row \{ flex-wrap: wrap; \}/);
  assert.match(css, /\.saved__name \{ -webkit-line-clamp: 3; \}/);
  const components = readFileSync(new URL("../css/components.css", import.meta.url), "utf8");
  assert.match(components, /\.chip-row \{[\s\S]*?flex-wrap: wrap;/);
  assert.doesNotMatch(components, /\.chip-row \{[\s\S]*?overflow-x: auto;/);
});
