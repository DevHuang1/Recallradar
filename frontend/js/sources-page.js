// Extracted from frontend/sources/index.html to satisfy CSP script-src 'self'.
(() => {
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
    })();

(async () => {
      const t = (key, fallback) => window.RRi18n?.t(key, fallback) ?? fallback;
      const fmt = (template, vars) => template.replace(/\{(\w+)\}/g, (_, key) => vars[key] ?? "");
      const status = document.getElementById("status");
      const list = document.getElementById("list");
      const metaLine = document.getElementById("meta");
      status.textContent = t("sources.loading", "Loading sources…");
      let meta = null;
      let failed = false;
      const render = () => {
        if (failed) {
          status.textContent = t("sources.unavailable", "Source health is unavailable right now.");
          return;
        }
        if (!meta) {
          status.textContent = t("sources.loading", "Loading sources…");
          return;
        }
        status.textContent = "";
        const badge = document.querySelector("[data-meta-freshness]");
        if (badge) badge.textContent = fmt(t("sources.badge", "{n} official records"), { n: meta.record_count.toLocaleString() });
        metaLine.textContent = fmt(t("sources.meta", "{n} records · manifest {id} · {status}"), {
          n: meta.record_count.toLocaleString(),
          id: meta.manifest_id || "—",
          status: meta.manifest_status || "unknown",
        });
        list.replaceChildren();
        for (const src of meta.source_coverage || []) {
          const row = document.createElement("div");
          row.className = "saved__row";
          const body = document.createElement("div");
          body.className = "saved__body";
          const name = document.createElement("div");
          name.className = "saved__name";
          name.textContent = src.agency;
          const detail = document.createElement("div");
          detail.className = "saved__meta";
          const when = src.last_success_unix
            ? new Date(src.last_success_unix * 1000).toLocaleDateString()
            : t("sources.never", "never");
          detail.textContent = fmt(t("sources.row", "{n} records · {status} · last sync {when}"), {
            n: src.record_count,
            status: src.status,
            when,
          });
          body.append(name, detail);
          row.appendChild(body);
          if (src.source_url && src.source_url.startsWith("https://")) {
            const link = document.createElement("a");
            link.href = src.source_url;
            link.target = "_blank";
            link.rel = "noopener noreferrer";
            link.textContent = t("sources.source", "Source");
            link.style.fontSize = "var(--text-sm)";
            row.appendChild(link);
          }
          list.appendChild(row);
        }
      };
      document.addEventListener("rri18n:change", render);
      try {
        const res = await fetch("/api/meta");
        if (!res.ok) throw new Error("unavailable");
        meta = await res.json();
        render();
      } catch {
        failed = true;
        render();
      }
    })();
