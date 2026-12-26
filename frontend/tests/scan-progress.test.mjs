import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../recall.html", import.meta.url), "utf8");
const app = readFileSync(new URL("../js/app.js", import.meta.url), "utf8");
const css = readFileSync(new URL("../css/app.css", import.meta.url), "utf8");
const components = readFileSync(new URL("../css/components.css", import.meta.url), "utf8");
const sw = readFileSync(new URL("../sw.js", import.meta.url), "utf8");
const community = readFileSync(new URL("../js/app-community.js", import.meta.url), "utf8");
const passport = readFileSync(new URL("../js/passport-page.js", import.meta.url), "utf8");

test("scan progress row and busy buttons are wired in the shell", () => {
  assert.doesNotMatch(html, /id="scan-progress"[^>]*\bhidden\b/);
  assert.match(html, /id="scan-spinner"[^>]*hidden/);
  assert.match(html, /id="scan-status" role="status"/);
  assert.match(html, /id="cam-spinner"[^>]*hidden/);
  assert.match(html, /id="check-spinner"[^>]*hidden/);
  assert.match(html, /id="check-btn-label">Check<\/span>/);
  assert.match(css, /\.scan-progress\s*\{[^}]*position:\s*absolute;[^}]*clip-path:\s*inset\(50%\);/);
  assert.match(css, /\.scan-progress \.status-msg:empty\s*\{\s*display:\s*block;/);
  assert.match(css, /\.saved__skeleton\b/);
  assert.match(components, /\.btn\[aria-busy="true"\]\[disabled\]/);
});

