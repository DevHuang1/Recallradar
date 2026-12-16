// Extracted from frontend/about.html to satisfy CSP script-src 'self'.
window.addEventListener("DOMContentLoaded", () => {
      const KEY = "recallradar_app_v1";
      let prefs = {};
      try { prefs = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch {}
      const lang = ["ms", "zh", "th", "fil"].includes(prefs.lang) ? prefs.lang : "en-SG";
      const select = document.getElementById("page-lang");
      if (select) {
        select.value = lang;
        select.addEventListener("change", () => {
          prefs.lang = select.value;
          try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch {}
          window.RRi18n?.setLang(select.value);
        });
      }
      window.RRi18n?.setLang(lang);
    });

(async () => {
      const t = (key, fallback) => window.RRi18n?.t(key, fallback) ?? fallback;
      const fmt = (template, vars) => template.replace(/\{(\w+)\}/g, (_, key) => vars[key] ?? "");
      let count = null;
      const render = () => {
        if (count === null) return;
        const badge = document.querySelector("[data-meta-freshness]");
        if (badge) badge.textContent = fmt(t("about.badge", "{n} official records"), { n: count.toLocaleString() });
      };
      document.addEventListener("rri18n:change", render);
      try {
        const res = await fetch("/api/meta");
        if (!res.ok) return;
        const meta = await res.json();
        count = meta.record_count;
        render();
      } catch {}
    })();
