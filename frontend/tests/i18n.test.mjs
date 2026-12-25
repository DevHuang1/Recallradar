import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

function loadMaps() {
  const captured = {};
  const context = {
    window: { RRi18n: { register: (lang, data) => { captured[lang] = data; } } },
  };
  vm.createContext(context);
  for (const lang of ["ms", "th", "zh", "fil"]) {
    const source = readFileSync(new URL(`../js/i18n-${lang}.js`, import.meta.url), "utf8");
    vm.runInContext(source, context);
  }
  const pick = (key) => Object.fromEntries(Object.entries(captured).map(([lang, data]) => [lang, data[key]]));
  return { STATIC: pick("static"), DYNAMIC: pick("dynamic"), PLACEHOLDERS: pick("placeholders") };
}

const { STATIC, DYNAMIC, PLACEHOLDERS } = loadMaps();
const placeholders = (value) => [...new Set(value.match(/\{\w+\}/g) || [])].sort().join(",");

test("Tagalog dictionary covers every active web language key", () => {
  for (const lang of ["ms", "zh"]) {
    for (const section of [STATIC, DYNAMIC]) {
      for (const [key, reference] of Object.entries(section[lang])) {
        const translated = section.fil[key];
        assert.equal(typeof translated, "string", `missing fil translation for ${key}`);
        assert.ok(translated.trim().length > 0, `empty fil translation for ${key}`);
        assert.equal(
          placeholders(translated),
          placeholders(reference),
          `placeholder mismatch for ${key}`
        );
      }
    }
  }
});

test("Tagalog placeholders cover every translated input", () => {
  assert.deepEqual(
    Object.keys(PLACEHOLDERS.fil).sort(),
    Object.keys(PLACEHOLDERS.ms).sort()
  );
  for (const [selector, value] of Object.entries(PLACEHOLDERS.fil)) {
    assert.ok(value.trim().length > 0, `empty fil placeholder for ${selector}`);
  }
});

test("Tagalog is wired into the language switchers", () => {
  const app = readFileSync(new URL("../js/app.js", import.meta.url), "utf8");
  assert.match(app, /\["fil", "Tagalog"\]/);
  for (const page of ["about.html", "passport.html", "sources/index.html"]) {
    const html = readFileSync(new URL(`../${page}`, import.meta.url), "utf8");
    assert.match(html, /<option value="fil">Tagalog<\/option>/);
  }
});

test("every frontend t() key exists in every active locale", () => {
  const jsDir = new URL("../js/", import.meta.url);
  const files = [...new Set([
    "app.js",
    "app-community.js",
    "app-assistant.js",
    "app-warning.js",
    "about-page.js",
    "sources-page.js",
    "passport-page.js",
    "status-page.js",
    "tour.js",
  ])];
  const keys = new Set();
  for (const file of files) {
    const source = readFileSync(new URL(file, jsDir), "utf8");
    for (const match of source.matchAll(/\bt\(\s*["']([^"']+)["']/g)) keys.add(match[1]);
  }
  for (const key of [
    "meta.state.fresh",
    "meta.state.aging",
    "meta.state.stale",
    "meta.state.demo",
    "meta.state.unknown",
    "meta.status.ok",
    "meta.status.partial",
    "meta.status.not_configured",
    "meta.status.unknown",
    "sources.status.ok",
    "sources.status.error",
    "sources.status.not_configured",
    "sources.status.stale",
    "sources.status.healthy",
    "sources.status.degraded",
    "areaHelp.gotIt",
    "areaHelp.tour",
    "areaHelp.backToSettings",
    "areaHelp.backToAssistant",
    "areaHelp.community.intro",
    "areaHelp.community.step1",
    "areaHelp.community.step2",
    "areaHelp.community.step3",
    "areaHelp.profile.intro",
    "areaHelp.profile.step1",
    "areaHelp.profile.step2",
    "areaHelp.profile.step3",
    "areaHelp.settings.intro",
    "areaHelp.settings.step1",
    "areaHelp.settings.step2",
    "areaHelp.settings.step3",
    "areaHelp.assistant.intro",
    "areaHelp.assistant.step1",
    "areaHelp.assistant.step2",
    "areaHelp.assistant.step3",
    "tour.community1",
    "tour.community2",
    "tour.community3",
    "tour.profile1",
    "tour.profile2",
    "tour.profile3",
    "ui.check",
    "ui.checking",
    "ui.startingCamera",
    "status.photoPreparing",
    "status.photoChecking",
    "status.captureFailed",
  ]) keys.add(key);
  for (const lang of ["ms", "zh", "fil"]) {
    const missing = [...keys].filter((key) => !(DYNAMIC[lang]?.[key] || STATIC[lang]?.[key]));
    assert.deepEqual(missing, [], `${lang} is missing t() keys: ${missing.join(", ")}`);
  }
});

test("active locales translate every visible static HTML string", () => {
  const allow = new Set([
    "RecallRadar",
    "English",
    "Melayu",
    "Tagalog",
    "About, privacy & terms · RecallRadar",
    "Evidence Passport · RecallRadar",
    "Source health · RecallRadar",
  ]);
  for (const page of ["recall.html", "about.html", "passport.html", "sources/index.html"]) {
    let html = readFileSync(new URL(`../${page}`, import.meta.url), "utf8");
    html = html
      .replace(/<script[\s\S]*?<\/script>/gi, "")
      .replace(/<style[\s\S]*?<\/style>/gi, "")
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/&amp;/g, "&");
    const texts = new Set();
    for (const match of html.matchAll(/>([^<>]+)</g)) {
      const text = match[1].replace(/\s+/g, " ").trim();
      if (text && /[A-Za-z]/.test(text) && text.length > 1 && !allow.has(text)) texts.add(text);
    }
    for (const lang of ["ms", "zh", "fil"]) {
      const missing = [...texts].filter((text) => !STATIC[lang]?.[text]);
      assert.deepEqual(missing, [], `${lang} ${page} missing static strings: ${missing.join(" | ")}`);
    }
  }
});

test("active locale dictionaries keep identical dynamic key coverage", () => {
  const reference = Object.keys(DYNAMIC.ms).sort();
  for (const lang of ["zh", "fil"]) {
    assert.deepEqual(Object.keys(DYNAMIC[lang]).sort(), reference, `${lang} dynamic key drift`);
    assert.deepEqual(Object.keys(STATIC[lang]).sort(), Object.keys(STATIC.ms).sort(), `${lang} static key drift`);
  }
});
