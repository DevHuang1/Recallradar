import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const registry = JSON.parse(
  readFileSync(new URL("../heat/official-alerts.json", import.meta.url), "utf8")
);

test("official heat and haze registry covers the focus countries", () => {
  const codes = new Set(registry.countries.map((country) => country.code));
  for (const code of ["MY", "SG", "TH", "PH", "ID", "MM", "ASEAN"]) {
    assert.ok(codes.has(code), `missing country ${code}`);
  }
});

test("every country has a name and at least one official link", () => {
  for (const country of registry.countries) {
    assert.ok(country.code);
    assert.ok(country.name);
    assert.ok(Array.isArray(country.links) && country.links.length > 0, country.code);
    for (const link of country.links) {
      assert.ok(link.agency, `${country.code} agency`);
      assert.ok(link.label, `${country.code} label`);
      assert.match(link.url, /^https:\/\//, `${country.code} url`);
    }
  }
});

test("official links are unique", () => {
  const urls = registry.countries.flatMap((country) =>
    country.links.map((link) => link.url)
  );
  assert.equal(new Set(urls).size, urls.length);
});
