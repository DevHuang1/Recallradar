(() => {
  const PREFS_KEY = "recallradar_prefs_v1";
  const readPrefs = () => {
    try {
      return JSON.parse(localStorage.getItem(PREFS_KEY) || "{}") || {};
    } catch {
      return {};
    }
  };
  const savePrefs = (patch) => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify({ ...readPrefs(), ...patch }));
    } catch {
      // Private mode or storage disabled.
    }
  };
  const isDark = () => document.body.classList.contains("dark-mode");
  const t = (key, fallback) => window.siteI18n?.t(key) || fallback;
  const apply = (dark) => {
    dark = false; // Dark mode removed: always light.
    document.body.classList.toggle("dark-mode", dark);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document.documentElement.style.colorScheme = dark ? "dark" : "light";
    document.querySelectorAll("[data-theme-toggle]").forEach((button) => {
      if (!button.querySelector("svg")) {
        button.textContent = dark ? t("light", "Light") : t("dark", "Dark");
      }
      button.setAttribute("aria-pressed", String(dark));
      const label = dark ? t("switch_light", "Switch to light theme") : t("switch_dark", "Switch to dark theme");
      button.setAttribute("aria-label", label);
      button.setAttribute("title", label);
    });
  };
  const wire = () => {
    apply(Boolean(readPrefs().dark) || isDark());
    document.querySelectorAll("[data-theme-toggle]").forEach((button) => {
      if (button.dataset.themeReady) return;
      button.dataset.themeReady = "1";
      button.addEventListener("click", () => {
        const dark = !isDark();
        savePrefs({ dark });
        apply(dark);
      });
    });
  };
  /* Fill the shared freshness sub-line (same format as the app topbar). */
  const fillFreshness = async () => {
    const badge = document.querySelector("[data-meta-freshness]");
    if (!badge) return;
    try {
      const res = await fetch("/api/meta");
      if (!res.ok) return;
      const meta = await res.json();
      const now = Math.floor(Date.now() / 1000);
      const age = Math.max(0, now - (meta.last_synced_unix || now));
      const state = meta.data_mode === "demo" ? "demo" : age < 86400 ? "fresh" : age < 604800 ? "aging" : "stale";
      const when = !meta.last_synced_unix ? "unknown" : age < 60 ? "just now" : age < 3600 ? `${Math.floor(age / 60)}m ago` : age < 86400 ? `${Math.floor(age / 3600)}h ago` : `${Math.floor(age / 86400)}d ago`;
      const mode = meta.data_mode === "demo" ? "Demo data" : "Official data";
      badge.classList.remove("freshness-fresh", "freshness-aging", "freshness-stale", "freshness-demo", "freshness-unknown", "freshness-unavailable");
      badge.classList.add(`freshness-${state}`);
      badge.textContent = `${mode} · ${state} · ${meta.record_count} records · ${when}`;
    } catch {}
  };
  fillFreshness();
  /* Bell badge: same on-device unread count as the app topbar. */
  const fillAlertBadge = () => {
    const badge = document.querySelector("[data-alerts-count]");
    if (!badge) return;
    try {
      const alerts = JSON.parse(localStorage.getItem("recallradar_alerts_v1") || "[]");
      const unread = Array.isArray(alerts) ? alerts.filter((a) => !a.read).length : 0;
      badge.textContent = String(unread);
      badge.hidden = unread === 0;
    } catch {}
  };
  fillAlertBadge();
  document.addEventListener("sitelangchange", () => apply(isDark()));
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", wire, { once: true });
  } else {
    wire();
  }
})();
