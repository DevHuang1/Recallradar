import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { normalizePrefs } from "../js/app-prefs.mjs";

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

test("per-area tutorials are wired for community, profile, settings, and assistant", () => {
  for (const id of ["community-help-btn", "profile-help-btn", "sheet-help-btn"]) {
    assert.ok(html.includes(`id="${id}"`), `help button ${id}`);
  }
  assert.match(css, /\.area-head \{/);
  assert.match(app, /function buildAreaHelp\(body, area\)/);
  assert.match(app, /function openAreaHelp\(area, trigger\)/);
  assert.match(app, /function maybeAutoAreaHelp\(area, trigger\)/);
  assert.match(app, /tour\.community1/);
  assert.match(app, /tour\.profile1/);
  assert.match(app, /startTour\(true, area, trigger\)/);
  assert.match(app, /document\.addEventListener\("click", onTargetClick, true\)/);
  const refreshSlice = app.slice(app.indexOf("function refreshLocalizedUI"), app.indexOf("let appBooted"));
  assert.doesNotMatch(refreshSlice, /classList\.contains\("is-open"\)/);
  assert.match(refreshSlice, /if \(activeSheetKind === "settings" && layer && !layer\.hidden && document\.body\.classList\.contains\("sheet-open"\)\) \{/);
  assert.match(refreshSlice, /if \(activeSheetKind\.endsWith\("-help"\) && layer && !layer\.hidden && document\.body\.classList\.contains\("sheet-open"\)\) \{/);
  const openSlice = app.slice(app.indexOf("function openSheet"), app.indexOf("function closeSheet"));
  const clearAt = openSlice.indexOf("clearTimeout(closeTimer)");
  const syncAdd = openSlice.indexOf('classList.add("sheet-open")');
  const rafAt = openSlice.indexOf("requestAnimationFrame(");
  const guardAt = openSlice.indexOf('if (!document.body.classList.contains("sheet-open")) return;');
  const rafAdd = openSlice.indexOf('classList.add("is-open")');
  assert.ok(clearAt >= 0 && clearAt < rafAt, "openSheet clears any pending close timer before scheduling");
  assert.ok(syncAdd >= 0 && syncAdd < rafAt && rafAt < guardAt && guardAt < rafAdd, "sheet-open added synchronously before rAF; guard precedes is-open add");
  const closeSlice = app.slice(app.indexOf("function closeSheet"), app.indexOf("function consentSummary"));
  const closeClear = closeSlice.indexOf("clearTimeout(closeTimer)");
  const syncRemove = closeSlice.indexOf('classList.remove("sheet-open")');
  const closeTimerAt = closeSlice.indexOf("setTimeout(");
  assert.ok(closeClear >= 0 && closeClear < syncRemove && syncRemove < closeTimerAt, "closeSheet clears prior timer and removes sheet-open synchronously before the close timer");
  assert.match(closeSlice, /if \(!layer \|\| layer\.hidden\) return;\s*clearTimeout\(closeTimer\);/);
  const bootSlice = app.slice(app.indexOf("function bootApp"), app.indexOf("bootApp();", app.indexOf("function bootApp")));
  const bootedAt = bootSlice.indexOf("appBooted = true;");
  const bootRefreshAt = bootSlice.indexOf("refreshLocalizedUI();");
  const consentAt = bootSlice.indexOf("maybeShowConsent()");
  assert.ok(bootedAt >= 0 && bootedAt < bootRefreshAt && bootRefreshAt < consentAt, "boot catch-up refresh runs once after appBooted and before consent");
  assert.equal(bootSlice.split("refreshLocalizedUI();").length - 1, 1, "boot catch-up refresh runs exactly once");
  assert.match(app, /sheetHelpBtn\.hidden = true/);
  const profileSteps = app.match(/profile: \[([\s\S]*?)\n    \],/)?.[1] || "";
  assert.ok(
    profileSteps.indexOf("#clear-data") >= 0
      && profileSteps.indexOf("#clear-data") < profileSteps.indexOf("tour.profile3"),
    "clear-data is not the last profile tour step"
  );
  const areaHelp = app.slice(app.indexOf("function buildAreaHelp"), app.indexOf("function buildSettings"));
  assert.doesNotMatch(areaHelp, /innerHTML/);
});

test("areaHelpSeen prefs are sanitized from tampered storage", () => {
  const cleaned = normalizePrefs({
    areaHelpSeen: { community: true, profile: "yes", settings: 1, assistant: true, evil: true },
  }).areaHelpSeen;
  assert.deepEqual(cleaned, { community: true, assistant: true });
  const polluted = JSON.parse('{"__proto__": {"polluted": true}, "community": true}');
  assert.deepEqual(normalizePrefs({ areaHelpSeen: polluted }).areaHelpSeen, { community: true });
  assert.equal({}.polluted, undefined);
  assert.deepEqual(normalizePrefs({ areaHelpSeen: "nope" }).areaHelpSeen, {});
  assert.deepEqual(normalizePrefs({}).areaHelpSeen, {});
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
