(() => {
  // Locale dictionaries live in js/i18n-{ms,th,zh,fil}.js and load on demand
  // via register() below; English is the source-string fallback and needs no file.
  const STATIC = {};
  const DYNAMIC = {};
  const PLACEHOLDERS = {};
  const PLACEHOLDER_SELECTORS = ["#app-search", "#community-search", "#input-name", "#input-reg", "#input-batch"];

  const originals = new WeakMap();
  let lang = "en-SG";
  const loaded = new Set();
  const pending = new Map();

  const base = () => (lang === "ms" ? "ms" : lang === "th" ? "th" : lang === "zh" ? "zh" : lang === "fil" ? "fil" : "");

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
    const map = PLACEHOLDERS[base()] || null;
    const fallbackMap = PLACEHOLDERS.ms || null;
    for (const selector of PLACEHOLDER_SELECTORS) {
      const el = document.querySelector(selector);
      if (!el) continue;
      if (!el.dataset.originalPh) el.dataset.originalPh = el.getAttribute("placeholder") || (fallbackMap && fallbackMap[selector]) || "";
      el.setAttribute("placeholder", map ? map[selector] || (fallbackMap && fallbackMap[selector]) || el.dataset.originalPh : el.dataset.originalPh);
    }
  }

  function apply() {
    document.documentElement.lang = lang === "ms" ? "ms" : lang === "th" ? "th" : lang === "zh" ? "zh-Hans" : lang === "fil" ? "fil" : "en-SG";
    translateText();
    applyPlaceholders();
  }

  function t(key, fallback) {
    const map = DYNAMIC[base()];
    return (map && map[key]) || fallback || key;
  }

  function loadLang(code) {
    if (!code || loaded.has(code)) return Promise.resolve();
    if (pending.has(code)) return pending.get(code);
    const promise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = `/js/i18n-${code}.js`;
      script.addEventListener("load", () => resolve(), { once: true });
      script.addEventListener("error", () => reject(new Error(`i18n load failed: ${code}`)), { once: true });
      document.head.appendChild(script);
    }).finally(() => pending.delete(code));
    pending.set(code, promise);
    return promise;
  }

  function register(code, data) {
    if (data.static) STATIC[code] = data.static;
    if (data.dynamic) DYNAMIC[code] = data.dynamic;
    if (data.placeholders) PLACEHOLDERS[code] = data.placeholders;
    loaded.add(code);
    if (base() === code) {
      apply();
      document.dispatchEvent(new CustomEvent("rri18n:change", { detail: { lang } }));
    }
  }

  function setLang(next) {
    lang = next || "en-SG";
    loadLang(base()).catch(() => {});
    apply();
    document.dispatchEvent(new CustomEvent("rri18n:change", { detail: { lang } }));
  }

  window.RRi18n = { setLang, t, apply, current: () => lang, register };
})();
