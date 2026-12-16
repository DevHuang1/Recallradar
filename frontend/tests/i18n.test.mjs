import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const source = readFileSync(new URL("../js/i18n.js", import.meta.url), "utf8");

function loadMaps() {
  const instrumented = source.replace(
    "window.RRi18n = { setLang, t, apply, current: () => lang };",
    "globalThis.__EXPORT = { STATIC, DYNAMIC, PLACEHOLDERS }; window.RRi18n = { setLang, t, apply, current: () => lang };"
  );
  const context = { window: {}, document: { documentElement: {} }, globalThis: null };
  context.globalThis = context;
  vm.createContext(context);
  vm.runInContext(instrumented, context);
  return context.__EXPORT;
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
