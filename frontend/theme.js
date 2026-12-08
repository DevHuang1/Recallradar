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
    document.body.classList.toggle("dark-mode", dark);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    document.documentElement.style.colorScheme = dark ? "dark" : "light";
    document.querySelectorAll("[data-theme-toggle]").forEach((button) => {
      button.textContent = dark ? t("light", "Light") : t("dark", "Dark");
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
  document.addEventListener("sitelangchange", () => apply(isDark()));
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", wire, { once: true });
  } else {
    wire();
  }
})();
