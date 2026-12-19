(() => {
  // Locale dictionaries live in js/i18n-{ms,th,zh,fil}.js and load on demand
  // via register() below; English is the source-string fallback and needs no file.
  const STATIC = {};
  const DYNAMIC = {};
  const PLACEHOLDERS = {};
  const PLACEHOLDER_SELECTORS = ["#app-search", "#community-search", "#input-name", "#input-reg", "#input-batch"];
  const SUPPORTED = ["en-SG", "ms", "th", "zh", "fil"];

  const originals = new WeakMap();
  let lang = "en-SG";
  const loaded = new Set(["en-SG", "en", ""]);
  const pending = new Map();

  const normalize = (value) => (SUPPORTED.includes(value) ? value : "en-SG");
  const baseFor = (value) => (value === "ms" ? "ms" : value === "th" ? "th" : value === "zh" ? "zh" : value === "fil" ? "fil" : "");
  const base = () => baseFor(lang);

  function translateText() {
    const map = STATIC[base()] || null;
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
      const parent = node.parentElement;
      if (!parent || parent.closest("script, style, textarea, [data-no-i18n]")) continue;
      if (!originals.has(node)) originals.set(node, node.nodeValue);
      const original = originals.get(node);
      const key = original.trim();
      if (!key) continue;
      const translated = map ? map[key] : null;
      if (translated) {
        const lead = original.match(/^\s*/)[0];
        const trail = original.match(/\s*$/)[0];
        node.nodeValue = lead + translated + trail;
      } else {
        node.nodeValue = original;
      }
    }
  }

  function applyPlaceholders() {
    const code = base();
    const map = code ? PLACEHOLDERS[code] || null : null;
    for (const selector of PLACEHOLDER_SELECTORS) {
      const el = document.querySelector(selector);
      if (!el) continue;
      if (!el.dataset.originalPh) el.dataset.originalPh = el.getAttribute("placeholder") || "";
      el.setAttribute("placeholder", (code && map && map[selector]) || el.dataset.originalPh);
    }
  }

  function apply() {
    document.documentElement.lang =
      lang === "ms" ? "ms" : lang === "th" ? "th" : lang === "zh" ? "zh-Hans" : lang === "fil" ? "fil" : "en-SG";
    translateText();
    applyPlaceholders();
  }

  function t(key, fallback) {
    const map = DYNAMIC[base()];
    const translated = map && map[key];
    return translated || fallback || key;
  }

  function loadLang(code) {
    const key = baseFor(code);
    if (!key || loaded.has(key)) return Promise.resolve(true);
    if (pending.has(key)) return pending.get(key);
    const promise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = `/js/i18n-${key}.js`;
      script.addEventListener("load", () => resolve(true), { once: true });
      script.addEventListener("error", () => reject(new Error(`i18n load failed: ${key}`)), { once: true });
      document.head.appendChild(script);
    })
      .then(() => {
        loaded.add(key);
        return true;
      })
      .finally(() => pending.delete(key));
    pending.set(key, promise);
    return promise;
  }

  function register(code, data) {
    if (data.static) STATIC[code] = data.static;
    if (data.dynamic) DYNAMIC[code] = data.dynamic;
    if (data.placeholders) PLACEHOLDERS[code] = data.placeholders;
    loaded.add(code);
    if (base() === code) apply();
  }

  // Resolves true only after the dictionary is available. On failure the
  // current language and document lang stay unchanged.
  async function setLang(next) {
    const desired = normalize(next);
    const code = baseFor(desired);
    if (code && !loaded.has(code)) {
      try {
        await loadLang(desired);
      } catch {
        return false;
      }
    }
    lang = desired;
    apply();
    document.dispatchEvent(new CustomEvent("rri18n:change", { detail: { lang } }));
    return true;
  }

  window.RRi18n = {
    setLang,
    t,
    apply,
    current: () => lang,
    register,
    loadLang,
    isLoaded: (code) => loaded.has(baseFor(normalize(code))),
  };
})();
