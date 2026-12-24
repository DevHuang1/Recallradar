// Pure formatting and freshness helpers shared by the app shell and tests.
export function fmt(template, vars = {}) {
  return String(template).replace(/\{(\w+)\}/g, (_, key) => vars[key] ?? "");
}

export function freshnessState(meta, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (!meta || meta.data_mode === "demo") return "demo";
  const age = Math.max(0, nowSeconds - (meta.last_synced_unix || nowSeconds));
  if (age < 86400) return "fresh";
  if (age < 604800) return "aging";
  return "stale";
}

export function freshnessAge(meta, nowSeconds = Math.floor(Date.now() / 1000)) {
  return Math.max(0, nowSeconds - (meta?.last_synced_unix || nowSeconds));
}
