// Extracted from frontend/sources/index.html to satisfy CSP script-src 'self'.
(() => {
  const KEY = "recallradar_app_v1";
  let prefs = {};
  try { prefs = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch {}
  const supported = ["ms", "zh", "fil"];
  const lang = supported.includes(prefs.lang) ? prefs.lang : "en-SG";
  const select = document.getElementById("page-lang");
  if (select) {
    select.value = lang;
    select.addEventListener("change", async () => {
      const previous = select.dataset.active || "en-SG";
      const ok = window.RRi18n ? await window.RRi18n.setLang(select.value) : true;
      if (!ok) {
        select.value = previous;
        select.focus();
        return;
      }
      select.dataset.active = select.value;
      prefs.lang = select.value;
      try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch {}
    });
    select.dataset.active = lang;
    const syncSelectLabel = () => {
      select.setAttribute("aria-label", window.RRi18n?.t("settings.language", "Language") ?? "Language");
    };
    syncSelectLabel();
    document.addEventListener("rri18n:change", syncSelectLabel);
  }
  if (window.RRi18n) {
    window.RRi18n.setLang(lang).then((ok) => {
      if (!ok && select) {
        select.value = "en-SG";
        window.RRi18n.setLang("en-SG");
      }
    });
  }
  const listenBtn = document.getElementById("sources-listen");
  if (listenBtn) {
    if (!("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") {
      listenBtn.hidden = true;
    } else {
      listenBtn.addEventListener("click", () => {
        const synth = window.speechSynthesis;
        if (synth.speaking) {
          synth.cancel();
          return;
        }
        const main = document.querySelector("main.doc");
        const text = String((main || document.body).innerText || "").replace(/\s+/g, " ").trim();
        if (!text) return;
        const utterance = new SpeechSynthesisUtterance(text);
        const tag = prefs.lang === "ms" ? "ms-MY" : prefs.lang === "zh" ? "zh-CN" : prefs.lang === "fil" ? "fil-PH" : "en-SG";
        utterance.lang = tag;
        utterance.rate = prefs.speechRate === "slow" ? 0.8 : 1;
        const voices = synth.getVoices?.() || [];
        if (voices.length) {
          const wanted = tag.toLowerCase();
          const prefix = wanted.slice(0, 2);
          const match =
            voices.find((voice) => String(voice.lang || "").replace("_", "-").toLowerCase() === wanted) ||
            voices.find((voice) => String(voice.lang || "").toLowerCase().startsWith(prefix));
          if (match) utterance.voice = match;
        }
        synth.cancel();
        synth.speak(utterance);
      });
    }
  }
})();

(async () => {
  const t = (key, fallback) => window.RRi18n?.t(key, fallback) ?? fallback;
  const fmt = (template, vars) => template.replace(/\{(\w+)\}/g, (_, key) => vars[key] ?? "");
  const localeTag = () => ({ ms: "ms-MY", zh: "zh-CN", fil: "fil-PH" }[window.RRi18n?.current()] || "en-SG");
  const status = document.getElementById("status");
  const list = document.getElementById("list");
  const metaLine = document.getElementById("meta");
  status.textContent = t("sources.loading", "Loading sources…");
  let meta = null;
  let failed = false;
  const render = () => {
    if (failed) {
      status.textContent = navigator.onLine === false
        ? t("offline.sources", "You're offline. Reconnect to see current source health.")
        : t("sources.unavailable", "Source health is unavailable right now.");
      return;
    }
    if (!meta) {
      status.textContent = t("sources.loading", "Loading sources…");
      return;
    }
    status.textContent = "";
    const badge = document.querySelector("[data-meta-freshness]");
    if (badge) badge.textContent = fmt(t("sources.badge", "{n} official records"), { n: meta.record_count.toLocaleString(localeTag()) });
    const manifestStatus = t(`meta.status.${meta.manifest_status || "unknown"}`, meta.manifest_status || "unknown");
    metaLine.textContent = fmt(t("sources.meta", "{n} records · manifest {id} · {status}"), {
      n: meta.record_count.toLocaleString(localeTag()),
      id: meta.manifest_id || "—",
      status: manifestStatus,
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
        ? new Date(src.last_success_unix * 1000).toLocaleDateString(localeTag())
        : t("sources.never", "never");
      detail.textContent = fmt(t("sources.row", "{n} records · {status} · last sync {when}"), {
        n: src.record_count,
        status: t(`sources.status.${src.status}`, src.status),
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
        link.setAttribute("aria-label", `${t("sources.source", "Source")} (${t("link.newTab", "opens in a new tab")})`);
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
