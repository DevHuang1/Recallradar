(() => {
  const fillFreshness = async () => {
    const el = document.querySelector("[data-meta-freshness]");
    if (!el) return;
    try {
      const res = await fetch("/api/meta");
      if (!res.ok) return;
      const meta = await res.json();
      const now = Math.floor(Date.now() / 1000);
      const age = Math.max(0, now - (meta.last_synced_unix || now));
      const state = meta.data_mode === "demo" ? "demo" : age < 86400 ? "fresh" : age < 604800 ? "aging" : "stale";
      const when = !meta.last_synced_unix ? "unknown" : age < 60 ? "just now" : age < 3600 ? `${Math.floor(age / 60)}m ago` : age < 86400 ? `${Math.floor(age / 3600)}h ago` : `${Math.floor(age / 86400)}d ago`;
      el.classList.remove("freshness-fresh", "freshness-aging", "freshness-stale", "freshness-demo", "freshness-unknown", "freshness-unavailable");
      el.classList.add(`freshness-${state}`);
      el.textContent = `${meta.data_mode === "demo" ? "Demo data" : "Official data"} · ${state} · ${meta.record_count} records · ${when}`;
    } catch {}
  };
  fillFreshness();
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }
})();
