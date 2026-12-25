import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const recallHtml = readFileSync(new URL("../recall.html", import.meta.url), "utf8");
const appJs = readFileSync(new URL("../js/app.js", import.meta.url), "utf8");
const swJs = readFileSync(new URL("../sw.js", import.meta.url), "utf8");

test("Choose a photo input opens the gallery picker, not the camera", () => {
  const photoTag = recallHtml.match(/<input[^>]*id="photo"[^>]*>/)?.[0] || "";
  assert.match(photoTag, /type="file"/);
  assert.match(photoTag, /accept="[^"]*image\/\*/);
  // A capture attribute (any value, any case) forces camera capture on mobile.
  assert.doesNotMatch(photoTag, /\bcapture\b/i);
  assert.doesNotMatch(appJs, /setAttribute\(\s*["']capture["']/i);
  assert.doesNotMatch(appJs, /photoInput\.capture\s*=/);
  // The picker itself must only clear the value and click the input.
  const pickerBody = appJs.match(/function openPhotoPicker\(\) \{([\s\S]*?)^  \}/m)?.[1] || "";
  assert.ok(pickerBody.length > 0, "openPhotoPicker body found");
  assert.match(pickerBody, /photoInput\.value = ""/);
  assert.match(pickerBody, /photoInput\.click\(\)/);
  assert.doesNotMatch(pickerBody, /capture/i);
  assert.match(appJs, /photoBtn\?\.addEventListener\("click", openPhotoPicker\)/);
});

test("Start camera still uses getUserMedia and the shell cache is at least v54", () => {
  assert.match(recallHtml, /id="cam-btn"/);
  assert.match(appJs, /getUserMedia\(/);
  assert.match(appJs, /facingMode:\s*\{\s*ideal:\s*"environment"/);
  const cacheVersion = Number(swJs.match(/const CACHE = "recallradar-v(\d+)";/)?.[1]);
  assert.ok(cacheVersion >= 54, `CACHE version >= 54, got ${cacheVersion}`);
});
