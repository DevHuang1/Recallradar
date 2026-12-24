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
      const synth = window.speechSynthesis;
      let pageSpeechToken = 0;
      let idleLabel = listenBtn.textContent.trim();
      const currentVoices = () => {
        try { return synth.getVoices?.() || []; } catch { return []; }
      };
      // Warm the voice list early: mobile engines often return [] at first
      // and only populate after voiceschanged. Cache passively from boot so
      // a later tap can speak synchronously (iOS drops async-delayed speech).
      const rememberVoices = () => currentVoices();
      currentVoices();
      try { synth.addEventListener?.("voiceschanged", rememberVoices); } catch {}
      document.addEventListener("pointerdown", rememberVoices, { once: true });
      const waitForVoices = async () => {
        let voices = currentVoices();
        if (voices.length) return voices;
        await new Promise((resolve) => {
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            try { synth.removeEventListener?.("voiceschanged", onChange); } catch {}
            resolve();
          };
          const onChange = () => { if (currentVoices().length) finish(); };
          try { synth.addEventListener?.("voiceschanged", onChange); } catch {}
          setTimeout(finish, 1200);
        });
        return currentVoices();
      };
      const pickVoice = (voices) => {
        const candidates =
          prefs.lang === "ms" ? ["ms-MY", "ms"]
          : prefs.lang === "zh" ? ["zh-CN", "zh-Hans", "zh"]
          : prefs.lang === "fil" ? ["fil-PH", "fil", "tl-PH", "tl", "en-PH"]
          : ["en-SG", "en"];
        const normalized = voices.map((voice) => ({ voice, lang: String(voice.lang || "").replace("_", "-").toLowerCase() }));
        for (const candidate of candidates) {
          const exact = normalized.find((entry) => entry.lang === candidate.toLowerCase());
          if (exact) return exact.voice;
        }
        for (const candidate of candidates) {
          const prefix = normalized.find((entry) => entry.lang.startsWith(candidate.toLowerCase()));
          if (prefix) return prefix.voice;
        }
        return null;
      };
      const chunkText = (value) => {
        const limit = 180;
        const sentences = String(value).match(/[^.!?。！？]+[.!?。！？]*/g) || [String(value)];
        const chunks = [];
        let current = "";
        for (const sentence of sentences) {
          const piece = sentence.trim();
          if (!piece) continue;
          if (piece.length > limit) {
            if (current) { chunks.push(current); current = ""; }
            for (let i = 0; i < piece.length; i += limit) chunks.push(piece.slice(i, i + limit));
          } else if (!current) current = piece;
          else if (current.length + 1 + piece.length <= limit) current += " " + piece;
          else { chunks.push(current); current = piece; }
        }
        if (current) chunks.push(current);
        return chunks;
      };
      const pageT = (key, fallback) => window.RRi18n?.t(key, fallback) ?? fallback;
      const restoreButton = (label = idleLabel) => { listenBtn.textContent = label; };
      const speakChunks = (chunks, tag, token, voices) => {
        const voice = pickVoice(voices);
        const fail = () => {
          if (token !== pageSpeechToken) return;
          pageSpeechToken += 1;
          if (synth.speaking || synth.paused || synth.pending) {
            try { synth.cancel(); } catch {}
          }
          restoreButton(pageT("listen.failed", "Could not read this aloud. Try again."));
          setTimeout(() => restoreButton(), 3000);
        };
        const speakNext = (index) => {
          if (token !== pageSpeechToken) return;
          if (index >= chunks.length) { restoreButton(); return; }
          const utterance = new SpeechSynthesisUtterance(chunks[index]);
          utterance.lang = tag;
          utterance.rate = prefs.speechRate === "slow" ? 0.8 : 1;
          if (voice) utterance.voice = voice;
          utterance.onstart = () => {
            if (token === pageSpeechToken && index === 0) restoreButton(pageT("listen.stop", "Stop"));
          };
          utterance.onend = () => speakNext(index + 1);
          utterance.onerror = (event) => {
            if (event?.error === "interrupted" || event?.error === "canceled") return;
            fail();
          };
          try {
            // iOS Safari often starts paused; resume() before speak() is the
            // standard workaround and is harmless elsewhere.
            try { synth.resume(); } catch {}
            synth.speak(utterance);
          } catch { fail(); }
        };
        speakNext(0);
      };
      listenBtn.addEventListener("click", () => {
        if (synth.speaking || synth.paused || synth.pending) {
          pageSpeechToken += 1;
          try { synth.cancel(); } catch {}
          restoreButton();
          return;
        }
        idleLabel = listenBtn.textContent.trim();
        const main = document.querySelector("main.doc");
        const text = String((main || document.body).innerText || "").replace(/\s+/g, " ").trim();
        if (!text) return;
        const token = ++pageSpeechToken;
        const tag = prefs.lang === "ms" ? "ms-MY" : prefs.lang === "zh" ? "zh-CN" : prefs.lang === "fil" ? "fil-PH" : "en-SG";
        const chunks = chunkText(text);
        const cached = currentVoices();
        if (cached.length) {
          // Speak synchronously inside the tap when voices are ready; some
          // mobile engines drop speech started after an async delay.
          speakChunks(chunks, tag, token, cached);
        } else {
          waitForVoices().then((voices) => {
            if (token === pageSpeechToken) speakChunks(chunks, tag, token, voices);
          });
        }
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
