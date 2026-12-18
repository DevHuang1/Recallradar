import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const source = fs.readFileSync(new URL("../frontend/sw.js", import.meta.url), "utf8");
const listeners = new Map();
let online = true;
let cachedResponse = null;
const cache = {
  async put() {},
  async match() { return cachedResponse; },
};
const caches = {
  async open() { return cache; },
  async match() { return cachedResponse; },
  async keys() { return ["recallradar-asean-v20"]; },
  async delete() { return true; },
};
const self = {
  location: { origin: "https://app.test" },
  clients: { claim: async () => {} },
  skipWaiting: async () => {},
  addEventListener(type, handler) { listeners.set(type, handler); },
};
const context = {
  self,
  location: self.location,
  caches,
  URL,
  Headers,
  Request,
  Response,
  console,
  fetch: async () => {
    if (!online) throw new Error("offline");
    return new Response("live", { status: 200 });
  },
  Promise,
  setTimeout,
  clearTimeout,
};
vm.runInNewContext(source, context, { filename: "frontend/sw.js" });

const assetBlock = source.match(/const ASSETS = \[([\s\S]*?)\];/);
assert.ok(assetBlock, "sw.js ASSETS array not found");
const assetPaths = [...assetBlock[1].matchAll(/"([^"]+)"/g)].map((match) => match[1]);
for (const assetPath of assetPaths) {
  const file = new URL(`../frontend${assetPath}`, import.meta.url);
  assert.ok(fs.existsSync(file), `precache asset missing on disk: ${assetPath}`);
}

async function dispatch(url, options = {}) {
  let responsePromise = null;
  const request = new Request(url, options);
  listeners.get("fetch")({
    request,
    respondWith(value) { responsePromise = Promise.resolve(value); },
  });
  return responsePromise;
}

assert.equal(await dispatch("https://app.test/api/record-reports", { method: "POST", body: "{}" }), null);
assert.equal(await dispatch("https://app.test/api/admin/health"), null);
assert.equal(await dispatch("https://other.test/api/recalls"), null);

online = true;
let response = await dispatch("https://app.test/api/recalls");
assert.equal(response.status, 200);
assert.equal(await response.text(), "live");

online = false;
cachedResponse = new Response("cached", { status: 200 });
response = await dispatch("https://app.test/api/recalls");
assert.equal(response.status, 200);
assert.equal(await response.text(), "cached");

console.log("offline service-worker smoke checks passed");