test("scan flow drives visible progress and guards stale async work", () => {
  assert.match(app, /function beginFlow\(/);
  assert.match(app, /function endFlow\(/);
  assert.match(app, /function cancelFlow\(/);
  assert.match(app, /function syncFlowUI\(/);
  assert.match(app, /function flowAlive\(/);
  assert.match(app, /beginFlow\("scan", "status\.photoPreparing"/);
  assert.match(app, /flowMessage\(token, "status\.photoChecking"/);
  assert.match(app, /flowMessage\(token, "status\.reading"/);
  assert.match(app, /flowSlow\(token, "status\.readingStill"/);
  assert.match(app, /beginFlow\("match", "status\.checking"/);
  // The old local-only guard and timed status overwrite must be gone.
  assert.doesNotMatch(app, /let alive = true;/);
  assert.doesNotMatch(app, /const progressTimer = setTimeout/);
  assert.match(app, /statusEl\.classList\.toggle\("is-error", Boolean\(isError\)\);\s*syncFlowUI\(\);/);
  // Stale continuations must not write fields or status.
  const handleSlice = app.slice(app.indexOf("async function handleImage"), app.indexOf("let lastResult = null"));
  assert.ok((handleSlice.match(/flowAlive\(token\)/g) || []).length >= 4, "handleImage checks the flow token after every await");
});

test("scan progress is a prominent state-tinted card", () => {
  // Large semibold text and a larger spinner, not quiet helper copy.
  assert.match(css, /\.scan-progress\.has-status\s*\{[^}]*border:\s*1px solid var\(--sp-border, var\(--line\)\);[^}]*border-radius:\s*var\(--radius-control\);[^}]*background:\s*var\(--sp-bg, var\(--surface\)\);/);
  assert.match(css, /\.scan-progress \.status-msg\s*\{[^}]*font-size:\s*var\(--text-lg\);[^}]*font-weight:\s*var\(--weight-semibold\);/);
  assert.match(css, /\.scan-progress \.spinner\s*\{[^}]*width:\s*28px;[^}]*height:\s*28px;[^}]*border-width:\s*3px;/);
  assert.match(css, /\.scan-progress\.is-busy\s*\{[^}]*--sp-bg:\s*var\(--green-50\);[^}]*--sp-border:\s*var\(--green-200\);/);
  assert.match(css, /\.scan-progress\.is-error\s*\{[^}]*--sp-bg:\s*var\(--danger-soft\);[^}]*--sp-border:\s*var\(--danger-line\);/);
  assert.match(css, /\.scan-progress \.status-msg\.is-error\s*\{\s*color:\s*var\(--danger\);/);
  // State classes are driven from syncFlowUI; error always wins over busy.
  assert.match(app, /progress\.classList\.toggle\("has-status", Boolean\(statusEl && statusEl\.textContent\)\);/);
  assert.match(app, /progress\.classList\.toggle\("is-busy", Boolean\(flowBusy\)\);/);
  assert.match(app, /progress\.classList\.toggle\("is-error", Boolean\(statusEl && statusEl\.classList\.contains\("is-error"\)\)\);/);
  // The spinner stays decorative; the text is the announced status.
  assert.match(html, /id="scan-spinner" aria-hidden="true"/);
});

test("shell cache bumped past v63 for the offline fallback and About wording", () => {
  const cacheVersion = Number(sw.match(/const CACHE = "recallradar-v(\d+)";/)?.[1]);
  assert.ok(cacheVersion >= 64, `CACHE version >= 64, got ${cacheVersion}`);
});

test("status live region stays rendered when the card is collapsed", () => {
  assert.doesNotMatch(html, /id="scan-progress"[^>]*\bhidden\b/);
  assert.match(css, /\.scan-progress\s*\{[^}]*position:\s*absolute;[^}]*clip-path:\s*inset\(50%\);/);
  assert.match(css, /\.scan-progress\.has-status\s*\{[^}]*position:\s*static;[^}]*clip-path:\s*none;/);
  assert.match(css, /\.scan-progress \.status-msg:empty\s*\{\s*display:\s*block;/);
  assert.match(css, /\.scan-progress:has\(#scan-status:not\(:empty\)\)\s*\{/);
  const setStatusSlice = app.slice(app.indexOf("function setStatus("), app.indexOf("function syncFieldAria("));
  assert.doesNotMatch(setStatusSlice, /progress\.hidden/);
  assert.doesNotMatch(app, /progress\.hidden\s*=/);
  assert.match(setStatusSlice, /statusEl\.textContent = message \|\| "";\s*statusEl\.classList\.toggle\("is-error", Boolean\(isError\)\);\s*syncFlowUI\(\);/);
});

test("scan controls are blocked during scan and match; camera keeps focus while pending", () => {
  const syncBusy = app.slice(app.indexOf("if (camBtn) {"), app.indexOf("const camSpinner"));
  assert.match(app, /if \(photoBtn\) photoBtn\.disabled = scanning \|\| matching;/);
  assert.match(syncBusy, /camBtn\.disabled = scanning \|\| matching;/);
  assert.doesNotMatch(syncBusy, /camBtn\.disabled = [^;]*cameraPending/);
  assert.match(syncBusy, /if \(cameraPending\) \{\s*camBtn\.setAttribute\("aria-busy", "true"\);\s*camBtn\.setAttribute\("aria-disabled", "true"\);/);
  assert.match(syncBusy, /camBtn\.removeAttribute\("aria-busy"\);\s*camBtn\.removeAttribute\("aria-disabled"\);/);
  assert.match(app, /if \(guidePhoto\) guidePhoto\.disabled = Boolean\(flowBusy\) \|\| cameraPending;/);
  assert.match(app, /if \(guideSample\) guideSample\.disabled = Boolean\(flowBusy\);/);
  assert.match(app, /if \(sampleBtn\) sampleBtn\.disabled = Boolean\(flowBusy\);/);
  assert.match(app, /for \(const row of document\.querySelectorAll\("\.saved__row--button"\)\) row\.disabled = Boolean\(flowBusy\);/);
  assert.match(css, /\.saved__row--button\[disabled\]\s*\{[^}]*opacity:\s*0\.55;[^}]*cursor:\s*not-allowed;/);
  assert.match(css, /\.saved__row--button:not\(\[disabled\]\):hover\s*\{\s*background:\s*var\(--green-50\);/);
  assert.doesNotMatch(css, /^\.saved__row--button:hover/m);
  // Rows rendered during a busy flow are disabled immediately (non-empty path).
  const postRenderSyncs = [...app.matchAll(/list\.appendChild\(row\);\s*}\s*syncFlowUI\(\);\s*}/g)].length;
  assert.ok(postRenderSyncs >= 3, `syncFlowUI runs after rows render in all three lists (found ${postRenderSyncs})`);
  assert.match(app, /const cam = \$\("cam-btn"\);\s*const fallback = cam && !cam\.disabled && cam\.offsetParent \? cam : \$\("settings-btn"\) \|\| \$\("assistant-btn"\);/);
  assert.match(app, /!lastTrigger\.disabled/);
  assert.match(app, /if \(flowBusy\) return;\s*stopCamera\(\);/);
  assert.match(app, /function runSampleCheck\(\) \{\s*if \(flowBusy\) return;/);
  assert.match(app, /if \(flowBusy \|\| cameraPending\) return;\s*if \(!prefs\.guideSeen\)/);
  assert.match(app, /function beginFlow\(kind, key, fallback\) \{[\s\S]*?hideQualityGate\(\);[\s\S]*?flowBusy = \{ token, kind, key, fallback \};/);
  assert.match(app, /async function runMatch\(payload\) \{\s*if \(flowBusy\) return;/);
  assert.match(app, /function checkRecord\(record\) \{\s*if \(flowBusy\) return;/);
  assert.match(app, /row\.addEventListener\("click", \(\) => \{\s*if \(flowBusy\) return;/);
  assert.match(app, /\$\("quality-type"\)\?\.addEventListener\("click", \(\) => \{\s*hideQualityGate\(\);\s*pendingOfflineMatch = null;/);
  assert.match(app, /if \(!payload\.product_name && !payload\.registration_no && !payload\.batch_no\) \{\s*pendingOfflineMatch = null;\s*setStatus\(""\);/);
  assert.match(components, /\.btn\[aria-busy="true"\]\[aria-disabled="true"\]\s*\{[^}]*opacity:\s*0\.82;[^}]*cursor:\s*progress;/);
});

test("stale video.play branch stops only its own tracks", () => {
  const playIdx = app.indexOf("await video.play();");
  assert.ok(playIdx > 0);
  const staleSlice = app.slice(playIdx, app.indexOf("video.hidden = false;", playIdx));
  assert.match(staleSlice, /if \(seq !== cameraSeq\) \{\s*for \(const track of media\.getTracks\(\)\) track\.stop\(\);/);
  assert.match(staleSlice, /if \(video\.srcObject === media\) \{\s*video\.srcObject = null;\s*video\.hidden = true;\s*\}/);
  assert.doesNotMatch(staleSlice, /stopCamera\(\)/);
});

test("pending offline match retries once the flow is free", () => {
  assert.match(app, /if \(kind === "scan"\) pendingOfflineMatch = null;/);
  assert.match(app, /function retryPendingOfflineMatch\(\) \{/);
  assert.match(app, /if \(!pending \|\| !appBooted \|\| flowBusy \|\| navigator\.onLine === false\) return;/);
  assert.match(app, /setTimeout\(\(\) => \{\s*if \(navigator\.onLine === false \|\| flowBusy \|\| pendingOfflineMatch !== pending\) return;\s*pendingOfflineMatch = null;\s*runMatch\(pending\);\s*\}, 0\);/);
  assert.match(app, /addEventListener\("online", retryPendingOfflineMatch\);/);
  const endFlowSlice = app.slice(app.indexOf("function endFlow("), app.indexOf("function cancelFlow("));
  assert.match(endFlowSlice, /syncFlowUI\(\);\s*retryPendingOfflineMatch\(\);\s*return true;/);
  const cancelSlice = app.slice(app.indexOf("function cancelFlow("), app.indexOf("function syncFlowUI("));
  assert.doesNotMatch(cancelSlice, /retryPendingOfflineMatch/);
  const resetSlice = app.slice(app.indexOf("function resetScanView("));
  assert.match(resetSlice, /pendingOfflineMatch = null;\s*cancelFlow\(\);/);
});

test("lazy community module tolerates an older shell ctx", () => {
  assert.match(community, /renderListSkeleton\?\.\(list, 3\);/);
  assert.doesNotMatch(community, /[^?]\brenderListSkeleton\(list, 3\);/);
});

test("photo upload failures release the busy flow", () => {
  const uploadSlice = app.slice(app.indexOf('photoInput?.addEventListener("change"'), app.indexOf("/* ---------- Status + form ---------- */"));
  assert.match(uploadSlice, /const token = beginFlow\("scan", "status\.photoPreparing"/);
  assert.match(uploadSlice, /try \{[\s\S]*const dataUrl = await new Promise[\s\S]*\} catch \{[\s\S]*if \(!endFlow\(token\)\) return;[\s\S]*t\("status\.readFailed"/);
});

test("community search typing does not wipe the loading skeleton", () => {
  assert.match(community, /let trendingLoading = false;/);
  const renderSlice = community.slice(community.indexOf("function renderTrending()"), community.indexOf("async function loadTrending"));
  assert.match(renderSlice, /if \(trendingLoading\) return;/);
  assert.match(community, /trendingLoading = true;\s*if \(status\) status\.textContent = t\("community\.loading"/);
  assert.match(community, /if \(seq !== trendingSeq\) return;\s*trendingLoading = false;\s*ctx\.trending = Array\.isArray/);
  assert.match(community, /if \(seq !== trendingSeq\) return;\s*trendingLoading = false;\s*ctx\.trending = \[\];/);
});

test("passport loading state relocalises and clears on render/failure", () => {
  assert.match(passport, /let loading = false;/);
  assert.match(passport, /loading = true;\s*setLoading\(t\("passport\.loading", "Loading…"\)\);/);
  assert.match(passport, /const render = \(p\) => \{\s*loading = false;/);
  assert.match(passport, /catch \{\s*loading = false;\s*missing = true;/);
  assert.match(passport, /else if \(missing\) \{[\s\S]*?\} else if \(loading\) setLoading\(t\("passport\.loading", "Loading…"\)\);/);
});
