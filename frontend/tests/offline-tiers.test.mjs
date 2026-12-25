import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const sw = readFileSync(new URL("../sw.js", import.meta.url), "utf8");
const app = readFileSync(new URL("../js/app.js", import.meta.url), "utf8");
const html = readFileSync(new URL("../recall.html", import.meta.url), "utf8");

test("service worker precaches only the boot shell", () => {
  const block = sw.match(/const ASSETS = \[([\s\S]*?)\];/);
  assert.ok(block, "ASSETS array present");
  const assets = [...block[1].matchAll(/"([^"]+)"/g)].map((match) => match[1]);
  for (const boot of [
    "/recall.html",
    "/css/tokens.css",
    "/css/base.css",
    "/css/components.css",
    "/css/app.css",
    "/js/i18n.js",
    "/js/motion.js",
    "/js/app.js",
    "/js/app-storage.mjs",
    "/js/app-prefs.mjs",
    "/js/app-format.mjs",
    "/js/app-api.mjs",
    "/js/app-speech.mjs",
    "/status/offline.html",
  ]) {
    assert.ok(assets.includes(boot), `boot shell asset precached: ${boot}`);
  }
  for (const lazy of [
    "/js/app-community.js",
    "/js/app-assistant.js",
    "/js/app-warning.js",
    "/js/app-demo.js",
    "/js/i18n-ms.js",
    "/js/i18n-zh.js",
    "/js/i18n-fil.js",
    "/about.html",
    "/sources/index.html",
    "/passport.html",
    "/icons/icon-512.png",
    "/icons/icon-maskable-512.png",
  ]) {
    assert.ok(!assets.includes(lazy), `lazy asset not precached: ${lazy}`);
  }
});

test("service worker degrades gracefully when network and cache both miss", () => {
  assert.doesNotMatch(sw, /Response\.error\(\)/);
  assert.match(sw, /const unavailable = \(request\) => \{/);
  assert.match(sw, /status:\s*503/);
  assert.match(sw, /"Content-Type":\s*"application\/json; charset=utf-8"/);
  const networkFirst = sw.slice(sw.indexOf("const networkFirst"), sw.indexOf("const navigationFallback"));
  assert.match(networkFirst, /return unavailable\(request\);/);
  const cacheFirst = sw.slice(sw.indexOf("const cacheFirst"), sw.indexOf('self.addEventListener("notificationclick"'));
  assert.match(cacheFirst, /try \{[\s\S]*const res = await fetch\(request\);[\s\S]*\} catch \{\s*return unavailable\(request\);/);
});

test("offline tiers: cacheable reads vs online-only mutations", () => {
  for (const cached of ["/api/meta", "/api/recalls", "/api/community/trending"]) {
    assert.ok(sw.includes(cached), `network-first cached read: ${cached}`);
  }
  assert.match(sw, /url\.pathname\.startsWith\("\/api\/"\)\) return;/);
  assert.match(app, /pendingOfflineMatch/);
  assert.match(app, /addEventListener\("online"/);
  assert.match(app, /freshnessState\(meta, now\)/);
  assert.match(html, /type="module" src="\/js\/app\.js"/);
});

test("stale-manifest banner state is wired into the freshness badge", () => {
  assert.match(app, /data-meta-freshness/);
  assert.match(app, /freshness-stale/);
  assert.doesNotMatch(app, /meta\.state\.\$\{state\}/);
  assert.match(app, /badge\.textContent = fmt\(t\("meta\.badge"/);
  assert.match(app, /freshnessAge\(meta, now\)/);
  for (const file of ["i18n-ms.js", "i18n-zh.js", "i18n-fil.js"]) {
    const dict = readFileSync(new URL(`../js/${file}`, import.meta.url), "utf8");
    const badgeLine = dict.match(/"meta\.badge":\s*"([^"]+)"/);
    assert.ok(badgeLine, `${file} has meta.badge`);
    assert.ok(!badgeLine[1].includes("{state}"), `${file} badge has no state word`);
    const unknownLine = dict.match(/"meta\.time\.unknown":\s*"([^"]+)"/);
    assert.equal(unknownLine[1], "—", `${file} has neutral unknown time`);
  }
});
