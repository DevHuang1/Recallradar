// Extracted from frontend/about.html to satisfy CSP script-src 'self'.
window.addEventListener("DOMContentLoaded", () => {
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
  const listenBtn = document.getElementById("about-listen");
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
        const text = String((main || document.body).innerText || "")
          .replace(/\s+/g, " ")
          .trim();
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
