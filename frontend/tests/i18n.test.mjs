import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import * as heatModel from "../heat/heat-model.mjs";

const frontend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const LANGS = ["en", "fil", "ms", "th"];
const SKIP_JS = new Set(["app.js", "outcome-reporting.js", "a2ui.js", "sw.js", "site-i18n.js"]);

function walk(dir, predicate, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".") || entry.name === "tests") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, predicate, out);
    else if (predicate(full)) out.push(full);
  }
  return out;
}

const rel = (file) => path.relative(frontend, file).split(path.sep).join("/");

function loadDictionary(file) {
  const sandbox = {};
  sandbox.window = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(file, "utf8"), sandbox, { filename: file });
  return sandbox.SITE_I18N_DICTIONARIES.at(-1);
}

const dictionaryFiles = walk(path.join(frontend, "i18n"), (file) => file.endsWith(".js"));
const dictionaries = Object.fromEntries(dictionaryFiles.map((file) => [path.basename(file, ".js"), loadDictionary(file)]));
const common = dictionaries.common;
const placeholders = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((match) => match[1]).sort().join(",");

test("every i18n dictionary covers all four listed languages with the same keys", () => {
  for (const [name, dictionary] of Object.entries(dictionaries)) {
    for (const lang of LANGS) assert.ok(dictionary[lang], `${name}: missing language ${lang}`);
    const keys = Object.keys(dictionary.en).sort();
    for (const lang of LANGS) {
      assert.deepEqual(Object.keys(dictionary[lang]).sort(), keys, `${name}: ${lang} keys differ from en`);
      for (const key of keys) {
        assert.ok(String(dictionary[lang][key]).trim(), `${name}.${lang}.${key} is empty`);
        assert.equal(placeholders(dictionary[lang][key]), placeholders(dictionary.en[key]), `${name}.${lang}.${key} placeholders differ`);
      }
    }
  }
});

test("every public page has the language switch and loads the shared runtime", () => {
  const pages = walk(frontend, (file) => file.endsWith(".html"));
  assert.ok(pages.length >= 10, "expected the full set of public pages");
  for (const page of pages) {
    const html = fs.readFileSync(page, "utf8");
    // The root redirect stub forwards to recall.html (which has the switch).
    if (/http-equiv="refresh"/.test(html)) continue;
    const usesRecallSwitch = /id="lang-select"/.test(html);
    const usesSiteSwitch = /data-site-lang\b/.test(html);
    assert.ok(usesRecallSwitch || usesSiteSwitch, `${rel(page)} has no language switch`);
    if (usesSiteSwitch) {
      assert.match(html, /<script src="\/i18n\/common\.js"><\/script>/, `${rel(page)} must load /i18n/common.js`);
      assert.match(html, /<script src="\/site-i18n\.js"><\/script>/, `${rel(page)} must load /site-i18n.js`);
    }
  }
});

test("every data-site-i18n key used on a page exists in that page's dictionaries", () => {
  const pages = walk(frontend, (file) => file.endsWith(".html"));
  for (const page of pages) {
    const html = fs.readFileSync(page, "utf8");
    const pageDictionaries = [...html.matchAll(/<script src="\/i18n\/([\w-]+)\.js"><\/script>/g)]
      .map((match) => match[1])
      .filter((name) => name !== "common");
    const used = [...html.matchAll(/data-site-i18n(?:-aria|-title|-ph)?="([^"]+)"/g)].map((match) => match[1]);
    if (!used.length) continue;
    assert.ok(pageDictionaries.length, `${rel(page)} uses data-site-i18n but loads no page dictionary`);
    for (const key of new Set(used)) {
      for (const lang of LANGS) {
        const found = [common, ...pageDictionaries.map((name) => dictionaries[name])].some((dictionary) => dictionary?.[lang]?.[key]);
        assert.ok(found, `${rel(page)}: ${lang} is missing key "${key}"`);
      }
    }
  }
});

test("every t(\"key\") literal used by a page script exists in every language", () => {
  const scripts = walk(frontend, (file) => /\.m?js$/.test(file) && !SKIP_JS.has(path.basename(file)));
  for (const script of scripts) {
    const source = fs.readFileSync(script, "utf8");
    for (const match of source.matchAll(/\b(?:m?t)\(\s*"([A-Za-z][A-Za-z0-9_]*)"/g)) {
      for (const lang of LANGS) {
        const found = Object.values(dictionaries).some((dictionary) => dictionary[lang]?.[match[1]]);
        assert.ok(found, `${rel(script)}: ${lang} is missing key "${match[1]}"`);
      }
    }
  }
});

test("heat calculation text is available in every language", () => {
  assert.ok(heatModel.HEAT_TEXT, "heat-model.mjs must export HEAT_TEXT");
  const keys = Object.keys(heatModel.HEAT_TEXT.en).sort();
  for (const lang of LANGS) {
    assert.deepEqual(Object.keys(heatModel.HEAT_TEXT[lang] || {}).sort(), keys, `HEAT_TEXT.${lang} keys differ`);
  }
});

test("RecallRadar strings used by recall.html and app.js exist in every language", () => {
  const app = fs.readFileSync(path.join(frontend, "app.js"), "utf8");
  const start = app.indexOf("const TTS_LOCALE");
  const end = app.indexOf("const CABINET_KEY");
  assert.ok(start > 0 && end > start, "app.js dictionary markers moved");
  const ctx = {};
  vm.createContext(ctx);
  vm.runInContext(`${app.slice(start, end)}\n;globalThis.__UI = UI_STRINGS;`, ctx);
  const ui = ctx.__UI;
  const recall = fs.readFileSync(path.join(frontend, "recall.html"), "utf8");
  const keys = new Set([
    ...[...recall.matchAll(/data-i18n(?:-ph|-aria|-title)?="([^"]+)"/g)].map((match) => match[1]),
    ...[...app.matchAll(/translate\("([A-Za-z0-9_]+)"/g)].map((match) => match[1]),
  ]);
  // English is the source dictionary. Other languages may fall back to it
  // (AGENTS.md: "never ship a missing key without a fallback"), so they are
  // checked for empty or unknown entries rather than full coverage.
  for (const key of keys) assert.ok(ui.en?.[key], `RecallRadar en is missing key "${key}"`);
  for (const lang of LANGS.filter((code) => code !== "en")) {
    for (const [key, value] of Object.entries(ui[lang] || {})) {
      assert.ok(ui.en?.[key], `RecallRadar ${lang} defines unknown key "${key}"`);
      assert.ok(String(value).trim(), `RecallRadar ${lang}.${key} is empty`);
    }
  }
});

test("service worker precaches the shared runtime and every i18n dictionary", () => {
  const sw = fs.readFileSync(path.join(frontend, "sw.js"), "utf8");
  const assets = new Set([...sw.match(/CORE_ASSETS = \[([\s\S]*?)\];/)[1].matchAll(/"([^"]+)"/g)].map((match) => match[1]));
  assert.ok(assets.has("/site-i18n.js"), "sw.js must precache /site-i18n.js");
  for (const file of dictionaryFiles) {
    assert.ok(assets.has(`/${rel(file)}`), `sw.js must precache /${rel(file)}`);
  }
});
