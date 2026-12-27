import { STORAGE_KEYS } from "./app-storage.mjs";
import {
  COUNTRIES,
  CATEGORY_LABELS,
  loadPrefs,
  savePrefs as persistPrefs,
  categoryLabel as categoryLabelFor,
} from "./app-prefs.mjs";
import { fmt, freshnessState, freshnessAge } from "./app-format.mjs";
import { chunkSpeech, pickSpeechVoice, speechFriendly, speechLocale, speechTranscript, speechVoiceCandidates } from "./app-speech.mjs";
import {
  fetchWithTimeout,
  isValidMeta,
  isValidMatchResponse,
  isValidPassport,
} from "./app-api.mjs";

(() => {
  const $ = (id) => document.getElementById(id);
  const t = (key, fallback) => window.RRi18n?.t(key, fallback) ?? fallback;
  const voiceLang = () => speechLocale(prefs.lang);
  const apiLang = () => (prefs.lang === "en-SG" ? "en" : prefs.lang);
  const SVG_NS = "http://www.w3.org/2000/svg";
  const localeTag = () => ({ ms: "ms-MY", zh: "zh-CN", fil: "fil-PH" }[prefs?.lang] || "en-SG");
  const prefersReducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const scrollBehavior = () => (prefersReducedMotion() ? "auto" : "smooth");
  const appHeader = () => document.querySelector(".app-header");

  function updateHeaderMetrics() {
    const header = appHeader();
    const height = header && header.offsetParent !== null ? Math.round(header.getBoundingClientRect().height) : 0;
    document.documentElement.style.setProperty("--header-h", `${height || 76}px`);
  }

  function scrollToBelowHeader(el, { block = "start", instant = false } = {}) {
    if (!el) return;
    const headerH = appHeader()?.getBoundingClientRect().height || 0;
    const rect = el.getBoundingClientRect();
    let top = rect.top + window.scrollY - headerH - 12;
    if (block === "center") {
      const navH = document.querySelector(".app-nav")?.getBoundingClientRect().height || 0;
      const usable = window.innerHeight - headerH - navH - 24;
      if (rect.height > usable) top = rect.top + window.scrollY - headerH - 12;
      else top = rect.top + window.scrollY - headerH - Math.max(12, (usable - rect.height) / 2) - 12;
    }
    window.scrollTo({
      top: Math.max(0, top),
      behavior: instant || prefersReducedMotion() ? "auto" : "smooth",
    });
  }

  let suggestModel = null;
  let suggestModelPromise = null;
  function loadSuggestModel() {
    if (!suggestModelPromise) {
      suggestModelPromise = import("/suggest-model.mjs")
        .then((model) => {
          suggestModel = model;
          return model;
        })
        .catch(() => {
          suggestModelPromise = null;
          return null;
        });
    }
    return suggestModelPromise;
  }

  const icon = (href, cls = "icon") => {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", cls);
    svg.setAttribute("aria-hidden", "true");
    const use = document.createElementNS(SVG_NS, "use");
    use.setAttribute("href", href);
    svg.appendChild(use);
    return svg;
  };

  const views = {
    scan: $("view-scan"),
    community: $("view-community"),
    profile: $("view-profile"),
  };
  const navItems = [...document.querySelectorAll(".app-nav__item")];
  let lastRoute = "";

  /* ---------- Lazy feature modules (js/app-{community,assistant,warning,demo}.js) ---------- */

  window.RRappModules = window.RRappModules || {};
  const modulePromises = {};
  function ensureModule(name) {
    if (!modulePromises[name]) {
      modulePromises[name] = new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = `/js/app-${name}.js`;
        s.addEventListener("load", () => resolve(window.RRappModules[name]), { once: true });
        s.addEventListener("error", () => reject(new Error(`module load failed: ${name}`)), { once: true });
        document.head.appendChild(s);
      }).catch((err) => {
        delete modulePromises[name];
        showToast(
          navigator.onLine === false
            ? t("offline.feature", "You're offline. Reconnect to use this feature.")
            : t("status.moduleUnavailable", "This feature could not load. Check your connection and try again.")
        );
        throw err;
      });
    }
    return modulePromises[name];
  }

  /* ---------- Preferences ---------- */

  const PREFS_KEY = STORAGE_KEYS.prefs;
  let prefs = loadPrefs(localStorage);
  const categoryLabel = (code) => categoryLabelFor(prefs.lang, code);
  const savePrefs = () => persistPrefs(localStorage, prefs);

  function applyDisplayPrefs() {
    const root = document.documentElement;
    root.classList.toggle("large-text", Boolean(prefs.easyRead));
    root.classList.toggle("text-size-large", prefs.textSize === "large");
    root.classList.toggle("text-size-xlarge", prefs.textSize === "xlarge");
    root.classList.toggle("high-contrast", Boolean(prefs.highContrast));
  }

  applyDisplayPrefs();

  /* ---------- Consent + local memory ---------- */

  const CONSENT_VERSION = 1;
  const CHAT_KEY = STORAGE_KEYS.chat;
  const SHARES_KEY = STORAGE_KEYS.shares;
  const MEMORY_KEY = STORAGE_KEYS.memory;
  const CHAT_LIMIT = 40;
  const consentDecided = () => prefs.consent?.version === CONSENT_VERSION;
  const consentCounts = () => Boolean(prefs.consent?.counts);
  const consentChat = () => Boolean(prefs.consent?.chat);
  let consentPrompt = false;
  let chat = [];
  let shares = {};
  let memory = { topics: {}, lastCategory: "", updated: 0 };

  function loadChat() {
    try {
      const raw = JSON.parse(localStorage.getItem(CHAT_KEY) || "[]");
      if (!Array.isArray(raw)) return [];
      return raw
        .filter((item) => item && (item.role === "user" || item.role === "bot") && typeof item.text === "string")
        .slice(-CHAT_LIMIT);
    } catch {
      return [];
    }
  }

  function persistChat() {
    if (!consentChat()) return;
    try {
      localStorage.setItem(CHAT_KEY, JSON.stringify(chat.slice(-CHAT_LIMIT)));
    } catch {}
  }

  function appendChat(role, text) {
    if (!consentChat()) return;
    const clean = String(text || "").trim().slice(0, 2000);
    if (!clean) return;
    chat.push({ role, text: clean, at: Date.now() });
    chat = chat.slice(-CHAT_LIMIT);
    persistChat();
  }

  function clearChat() {
    chat = [];
    memory = { topics: {}, lastCategory: "", updated: 0 };
    try {
      localStorage.removeItem(CHAT_KEY);
      localStorage.removeItem(MEMORY_KEY);
    } catch {}
  }

  function loadMemory() {
    try {
      const raw = JSON.parse(localStorage.getItem(MEMORY_KEY) || "{}");
      if (!raw || typeof raw !== "object") return { topics: {}, lastCategory: "", updated: 0 };
      return {
        topics: raw.topics && typeof raw.topics === "object" ? raw.topics : {},
        lastCategory: typeof raw.lastCategory === "string" ? raw.lastCategory : "",
        updated: Number(raw.updated) || 0,
      };
    } catch {
      return { topics: {}, lastCategory: "", updated: 0 };
    }
  }

  function persistMemory() {
    if (!consentChat()) return;
    try {
      localStorage.setItem(MEMORY_KEY, JSON.stringify(memory));
    } catch {}
  }

  function noteMemory(message) {
    if (!consentChat()) return;
    const text = String(message || "").toLowerCase();
    const topics = { ...(memory.topics || {}) };
    const bump = (key) => {
      topics[key] = (topics[key] || 0) + 1;
    };
    if (/(scan|imbas|扫描|สแกน)/.test(text)) bump("scan");
    if (/(recall|tarik balik|召回|เรียกคืน)/.test(text)) bump("recall");
    if (/(safe|selamat|ligtas|kaligtasan|安全|ปลอดภัย)/.test(text)) bump("safety");
    if (/(alert|maklum|提醒|แจ้งเตือน|paalala|abiso)/.test(text)) bump("alert");
    if (/(passport|pasport|pasaporte|ebidensya|护照|หนังสือเดินทาง)/.test(text)) bump("passport");
    memory = {
      topics,
      lastCategory: prefs.category || memory.lastCategory || "",
      updated: Date.now(),
    };
    persistMemory();
  }

  function loadShares() {
    try {
      const raw = JSON.parse(localStorage.getItem(SHARES_KEY) || "{}");
      return raw && typeof raw === "object" ? raw : {};
    } catch {
      return {};
    }
  }

  function persistShares() {
    try {
      localStorage.setItem(SHARES_KEY, JSON.stringify(shares));
    } catch {}
  }

  function bumpShare(recordId, name) {
    if (!consentCounts() || !recordId) return;
    const previous = shares[recordId];
    shares[recordId] = {
      name: name || previous?.name || "",
      count: (previous?.count || 0) + 1,
      at: Date.now(),
    };
    persistShares();
  }

  function clearShares() {
    shares = {};
    try {
      localStorage.removeItem(SHARES_KEY);
    } catch {}
  }

  function setConsent(counts, memory) {
    prefs.consent = {
      version: CONSENT_VERSION,
      counts: Boolean(counts),
      chat: Boolean(memory),
      at: Date.now(),
    };
    savePrefs();
    if (!prefs.consent.chat) clearChat();
    if (!prefs.consent.counts) clearShares();
    trendingLoaded = false;
    if (views.community && !views.community.hidden) loadTrending(true);
  }

  /* ---------- Routing ---------- */

  function route() {
    const requested = location.hash.replace("#", "") || "scan";
    const active = views[requested] ? requested : "scan";
    const previousRoute = lastRoute;
    const focused = document.activeElement;
    if (focused instanceof HTMLElement && Object.values(views).some((view) => view.contains(focused))) {
      focused.blur();
    }
    for (const [name, view] of Object.entries(views)) view.hidden = name !== active;
    for (const item of navItems) {
      if (item.dataset.tab === active) item.setAttribute("aria-current", "page");
      else item.removeAttribute("aria-current");
    }
    if (active === "scan" && previousRoute && previousRoute !== "scan" && lastResult) {
      resetScanView({ focus: false });
    }
    if (active !== lastRoute) {
      lastRoute = active;
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      const jump = () => window.scrollTo({ top: 0, behavior: "auto" });
      jump();
      requestAnimationFrame(() => requestAnimationFrame(jump));
      setTimeout(jump, 200);
    }
    if (active !== "scan") stopCamera();
    if (active === "community") {
      ensureModule("community")
        .then((m) => m?.loadTrending())
        .catch(() => {
          const status = $("community-status");
          if (status) {
            status.textContent =
              navigator.onLine === false
                ? t("offline.community", "You're offline. Community trends are not available until you reconnect.")
                : t("community.unavailable", "Community scans are unavailable right now.");
          }
          if ($("community-empty")) $("community-empty").hidden = true;
        });
    }
    if (active === "community" || active === "profile") {
      const area = active;
      setTimeout(() => {
        const view = views[area];
        if (view && !view.hidden) maybeAutoAreaHelp(area, $(`#${area}-help-btn`));
      }, 350);
    }
  }

  addEventListener("hashchange", route);

  // Route links are hash links. Clicking the link for the current route does
  // not fire hashchange, so handle it explicitly: return to the scanner start
  // (or top of the view) instead of silently doing nothing.
  document.addEventListener("click", (event) => {
    const link = event.target instanceof Element ? event.target.closest('a[href^="#"]') : null;
    if (!link) return;
    const href = link.getAttribute("href") || "";
    if (!href.startsWith("#") || href === "#") return;
    const target = href.slice(1);
    if (!views[target]) return;
    event.preventDefault();
    const current = location.hash.replace("#", "") || "scan";
    if (target !== current) {
      location.hash = target;
      return;
    }
    if (target === "scan") {
      if (lastResult || !$("result")?.hidden) resetScanView({ focus: false });
      route();
      window.scrollTo({ top: 0, behavior: "smooth" });
      $("cam-btn")?.focus({ preventScroll: true });
    } else {
      route();
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  });

  /* ---------- Freshness + app meta ---------- */

  function setFreshness(meta) {
    const badge = document.querySelector("[data-meta-freshness]");
    if (!badge) return;
    const now = Math.floor(Date.now() / 1000);
    const age = freshnessAge(meta, now);
    const state = freshnessState(meta, now);
    const when = !meta.last_synced_unix
      ? t("meta.time.unknown", "—")
      : age < 60
        ? t("meta.time.justNow", "just now")
        : age < 3600
          ? fmt(t("meta.time.minutes", "{n}m ago"), { n: Math.floor(age / 60) })
          : age < 86400
            ? fmt(t("meta.time.hours", "{n}h ago"), { n: Math.floor(age / 3600) })
            : fmt(t("meta.time.days", "{n}d ago"), { n: Math.floor(age / 86400) });
    badge.classList.remove("freshness-fresh", "freshness-aging", "freshness-stale", "freshness-demo", "freshness-unknown", "freshness-unavailable");
    badge.classList.add(`freshness-${state}`);
    badge.textContent = fmt(t("meta.badge", "{tag} · {n} records · {when}"), {
      tag: meta.data_mode === "demo" ? t("meta.tag.demo", "Demo data") : t("meta.tag.official", "Official data"),
      n: meta.record_count.toLocaleString(localeTag()),
      when,
    });
    requestAnimationFrame(updateHeaderMetrics);
  }

  let lastMeta = null;

  function renderMeta(meta) {
    setFreshness(meta);
    const appMeta = $("app-meta");
    if (appMeta) {
      appMeta.textContent = fmt(t("meta.summary", "{n} official records from {a} agencies."), {
        n: meta.record_count.toLocaleString(localeTag()),
        a: meta.agencies?.length || 0,
      });
    }
    const asideMeta = $("aside-meta");
    if (asideMeta) {
      asideMeta.textContent = fmt(t("meta.aside", "{n} records · {a} agencies · manifest {status}"), {
        n: meta.record_count.toLocaleString(localeTag()),
        a: meta.agencies?.length || 0,
        status: t(`meta.status.${meta.manifest_status || "unknown"}`, meta.manifest_status || "unknown"),
      });
    }
  }

  async function loadMeta() {
    try {
      const res = await fetchWithTimeout("/api/meta", {}, 15000);
      if (!res.ok) return;
      const data = await res.json();
      if (!isValidMeta(data)) return;
      lastMeta = data;
      renderMeta(lastMeta);
      try {
        const manifest = lastMeta.manifest_id || "";
        const seen = localStorage.getItem(ALERT_MANIFEST_KEY) || "";
        if (manifest && manifest !== seen) {
          localStorage.setItem(ALERT_MANIFEST_KEY, manifest);
          if (prefs.notify && scans.length) scheduleAlertCheck();
        }
      } catch {}
    } catch {}
  }

  document.addEventListener("rri18n:change", () => {
    if (lastMeta) renderMeta(lastMeta);
  });
  document.addEventListener("rri18n:change", renderDemoBanner);

  /* ---------- Saved scans ---------- */

  const SCANS_KEY = STORAGE_KEYS.scans;
  let scans = [];

  function loadScans() {
    try {
      const raw = JSON.parse(localStorage.getItem(SCANS_KEY) || "[]");
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  }

  function persistScans() {
    try {
      localStorage.setItem(SCANS_KEY, JSON.stringify(scans.slice(0, 30)));
    } catch {}
    renderScans();
    syncAlerts();
  }

  function addScan(entry) {
    const key = `${entry.name}|${entry.verdict}`;
    const previous = scans.find((scan) => scan.key === key);
    scans = scans.filter((scan) => scan.key !== key);
    scans.unshift({ ...entry, key, at: Date.now(), count: (previous?.count || 0) + 1 });
    persistScans();
  }

  function markFor(verdict) {
    const mark = document.createElement("span");
    if (verdict === "RED") {
      mark.className = "saved__mark saved__mark--red";
      mark.textContent = "✗";
    } else if (verdict === "AMBER") {
      mark.className = "saved__mark saved__mark--amber";
      mark.textContent = "?";
    } else {
      mark.className = "saved__mark";
      mark.appendChild(icon("/assets/icons.svg#i-unverified"));
    }
    return mark;
  }

  function renderAsideScans() {
    const box = $("aside-scans");
    if (!box) return;
    box.replaceChildren();
    if (!scans.length) {
      const note = document.createElement("p");
      note.className = "aside-note";
      note.textContent = t("aside.noChecks", "No checks yet. Your last three will appear here.");
      box.appendChild(note);
      return;
    }
    for (const scan of scans.slice(0, 3)) {
      const row = document.createElement("div");
      row.className = "aside-scan";
      row.appendChild(markFor(scan.verdict));
      const body = document.createElement("div");
      body.className = "aside-scan__body";
      const name = document.createElement("div");
      name.className = "aside-scan__name";
      name.textContent = scan.name;
      const meta = document.createElement("div");
      meta.className = "aside-scan__meta";
      meta.textContent = [scan.agency, scan.date].filter(Boolean).join(" · ");
      body.append(name, meta);
      row.appendChild(body);
      box.appendChild(row);
    }
  }

  function renderScans() {
    const list = $("saved-list");
    const empty = $("saved-empty");
    if (!list) return;
    list.replaceChildren();
    if (!scans.length) {
      if (empty) empty.hidden = false;
      renderAsideScans();
      return;
    }
    if (empty) empty.hidden = true;
    for (const scan of scans) {
      const row = document.createElement("div");
      row.className = "saved__row";
      row.appendChild(markFor(scan.verdict));

      const body = document.createElement("div");
      body.className = "saved__body";
      const name = document.createElement("div");
      name.className = "saved__name";
      name.textContent = scan.name;
      const meta = document.createElement("div");
      meta.className = "saved__meta";
      meta.textContent = [scan.agency, scan.date, scan.category ? categoryLabel(scan.category) : ""].filter(Boolean).join(" · ") || t("profile.checkedOnDevice", "Checked on this device");
      body.append(name, meta);
      row.appendChild(body);

      const time = document.createElement("span");
      time.className = "saved__meta";
      time.textContent = new Date(scan.at).toLocaleDateString(localeTag());
      row.appendChild(time);

      list.appendChild(row);
    }
    renderAsideScans();
  }

  /* ---------- Alerts ---------- */

  const ALERTS_KEY = STORAGE_KEYS.alerts;
  const ALERT_CHECK_KEY = STORAGE_KEYS.alertCheck;
  const ALERT_MANIFEST_KEY = STORAGE_KEYS.alertManifest;
  let alertCheckScheduled = false;
  function scheduleAlertCheck() {
    if (alertCheckScheduled) return;
    alertCheckScheduled = true;
    try { localStorage.setItem(ALERT_CHECK_KEY, String(Date.now())); } catch {}
    setTimeout(() => checkSavedScans(false), 2500);
  }
  let alerts = [];

  function loadAlerts() {
    try {
      const raw = JSON.parse(localStorage.getItem(ALERTS_KEY) || "[]");
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  }

  function persistAlerts() {
    try {
      localStorage.setItem(ALERTS_KEY, JSON.stringify(alerts.slice(0, 40)));
    } catch {}
    renderBell();
  }

  function syncAlerts() {
    const known = new Set(alerts.map((alert) => alert.key));
    let changed = false;
    for (const scan of scans) {
      if (scan.verdict !== "RED" && scan.verdict !== "AMBER") continue;
      const key = `${scan.name}|${scan.verdict}`;
      if (known.has(key)) continue;
      alerts.unshift({
        key,
        name: scan.name,
        verdict: scan.verdict,
        agency: scan.agency,
        date: scan.date,
        at: Date.now(),
        read: false,
      });
      known.add(key);
      changed = true;
    }
    if (changed) persistAlerts();
    renderBell();
  }

  function renderBell() {
    const dot = $("notif-dot");
    const button = $("notif-btn");
    const unread = alerts.some((alert) => !alert.read);
    if (dot) {
      dot.hidden = !unread;
      dot.setAttribute("aria-hidden", "true");
    }
    if (button) {
      const label = unread
        ? t("nav.notificationsUnread", "Notifications — new alerts")
        : t("nav.notifications", "Notifications");
      button.setAttribute("aria-label", label);
      button.setAttribute("title", label);
    }
  }

  function notifyUser(scan, data) {
    if (!prefs.notify || !("Notification" in window) || Notification.permission !== "granted") return;
    const title = data.verdict === "RED" ? "Recall alert" : "Possible match";
    const body = `${scan.name} · ${data.matched_record?.agency || scan.agency || "Official notice"}`;
    const options = {
      body,
      icon: "/icons/icon-192.png",
      tag: `rr-${scan.name}`,
    };
    try {
      if (navigator.serviceWorker?.controller) {
        navigator.serviceWorker.ready
          .then((registration) => registration.showNotification(title, options))
          .catch(() => {});
      } else {
        const notification = new Notification(title, options);
        notification.onclick = () => {
          window.focus();
          location.hash = "#profile";
          notification.close();
        };
      }
    } catch {}
  }

  async function checkSavedScans(showResult = false) {
    if (!scans.length) {
      if (showResult) showToast(t("toast.noSaved", "No saved products yet."));
      return;
    }
    let changed = false;
    for (const scan of scans) {
      try {
        const res = await fetchWithTimeout(
          "/api/match",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              product_name: scan.name,
              registration_no: scan.registration_no || "",
              batch_no: scan.batch_no || "",
              lang: "en",
            }),
          },
          20000
        );
        if (!res.ok) continue;
        const data = await res.json();
        if (!isValidMatchResponse(data)) continue;
        if (data.verdict !== "RED" && data.verdict !== "AMBER") continue;
        const key = `${scan.name}|${data.verdict}`;
        if (alerts.some((alert) => alert.key === key)) continue;
        alerts.unshift({
          key,
          name: scan.name,
          verdict: data.verdict,
          agency: data.matched_record?.agency || scan.agency,
          date: data.matched_record?.recall_date || scan.date,
          at: Date.now(),
          read: false,
        });
        changed = true;
        notifyUser(scan, data);
      } catch {}
    }
    if (changed) persistAlerts();
    if (showResult) showToast(changed ? t("toast.newAlerts", "New alerts added.") : t("toast.noNewAlerts", "No new alerts."));
  }

  /* ---------- Toast ---------- */

  let toastTimer = null;
  function showToast(message) {
    const toast = $("toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("is-on"), 2400);
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {}
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.cssText = "position:fixed;top:0;left:0;width:1px;height:1px;padding:0;border:0;opacity:0;";
    document.body.appendChild(area);
    const selection = document.getSelection();
    const previous = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;
    let ok = false;
    try {
      area.focus({ preventScroll: true });
      area.select();
      area.setSelectionRange(0, text.length);
      ok = document.execCommand("copy");
    } catch {}
    if (selection && previous) {
      selection.removeAllRanges();
      selection.addRange(previous);
    }
    area.remove();
    return ok;
  }

  /* ---------- Sheets ---------- */

  const layer = $("sheet-layer");
  const sheetTitle = $("sheet-title");
  const sheetBody = $("sheet-body");
  const sheetEl = layer?.querySelector(".sheet");
  const sheetHead = layer?.querySelector(".sheet-head");
  const sheetHandle = $("sheet-handle");
  const sheetHelpBtn = $("sheet-help-btn");
  let lastTrigger = null;
  let closeTimer = null;
  let sheetDrag = null;
  let sheetTouchStart = null;
  let activeSheetKind = "";
  const SHEET_FOCUSABLE =
    'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  function setSheetExpanded(expanded) {
    if (!sheetEl) return;
    sheetEl.classList.toggle("is-expanded", expanded);
    sheetEl.style.height = "";
    requestAnimationFrame(updateSheetShort);
  }

  function sheetBackgroundElements() {
    return [appHeader(), document.querySelector(".app-shell"), $("toast")].filter(Boolean);
  }

  function setSheetBackgroundInert(on) {
    for (const el of sheetBackgroundElements()) {
      if (on) {
        el.setAttribute("inert", "");
        if (el.id !== "toast") el.setAttribute("aria-hidden", "true");
      } else {
        el.removeAttribute("inert");
        if (el.id !== "toast") el.removeAttribute("aria-hidden");
      }
    }
  }

  function sheetFocusable() {
    if (!sheetEl) return [];
    return [...sheetEl.querySelectorAll(SHEET_FOCUSABLE)].filter(
      (el) => !el.hidden && el.getClientRects().length > 0 && el.getAttribute("aria-hidden") !== "true"
    );
  }

  function trapSheetFocus(event) {
    if (tourState) return;
    if (!layer || layer.hidden || !sheetEl) return;
    const list = sheetFocusable();
    if (!list.length) {
      event.preventDefault();
      return;
    }
    const first = list[0];
    const last = list[list.length - 1];
    const active = document.activeElement;
    if (!sheetEl.contains(active)) {
      event.preventDefault();
      first.focus();
      return;
    }
    if (event.shiftKey && active === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function restoreSheetFocus() {
    const cam = $("cam-btn");
    const fallback = cam && !cam.disabled && cam.offsetParent ? cam : $("settings-btn") || $("assistant-btn");
    const usableTrigger =
      lastTrigger &&
      lastTrigger.isConnected &&
      !lastTrigger.hidden &&
      !lastTrigger.disabled &&
      lastTrigger.getClientRects().length > 0;
    const target = usableTrigger ? lastTrigger : fallback;
    lastTrigger = null;
    if (target) target.focus({ preventScroll: true });
  }

  function updateSheetShort() {
    if (!sheetEl) return;
    const maxH = window.visualViewport?.height || window.innerHeight;
    const short =
      !sheetEl.classList.contains("is-expanded") &&
      sheetEl.getBoundingClientRect().height < maxH - 4;
    sheetEl.classList.toggle("is-short", short);
  }

  function resetSheetSize() {
    setSheetExpanded(false);
    sheetEl?.classList.remove("is-dragging");
    sheetDrag = null;
  }

  function startSheetDrag(event) {
    if (!sheetEl || sheetDrag) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const rect = sheetEl.getBoundingClientRect();
    sheetDrag = {
      id: event.pointerId,
      startY: event.clientY,
      startH: rect.height,
      lastH: rect.height,
      moved: false,
      capture: event.currentTarget,
    };
    try {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } catch {}
    sheetEl.classList.add("is-dragging");
    event.preventDefault();
  }

  function onSheetPointerMove(event) {
    if (!sheetDrag || event.pointerId !== sheetDrag.id || !sheetEl) return;
    const maxH = window.visualViewport?.height || window.innerHeight;
    const delta = event.clientY - sheetDrag.startY;
    if (Math.abs(delta) > 4) sheetDrag.moved = true;
    const nextH = Math.max(160, Math.min(maxH, sheetDrag.startH - delta));
    sheetDrag.lastH = nextH;
    sheetEl.style.height = `${nextH}px`;
    const atTop = nextH >= maxH - 1;
    sheetEl.classList.toggle("is-expanded", atTop);
    event.preventDefault();
  }

  function finishSheetDrag(event) {
    if (!sheetDrag || (event && event.pointerId !== sheetDrag.id) || !sheetEl) return;
    const drag = sheetDrag;
    sheetDrag = null;
    sheetEl.classList.remove("is-dragging");
    try {
      drag.capture?.releasePointerCapture?.(drag.id);
    } catch {}
    if (!drag.moved) {
      if (drag.capture === sheetHandle) {
        setSheetExpanded(!sheetEl.classList.contains("is-expanded"));
      } else {
        sheetEl.style.height = "";
      }
      return;
    }
    const maxH = window.visualViewport?.height || window.innerHeight;
    const expand = drag.lastH >= maxH * 0.7 || drag.lastH - drag.startH > 80;
    setSheetExpanded(expand);
  }

  sheetHandle?.addEventListener("pointerdown", startSheetDrag);
  sheetHead?.addEventListener("pointerdown", (event) => {
    if (event.target.closest("button, a, input, textarea, select")) return;
    startSheetDrag(event);
  });
  sheetEl?.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse") return;
    if (!sheetEl.classList.contains("is-short")) return;
    if (event.target.closest("button, a, input, textarea, select")) return;
    if (sheetHandle?.contains(event.target) || sheetHead?.contains(event.target)) return;
    startSheetDrag(event);
  });
  document.addEventListener("pointermove", onSheetPointerMove);
  document.addEventListener("pointerup", finishSheetDrag);
  document.addEventListener("pointercancel", finishSheetDrag);
  addEventListener("resize", updateSheetShort);

  sheetEl?.addEventListener(
    "touchstart",
    (event) => {
      if (event.touches.length !== 1 || sheetEl.scrollTop > 0) {
        sheetTouchStart = null;
        return;
      }
      sheetTouchStart = { y: event.touches[0].clientY };
    },
    { passive: true }
  );
  sheetEl?.addEventListener(
    "touchmove",
    (event) => {
      if (!sheetTouchStart || event.touches.length !== 1) return;
      if (sheetEl.scrollTop > 0) {
        sheetTouchStart = null;
        return;
      }
      const delta = event.touches[0].clientY - sheetTouchStart.y;
      if (delta > 0) event.preventDefault();
    },
    { passive: false }
  );
  sheetHandle?.addEventListener("click", (event) => {
    if (event.detail === 0 && sheetEl) {
      setSheetExpanded(!sheetEl.classList.contains("is-expanded"));
    }
  });
  sheetHandle?.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (sheetEl) setSheetExpanded(!sheetEl.classList.contains("is-expanded"));
    }
  });

  function openSheet(title, build, trigger, kind = "") {
    clearTimeout(closeTimer);
    lastTrigger = trigger || null;
    activeSheetKind = kind;
    if (sheetHelpBtn) sheetHelpBtn.hidden = !(kind === "settings" || kind === "assistant");
    sheetTitle.textContent = title;
    sheetBody.replaceChildren();
    build(sheetBody);
    resetSheetSize();
    window.RRi18n?.apply();
    layer.hidden = false;
    setSheetBackgroundInert(true);
    document.body.classList.add("sheet-open");
    document.body.style.overflow = "hidden";
    requestAnimationFrame(() => {
      if (!document.body.classList.contains("sheet-open")) return;
      layer.classList.add("is-open");
      updateSheetShort();
    });
    layer.querySelector(".sheet-head button[data-close-sheet]")?.focus();
  }

  function closeSheet({ restoreFocus = true } = {}) {
    if (!layer || layer.hidden) return;
    clearTimeout(closeTimer);
    if (consentPrompt) {
      consentPrompt = false;
      if (!consentDecided()) setConsent(false, false);
      showToast(t("consent.declined", "You can change this anytime in Settings."));
      queueTourAfterConsent();
    }
    resetSheetSize();
    layer.classList.remove("is-open");
    if (sheetHelpBtn) sheetHelpBtn.hidden = true;
    document.body.classList.remove("sheet-open");
    document.body.style.overflow = "";
    const reduce = prefersReducedMotion();
    closeTimer = setTimeout(() => {
      layer.hidden = true;
      activeSheetKind = "";
      setSheetBackgroundInert(false);
      if (restoreFocus) restoreSheetFocus();
      else lastTrigger = null;
    }, reduce ? 0 : 340);
  }

  layer?.addEventListener("click", (event) => {
    if (event.target.closest("[data-close-sheet]")) closeSheet();
  });

  addEventListener("keydown", (event) => {
    if (event.key === "Escape" && layer && !layer.hidden) closeSheet();
    if (event.key === "Tab") trapSheetFocus(event);
  });

  sheetHelpBtn?.addEventListener("click", () => {
    const area = activeSheetKind === "assistant" ? "assistant" : "settings";
    openAreaHelp(area, sheetHelpBtn);
  });

  function consentSummary() {
    if (!consentDecided()) return t("consent.notChosen", "Not chosen yet");
    return [
      consentCounts() ? t("consent.countsOn", "Anonymous counts on") : t("consent.countsOff", "Anonymous counts off"),
      consentChat() ? t("consent.chatOn", "Assistant memory on") : t("consent.chatOff", "Assistant memory off"),
    ].join(" · ");
  }

  function consentSwitch(label, checked) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "switch";
    button.setAttribute("role", "switch");
    button.setAttribute("aria-label", label);
    button.setAttribute("aria-checked", String(Boolean(checked)));
    button.addEventListener("click", () => {
      button.setAttribute("aria-checked", String(button.getAttribute("aria-checked") !== "true"));
    });
    return button;
  }

  function buildConsent(body, editing) {
    const firstRun = !consentDecided();
    const intro = document.createElement("p");
    intro.className = "settings-note";
    intro.textContent = t(
      "consent.intro",
      "You decide what RecallRadar keeps. Scanning and checking work either way."
    );
    body.appendChild(intro);

    const countsRow = document.createElement("div");
    countsRow.className = "settings-row";
    const countsLeft = document.createElement("div");
    const countsLabel = document.createElement("div");
    countsLabel.className = "settings-row__label";
    countsLabel.id = "consent-counts-label";
    countsLabel.textContent = t("consent.countsLabel", "Personalisation & anonymous counts");
    const countsNote = document.createElement("div");
    countsNote.className = "settings-note";
    countsNote.id = "consent-counts-note";
    countsNote.textContent = t(
      "consent.countsNote",
      "Use your checks for For you and assistant suggestions. Count scans and shared alerts by product and country — no device ID, no profile."
    );
    countsLeft.append(countsLabel, countsNote);
    const countsSwitch = consentSwitch(countsLabel.textContent, firstRun ? false : consentCounts());
    countsSwitch.setAttribute("aria-labelledby", countsLabel.id);
    countsSwitch.setAttribute("aria-describedby", countsNote.id);
    countsSwitch.removeAttribute("aria-label");
    countsRow.append(countsLeft, countsSwitch);
    body.appendChild(countsRow);

    const chatRow = document.createElement("div");
    chatRow.className = "settings-row";
    const chatLeft = document.createElement("div");
    const chatLabel = document.createElement("div");
    chatLabel.className = "settings-row__label";
    chatLabel.id = "consent-chat-label";
    chatLabel.textContent = t("consent.chatLabel", "Assistant memory");
    const chatNote = document.createElement("div");
    chatNote.className = "settings-note";
    chatNote.id = "consent-chat-note";
    chatNote.textContent = t(
      "consent.chatNote",
      "Keep our conversation on this device so you can review or clear it. The assistant still sees only your current message."
    );
    chatLeft.append(chatLabel, chatNote);
    const chatSwitch = consentSwitch(chatLabel.textContent, firstRun ? false : consentChat());
    chatSwitch.setAttribute("aria-labelledby", chatLabel.id);
    chatSwitch.setAttribute("aria-describedby", chatNote.id);
    chatSwitch.removeAttribute("aria-label");
    chatRow.append(chatLeft, chatSwitch);
    body.appendChild(chatRow);

    const privacy = document.createElement("a");
    privacy.className = "settings-note";
    privacy.href = "/about.html#privacy";
    privacy.target = "_blank";
    privacy.rel = "noopener noreferrer";
    privacy.textContent = t("consent.privacyLink", "Read the privacy note");
    body.appendChild(privacy);

    const save = document.createElement("button");
    save.type = "button";
    save.className = "btn btn--primary btn--block";
    save.textContent = t("consent.save", "Save choices");
    save.addEventListener("click", () => {
      setConsent(countsSwitch.getAttribute("aria-checked") === "true", chatSwitch.getAttribute("aria-checked") === "true");
      consentPrompt = false;
      closeSheet();
      queueTourAfterConsent();
      showToast(t("consent.saved", "Privacy choices saved"));
    });
    body.appendChild(save);

    const dismiss = document.createElement("button");
    dismiss.type = "button";
    dismiss.className = "btn btn--quiet btn--block";
    dismiss.textContent = editing ? t("consent.cancel", "Cancel") : t("consent.notNow", "Not now");
    dismiss.addEventListener("click", () => {
      if (editing) {
        consentPrompt = false;
        closeSheet();
        return;
      }
      setConsent(false, false);
      consentPrompt = false;
      closeSheet();
      queueTourAfterConsent();
      showToast(t("consent.declined", "You can change this anytime in Settings."));
    });
    body.appendChild(dismiss);
  }

  function openConsent(editing = false, trigger = null) {
    consentPrompt = !editing;
    openSheet(t("consent.title", "Your privacy choices"), (body) => buildConsent(body, editing), trigger, "consent");
  }

  function maybeShowConsent() {
    if (consentDecided()) return;
    if (!prefs.tourSeen && !prefs.demo) tourPending = true;
    setTimeout(() => {
      if (!consentDecided() && layer?.hidden) openConsent(false);
    }, 900);
  }

  function buildHelp(body) {
    const intro = document.createElement("p");
    intro.className = "settings-note";
    intro.textContent = t("help.intro", "Choose what you need. These large buttons work at any age.");
    body.appendChild(intro);
    const steps = [];
    const addAction = (label, action) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "btn btn--secondary btn--block";
      button.textContent = label;
      button.addEventListener("click", action);
      body.appendChild(button);
      steps.push(label);
    };
    const goScan = () => {
      if (location.hash !== "#scan") location.hash = "scan";
    };
    addAction(t("help.photo", "Take or choose a photo"), () => {
      goScan();
      closeSheet({ restoreFocus: false });
      openPhotoPicker();
    });
    addAction(t("help.type", "Type the product name"), () => {
      goScan();
      showForm(true);
      closeSheet({ restoreFocus: false });
      setTimeout(() => {
        scrollToBelowHeader(form);
        $("input-name")?.focus({ preventScroll: true });
      }, 120);
    });
    addAction(t("help.sample", "Try a sample check"), () => {
      goScan();
      closeSheet({ restoreFocus: false });
      setTimeout(() => runSampleCheck(), 80);
    });
    addAction(t("help.guide", "Show the 3-step guide"), () => {
      goScan();
      closeSheet({ restoreFocus: false });
      setTimeout(() => {
        setGuide(true, false);
        scrollToBelowHeader(guideCard);
      }, 120);
    });
    addAction(t("help.tour", "Replay the tour"), () => {
      goScan();
      closeSheet({ restoreFocus: false });
      setTimeout(() => startTour(true), 120);
    });
    addAction(t("help.language", "Choose language"), () => {
      closeSheet({ restoreFocus: false });
      openSheet(t("sheet.settings", "Settings"), buildSettings, $("help-btn"), "settings");
    });
    addAction(t("help.textSize", "Make text bigger"), () => {
      const order = ["normal", "large", "xlarge"];
      const next = order[(order.indexOf(prefs.textSize) + 1) % order.length];
      prefs.textSize = next;
      savePrefs();
      applyDisplayPrefs();
      const labels = {
        normal: t("settings.textSizeNormal", "Normal"),
        large: t("settings.textSizeLarge", "Large"),
        xlarge: t("settings.textSizeXLarge", "Extra large"),
      };
      showToast(fmt(t("help.textSizeNow", "Text size: {size}"), { size: labels[next] }));
    });
    addAction(t("help.listen", "Listen to the steps"), () => {
      closeSheet({ restoreFocus: false });
      const text = [
        t("help.intro", "Choose what you need. These large buttons work at any age."),
        ...steps.filter((label) => label !== t("help.listen", "Listen to the steps")),
      ].join(". ");
      speakText(text, {
        onStart: () => showToast(t("guide.speaking", "Reading the steps aloud.")),
        onError: () => showToast(t("listen.unavailable", "Read aloud is not available on this device.")),
      });
    });
    addAction(t("settings.openAll", "Open all settings"), () => {
      closeSheet({ restoreFocus: false });
      openSheet(t("sheet.settings", "Settings"), buildSettings, $("help-btn"), "settings");
    });
  }

  const AREA_HELP_AREAS = ["community", "profile", "settings", "assistant"];
  let areaHelpShownThisSession = false;

  function markAreaHelpSeen(area) {
    if (!AREA_HELP_AREAS.includes(area)) return;
    if (!prefs.areaHelpSeen || typeof prefs.areaHelpSeen !== "object") prefs.areaHelpSeen = {};
    if (!prefs.areaHelpSeen[area]) {
      prefs.areaHelpSeen[area] = true;
      savePrefs();
    }
  }

  function buildAreaHelp(body, area) {
    const content = {
      community: {
        intro: t("areaHelp.community.intro", "Community shows what people near you are checking. No account needed."),
        steps: [
          t("areaHelp.community.step1", "Sort the list: For you, everything, or most alerted first."),
          t("areaHelp.community.step2", "Search by product name or agency."),
          t("areaHelp.community.step3", "Filter by category, then tap a product for details."),
        ],
      },
      profile: {
        intro: t("areaHelp.profile.intro", "Profile is your private cabinet on this device."),
        steps: [
          t("areaHelp.profile.step1", "Every product you check is saved here."),
          t("areaHelp.profile.step2", "Tap a saved product to see its result and evidence again."),
          t("areaHelp.profile.step3", "Clear all my data removes scans and alerts from this device only."),
        ],
      },
      settings: {
        intro: t("areaHelp.settings.intro", "Settings change how the app looks, sounds, and speaks."),
        steps: [
          t("areaHelp.settings.step1", "Choose your country and language."),
          t("areaHelp.settings.step2", "Make text bigger, or turn on easy read and high contrast."),
          t("areaHelp.settings.step3", "Choose reading speed, or turn on automatic reading and browser alerts."),
        ],
      },
      assistant: {
        intro: t("areaHelp.assistant.intro", "Ask RecallRadar questions about your scans and results."),
        steps: [
          t("areaHelp.assistant.step1", "Type your question, or tap the microphone to speak."),
          t("areaHelp.assistant.step2", "Tap a suggestion if you do not know what to ask."),
          t("areaHelp.assistant.step3", "Answers use your checks and the official lists. Memory stays on this device unless you turn it off in Settings."),
        ],
      },
    }[area];
    if (!content) return;
    const card = document.createElement("section");
    card.className = "guide-card";
    const head = document.createElement("div");
    head.className = "guide-card__head";
    const title = document.createElement("h3");
    title.className = "guide-title";
    title.textContent = t("help.title", "Need help?");
    head.appendChild(title);
    card.appendChild(head);
    const intro = document.createElement("p");
    intro.className = "settings-note";
    intro.textContent = content.intro;
    card.appendChild(intro);
    const stepsList = document.createElement("ol");
    stepsList.className = "guide-steps";
    for (const step of content.steps) {
      const item = document.createElement("li");
      item.textContent = step;
      stepsList.appendChild(item);
    }
    card.appendChild(stepsList);
    const actions = document.createElement("div");
    actions.className = "guide-card__actions";
    const addBtn = (label, className, action) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = className;
      button.textContent = label;
      button.addEventListener("click", action);
      actions.appendChild(button);
    };
    if (area === "community" || area === "profile") {
      addBtn(t("areaHelp.tour", "Show step-by-step tour"), "btn btn--primary btn--block", () => {
        const trigger = $(`#${area}-help-btn`);
        closeSheet({ restoreFocus: false });
        setTimeout(() => startTour(true, area, trigger), 120);
      });
    }
    if (area === "settings") {
      addBtn(t("areaHelp.backToSettings", "Back to Settings"), "btn btn--secondary btn--block", () => {
        closeSheet({ restoreFocus: false });
        openSheet(t("sheet.settings", "Settings"), buildSettings, $("settings-btn"), "settings");
      });
    }
    if (area === "assistant") {
      addBtn(t("areaHelp.backToAssistant", "Back to assistant"), "btn btn--secondary btn--block", () => {
        closeSheet({ restoreFocus: false });
        ensureModule("assistant").then((m) => m?.openAssistant($("assistant-btn"))).catch(() => {});
      });
    }
    addBtn(t("areaHelp.gotIt", "Got it"), "btn btn--secondary btn--block", () => closeSheet());
    card.appendChild(actions);
    body.appendChild(card);
  }

  function openAreaHelp(area, trigger) {
    if (!AREA_HELP_AREAS.includes(area)) return false;
    markAreaHelpSeen(area);
    openSheet(t("help.title", "Need help?"), (body) => buildAreaHelp(body, area), trigger || null, `${area}-help`);
    return true;
  }

  function maybeAutoAreaHelp(area, trigger) {
    if (!AREA_HELP_AREAS.includes(area)) return false;
    if (prefs.demo || !consentDecided() || tourState || areaHelpShownThisSession) return false;
    if (prefs.areaHelpSeen?.[area]) return false;
    if (layer && !layer.hidden) return false;
    areaHelpShownThisSession = true;
    openAreaHelp(area, trigger);
    return true;
  }

  function buildSettings(body) {
    const field = document.createElement("div");
    field.className = "field";
    const label = document.createElement("label");
    label.className = "field__label";
    label.htmlFor = "set-country";
    label.textContent = t("settings.country", "Country");
    const select = document.createElement("select");
    select.className = "select";
    select.id = "set-country";
    for (const [code] of COUNTRIES) {
      const option = document.createElement("option");
      option.value = code;
      option.textContent = countryLabel(code);
      option.selected = prefs.country === code;
      select.appendChild(option);
    }
    select.addEventListener("change", () => {
      prefs.country = select.value;
      savePrefs();
      trendingLoaded = false;
      if (views.community && !views.community.hidden) loadTrending(true);
    });
    field.append(label, select);
    body.appendChild(field);

    const lang = document.createElement("div");
    lang.className = "settings-row settings-row--language";
    const langLabel = document.createElement("div");
    langLabel.className = "settings-row__label";
    langLabel.id = "set-language-label";
    langLabel.textContent = t("settings.language", "Language");
    const segmented = document.createElement("div");
    segmented.className = "segmented";
    segmented.id = "set-language";
    segmented.setAttribute("role", "group");
    segmented.setAttribute("aria-labelledby", langLabel.id);
    for (const [code, nativeLabel] of [["en-SG", "English"], ["ms", "Melayu"], ["zh", "中文"], ["fil", "Tagalog"]]) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = nativeLabel;
      button.dataset.lang = code;
      button.setAttribute("aria-pressed", String(prefs.lang === code));
      button.addEventListener("click", async () => {
        if (prefs.lang === code) return;
        const previous = prefs.lang;
        prefs.lang = code;
        const ok = window.RRi18n ? await window.RRi18n.setLang(code) : true;
        if (!ok) {
          prefs.lang = previous;
          savePrefs();
          for (const sibling of segmented.children) {
            sibling.setAttribute("aria-pressed", String(sibling.dataset.lang === previous));
          }
          showToast(t("lang.unavailable", "That language isn't available offline. Reconnect and try again."));
          return;
        }
        savePrefs();
      });
      segmented.appendChild(button);
    }
    lang.append(langLabel, segmented);
    body.appendChild(lang);

    const easyRow = document.createElement("div");
    easyRow.className = "settings-row";
    const easyLeft = document.createElement("div");
    const easyLabel = document.createElement("div");
    easyLabel.className = "settings-row__label";
    easyLabel.id = "easy-read-label";
    easyLabel.textContent = t("guide.easyRead", "Easy read: larger text");
    const easyNote = document.createElement("div");
    easyNote.className = "settings-note";
    easyNote.id = "easy-read-note";
    easyNote.textContent = t("guide.easyNote", "Bigger text and buttons for easier reading.");
    easyLeft.append(easyLabel, easyNote);
    const easySwitch = document.createElement("button");
    easySwitch.type = "button";
    easySwitch.className = "switch";
    easySwitch.setAttribute("role", "switch");
    easySwitch.setAttribute("aria-labelledby", easyLabel.id);
    easySwitch.setAttribute("aria-describedby", easyNote.id);
    easySwitch.setAttribute("aria-checked", String(Boolean(prefs.easyRead)));
    easySwitch.dataset.easySwitch = "";
    easySwitch.addEventListener("click", () => setEasyRead(!prefs.easyRead));
    easyRow.append(easyLeft, easySwitch);
    body.appendChild(easyRow);

    const addChoiceRow = (id, titleText, noteText, options, current, onPick) => {
      const row = document.createElement("div");
      row.className = "settings-row settings-row--language";
      const left = document.createElement("div");
      const label = document.createElement("div");
      label.className = "settings-row__label";
      label.id = `${id}-label`;
      label.textContent = titleText;
      const note = document.createElement("div");
      note.className = "settings-note";
      note.id = `${id}-note`;
      note.textContent = noteText;
      left.append(label, note);
      const group = document.createElement("div");
      group.className = "segmented";
      group.id = id;
      group.setAttribute("role", "group");
      group.setAttribute("aria-labelledby", label.id);
      for (const [value, optionLabel] of options) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = optionLabel;
        button.dataset.value = value;
        button.setAttribute("aria-pressed", String(current === value));
        button.addEventListener("click", () => {
          onPick(value);
          for (const sibling of group.children) sibling.setAttribute("aria-pressed", String(sibling.dataset.value === value));
        });
        group.appendChild(button);
      }
      row.append(left, group);
      body.appendChild(row);
    };

    addChoiceRow(
      "set-text-size",
      t("settings.textSize", "Text size"),
      t("settings.textSizeNote", "Make words easier to read."),
      [
        ["normal", t("settings.textSizeNormal", "Normal")],
        ["large", t("settings.textSizeLarge", "Large")],
        ["xlarge", t("settings.textSizeXLarge", "Extra large")],
      ],
      prefs.textSize,
      (value) => {
        prefs.textSize = value;
        savePrefs();
        applyDisplayPrefs();
      }
    );

    const addToggleRow = (id, titleText, noteText, checked, onToggle) => {
      const row = document.createElement("div");
      row.className = "settings-row";
      const left = document.createElement("div");
      const label = document.createElement("div");
      label.className = "settings-row__label";
      label.id = `${id}-label`;
      label.textContent = titleText;
      const note = document.createElement("div");
      note.className = "settings-note";
      note.id = `${id}-note`;
      note.textContent = noteText;
      left.append(label, note);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "switch";
      button.setAttribute("role", "switch");
      button.setAttribute("aria-labelledby", label.id);
      button.setAttribute("aria-describedby", note.id);
      button.setAttribute("aria-checked", String(Boolean(checked)));
      button.addEventListener("click", () => {
        const next = onToggle();
        button.setAttribute("aria-checked", String(Boolean(next)));
      });
      row.append(left, button);
      body.appendChild(row);
    };

    addToggleRow(
      "set-high-contrast",
      t("settings.highContrast", "High contrast"),
      t("settings.highContrastNote", "Stronger colours and borders."),
      prefs.highContrast,
      () => {
        prefs.highContrast = !prefs.highContrast;
        savePrefs();
        applyDisplayPrefs();
        return prefs.highContrast;
      }
    );

    addToggleRow(
      "set-auto-read",
      t("settings.autoRead", "Read answers aloud automatically"),
      t("settings.autoReadNote", "Reads RED and AMBER results when they appear."),
      prefs.autoRead,
      () => {
        prefs.autoRead = !prefs.autoRead;
        savePrefs();
        return prefs.autoRead;
      }
    );

    addChoiceRow(
      "set-speech-rate",
      t("settings.speechRate", "Reading speed"),
      t("settings.speechRateNote", "Slow reads more clearly for some listeners."),
      [
        ["normal", t("settings.speedNormal", "Normal")],
        ["slow", t("settings.speedSlow", "Slow")],
      ],
      prefs.speechRate,
      (value) => {
        prefs.speechRate = value;
        savePrefs();
      }
    );

    const notifyRow = document.createElement("div");
    notifyRow.className = "settings-row";
    const notifyLeft = document.createElement("div");
    const notifyLabel = document.createElement("div");
    notifyLabel.className = "settings-row__label";
    notifyLabel.id = "notify-label";
    notifyLabel.textContent = t("settings.browserAlerts", "Browser alerts");
    const notifyNote = document.createElement("div");
    notifyNote.className = "settings-note";
    notifyNote.id = "notify-note";
    notifyNote.textContent = t("settings.browserAlertsNote", "While the app is open.");
    notifyLeft.append(notifyLabel, notifyNote);
    const notifySwitch = document.createElement("button");
    notifySwitch.type = "button";
    notifySwitch.className = "switch";
    notifySwitch.setAttribute("role", "switch");
    notifySwitch.setAttribute("aria-labelledby", notifyLabel.id);
    notifySwitch.setAttribute("aria-describedby", notifyNote.id);
    notifySwitch.setAttribute("aria-checked", String(Boolean(prefs.notify)));
    notifySwitch.addEventListener("click", async () => {
      try {
        if (!prefs.notify) {
          if (!("Notification" in window)) {
            showToast(t("settings.noNotifications", "This browser does not support alerts."));
            return;
          }
          const permission = await Notification.requestPermission();
          if (permission !== "granted") {
            showToast(t("settings.alertsNotAllowed", "Alerts were not allowed."));
            return;
          }
        }
        prefs.notify = !prefs.notify;
        savePrefs();
        notifySwitch.setAttribute("aria-checked", String(prefs.notify));
        showToast(prefs.notify ? t("settings.alertsOn", "Browser alerts on") : t("settings.alertsOff", "Browser alerts off"));
      } catch {
        showToast(t("settings.alertsError", "Could not change alerts."));
      }
    });
    notifyRow.append(notifyLeft, notifySwitch);
    body.appendChild(notifyRow);

    const privacyRow = document.createElement("div");
    privacyRow.className = "settings-row";
    const privacyLeft = document.createElement("div");
    const privacyLabel = document.createElement("div");
    privacyLabel.className = "settings-row__label";
    privacyLabel.textContent = t("consent.settingsLabel", "Privacy choices");
    const privacyNote = document.createElement("div");
    privacyNote.className = "settings-note";
    privacyNote.textContent = consentSummary();
    privacyLeft.append(privacyLabel, privacyNote);
    const privacyButton = document.createElement("button");
    privacyButton.type = "button";
    privacyButton.className = "btn btn--secondary";
    privacyButton.textContent = t("consent.review", "Review");
    privacyButton.addEventListener("click", () => openConsent(true, $("settings-btn")));
    privacyRow.append(privacyLeft, privacyButton);
    body.appendChild(privacyRow);

    const demoRow = document.createElement("div");
    demoRow.className = "settings-row";
    const demoLeft = document.createElement("div");
    const demoLabel = document.createElement("div");
    demoLabel.className = "settings-row__label";
    demoLabel.textContent = t("demo.settingsLabel", "Demo profile");
    const demoNote = document.createElement("div");
    demoNote.className = "settings-note";
    demoNote.textContent = prefs.demo
      ? t("demo.loaded", "Sample checks, alerts, chat and settings are loaded.")
      : t("demo.note", "Load real official records with sample history to preview personalisation.");
    demoLeft.append(demoLabel, demoNote);
    const demoButton = document.createElement("button");
    demoButton.type = "button";
    demoButton.className = "btn btn--secondary";
    demoButton.textContent = prefs.demo ? t("demo.removeShort", "Remove") : t("demo.loadShort", "Load");
    let demoArmed = false;
    let demoTimer = null;
    demoButton.addEventListener("click", () => {
      if (prefs.demo) {
        removeDemoProfile();
        return;
      }
      const hasData = scans.length || alerts.length || chat.length || Object.keys(shares).length;
      if (hasData && !demoArmed) {
        demoArmed = true;
        demoButton.textContent = t("demo.confirm", "Tap again to replace");
        clearTimeout(demoTimer);
        demoTimer = setTimeout(() => {
          demoArmed = false;
          demoButton.textContent = t("demo.loadShort", "Load");
        }, 4000);
        return;
      }
      loadDemoProfile();
    });
    demoRow.append(demoLeft, demoButton);
    body.appendChild(demoRow);

    if (scans.length) {
      const check = document.createElement("button");
      check.type = "button";
      check.className = "btn btn--secondary btn--block";
      check.textContent = t("settings.checkSaved", "Check saved products now");
      check.addEventListener("click", () => checkSavedScans(true));
      body.appendChild(check);
    }

    const links = document.createElement("div");
    links.className = "link-list";
    const mine = document.createElement("a");
    mine.href = "#profile";
    mine.textContent = t("settings.myScans", "My scans");
    mine.addEventListener("click", () => closeSheet());
    links.append(mine);
    const android = document.createElement("a");
    android.href = "/downloads/recallradar-latest.apk";
    android.textContent = t("settings.androidApp", "Get the Android app (APK)");
    links.append(android);
    body.appendChild(links);

    const privacy = document.createElement("p");
    privacy.className = "settings-note";
    privacy.textContent = t("settings.privacyNote", "No account. Scans, alerts and preferences stay on this device.");
    body.appendChild(privacy);
  }

  function buildNotifications(body) {
    syncAlerts();
    if (!alerts.length) {
      const empty = document.createElement("div");
      empty.className = "notif-empty";
      empty.appendChild(icon("/assets/sketches.svg#sk-bell", "notif-sketch"));
      empty.appendChild(icon("/assets/icons.svg#i-bell"));
      const title = document.createElement("h3");
      title.textContent = t("notif.noAlerts", "No alerts yet");
      const text = document.createElement("p");
      text.textContent = t("notif.body", "When a product you checked is recalled, it will appear here.");
      const action = document.createElement("a");
      action.className = "btn btn--secondary";
      action.href = "#scan";
      action.textContent = t("notif.scan", "Scan a product");
      action.addEventListener("click", () => closeSheet());
      empty.append(title, text, action);
      body.appendChild(empty);
      return;
    }

    const list = document.createElement("div");
    list.className = "saved";
    for (const alert of alerts) {
      const row = document.createElement("div");
      row.className = "saved__row";
      row.appendChild(markFor(alert.verdict));
      const detail = document.createElement("div");
      detail.className = "saved__body";
      const name = document.createElement("div");
      name.className = "saved__name";
      name.textContent = alert.name;
      const meta = document.createElement("div");
      meta.className = "saved__meta";
      meta.textContent = [
        alert.verdict === "RED" ? t("alerts.onRecall", "On an official recall list") : t("alerts.possible", "Possible match"),
        alert.agency,
        alert.date,
      ].filter(Boolean).join(" · ");
      detail.append(name, meta);
      row.appendChild(detail);
      list.appendChild(row);
    }
    body.appendChild(list);

    for (const alert of alerts) alert.read = true;
    persistAlerts();
  }

  function shareMessage() {
    const result = lastResult;
    if (!result) return t("share.empty", "Check this product on RecallRadar.");
    const verdict = result.verdict === "RED"
      ? t("share.verdict.red", "is on an official recall list")
      : result.verdict === "AMBER"
        ? t("share.verdict.amber", "may match an official recall notice")
        : t("share.verdict.none", "is not on the synced recall lists");
    const url = result.url || `${location.origin}/recall.html`;
    return fmt(t("share.message", "RecallRadar: {name} {verdict}. {url}"), {
      name: result.name,
      verdict,
      url,
    });
  }

  const alertShared = new Set();

  function recordAlertShare() {
    if (!consentCounts() || !lastResult) return;
    const recordId = lastResult.recordId || `name:${lastResult.name.toLowerCase()}`;
    const key = `${recordId}|${prefs.country}`;
    if (alertShared.has(key)) return;
    alertShared.add(key);
    bumpShare(recordId, lastResult.name);
    fetchWithTimeout(
      "/api/community/alert",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          record_id: recordId,
          product_name: lastResult.name,
          agency: lastResult.agency || "",
          category: lastResult.category || prefs.category,
          country: prefs.country,
        }),
      },
      12000
    )
      .then(() => {
        trendingLoaded = false;
        searchTrendingKey = "";
      })
      .catch(() => {});
  }

  function telegramShareUrl(message, primaryUrl) {
    const lines = String(message).split("\n");
    let url = primaryUrl || "";
    if (url) {
      const index = lines.findIndex((line) => line.includes(url));
      if (index >= 0) {
        const cleaned = lines[index].split(url).join("").replace(/[·|]\s*$/, "").trim();
        const labelOnly =
          cleaned.length === 0 ||
          cleaned.length <= 24 && /[:：]?$/.test(cleaned) && !cleaned.toLowerCase().startsWith("recallradar");
        if (labelOnly) lines.splice(index, 1);
        else lines[index] = cleaned;
      }
    }
    const params = new URLSearchParams();
    if (url) params.set("url", url);
    const text = lines.join("\n").trim();
    if (text) params.set("text", text);
    return `https://t.me/share/url?${params.toString()}`;
  }

  function channelLink(name, href, onClick) {
    const link = document.createElement("a");
    link.href = href;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = name;
    link.setAttribute("aria-label", `${name} (${t("link.newTab", "opens in a new tab")})`);
    link.addEventListener("click", onClick);
    return link;
  }

  function addShareReadButton(body, message) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn btn--secondary btn--block";
    button.textContent = t("share.readAloud", "Read message aloud");
    button.addEventListener("click", () => {
      if (speechActive) {
        stopSpeaking();
        return;
      }
      speakText(message, {
        onError: (reason) => {
          showToast(
            reason === "no_voices" || reason === "unsupported" || reason === "empty"
              ? t("listen.unavailable", "Read aloud is not available on this device.")
              : t("share.readFailed", "Could not read the message aloud.")
          );
        },
      });
    });
    body.appendChild(button);
  }

  function buildShare(body) {
    const message = shareMessage();
    const url = lastResult?.url || `${location.origin}/recall.html`;

    const note = document.createElement("p");
    note.className = "settings-note";
    note.textContent = t("share.note", "Send the product name and the official link.");
    body.appendChild(note);

    const list = document.createElement("div");
    list.className = "link-list";
    const links = [
      ["WhatsApp", `https://wa.me/?text=${encodeURIComponent(message)}`],
      ["Telegram", telegramShareUrl(message, url)],
      ["SMS", `sms:?&body=${encodeURIComponent(message)}`],
      ["Email", `mailto:?subject=${encodeURIComponent(t("share.emailSubject", "RecallRadar alert"))}&body=${encodeURIComponent(message)}`],
    ];
    for (const [name, href] of links) list.appendChild(channelLink(name, href, recordAlertShare));
    body.appendChild(list);

    const manual = document.createElement("p");
    manual.className = "settings-note";
    manual.textContent = t("share.manual", "Or select the message below and copy it.");
    body.appendChild(manual);
    const area = document.createElement("textarea");
    area.className = "share-text";
    area.readOnly = true;
    area.rows = 6;
    area.value = message;
    area.setAttribute("aria-label", t("share.manual", "Or select the message below and copy it."));
    area.addEventListener("focus", () => area.select());
    body.appendChild(area);

    const copy = document.createElement("button");
    copy.className = "btn btn--primary btn--block";
    copy.type = "button";
    copy.textContent = t("share.copy", "Copy message");
    copy.addEventListener("click", async () => {
      const ok = await copyText(message);
      if (ok) recordAlertShare();
      showToast(ok ? t("share.copied", "Copied the alert and link") : t("share.copyFailed", "Could not copy."));
      if (!ok) area.focus();
    });
    body.appendChild(copy);
    addShareReadButton(body, message);
  }

  async function shareResult() {
    if (!lastResult) return;
    const message = shareMessage();
    const url = lastResult.url || `${location.origin}/recall.html`;
    if (navigator.share) {
      try {
        await navigator.share({ title: t("share.shareTitle", "RecallRadar"), text: message, url });
        recordAlertShare();
        return;
      } catch (error) {
        if (error?.name === "AbortError") return;
      }
    }
    const ok = await copyText(message);
    if (ok) recordAlertShare();
    showToast(ok ? t("share.copied", "Copied the alert and link") : t("share.copyFailed", "Could not copy."));
    openSheet(t("share.alertOthers", "Alert others"), buildShare, $("v-share"), "share");
  }

  function bundleMessage() {
    const r = lastResult;
    if (!r) return "";
    const lang = ["ms", "zh", "fil"].includes(prefs.lang) ? prefs.lang : "en";
    const labels = {
      en: {
        header: "[OFFICIAL RECALL ALERT — {agency}]",
        regulator: "Regulator",
        product: "Product: {name}",
        reg: "Reg: {value}",
        batch: "Batch: {value}",
        hazard: "Hazard: {value}",
        notice: "Official notice: {url}",
        passport: "Evidence passport: {url}",
        manifest: "Evidence manifest: {id}",
        fallback: "Official summary is not available in this language; the English text is shown.",
      },
      ms: {
        header: "[AMARAN RASMI — {agency}]",
        regulator: "Pengawal selia",
        product: "Produk: {name}",
        reg: "Reg: {value}",
        batch: "Kelompok: {value}",
        hazard: "Bahaya: {value}",
        notice: "Notis rasmi: {url}",
        passport: "Pasport bukti: {url}",
        manifest: "Manifest bukti: {id}",
        fallback: "Ringkasan rasmi belum tersedia dalam Bahasa Melayu; teks Inggeris dipaparkan.",
      },
      zh: {
        header: "[官方召回警告 — {agency}]",
        regulator: "监管机构",
        product: "产品：{name}",
        reg: "注册号：{value}",
        batch: "批号：{value}",
        hazard: "危害：{value}",
        notice: "官方公告：{url}",
        passport: "证据护照：{url}",
        manifest: "证据清单：{id}",
        fallback: "官方摘要暂无中文版本，以下为英文原文。",
      },
      fil: {
        header: "[OPISYAL NA BABALA NG RECALL — {agency}]",
        regulator: "Regulator",
        product: "Produkto: {name}",
        reg: "Rehistro: {value}",
        batch: "Batch: {value}",
        hazard: "Panganib: {value}",
        notice: "Opisyal na abiso: {url}",
        passport: "Pasaporte ng ebidensya: {url}",
        manifest: "Manifest ng ebidensya: {id}",
        fallback: "Wala pang nasuring salin sa Filipino ang opisyal na buod; English ang ipinapakita.",
      },
    }[lang];
    const lines = [fmt(labels.header, { agency: r.agency || labels.regulator }), fmt(labels.product, { name: r.name })];
    const ids = [];
    if (r.registration) ids.push(fmt(labels.reg, { value: r.registration }));
    if (r.batch) ids.push(fmt(labels.batch, { value: r.batch }));
    if (r.hazard) ids.push(fmt(labels.hazard, { value: r.hazard }));
    if (ids.length) lines.push(ids.join(" · "));
    if (r.summaryFallback) lines.push(labels.fallback);
    if (r.text) lines.push(r.text);
    if (r.url) lines.push(fmt(labels.notice, { url: r.url }));
    if (r.passportUrl) lines.push(fmt(labels.passport, { url: r.passportUrl }));
    if (r.manifest) lines.push(fmt(labels.manifest, { id: r.manifest }));
    if (!r.url && !r.passportUrl) lines.push(`${location.origin}/recall.html`);
    return lines.join("\n");
  }

  function buildBundleShare(body, message) {
    const note = document.createElement("p");
    note.className = "settings-note";
    note.textContent = t("share.bundleSheetNote", "Send the full alert with the official link and evidence passport.");
    body.appendChild(note);

    const links = document.createElement("div");
    links.className = "link-list";
    const url = lastResult?.url || lastResult?.passportUrl || `${location.origin}/recall.html`;
    const channels = [
      ["WhatsApp", `https://wa.me/?text=${encodeURIComponent(message)}`],
      ["Telegram", telegramShareUrl(message, url)],
      ["SMS", `sms:?&body=${encodeURIComponent(message)}`],
      ["Email", `mailto:?subject=${encodeURIComponent(t("share.bundleEmailSubject", "RecallRadar recall alert"))}&body=${encodeURIComponent(message)}`],
    ];
    for (const [name, href] of channels) links.appendChild(channelLink(name, href, recordAlertShare));
    body.appendChild(links);

    const copy = document.createElement("button");
    copy.type = "button";
    copy.className = "btn btn--primary btn--block";
    copy.textContent = t("share.copy", "Copy message");
    body.appendChild(copy);
    addShareReadButton(body, message);

    const manual = document.createElement("p");
    manual.className = "settings-note";
    manual.textContent = t("share.bundleManual", "Or select the message below and copy it.");
    body.appendChild(manual);
    const area = document.createElement("textarea");
    area.className = "share-text";
    area.readOnly = true;
    area.rows = 8;
    area.value = message;
    area.setAttribute("aria-label", t("share.bundleManual", "Or select the message below and copy it."));
    area.addEventListener("focus", () => area.select());
    body.appendChild(area);

    copy.addEventListener("click", async () => {
      const ok = await copyText(message);
      if (ok) recordAlertShare();
      showToast(ok ? t("share.bundleCopied", "Copied the alert with the official link and evidence passport.") : t("share.copyFailed", "Could not copy."));
      if (!ok) area.focus();
    });
  }

  async function shareBundle() {
    if (!lastResult) return;
    if (!lastResult.passportUrl && lastResult.passportPromise) {
      await Promise.race([
        lastResult.passportPromise.catch(() => null),
        new Promise((resolve) => setTimeout(resolve, 1800)),
      ]);
    }
    const message = bundleMessage();
    if (navigator.share) {
      try {
        await navigator.share({ title: t("share.bundleTitle", "RecallRadar recall alert"), text: message });
        recordAlertShare();
        return;
      } catch (error) {
        if (error?.name === "AbortError") return;
      }
    }
    const ok = await copyText(message);
    if (ok) {
      recordAlertShare();
      showToast(t("share.bundleCopied", "Copied the alert with the official link and evidence passport."));
      return;
    }
    openSheet(t("share.bundle", "Share alert + evidence"), (body) => buildBundleShare(body, message), $("v-bundle"), "bundle");
  }

  /* ---------- Community (shared state; lazy js/app-community.js) ---------- */

  const COUNTRY_NAMES = Object.fromEntries(COUNTRIES.map(([code, name]) => [code, name]));
  const COUNTRY_NAMES_ZH = { SG: "新加坡", MY: "马来西亚", PH: "菲律宾" };
  const COUNTRY_NAMES_FIL = { SG: "Singapore", MY: "Malaysia", PH: "Pilipinas" };
  const COUNTRY_NAMES_MS = { SG: "Singapura", MY: "Malaysia", PH: "Filipina" };
  const countryLabel = (code) =>
    prefs.lang === "zh"
      ? COUNTRY_NAMES_ZH[code] || COUNTRY_NAMES[code] || code
      : prefs.lang === "fil"
        ? COUNTRY_NAMES_FIL[code] || COUNTRY_NAMES[code] || code
        : prefs.lang === "ms"
          ? COUNTRY_NAMES_MS[code] || COUNTRY_NAMES[code] || code
          : COUNTRY_NAMES[code] || code;
  let trending = [];
  let trendingLoaded = false;

  function loadTrending(force = false) {
    ensureModule("community").then((m) => m?.loadTrending(force)).catch(() => {});
  }

  function topValue(values) {
    const counts = new Map();
    for (const value of values) counts.set(value, (counts.get(value) || 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || "";
  }
  /* ---------- Hero + categories ---------- */

  const heroSlides = [...document.querySelectorAll(".hero-slide")];
  const heroDots = [...document.querySelectorAll(".hero-dot")];
  const hero = $("hero");
  const heroControls = document.querySelector(".hero-controls");
  const heroPauseBtn = $("hero-pause");
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let heroIndex = 0;
  let heroTimer = null;
  let heroManualPaused = false;
  let heroHovered = false;
  let heroFocused = false;

  function renderHeroLabels() {
    const dotLabels = [
      t("hero.dot1", "Instruction 1: How to Scan"),
      t("hero.dot2", "Instruction 2: Check the batch"),
      t("hero.dot3", "Instruction 3: Act on the result"),
    ];
    heroDots.forEach((dot, i) => {
      dot.setAttribute("aria-label", dotLabels[i] || dotLabels[0]);
      dot.setAttribute("aria-pressed", String(i === heroIndex));
      dot.tabIndex = i === heroIndex ? 0 : -1;
    });
    heroSlides.forEach((slide, i) => {
      slide.setAttribute("aria-label", fmt(t("hero.slideOf", "{n} of {total}"), { n: i + 1, total: heroSlides.length }));
    });
    if (heroPauseBtn) {
      heroPauseBtn.setAttribute("aria-pressed", String(heroManualPaused));
      const label = heroManualPaused ? t("hero.play", "Play") : t("hero.pause", "Pause");
      heroPauseBtn.textContent = label;
      heroPauseBtn.setAttribute("aria-label", heroManualPaused ? t("hero.playAria", "Play carousel") : t("hero.pauseAria", "Pause carousel"));
    }
  }

  function showHero(index) {
    if (!heroSlides.length) return;
    heroIndex = (index + heroSlides.length) % heroSlides.length;
    heroSlides.forEach((slide, i) => {
      const active = i === heroIndex;
      slide.classList.toggle("is-active", active);
      slide.setAttribute("aria-hidden", String(!active));
      if ("inert" in slide) slide.inert = !active;
      else if (active) slide.removeAttribute("inert");
      else slide.setAttribute("inert", "");
    });
    heroDots.forEach((dot, i) => {
      const active = i === heroIndex;
      dot.classList.toggle("is-active", active);
      dot.setAttribute("aria-pressed", String(active));
      dot.tabIndex = active ? 0 : -1;
    });
  }

  function stopHero() {
    if (heroTimer) {
      clearInterval(heroTimer);
      heroTimer = null;
    }
  }

  function syncHero() {
    const shouldPause =
      reduceMotion.matches ||
      heroManualPaused ||
      heroHovered ||
      heroFocused ||
      document.hidden ||
      heroSlides.length < 2;
    if (shouldPause) {
      stopHero();
      return;
    }
    if (heroTimer) return;
    heroTimer = setInterval(() => showHero(heroIndex + 1), 5200);
  }

  function startHero() {
    syncHero();
  }

  for (const dot of heroDots) {
    dot.addEventListener("click", () => {
      showHero(Number(dot.dataset.dot) || 0);
      syncHero();
    });
  }
  heroDots.forEach((dot, i) => {
    dot.addEventListener("keydown", (event) => {
      let next = null;
      if (event.key === "ArrowRight") next = i + 1;
      else if (event.key === "ArrowLeft") next = i - 1;
      else if (event.key === "Home") next = 0;
      else if (event.key === "End") next = heroDots.length - 1;
      if (next === null) return;
      event.preventDefault();
      showHero(next);
      heroDots[heroIndex]?.focus();
    });
  });
  heroPauseBtn?.addEventListener("click", () => {
    heroManualPaused = !heroManualPaused;
    renderHeroLabels();
    syncHero();
  });
  const setHeroHovered = (inside) => {
    heroHovered = inside;
    syncHero();
  };
  const setHeroFocused = (inside) => {
    heroFocused = inside;
    syncHero();
  };
  for (const zone of [hero, heroControls].filter(Boolean)) {
    zone.addEventListener("mouseenter", () => setHeroHovered(true));
    zone.addEventListener("mouseleave", () => setHeroHovered(false));
    zone.addEventListener("focusin", () => setHeroFocused(true));
    zone.addEventListener("focusout", (event) => {
      const next = event.relatedTarget;
      if (!next || (!hero?.contains(next) && !heroControls?.contains(next))) setHeroFocused(false);
    });
  }
  reduceMotion.addEventListener?.("change", syncHero);
  document.addEventListener("visibilitychange", syncHero);
  renderHeroLabels();
  showHero(0);

  const catTiles = [...document.querySelectorAll(".cat-tile")];
  function renderCatTiles() {
    for (const tile of catTiles) {
      tile.setAttribute("aria-pressed", String((tile.dataset.category || "") === prefs.category));
    }
    loadHomeRecalls();
  }
  for (const tile of catTiles) {
    tile.addEventListener("click", () => {
      prefs.category = tile.dataset.category;
      savePrefs();
      renderCatTiles();
      renderChips();
      trendingLoaded = false;
      if (views.community && !views.community.hidden) loadTrending(true);
      openCategorySheet(prefs.category, tile);
    });
  }

  function renderListSkeleton(list, rows = 3) {
    if (!list) return;
    const wrap = document.createElement("div");
    wrap.className = "saved__skeleton";
    wrap.setAttribute("aria-hidden", "true");
    for (let i = 0; i < rows; i++) {
      const line = document.createElement("span");
      line.className = "skeleton saved__skeleton-line";
      wrap.appendChild(line);
    }
    list.replaceChildren(wrap);
  }

  let homeRecallsSeq = 0;
  async function loadHomeRecalls() {
    const list = $("home-recalls");
    if (!list) return;
    const status = $("home-recalls-status");
    const tag = $("home-recalls-tag");
    const seq = ++homeRecallsSeq;
    if (tag) {
      tag.hidden = !prefs.category;
      tag.textContent = prefs.category ? categoryLabel(prefs.category) : "";
    }
    if (status) status.textContent = t("home.loading", "Loading recalls…");
    list.setAttribute("aria-busy", "true");
    renderListSkeleton(list, 3);
    const params = new URLSearchParams();
    params.set("limit", "4");
    if (prefs.category) params.set("category", prefs.category);
    try {
      const res = await fetchWithTimeout(`/api/recalls?${params}`, {}, 15000);
      if (!res.ok) throw new Error("unavailable");
      const rows = await res.json();
      if (seq !== homeRecallsSeq) return;
      list.removeAttribute("aria-busy");
      list.replaceChildren();
      if (!rows.length) {
        if (status) status.textContent = t("home.empty", "No official recalls in this category yet.");
        return;
      }
      if (status) status.textContent = "";
      for (const record of rows) {
        const row = document.createElement("button");
        row.type = "button";
        row.className = "saved__row saved__row--button";
        const body = document.createElement("div");
        body.className = "saved__body";
        const name = document.createElement("div");
        name.className = "saved__name";
        name.textContent = record.product_name || "Unnamed product";
        const meta = document.createElement("div");
        meta.className = "saved__meta";
        meta.textContent = [record.agency, record.recall_date].filter(Boolean).join(" · ");
        body.append(name, meta);
        row.appendChild(body);
        if (record.category) {
          const cat = document.createElement("span");
          cat.className = "tag";
          cat.textContent = categoryLabel(record.category);
          row.appendChild(cat);
        }
        row.addEventListener("click", () => {
          if (flowBusy) return;
          if ($("result") && !$("result").hidden) resetScanView({ focus: false });
          location.hash = "#scan";
          clearFormError();
          showForm(true);
          $("ocr-note").hidden = true;
          syncFieldAria();
          $("input-name").value = record.product_name || "";
          $("input-reg").value = record.registration_no || "";
          $("input-batch").value = record.batch_no || "";
          setStatus("");
          runMatch({
            product_name: record.product_name || "",
            registration_no: record.registration_no || "",
            batch_no: record.batch_no || "",
          });
        });
        list.appendChild(row);
      }
      syncFlowUI();
    } catch {
      if (seq !== homeRecallsSeq) return;
      list.removeAttribute("aria-busy");
      list.replaceChildren();
      if (status) {
        status.textContent =
          navigator.onLine === false
            ? t("offline.recalls", "You're offline. Saved scans still work; reconnect for official recalls.")
            : t("home.unavailable", "Recalls are unavailable right now.");
      }
    }
  }

  /* ---------- Search ---------- */

  let activeVoiceRecognition = null;
  let activeVoiceButton = null;

  function setVoicePressed(button, pressed) {
    if (button) button.setAttribute("aria-pressed", String(pressed));
  }

  function stopListening() {
    const recognition = activeVoiceRecognition;
    const button = activeVoiceButton;
    activeVoiceRecognition = null;
    activeVoiceButton = null;
    if (recognition) {
      recognition.onstart = null;
      recognition.onresult = null;
      recognition.onerror = null;
      recognition.onend = null;
      try {
        recognition.abort();
      } catch {}
    }
    setVoicePressed(button, false);
  }

  function attachVoice(button, input, onDone) {
    if (!button || !input) return;
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    button.hidden = false;
    setVoicePressed(button, false);
    if (!SpeechRecognition) {
      // Fallback for browsers without the Web Speech API (e.g. Firefox,
      // Samsung Internet on some devices, older iOS): focus the field so the
      // mobile keyboard's built-in microphone dictation can be used.
      button.addEventListener("click", () => {
        input.focus();
        showToast(
          t(
            "voice.keyboardFallback",
            "Voice typing isn't available in this browser. Tap the field and use your keyboard's microphone instead."
          )
        );
      });
      return;
    }
    button.addEventListener("click", () => {
      const sameButton = activeVoiceButton === button;
      stopListening();
      if (sameButton) return;
      const candidates = speechVoiceCandidates(prefs.lang);
      let committed = false;
      const startWith = (candidateIndex) => {
        const recognition = new SpeechRecognition();
        recognition.lang = candidates[candidateIndex] || voiceLang();
        recognition.interimResults = true;
        recognition.continuous = false;
        recognition.maxAlternatives = 1;
        const finish = () => {
          if (activeVoiceRecognition === recognition) {
            activeVoiceRecognition = null;
            activeVoiceButton = null;
          }
          setVoicePressed(button, false);
        };
        recognition.onstart = () => {
          activeVoiceRecognition = recognition;
          activeVoiceButton = button;
          setVoicePressed(button, true);
          showToast(t("voice.listening", "Listening…"));
        };
        recognition.onresult = (event) => {
          const { text, hasFinal } = speechTranscript(event.results);
          if (!text) return;
          input.value = text;
          if (hasFinal && !committed) {
            committed = true;
            onDone?.(text);
            try {
              recognition.stop();
            } catch {}
          }
        };
        recognition.onend = finish;
        recognition.onerror = (event) => {
          const code = event?.error || "";
          finish();
          if (code === "aborted") return;
          if (code === "language-not-supported" && candidateIndex + 1 < candidates.length) {
            startWith(candidateIndex + 1);
            return;
          }
          const messages = {
            "voice.denied":
              "Microphone access was blocked. Allow microphone in your browser settings, or use the keyboard microphone.",
            "voice.noMic": "No microphone was found on this device. Use the keyboard microphone instead.",
            "voice.network":
              "Voice recognition needs an internet connection in this browser. Check your connection and try again.",
            "voice.langUnsupported":
              "This language isn't supported for voice typing in this browser. Try English, or use the keyboard microphone.",
            "voice.hearFailed": "Could not hear that. Try again.",
          };
          const key =
            code === "not-allowed" || code === "service-not-allowed"
              ? "voice.denied"
              : code === "audio-capture"
                ? "voice.noMic"
                : code === "network"
                  ? "voice.network"
                  : code === "language-not-supported"
                    ? "voice.langUnsupported"
                    : "voice.hearFailed";
          showToast(t(key, messages[key]));
        };
        activeVoiceRecognition = recognition;
        activeVoiceButton = button;
        try {
          recognition.start();
        } catch {
          finish();
        }
      };
      startWith(0);
    });
  }

  let searchTrending = [];
  let searchTrendingKey = "";

  async function ensureSearchTrending() {
    const key = `${prefs.country}|${prefs.category}`;
    if (searchTrendingKey === key) return;
    searchTrending = [];
    searchTrendingKey = "";
    const params = new URLSearchParams();
    params.set("country", prefs.country);
    if (prefs.category) params.set("category", prefs.category);
    params.set("limit", "10");
    try {
      const res = await fetchWithTimeout(`/api/community/trending?${params}`, {}, 15000);
      if (!res.ok) return;
      const rows = await res.json();
      searchTrending = Array.isArray(rows) ? rows : [];
      searchTrendingKey = key;
    } catch {}
  }

  function checkRecord(record) {
    if (flowBusy) return;
    closeSheet({ restoreFocus: false });
    if ($("result") && !$("result").hidden) resetScanView({ focus: false });
    location.hash = "#scan";
    clearFormError();
    showForm(true);
    $("ocr-note").hidden = true;
    syncFieldAria();
    $("input-name").value = record.product_name || "";
    $("input-reg").value = record.registration_no || "";
    $("input-batch").value = record.batch_no || "";
    setStatus("");
    runMatch({
      product_name: record.product_name || "",
      registration_no: record.registration_no || "",
      batch_no: record.batch_no || "",
    });
  }

  async function buildCategory(body, category) {
    const intro = document.createElement("p");
    intro.className = "settings-note";
    intro.textContent = t("category.intro", "Official recalls in this category. Tap one to check it.");
    const status = document.createElement("p");
    status.className = "status-msg";
    status.setAttribute("role", "status");
    status.textContent = t("category.loading", "Loading recalls…");
    const list = document.createElement("div");
    list.className = "saved saved--card";
    body.append(intro, status, list);

    const seeAll = document.createElement("button");
    seeAll.type = "button";
    seeAll.className = "btn btn--secondary btn--block";
    seeAll.textContent = t("category.seeAll", "See all recalls");
    seeAll.addEventListener("click", () => openSearch(""));
    body.appendChild(seeAll);

    const clear = document.createElement("button");
    clear.type = "button";
    clear.className = "btn btn--quiet btn--block";
    clear.textContent = t("category.clear", "Show all categories");
    clear.addEventListener("click", () => {
      prefs.category = "";
      savePrefs();
      renderCatTiles();
      renderChips();
      trendingLoaded = false;
      closeSheet();
    });
    body.appendChild(clear);

    try {
      const params = new URLSearchParams();
      params.set("category", category);
      params.set("limit", "8");
      const res = await fetchWithTimeout(`/api/recalls?${params}`, {}, 15000);
      if (!res.ok) throw new Error("unavailable");
      const rows = await res.json();
      if (!rows.length) {
        status.textContent = t("category.empty", "No official recalls in this category yet.");
        return;
      }
      status.textContent = fmt(t("category.count", "{n} official recalls"), { n: rows.length });
      for (const record of rows) {
        const row = document.createElement("button");
        row.type = "button";
        row.className = "saved__row saved__row--button";
        const detail = document.createElement("div");
        detail.className = "saved__body";
        const name = document.createElement("div");
        name.className = "saved__name";
        name.textContent = record.product_name || "Unnamed product";
        const meta = document.createElement("div");
        meta.className = "saved__meta";
        meta.textContent = [record.agency, record.recall_date].filter(Boolean).join(" · ");
        detail.append(name, meta);
        row.appendChild(detail);
        if (record.category) {
          const tag = document.createElement("span");
          tag.className = "tag";
          tag.textContent = categoryLabel(record.category);
          row.appendChild(tag);
        }
        row.addEventListener("click", () => checkRecord(record));
        list.appendChild(row);
      }
      syncFlowUI();
    } catch {
      status.textContent =
        navigator.onLine === false
          ? t("offline.recalls", "You're offline. Saved scans still work; reconnect for official recalls.")
          : t("category.unavailable", "Recalls are unavailable right now.");
    }
  }

  function openCategorySheet(category, trigger) {
    openSheet(
      fmt(t("category.title", "{category} recalls"), { category: categoryLabel(category) }),
      (body) => buildCategory(body, category),
      trigger,
      "category"
    );
  }

  function buildSearch(body, initialQuery = "") {
    const field = document.createElement("div");
    field.className = "search";
    field.appendChild(icon("/assets/icons.svg#i-search"));
    const input = document.createElement("input");
    input.className = "search__input";
    input.type = "search";
    input.placeholder = t("search.placeholder", "Search products or agencies");
    input.setAttribute("aria-label", t("search.aria", "Search recalls"));
    input.value = initialQuery;
    const mic = document.createElement("button");
    mic.type = "button";
    mic.className = "icon-btn search__mic";
    mic.setAttribute("aria-label", t("search.voice", "Search by voice"));
    mic.appendChild(icon("/assets/icons.svg#i-mic"));
    field.append(input, mic);
    body.appendChild(field);

    const chips = document.createElement("div");
    chips.className = "chip-row category-row";
    for (const [value, label] of [
      ["", t("search.all", "All")],
      ["Medicine", categoryLabel("Medicine")],
      ["Cosmetic", categoryLabel("Cosmetic")],
      ["Food", categoryLabel("Food")],
      ["Medical Devices", categoryLabel("Medical Devices")],
    ]) {
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = "chip";
      chip.textContent = label;
      chip.dataset.category = value;
      chip.setAttribute("aria-pressed", String(prefs.category === value));
      chip.addEventListener("click", () => {
        prefs.category = value;
        savePrefs();
        for (const sibling of chips.children) {
          sibling.setAttribute("aria-pressed", String(sibling.dataset.category === value));
        }
        renderCatTiles();
        renderChips();
        searchTrendingKey = "";
        ensureSearchTrending().then(renderSuggestions);
        run();
      });
      chips.appendChild(chip);
    }
    body.appendChild(chips);

    const suggest = document.createElement("div");
    suggest.className = "search-suggest";
    suggest.setAttribute("aria-label", t("search.suggestions", "Search suggestions"));
    body.appendChild(suggest);

    const status = document.createElement("p");
    status.className = "status-msg";
    status.setAttribute("role", "status");
    const list = document.createElement("div");
    list.className = "saved saved--card";
    body.append(status, list);

    let timer = null;
    async function run() {
      status.textContent = t("search.searching", "Searching…");
      const params = new URLSearchParams();
      if (input.value.trim()) params.set("q", input.value.trim());
      if (prefs.category) params.set("category", prefs.category);
      params.set("limit", "20");
      try {
        const res = await fetchWithTimeout(`/api/recalls?${params}`, {}, 15000);
        if (!res.ok) throw new Error("unavailable");
        const rows = await res.json();
        list.replaceChildren();
        if (!rows.length) {
          status.textContent = t("search.noMatch", "No recalls match that search.");
          return;
        }
        status.textContent = "";
        for (const record of rows) {
          const row = document.createElement("button");
          row.type = "button";
          row.className = "saved__row saved__row--button";
          const detail = document.createElement("div");
          detail.className = "saved__body";
          const name = document.createElement("div");
          name.className = "saved__name";
          name.textContent = record.product_name || "Unnamed product";
          const meta = document.createElement("div");
          meta.className = "saved__meta";
          meta.textContent = [record.agency, record.recall_date].filter(Boolean).join(" · ");
          detail.append(name, meta);
          row.appendChild(detail);
          if (record.category) {
            const tag = document.createElement("span");
            tag.className = "tag";
            tag.textContent = categoryLabel(record.category);
            row.appendChild(tag);
          }
          row.addEventListener("click", () => checkRecord(record));
          list.appendChild(row);
        }
        syncFlowUI();
      } catch {
        status.textContent =
          navigator.onLine === false
            ? t("offline.search", "You're offline. Reconnect to search official recalls.")
            : t("search.unavailable", "Search is unavailable right now.");
      }
    }

    function renderSuggestions() {
      if (!suggest.isConnected) return;
      const queryRaw = input.value.trim();
      const query = queryRaw.toLowerCase();
      const localSource = consentCounts()
        ? scans
          .filter((scan) => !prefs.category || scan.category === prefs.category)
          .map((scan) => scan.name)
        : [];
      const remoteSource = searchTrending.map((row) => row.product_name || "");
      let local;
      let remote;
      if (suggestModel?.rankSearchSuggestions) {
        ({ local, remote } = suggestModel.rankSearchSuggestions({
          query: queryRaw,
          local: localSource,
          remote: remoteSource,
        }));
      } else {
        const pick = (names) => {
          const seen = new Set();
          return names
            .filter((name) => {
              const value = String(name || "").trim();
              if (!value) return false;
              const lower = value.toLowerCase();
              if (seen.has(lower) || (query && !lower.includes(query))) return false;
              seen.add(lower);
              return true;
            })
            .slice(0, 6);
        };
        local = pick(localSource);
        const localNames = new Set(local.map((name) => name.toLowerCase()));
        remote = pick(remoteSource).filter((name) => !localNames.has(name.toLowerCase()));
      }
      suggest.replaceChildren();
      if (!local.length && !remote.length) {
        suggest.hidden = true;
        return;
      }
      suggest.hidden = false;
      const group = (label, names) => {
        if (!names.length) return;
        const heading = document.createElement("div");
        heading.className = "search-suggest__label";
        heading.textContent = label;
        const row = document.createElement("div");
        row.className = "search-suggest__row";
        for (const name of names) {
          const chip = document.createElement("button");
          chip.type = "button";
          chip.className = "chip";
          chip.textContent = name;
          chip.title = name;
          chip.addEventListener("click", () => {
            input.value = name;
            renderSuggestions();
            run();
          });
          row.appendChild(chip);
        }
        suggest.append(heading, row);
      };
      group(t("search.recent", "Your recent checks"), local);
      group(fmt(t("search.trending", "Trending in {country}"), { country: countryLabel(prefs.country) }), remote);
    }

    input.addEventListener("input", () => {
      renderSuggestions();
      clearTimeout(timer);
      timer = setTimeout(run, 320);
    });
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        run();
      }
    });
    attachVoice(mic, input, () => run());
    renderSuggestions();
    ensureSearchTrending().then(renderSuggestions);
    loadSuggestModel().then(() => {
      if (suggest.isConnected) renderSuggestions();
    });
    run();
  }

  function openSearch(query = "") {
    openSheet(t("search.title", "Search recalls"), (body) => buildSearch(body, query), document.activeElement, "search");
  }

  const appSearch = $("app-search");
  appSearch?.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      openSearch(appSearch.value.trim());
    }
  });
  attachVoice($("app-search-mic"), appSearch, (text) => openSearch(text));
  attachVoice($("mic-name"), $("input-name"), () => syncFieldAria());
  attachVoice($("mic-reg"), $("input-reg"), () => syncFieldAria());
  attachVoice($("mic-batch"), $("input-batch"), () => syncFieldAria());
  $("filter-btn")?.addEventListener("click", () => openSearch(""));
  $("see-all")?.addEventListener("click", () => openSearch(""));
  $("recalls-see-all")?.addEventListener("click", () => openSearch(""));

  /* ---------- Scan flow state ---------- */

  let flowSeq = 0;
  let flowBusy = null;
  let flowTimer = 0;
  let cameraPending = false;
  let cameraSeq = 0;

  function flowAlive(token) {
    return token != null && token === flowSeq;
  }

  function flowMessage(token, key, fallback) {
    if (!flowAlive(token) || !flowBusy || flowBusy.token !== token) return;
    flowBusy.key = key;
    flowBusy.fallback = fallback;
    setStatus(t(key, fallback));
  }

  function flowSlow(token, key, fallback, ms = 4500) {
    clearTimeout(flowTimer);
    flowTimer = setTimeout(() => {
      if (!flowAlive(token) || !flowBusy || flowBusy.token !== token) return;
      flowBusy.key = key;
      flowBusy.fallback = fallback;
      setStatus(t(key, fallback));
    }, ms);
  }

  function beginFlow(kind, key, fallback) {
    const token = ++flowSeq;
    clearTimeout(flowTimer);
    // A fresh scan supersedes any queued offline check from an older attempt.
    if (kind === "scan") pendingOfflineMatch = null;
    // A new scan or check replaces any photo-quality gate left on screen.
    hideQualityGate();
    flowBusy = { token, kind, key, fallback };
    setStatus(t(key, fallback));
    return token;
  }

  function endFlow(token) {
    if (!flowAlive(token)) return false;
    clearTimeout(flowTimer);
    flowBusy = null;
    syncFlowUI();
    retryPendingOfflineMatch();
    return true;
  }

  function cancelFlow() {
    flowSeq += 1;
    clearTimeout(flowTimer);
    flowBusy = null;
    syncFlowUI();
  }

  function syncFlowUI() {
    const scanning = flowBusy?.kind === "scan";
    const matching = flowBusy?.kind === "match";
    const progress = $("scan-progress");
    const scanSpinner = $("scan-spinner");
    if (progress) {
      progress.classList.toggle("has-status", Boolean(statusEl && statusEl.textContent));
      progress.classList.toggle("is-busy", Boolean(flowBusy));
      progress.classList.toggle("is-error", Boolean(statusEl && statusEl.classList.contains("is-error")));
    }
    if (scanSpinner) scanSpinner.hidden = !scanning;
    if (photoBtn) photoBtn.disabled = scanning || matching;
    if (camBtn) {
      camBtn.disabled = scanning || matching;
      if (cameraPending) {
        camBtn.setAttribute("aria-busy", "true");
        camBtn.setAttribute("aria-disabled", "true");
      } else {
        camBtn.removeAttribute("aria-busy");
        camBtn.removeAttribute("aria-disabled");
      }
    }
    const guidePhoto = $("guide-photo");
    if (guidePhoto) guidePhoto.disabled = Boolean(flowBusy) || cameraPending;
    const guideSample = $("guide-sample");
    if (guideSample) guideSample.disabled = Boolean(flowBusy);
    const sampleBtn = $("sample-btn");
    if (sampleBtn) sampleBtn.disabled = Boolean(flowBusy);
    for (const row of document.querySelectorAll(".saved__row--button")) row.disabled = Boolean(flowBusy);
    const camSpinner = $("cam-spinner");
    if (camSpinner) camSpinner.hidden = !cameraPending;
    if (camBtnLabel) {
      camBtnLabel.textContent = cameraPending
        ? t("ui.startingCamera", "Starting camera…")
        : live
          ? t("ui.takePhoto", "Take photo")
          : t("ui.startCamera", "Start camera");
    }
    const checkBtn = $("check-btn");
    const checkSpinner = $("check-spinner");
    const checkLabel = $("check-btn-label");
    if (checkBtn) {
      checkBtn.disabled = scanning || matching;
      if (matching) checkBtn.setAttribute("aria-busy", "true");
      else checkBtn.removeAttribute("aria-busy");
    }
    if (checkSpinner) checkSpinner.hidden = !matching;
    if (checkLabel) checkLabel.textContent = matching ? t("ui.checking", "Checking…") : t("ui.check", "Check");
  }

  /* ---------- Camera ---------- */

  const viewfinder = $("viewfinder");
  const video = $("vf-video");
  const camBtn = $("cam-btn");
  const camBtnLabel = $("cam-btn-label");
  const photoBtn = $("photo-btn");
  const photoInput = $("photo");
  let stream = null;
  let live = false;

  function openPhotoPicker() {
    if (!photoInput) return;
    photoInput.value = "";
    photoInput.click();
  }

  function stopCamera() {
    cameraSeq += 1;
    cameraPending = false;
    if (stream) {
      for (const track of stream.getTracks()) track.stop();
      stream = null;
    }
    if (video) {
      video.srcObject = null;
      video.hidden = true;
    }
    viewfinder?.classList.remove("is-live");
    live = false;
    syncFlowUI();
  }

  async function startCamera() {
    if (cameraPending) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus(t("status.cameraUnavailable", "Camera is not available in this browser. Choose a photo or type the name instead."), true);
      return;
    }
    const seq = ++cameraSeq;
    cameraPending = true;
    syncFlowUI();
    let media = null;
    try {
      media = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      if (seq !== cameraSeq) {
        for (const track of media.getTracks()) track.stop();
        return;
      }
      stream = media;
      video.srcObject = stream;
      await video.play();
      if (seq !== cameraSeq) {
        for (const track of media.getTracks()) track.stop();
        if (video.srcObject === media) {
          video.srcObject = null;
          video.hidden = true;
        }
        return;
      }
      video.hidden = false;
      viewfinder.classList.add("is-live");
      live = true;
      cameraPending = false;
      syncFlowUI();
      if (!flowBusy) setStatus(t("status.cameraHint", "Keep the product name and batch inside the frame."));
    } catch {
      if (seq !== cameraSeq) return;
      stopCamera();
      setStatus(t("status.cameraDenied", "Camera permission was not given. Choose a photo or type the name instead."), true);
    }
  }

  function captureFrame() {
    const width = video.videoWidth;
    const height = video.videoHeight;
    if (!width || !height) return null;
    const scale = Math.min(1, 1024 / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.84);
  }

  camBtn?.addEventListener("click", () => {
    if (flowBusy || cameraPending) return;
    if (!live) {
      startCamera();
      return;
    }
    const frame = captureFrame();
    stopCamera();
    if (!frame) {
      setStatus(t("status.captureFailed", "Could not take the photo. Try again, or choose a photo."), true);
      return;
    }
    const token = beginFlow("scan", "status.photoPreparing", "Photo received — preparing…");
    reviewPhoto({ dataUrl: frame, mimeType: "image/jpeg" }, "camera", token);
  });

  viewfinder?.addEventListener("click", () => camBtn?.click());
  photoBtn?.addEventListener("click", openPhotoPicker);

  photoInput?.addEventListener("change", async (event) => {
    const input = event.target;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    if (flowBusy) return;
    stopCamera();
    const token = beginFlow("scan", "status.photoPreparing", "Photo received — preparing…");
    try {
      const dataUrl = await new Promise((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(file);
      });
      if (!flowAlive(token)) return;
      if (!dataUrl) {
        if (!endFlow(token)) return;
        showQualityGate(["invalid"], "upload");
        setStatus(t("status.photoQuality", "Check the photo before reading the label."));
        return;
      }
      const prepared = await prepareImage(String(dataUrl), file.type || "image/jpeg");
      if (!flowAlive(token)) return;
      reviewPhoto(prepared, "upload", token);
    } catch {
      if (!endFlow(token)) return;
      showForm(true);
      setStatus(t("status.readFailed", "Could not read the label. Type the details instead."), true);
      scrollToBelowHeader(statusEl);
      $("input-name")?.focus({ preventScroll: true });
    }
  });

  /* ---------- Status + form ---------- */

  const statusEl = $("scan-status");
  const form = $("check-form");
  const typeToggle = $("type-toggle");
  const formError = $("form-error");
  const ocrNote = $("ocr-note");
  const fieldInputs = ["input-name", "input-reg", "input-batch"].map((id) => $(id)).filter(Boolean);

  function setStatus(message, isError = false) {
    if (!statusEl) return;
    statusEl.textContent = message || "";
    statusEl.classList.toggle("is-error", Boolean(isError));
    syncFlowUI();
  }

  function syncFieldAria() {
    const described = [];
    if (formError && !formError.hidden) described.push("form-error");
    if (ocrNote && !ocrNote.hidden) described.push("ocr-note");
    for (const input of fieldInputs) {
      if (described.length) input.setAttribute("aria-describedby", described.join(" "));
      else input.removeAttribute("aria-describedby");
      if (formError && !formError.hidden) input.setAttribute("aria-invalid", "true");
      else input.removeAttribute("aria-invalid");
    }
  }

  function clearFormError() {
    if (!formError) return;
    formError.hidden = true;
    formError.textContent = "";
    syncFieldAria();
  }

  function showFormError(message) {
    showForm(true);
    if (formError) {
      formError.textContent = message;
      formError.hidden = false;
    }
    syncFieldAria();
    scrollToBelowHeader(form);
    $("input-name")?.focus({ preventScroll: true });
  }

  for (const input of fieldInputs) input.addEventListener("input", clearFormError);

  function showForm(show) {
    if (!form || !typeToggle) return;
    form.hidden = !show;
    typeToggle.setAttribute("aria-expanded", String(show));
    typeToggle.textContent = show ? t("ui.hideFields", "Hide the fields") : t("ui.typeInstead", "Type the name instead");
    if (!show) clearFormError();
  }

  typeToggle?.addEventListener("click", () => {
    const show = form.hidden;
    if (show && flowBusy?.kind === "scan") {
      cancelFlow();
      setStatus("");
    }
    showForm(show);
    if (show) {
      scrollToBelowHeader(form);
      $("input-name")?.focus({ preventScroll: true });
    }
  });

  function runSampleCheck() {
    if (flowBusy) return;
    clearFormError();
    showForm(true);
    if ($("ocr-note")) $("ocr-note").hidden = true;
    syncFieldAria();
    $("input-name").value = "La Bliss Skin Brightening Cream";
    $("input-reg").value = "NOT100200697K";
    $("input-batch").value = "";
    setStatus("");
    runMatch({
      product_name: "La Bliss Skin Brightening Cream",
      registration_no: "NOT100200697K",
      batch_no: "",
    });
  }

  $("sample-btn")?.addEventListener("click", runSampleCheck);

  /* ---------- Guided check + easy read ---------- */

  const guideCard = $("guide-card");
  const guideBtn = $("guide-btn");

  function syncGuideButton() {
    if (!guideBtn) return;
    const open = guideCard ? !guideCard.hidden : false;
    guideBtn.setAttribute("aria-pressed", String(open));
    guideBtn.textContent = t(open ? "guide.hide" : "guide.open", open ? "Hide step-by-step help" : "Step-by-step help");
  }

  function setGuide(open, markSeen = false) {
    if (!guideCard) return;
    guideCard.hidden = !open;
    if (markSeen && !prefs.guideSeen) {
      prefs.guideSeen = true;
      savePrefs();
    }
    syncGuideButton();
  }

  guideBtn?.addEventListener("click", () => {
    const opening = guideCard ? guideCard.hidden : false;
    setGuide(opening, !opening);
    if (opening) scrollToBelowHeader(guideCard);
  });

  $("guide-close")?.addEventListener("click", () => {
    setGuide(false, true);
    guideBtn?.focus();
  });

  $("guide-photo")?.addEventListener("click", () => {
    if (flowBusy || cameraPending) return;
    if (!prefs.guideSeen) {
      prefs.guideSeen = true;
      savePrefs();
    }
    openPhotoPicker();
  });

  $("guide-sample")?.addEventListener("click", () => {
    setGuide(false, true);
    runSampleCheck();
  });

  let speechActive = false;
  let activeUtterance = null;
  let speechStartTimer = null;
  let speechResumeTimer = null;
  let speechGeneration = 0;
  let cachedVoices = [];
  let voicesPrimed = false;

  function rememberVoices() {
    try {
      const voices = window.speechSynthesis?.getVoices?.() || [];
      if (voices.length) cachedVoices = voices;
    } catch {}
    return cachedVoices;
  }

  // Mobile Chrome/Android and Safari often return an empty voice list until
  // after voiceschanged fires. Prime the list at boot and on first touch so
  // a later tap already has voices; speakText also waits briefly if needed.
  function primeSpeechVoices() {
    if (!("speechSynthesis" in window)) return;
    rememberVoices();
    if (voicesPrimed) return;
    voicesPrimed = true;
    try {
      window.speechSynthesis.addEventListener?.("voiceschanged", rememberVoices);
    } catch {}
  }

  async function ensureVoices() {
    primeSpeechVoices();
    if (cachedVoices.length) return cachedVoices;
    rememberVoices();
    if (cachedVoices.length) return cachedVoices;
    await new Promise((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        try {
          window.speechSynthesis.removeEventListener?.("voiceschanged", onChange);
        } catch {}
        resolve();
      };
      const onChange = () => {
        rememberVoices();
        if (cachedVoices.length) finish();
      };
      try {
        window.speechSynthesis.addEventListener?.("voiceschanged", onChange);
      } catch {}
      setTimeout(finish, 1200);
    });
    return rememberVoices();
  }

  primeSpeechVoices();
  document.addEventListener("pointerdown", primeSpeechVoices, { once: true });

  function clearSpeechTimers() {
    if (speechStartTimer) {
      clearTimeout(speechStartTimer);
      speechStartTimer = null;
    }
    if (speechResumeTimer) {
      clearInterval(speechResumeTimer);
      speechResumeTimer = null;
    }
  }

  function clearUtteranceHandlers() {
    clearSpeechTimers();
    if (!activeUtterance) return;
    const utterance = activeUtterance;
    activeUtterance = null;
    utterance.onstart = null;
    utterance.onend = null;
    utterance.onerror = null;
  }

  function syncListenButton() {
    const btn = $("v-listen");
    const label = $("v-listen-label");
    if (!btn) return;
    btn.setAttribute("aria-pressed", String(speechActive));
    if (label) label.textContent = speechActive ? t("listen.stop", "Stop") : t("listen.start", "Listen");
    btn.setAttribute("aria-label", speechActive ? t("listen.stopAria", "Stop reading aloud") : t("listen.startAria", "Read the result aloud"));
  }

  function stopSpeaking() {
    speechGeneration += 1;
    clearUtteranceHandlers();
    if ("speechSynthesis" in window) {
      const synth = window.speechSynthesis;
      // Only cancel when actually speaking/queued/paused: an unconditional
      // cancel() immediately before speak() silently drops utterances on
      // some mobile engines.
      if (synth.speaking || synth.pending || synth.paused) {
        try {
          synth.cancel();
        } catch {}
      }
    }
    speechActive = false;
    syncListenButton();
  }

  async function speakText(text, { onStart, onEnd, onError } = {}) {
    if (!("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") {
      onError?.("unsupported");
      return false;
    }
    const spoken = speechFriendly(text);
    if (!spoken) {
      onError?.("empty");
      return false;
    }
    const synth = window.speechSynthesis;
    const generation = ++speechGeneration;
    clearUtteranceHandlers();
    const wasActive = Boolean(synth.speaking || synth.pending || synth.paused);
    if (wasActive) {
      try {
        synth.cancel();
      } catch {}
      await new Promise((resolve) => setTimeout(resolve, 80));
      if (generation !== speechGeneration) return false;
    }
    const voices = await ensureVoices();
    if (generation !== speechGeneration) return false;
    const voice = pickSpeechVoice(voices, prefs.lang);
    const chunks = chunkSpeech(spoken);
    if (!chunks.length) {
      onError?.("empty");
      return false;
    }
    let started = false;
    let failed = false;
    const fail = (reason) => {
      if (failed || generation !== speechGeneration) return;
      failed = true;
      clearUtteranceHandlers();
      if (synth.speaking || synth.pending || synth.paused) {
        try {
          synth.cancel();
        } catch {}
      }
      speechActive = false;
      syncListenButton();
      onError?.(reason);
    };
    const speakChunk = (index) => {
      if (failed || generation !== speechGeneration) return;
      if (index >= chunks.length) {
        clearSpeechTimers();
        speechActive = false;
        syncListenButton();
        onEnd?.();
        return;
      }
      const utterance = new SpeechSynthesisUtterance(chunks[index]);
      activeUtterance = utterance;
      utterance.lang = speechLocale(prefs.lang);
      utterance.rate = prefs.speechRate === "slow" ? 0.8 : 1;
      if (voice) utterance.voice = voice;
      utterance.onstart = () => {
        if (activeUtterance !== utterance || generation !== speechGeneration) return;
        started = true;
        if (speechStartTimer) {
          clearTimeout(speechStartTimer);
          speechStartTimer = null;
        }
        speechActive = true;
        syncListenButton();
        if (index === 0) onStart?.();
      };
      utterance.onend = () => {
        if (generation !== speechGeneration || failed) return;
        if (activeUtterance === utterance) activeUtterance = null;
        if (index + 1 < chunks.length) speakChunk(index + 1);
        else {
          clearSpeechTimers();
          speechActive = false;
          syncListenButton();
          onEnd?.();
        }
      };
      utterance.onerror = (event) => {
        if (generation !== speechGeneration || failed) return;
        if (event?.error === "interrupted" || event?.error === "canceled") return;
        fail("speech_error");
      };
      try {
        if (index === 0) {
          try { synth.resume(); } catch {}
        }
        synth.speak(utterance);
      } catch {
        fail("speech_error");
      }
    };
    speakChunk(0);
    // Chrome mobile/desktop pauses long utterances; chunking mostly avoids
    // it, and a periodic resume() is a harmless safety net while paused.
    speechResumeTimer = setInterval(() => {
      if (generation !== speechGeneration) {
        clearInterval(speechResumeTimer);
        speechResumeTimer = null;
        return;
      }
      try {
        if (synth.paused) synth.resume();
      } catch {}
    }, 4000);
    speechStartTimer = setTimeout(() => {
      if (generation !== speechGeneration || started) return;
      fail("no_voices");
    }, 6000);
    return true;
  }

  $("guide-listen")?.addEventListener("click", () => {
    const steps = [...document.querySelectorAll("#guide-steps li")].map((li) => li.textContent.trim()).filter(Boolean);
    const text = [t("guide.title", "Need help? Follow three steps"), ...steps].join(". ");
    speakText(text, {
      onStart: () => showToast(t("guide.speaking", "Reading the steps aloud.")),
      onError: () => showToast(t("guide.speakUnavailable", "Read aloud is not available in this browser.")),
    });
  });

  function syncEasyRead() {
    applyDisplayPrefs();
    document.querySelectorAll("[data-easy-switch]").forEach((el) => el.setAttribute("aria-checked", String(Boolean(prefs.easyRead))));
  }

  function setEasyRead(on) {
    prefs.easyRead = Boolean(on);
    savePrefs();
    syncEasyRead();
    if (lastResultData && lastResultPayload && !$("result")?.hidden) {
      renderResult(lastResultData, lastResultPayload, { rerender: true });
    }
    showToast(prefs.easyRead ? t("guide.easyOn", "Easy read on") : t("guide.easyOff", "Easy read off"));
  }

  document.addEventListener("rri18n:change", () => {
    syncEasyRead();
    syncGuideButton();
    syncListenButton();
    if (heroPauseBtn) renderHeroLabels();
  });

  /* ---------- First-run guided tour ---------- */

  const TOUR_STEPS = {
    scan: [
      { selector: "#cam-btn", key: "tour.step1", fallback: "Tap the camera button to scan a product label." },
      { selector: "#photo-btn", key: "tour.step2", fallback: "Or tap here to choose a photo from your device." },
      { selector: "#type-toggle", key: "tour.step3", fallback: "No photo? Tap here to type the product name or registration number." },
      { selector: "#sample-btn", key: "tour.step4", fallback: "Tap here to try a sample check and see a full result." },
    ],
    community: [
      { selector: ".community-sort", key: "tour.community1", fallback: "Sort the list: For you, everything, or most alerted first." },
      { selector: "#community-search", key: "tour.community2", fallback: "Search by product name or agency." },
      { selector: "#community-categories", key: "tour.community3", fallback: "Filter by category, then tap a product for details." },
    ],
    profile: [
      { selector: "#saved-list", key: "tour.profile1", fallback: "Products you check are saved here, on this device only." },
      { selector: "#clear-data", key: "tour.profile2", fallback: "Clear all my data removes your scans and alerts from this device only." },
      { selector: '#view-profile .link-list a[href="/about.html"]', key: "tour.profile3", fallback: "About, privacy and source health links live here." },
    ],
  };
  let tourPending = false;
  let tourState = null;
  const TOUR_FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

  function endTour({ skipped = false, restoreFocus = true } = {}) {
    if (!tourState) return;
    const state = tourState;
    tourState = null;
    if (state.onTargetClick) {
      document.removeEventListener("click", state.onTargetClick, true);
    }
    if (tourPositionFrame) cancelAnimationFrame(tourPositionFrame);
    tourPositionFrame = 0;
    tourPositionQueued = false;
    document.removeEventListener("visibilitychange", state.onVisibility);
    window.removeEventListener("resize", state.onResize);
    window.removeEventListener("scroll", state.reposition, true);
    document.removeEventListener("keydown", state.onKeydown, true);
    if (state.onI18n) document.removeEventListener("rri18n:change", state.onI18n);
    if (state.root && state.onWheel) state.root.removeEventListener("wheel", state.onWheel);
    state.root?.remove();
    document.body.classList.remove("tour-active");
    if (state.area === "scan") {
      prefs.tourSeen = true;
      prefs.guideSeen = true;
      savePrefs();
    } else {
      markAreaHelpSeen(state.area);
    }
    if (restoreFocus) {
      const landing = state.trigger && document.contains(state.trigger)
        ? state.trigger
        : state.area === "scan"
          ? ($("cam-btn")?.offsetParent ? $("cam-btn") : $("sample-btn"))
          : $(`#${state.area}-help-btn`);
      landing?.focus({ preventScroll: true });
    }
    if (skipped) setStatus("");
  }

  let tourPositionQueued = false;
  let tourPositionFrame = 0;
  function queueTourPosition() {
    if (tourPositionQueued) return;
    tourPositionQueued = true;
    tourPositionFrame = requestAnimationFrame(() => {
      tourPositionQueued = false;
      tourPositionFrame = 0;
      positionTour();
    });
  }

  function positionTour() {
    if (!tourState) return;
    const { target, blocks, ring, tip } = tourState;
    const rect = target.getBoundingClientRect();
    const pad = 6;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const top = Math.max(0, rect.top - pad);
    const bottom = Math.min(vh, rect.bottom + pad);
    const left = Math.max(0, rect.left - pad);
    const right = Math.min(vw, rect.right + pad);
    const setBox = (el, x, y, w, h) => {
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
      el.style.width = `${Math.max(0, w)}px`;
      el.style.height = `${Math.max(0, h)}px`;
    };
    setBox(blocks.top, 0, 0, vw, top);
    setBox(blocks.bottom, 0, bottom, vw, Math.max(0, vh - bottom));
    setBox(blocks.left, 0, top, left, bottom - top);
    setBox(blocks.right, right, top, Math.max(0, vw - right), bottom - top);
    ring.style.left = `${left}px`;
    ring.style.top = `${top}px`;
    ring.style.width = `${Math.max(0, right - left)}px`;
    ring.style.height = `${Math.max(0, bottom - top)}px`;
    const margin = 12;
    const tipW = Math.min(340, vw - margin * 2);
    if (tourState.tipWidth !== tipW) {
      tourState.tipWidth = tipW;
      tourState.tipHeight = 0;
    }
    tip.style.width = `${tipW}px`;
    if (!tourState.tipHeight) tourState.tipHeight = tip.offsetHeight || 140;
    const tipH = tourState.tipHeight;
    const tipLeft = Math.min(Math.max(margin, left + (right - left) / 2 - tipW / 2), vw - tipW - margin);
    let tipTop = bottom + 14;
    if (tipTop + tipH > vh - margin) tipTop = Math.max(margin, top - tipH - 14);
    tip.style.left = `${tipLeft}px`;
    tip.style.top = `${tipTop}px`;
  }

  function renderTourStepText() {
    if (!tourState) return;
    tourState.tipHeight = 0;
    const step = tourState.steps[tourState.index];
    if (!step) return;
    const count = tourState.steps.length;
    tourState.title.textContent = fmt(t("tour.stepOf", "Step {n} of {total}"), { n: tourState.index + 1, total: count });
    tourState.body.textContent = t(step.key, step.fallback);
    tourState.hint.textContent = t("tour.hint", "Tap the highlighted button or press Next.");
    tourState.next.textContent = tourState.index + 1 >= count ? t("tour.done", "Done") : t("tour.next", "Next");
    tourState.skip.textContent = t("tour.skip", "Skip");
    tourState.dots.textContent = tourState.steps.map((_, i) => (i === tourState.index ? "●" : "○")).join(" ");
  }

  function tourFocusableList() {
    if (!tourState) return [];
    const list = [];
    const target = tourState.target;
    if (target && target.matches?.(TOUR_FOCUSABLE)) list.push(target);
    list.push(tourState.skip, tourState.next);
    return list;
  }

  function showTourStep(index) {
    if (!tourState) return;
    if (tourState.onTargetClick) {
      document.removeEventListener("click", tourState.onTargetClick, true);
      tourState.target = null;
      tourState.onTargetClick = null;
    }
    const step = tourState.steps[index];
    if (!step) {
      endTour();
      return;
    }
    const target = document.querySelector(step.selector);
    if (!target || target.offsetWidth === 0 || target.offsetHeight === 0) {
      showTourStep(index + 1);
      return;
    }
    target.scrollIntoView({ block: "center", behavior: "auto" });
    const count = tourState.steps.length;
    const isLast = index + 1 >= count;
    tourState.index = index;
    tourState.target = target;
    const onTargetClick = (event) => {
      if (event.target !== target && !target.contains(event.target)) return;
      if (isLast) {
        // Let the final highlighted action run after the tour closes.
        endTour({ restoreFocus: false });
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      if (event.stopImmediatePropagation) event.stopImmediatePropagation();
      advanceTour(1);
    };
    tourState.onTargetClick = onTargetClick;
    document.addEventListener("click", onTargetClick, true);
    renderTourStepText();
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    tourState.root.classList.toggle("tour-root--instant", reduce);
    positionTour();
    requestAnimationFrame(() => {
      if (tourState && tourState.index === index) positionTour();
    });
    tourState.next.focus({ preventScroll: true });
  }

  function advanceTour(direction = 1) {
    if (!tourState) return;
    const nextIndex = tourState.index + direction;
    if (nextIndex >= tourState.steps.length) {
      endTour();
      return;
    }
    showTourStep(nextIndex);
  }

  function startTour(force = false, area = "scan", trigger = null, retries = 0) {
    const tourArea = TOUR_STEPS[area] ? area : "scan";
    const steps = TOUR_STEPS[tourArea];
    if (tourState) return;
    if (!force) {
      if (prefs.demo) return;
      if (tourArea === "scan" ? prefs.tourSeen : prefs.areaHelpSeen?.[tourArea]) return;
    }
    if (layer && !layer.hidden) {
      if (retries < 10) {
        setTimeout(() => {
          const retryView = $(`view-${tourArea}`);
          if (!tourState && retryView && !retryView.hidden) startTour(force, tourArea, trigger, retries + 1);
        }, 380);
      }
      return;
    }
    const view = $(`view-${tourArea}`);
    if (!view || view.hidden) {
      if (location.hash && location.hash !== `#${tourArea}`) location.hash = tourArea;
      setTimeout(() => {
        if (!tourState && view && !view.hidden) startTour(force, tourArea, trigger);
      }, 160);
      return;
    }
    const root = document.createElement("div");
    root.className = "tour-root";
    root.id = "first-run-tour";
    const blocks = {};
    for (const name of ["top", "bottom", "left", "right"]) {
      const block = document.createElement("div");
      block.className = `tour-block tour-block--${name}`;
      block.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
      });
      root.appendChild(block);
      blocks[name] = block;
    }
    const ring = document.createElement("div");
    ring.className = "tour-ring";
    ring.setAttribute("aria-hidden", "true");
    root.appendChild(ring);

    const tip = document.createElement("div");
    tip.className = "tour-tip";
    tip.setAttribute("role", "dialog");
    tip.setAttribute("aria-modal", "true");
    tip.setAttribute("aria-labelledby", "tour-title");
    tip.setAttribute("aria-describedby", "tour-body");
    const title = document.createElement("p");
    title.className = "tour-title";
    title.id = "tour-title";
    const body = document.createElement("p");
    body.className = "tour-body";
    body.id = "tour-body";
    body.setAttribute("aria-live", "polite");
    body.setAttribute("aria-atomic", "true");
    const hint = document.createElement("p");
    hint.className = "tour-hint";
    const dots = document.createElement("span");
    dots.className = "tour-dots";
    dots.setAttribute("aria-hidden", "true");
    const actions = document.createElement("div");
    actions.className = "tour-actions";
    const skip = document.createElement("button");
    skip.type = "button";
    skip.className = "btn btn--quiet";
    skip.id = "tour-skip";
    skip.textContent = t("tour.skip", "Skip");
    skip.addEventListener("click", () => endTour({ skipped: true }));
    const next = document.createElement("button");
    next.type = "button";
    next.className = "btn btn--primary";
    next.id = "tour-next";
    next.addEventListener("click", () => {
      if (tourState && tourState.index + 1 >= tourState.steps.length) endTour();
      else advanceTour(1);
    });
    actions.append(skip, next);
    tip.append(title, body, hint, dots, actions);
    root.appendChild(tip);
    document.body.appendChild(root);

    const onKeydown = (event) => {
      if (!tourState) return;
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        endTour({ skipped: true });
      } else if (event.key === "Tab") {
        const focusables = tourFocusableList();
        if (!focusables.length) return;
        const current = focusables.indexOf(document.activeElement);
        const nextIndex = event.shiftKey
          ? current <= 0
            ? focusables.length - 1
            : current - 1
          : current === -1
            ? 0
            : (current + 1) % focusables.length;
        event.preventDefault();
        event.stopPropagation();
        focusables[nextIndex].focus();
      }
    };
    const onWheel = (event) => event.preventDefault();
    root.addEventListener("wheel", onWheel, { passive: false });
    document.body.classList.add("tour-active");
    const onI18n = () => { renderTourStepText(); queueTourPosition(); };
    tourState = {
      root, blocks, ring, tip, title, body, hint, dots, skip, next,
      area: tourArea, steps, trigger,
      index: -1, target: null, onTargetClick: null,
      onWheel, onI18n,
      reposition: () => queueTourPosition(),
      onResize: () => { tourState.tipHeight = 0; queueTourPosition(); },
      onVisibility: () => {
        if (document.hidden) {
          if (tourPositionFrame) cancelAnimationFrame(tourPositionFrame);
          tourPositionFrame = 0;
          tourPositionQueued = false;
        } else {
          queueTourPosition();
        }
      },
      onKeydown,
    };
    window.addEventListener("resize", tourState.onResize);
    window.addEventListener("scroll", tourState.reposition, true);
    document.addEventListener("visibilitychange", tourState.onVisibility);
    document.addEventListener("keydown", onKeydown, true);
    document.addEventListener("rri18n:change", onI18n);
    showTourStep(0);
  }

  function queueTourAfterConsent() {
    if (!tourPending || prefs.tourSeen || prefs.demo) return;
    tourPending = false;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    setTimeout(() => startTour(), reduce ? 60 : 420);
  }

  /* ---------- Reading + matching ---------- */

  const safeHttps = (value) => {
    try {
      const url = new URL(value);
      return url.protocol === "https:" ? url.href : "";
    } catch {
      return "";
    }
  };

  const loadImage = (dataUrl) =>
    new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("image"));
      image.src = dataUrl;
    });

  // On-device photo quality gate: reject clearly unusable photos before OCR.
  async function assessPhotoQuality(dataUrl) {
    const issues = [];
    try {
      const img = await loadImage(dataUrl);
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      if (Math.max(w, h) < 600 || Math.min(w, h) < 300) issues.push("small");
      const max = 360;
      const scale = Math.min(1, max / Math.max(w || 1, h || 1));
      const cw = Math.max(1, Math.round(w * scale));
      const ch = Math.max(1, Math.round(h * scale));
      const canvas = document.createElement("canvas");
      canvas.width = cw;
      canvas.height = ch;
      const ctx2d = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx2d) return { issues, metrics: {} };
      ctx2d.drawImage(img, 0, 0, cw, ch);
      const { data } = ctx2d.getImageData(0, 0, cw, ch);
      const n = cw * ch;
      const gray = new Float32Array(n);
      let sum = 0;
      let dark = 0;
      let glare = 0;
      for (let i = 0, p = 0; i < n; i++, p += 4) {
        const r = data[p];
        const g = data[p + 1];
        const b = data[p + 2];
        const y = 0.299 * r + 0.587 * g + 0.114 * b;
        gray[i] = y;
        sum += y;
        if (y < 28) dark += 1;
        if (r >= 250 && g >= 250 && b >= 250) glare += 1;
      }
      const mean = sum / n;
      const darkFrac = dark / n;
      const glareFrac = glare / n;
      // Variance of Laplacian as a blur estimate.
      let lapSum = 0;
      let lapSq = 0;
      let lapCount = 0;
      for (let y = 1; y < ch - 1; y++) {
        for (let x = 1; x < cw - 1; x++) {
          const idx = y * cw + x;
          const lap = 4 * gray[idx] - gray[idx - 1] - gray[idx + 1] - gray[idx - cw] - gray[idx + cw];
          lapSum += lap;
          lapSq += lap * lap;
          lapCount += 1;
        }
      }
      const lapVar = lapCount ? lapSq / lapCount - (lapSum / lapCount) ** 2 : 0;
      if (mean < 52 || darkFrac > 0.55) issues.push("dark");
      if (glareFrac > 0.42) issues.push("glare");
      if (lapCount > 0 && lapVar < 45) issues.push("blur");
      return { issues, metrics: { mean, darkFrac, glareFrac, lapVar } };
    } catch {
      return { issues: ["invalid"], metrics: {} };
    }
  }

  async function prepareImage(dataUrl, mimeType = "image/jpeg") {
    const allowed = new Set(["image/jpeg", "image/png", "image/webp"]);
    const declared = String(mimeType || "image/jpeg").toLowerCase();
    try {
      const img = await loadImage(dataUrl);
      const maxDim = 1024;
      const width = img.naturalWidth || img.width;
      const height = img.naturalHeight || img.height;
      const scale = Math.min(1, maxDim / Math.max(width || 1, height || 1));
      const needsConvert = scale < 1 || !allowed.has(declared) || dataUrl.length > 1_500_000;
      if (!needsConvert) return { dataUrl, mimeType: declared };
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const context = canvas.getContext("2d");
      if (!context) return { dataUrl, mimeType: declared };
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(img, 0, 0, canvas.width, canvas.height);
      let quality = 0.84;
      let out = canvas.toDataURL("image/jpeg", quality);
      while (out.length > 2_800_000 && quality > 0.56) {
        quality -= 0.1;
        out = canvas.toDataURL("image/jpeg", quality);
      }
      return { dataUrl: out, mimeType: "image/jpeg" };
    } catch {
      return { dataUrl, mimeType: declared };
    }
  }

  let pendingPhoto = null;
  let lastQualityIssues = [];
  let lastQualitySource = "camera";
  const qualityMessages = {
    small: (source) =>
      source === "upload"
        ? t("quality.smallUpload", "This photo is low resolution. Choose a sharper photo, or use this one anyway.")
        : t("quality.small", "The label looks small. Move closer so it fills the frame."),
    dark: () => t("quality.dark", "Too dark. Move to a brighter place or turn on the light."),
    glare: () => t("quality.glare", "Glare or flash reflection. Tilt the pack slightly and avoid direct flash."),
    blur: () => t("quality.blur", "Too blurry. Hold still and tap the label to focus."),
    invalid: () => t("quality.invalid", "This file is not a valid image. Choose another photo or type the details instead."),
  };

  function hideQualityGate() {
    pendingPhoto = null;
    lastQualityIssues = [];
    lastQualitySource = "camera";
    const gate = $("quality-gate");
    if (gate) gate.hidden = true;
    const list = $("quality-issues");
    if (list) list.replaceChildren();
  }

  function renderQualityGate() {
    const gate = $("quality-gate");
    if (!gate) return;
    const list = $("quality-issues");
    if (list) {
      list.replaceChildren();
      for (const issue of lastQualityIssues) {
        const li = document.createElement("li");
        const renderer = qualityMessages[issue];
        li.textContent = renderer ? renderer(lastQualitySource) : issue;
        list.appendChild(li);
      }
    }
    const retake = $("quality-retake");
    if (retake) retake.textContent = lastQualitySource === "upload" ? t("quality.chooseAnother", "Choose another photo") : t("quality.retakePhoto", "Retake photo");
    const use = $("quality-use");
    if (use) {
      use.textContent = t("quality.useAnyway", "Use this photo anyway");
      use.hidden = lastQualityIssues.includes("invalid");
    }
    const type = $("quality-type");
    if (type) type.textContent = t("quality.typeInstead", "Type the details instead");
  }

  function showQualityGate(issues, source = "camera", { focus = true } = {}) {
    const gate = $("quality-gate");
    if (!gate) return;
    lastQualityIssues = [...issues];
    lastQualitySource = source;
    renderQualityGate();
    gate.hidden = false;
    if (focus) {
      requestAnimationFrame(() => {
        scrollToBelowHeader(gate, { block: "center" });
        $("quality-retake")?.focus({ preventScroll: true });
      });
    }
  }

  async function reviewPhoto(prepared, source = "camera", token = null) {
    if (!flowAlive(token)) return;
    hideQualityGate();
    if (ocrNote) {
      ocrNote.hidden = true;
      syncFieldAria();
    }
    const photo = { ...prepared, source };
    pendingPhoto = photo;
    flowMessage(token, "status.photoChecking", "Checking the photo…");
    const quality = await assessPhotoQuality(photo.dataUrl);
    if (!flowAlive(token)) return;
    if (!quality.issues?.length) {
      handleImage(photo.dataUrl, photo.mimeType, token);
      return;
    }
    if (!endFlow(token)) return;
    showQualityGate(quality.issues, source);
    setStatus(t("status.photoQuality", "Check the photo before reading the label."));
  }

  $("quality-use")?.addEventListener("click", () => {
    const photo = pendingPhoto;
    hideQualityGate();
    if (!photo) return;
    const token = beginFlow("scan", "status.reading", "Reading the label…");
    handleImage(photo.dataUrl, photo.mimeType, token);
  });

  $("quality-retake")?.addEventListener("click", () => {
    hideQualityGate();
    setStatus(t("quality.retakeHint", "Choose another clear photo."));
    openPhotoPicker();
  });

  $("quality-type")?.addEventListener("click", () => {
    hideQualityGate();
    pendingOfflineMatch = null;
    setStatus("");
    showForm(true);
    scrollToBelowHeader(form);
    $("input-name")?.focus({ preventScroll: true });
  });

  function ocrErrorMessage(data) {
    if (data?.code === "ocr_busy") {
      const wait = Number(data.retry_after) || 0;
      return wait
        ? fmt(t("status.ocrBusyWait", "The photo reader is busy. Try again in {n} seconds, or type the details instead."), { n: wait })
        : t("status.ocrBusy", "The photo reader is busy. Please try again, or type the details instead.");
    }
    if (data?.code === "ocr_unreadable") {
      return t("status.ocrUnreadable", "We couldn't read that photo. Try a clearer photo, or type the details instead.");
    }
    if (data?.code === "ocr_unavailable" || data?.code === "ocr_unconfigured") {
      return t("status.ocrUnavailable", "Photo reading is unavailable right now. Type the details instead.");
    }
    if (
      ["invalid_image", "unsupported_image_type", "image_type_mismatch", "image_too_large", "payload_too_large"].includes(
        data?.code
      )
    ) {
      return t("status.invalidImage", "That photo could not be used. Choose a different photo, or type the details instead.");
    }
    return t("status.readFailed", "Could not read the label. Type the details instead.");
  }

  async function handleImage(dataUrl, mimeType, token) {
    if (!flowAlive(token)) return;
    hideQualityGate();
    if (ocrNote) {
      ocrNote.hidden = true;
      ocrNote.setAttribute("role", "status");
      ocrNote.setAttribute("aria-live", "polite");
      syncFieldAria();
    }
    flowMessage(token, "status.reading", "Reading the label…");
    flowSlow(token, "status.readingStill", "Still reading the label — this can take a few seconds…");
    try {
      const res = await fetchWithTimeout(
        "/api/label-fields",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ image_base64: dataUrl, mime_type: mimeType, lang: "en" }),
        },
        35000
      );
      if (!flowAlive(token)) return;
      const data = await res.json().catch(() => ({}));
      if (!flowAlive(token)) return;
      if (!res.ok) {
        const error = new Error("ocr");
        error.data = data;
        error.status = res.status;
        error.retryAfter = res.headers.get("Retry-After");
        throw error;
      }

      $("input-name").value = data.product_name || "";
      $("input-reg").value = data.registration_no || "";
      $("input-batch").value = data.batch_no || "";
      clearFormError();

      const hasAny = data.product_name || data.registration_no || data.batch_no;
      if (!hasAny) {
        if (!endFlow(token)) return;
        showForm(true);
        if (ocrNote) ocrNote.hidden = true;
        syncFieldAria();
        setStatus(t("status.readFailed", "Could not read the label. Type the details instead."), true);
        scrollToBelowHeader(statusEl);
        $("input-name")?.focus({ preventScroll: true });
        return;
      }
      if (!endFlow(token)) return;
      showForm(true);
      setStatus(t("status.review", "Label read. Check the fields, then tap Check."));
      if (ocrNote) {
        const missing = !data.product_name || !data.registration_no || !data.batch_no;
        ocrNote.hidden = false;
        ocrNote.textContent = missing
          ? t("ocr.aiMissing", "AI-assisted extraction — some fields were not readable; type them in.")
          : t("ocr.aiNote", "AI-assisted extraction — review the fields before checking.");
      }
      syncFieldAria();
      scrollToBelowHeader(statusEl);
      $("input-name").focus({ preventScroll: true });
    } catch (error) {
      if (!flowAlive(token)) return;
      endFlow(token);
      showForm(true);
      const message =
        error?.code === "timeout"
          ? t("status.readTimeout", "Reading the photo took too long. Try again, or type the details instead.")
          : error?.status === 429 && !error?.data?.code
            ? fmt(t("status.rateLimited", "Too many checks. Please wait {n} seconds and try again."), {
                n: error.retryAfter || 5,
              })
            : error?.data
              ? ocrErrorMessage(error.data)
              : t("status.readFailed", "Could not read the label. Type the details instead.");
      setStatus(message, true);
      scrollToBelowHeader(statusEl);
      $("input-name")?.focus({ preventScroll: true });
    }
  }

  let lastResult = null;
  let lastResultData = null;
  let lastResultPayload = null;
  let resultSeq = 0;

  async function loadExplanation(seq, verdict, matched, payload) {
    const box = $("v-explain");
    if (!box) return;
    const label = $("v-explain-label");
    const list = $("v-explain-list");
    const source = $("v-explain-source");
    box.hidden = false;
    if (label) label.textContent = t("explain.label", "AI-assisted explanation");
    if (list) list.replaceChildren();
    if (source) source.textContent = t("explain.loading", "Generating plain-language steps…");
    try {
      const res = await fetchWithTimeout(
        "/api/explain",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            verdict,
            lang: apiLang(),
            matched_record: matched || null,
            extracted_input: {
              product_name: payload.product_name || null,
              registration_no: payload.registration_no || null,
              batch_no: payload.batch_no || null,
              lang: apiLang(),
            },
          }),
        },
        25000
      );
      if (!res.ok) throw new Error("explain");
      const data = await res.json();
      if (seq !== resultSeq) return;
      const bullets = Array.isArray(data.bullets) ? data.bullets.filter((item) => typeof item === "string" && item.trim()) : [];
      if (!bullets.length) throw new Error("empty");
      if (list) {
        list.replaceChildren();
        for (const bullet of bullets) {
          const li = document.createElement("li");
          li.textContent = bullet;
          list.appendChild(li);
        }
      }
      if (source) {
        const rawSource = typeof data.source === "string" ? data.source : "";
        source.textContent = rawSource.startsWith("groq:")
          ? t("explain.aiSourceFriendly", "AI-assisted explanation · grounded in the official record")
          : t("explain.fallbackSource", "Deterministic explanation (AI unavailable)");
      }
      if (lastResult && seq === resultSeq) lastResult.explanation = bullets;
    } catch {
      if (seq !== resultSeq) return;
      box.hidden = true;
      if (list) list.replaceChildren();
      if (source) source.textContent = "";
    }
  }

  function summaryForResult(data, matched) {
    const lang = prefs.lang;
    if (!matched) {
      return {
        text: t("result.slateSummary", data.plain_language_summary || data.guardrail_notice || ""),
        fallbackLang: "",
        note: "",
      };
    }
    const summaries = matched.plain_language_summary || {};
    if (lang === "zh") {
      return {
        text: summaries.en || data.plain_language_summary || "",
        fallbackLang: "en",
        note: t("summary.fallback.zh", "官方摘要暂无中文版本，显示英文"),
      };
    }
    if (lang === "fil") {
      if (summaries.fil) return { text: summaries.fil, fallbackLang: "", note: "" };
      return {
        text: summaries.en || data.plain_language_summary || "",
        fallbackLang: "en",
        note: t("summary.fallback.fil", "Wala pang nasuring salin sa Filipino ang opisyal na buod; English ang ipinapakita."),
      };
    }
    if (lang === "ms") {
      if (summaries.ms) return { text: summaries.ms, fallbackLang: "", note: "" };
      return {
        text: summaries.en || data.plain_language_summary || "",
        fallbackLang: "en",
        note: t("summary.fallback.ms", "Ringkasan rasmi belum tersedia dalam Bahasa Melayu; teks Inggeris dipaparkan."),
      };
    }
    return {
      text: data.plain_language_summary || matched.plain_language_summary?.en || data.guardrail_notice || "",
      fallbackLang: "",
      note: "",
    };
  }

  function renderResult(data, payload, { rerender = false } = {}) {
    const seq = ++resultSeq;
    const previous = rerender ? lastResult : null;
    if (speechActive) stopSpeaking();
    const passportLink = $("v-passport");
    const explainBox = $("v-explain");
    if (explainBox) explainBox.hidden = true;
    if ($("v-explain-list")) $("v-explain-list").replaceChildren();
    if ($("v-explain-source")) $("v-explain-source").textContent = "";

    const verdict = data.verdict || "SLATE_GRAY";
    const copy = {
      RED: { cls: "red", label: t("result.official", "Official notice"), title: t("result.red", "On the official list"), symbol: "✗" },
      AMBER: { cls: "amber", label: t("result.possibleLabel", "Check the pack"), title: t("result.possible", "Possible match"), symbol: "?" },
      SLATE_GRAY: { cls: "neutral", label: t("result.noneLabel", "Not on synced lists"), title: t("result.none", "No match found") },
    }[verdict] || { cls: "neutral", label: t("result.noneLabel", "Not on synced lists"), title: t("result.none", "No match found") };

    const card = $("verdict-card");
    card.className = `verdict verdict--${copy.cls}`;

    const seal = $("v-seal");
    seal.className = "verdict__seal";
    seal.replaceChildren();
    if (verdict === "SLATE_GRAY") {
      seal.classList.add("verdict__seal--icon");
      seal.appendChild(icon("/assets/icons.svg#i-unverified", "verdict__mark"));
    } else {
      seal.textContent = copy.symbol;
    }

    $("v-label").textContent = copy.label;
    $("v-title").textContent = copy.title;
    const matched = data.matched_record;
    const summary = summaryForResult(data, matched);
    const textEl = $("v-text");
    textEl.textContent = summary.text;
    if (summary.fallbackLang) textEl.lang = summary.fallbackLang;
    else textEl.removeAttribute("lang");

    const record = $("v-record");
    record.replaceChildren();
    let recordText = "";
    if (matched) {
      const title = document.createElement("strong");
      title.textContent = matched.product_name || "";
      const details = [
        matched.agency,
        matched.recall_date,
        matched.hazard_substance ? `${t("result.hazard", "Hazard")}: ${matched.hazard_substance}` : "",
        matched.registration_no ? `${t("result.reg", "Reg.")} ${matched.registration_no}` : "",
        matched.batch_no ? `${t("result.batch", "Batch")} ${matched.batch_no}` : "",
      ].filter(Boolean);
      const line = document.createElement("div");
      line.textContent = details.join(" · ");
      record.append(title, line);
      record.hidden = false;
      recordText = [title.textContent, ...details].filter(Boolean).join(". ");
    } else {
      record.hidden = true;
    }

    const breakdownTitle = $("v-breakdown-title");
    if (breakdownTitle) breakdownTitle.textContent = t("result.breakdownTitle", "Field match breakdown");
    const breakdown = $("v-breakdown");
    if (breakdown) {
      breakdown.replaceChildren();
      const rows = matched && Array.isArray(data.field_breakdown) ? data.field_breakdown : [];
      const fieldLabel = (field) =>
        field === "product_name"
          ? t("result.fieldProduct", "Product name")
          : field === "registration_no"
            ? t("result.fieldRegistration", "Registration")
            : t("result.fieldBatch", "Batch");
      for (const row of rows) {
        const score = Number(row.blended_score ?? 0);
        const symbol = score >= 0.85 ? "✓" : score >= 0.6 ? "~" : "✗";
        const word =
          score >= 0.85
            ? t("result.matches", "Matches")
            : score >= 0.6
              ? t("result.close", "Close")
              : t("result.different", "Different");
        const li = document.createElement("li");
        const mark = document.createElement("span");
        mark.setAttribute("aria-hidden", "true");
        mark.textContent = symbol;
        li.append(
          mark,
          document.createTextNode(
            ` ${fieldLabel(row.field)}: ${row.input_value || "—"} → ${row.matched_value || "—"} · ${word} (${Math.round(score * 100)}%)`
          )
        );
        breakdown.appendChild(li);
      }
      breakdown.hidden = rows.length === 0;
    }

    const notice = $("v-notice");
    const url = safeHttps(matched?.official_source_url || "");
    if (url) {
      notice.href = url;
      notice.hidden = false;
    } else {
      notice.hidden = true;
      notice.removeAttribute("href");
    }

    const listenBtn = $("v-listen");
    if (listenBtn) listenBtn.hidden = !("speechSynthesis" in window);
    syncListenButton();

    const easyPanel = $("v-easy");
    if (easyPanel) {
      easyPanel.replaceChildren();
      easyPanel.hidden = !prefs.easyRead;
      if (prefs.easyRead) {
        const easyCopy =
          {
            RED: {
              verdict: t("easy.verdict.red", "Do not use this product"),
              action: t("easy.action.red", "Stop using it and follow the official notice."),
            },
            AMBER: {
              verdict: t("easy.verdict.amber", "Check the batch number"),
              action: t("easy.action.amber", "It may match a recalled product. Check the pack and open the official notice."),
            },
            SLATE_GRAY: {
              verdict: t("easy.verdict.none", "Not found on our lists"),
              action: t("easy.action.none", "This does not prove it is safe. Open the official source if unsure."),
            },
          }[verdict] || {
            verdict: t("easy.verdict.none", "Not found on our lists"),
            action: t("easy.action.none", "This does not prove it is safe. Open the official source if unsure."),
          };
        const verdictEl = document.createElement("p");
        verdictEl.className = "result__easy-verdict";
        verdictEl.textContent = easyCopy.verdict;
        const actionEl = document.createElement("p");
        actionEl.className = "result__easy-action";
        actionEl.textContent = easyCopy.action;
        const actions = document.createElement("div");
        actions.className = "result__easy-actions";
        if (url) {
          const noticeBtn = document.createElement("a");
          noticeBtn.className = "btn btn--primary btn--block";
          noticeBtn.href = url;
          noticeBtn.target = "_blank";
          noticeBtn.rel = "noopener noreferrer";
          noticeBtn.textContent = t("result.official", "Official notice");
          actions.appendChild(noticeBtn);
        }
        const shareBtn = document.createElement("button");
        shareBtn.type = "button";
        shareBtn.className = "btn btn--secondary btn--block";
        shareBtn.textContent = t("easy.share", "Alert my family");
        shareBtn.addEventListener("click", () => shareResult());
        const againBtn = document.createElement("button");
        againBtn.type = "button";
        againBtn.className = "btn btn--secondary btn--block";
        againBtn.textContent = t("easy.again", "Check another");
        againBtn.addEventListener("click", () => resetScanView({ focus: true }));
        actions.append(shareBtn, againBtn);
        easyPanel.append(verdictEl, actionEl, actions);
      }
    }

    const shownCategory = matched?.category || prefs.category;
    const metaEl = $("v-meta");
    if (metaEl) {
      metaEl.replaceChildren();
      const parts = [];
      if (data.manifest_id) parts.push(`${t("result.manifest", "Evidence manifest")}: ${data.manifest_id}`);
      if (shownCategory) parts.push(`${t("result.category", "Category")}: ${categoryLabel(shownCategory)}`);
      if (parts.length) metaEl.append(document.createTextNode(parts.join(" · ")));
      if (summary.note) {
        const note = document.createElement("span");
        note.className = "result__fallback-note";
        note.textContent = summary.note;
        metaEl.append(note);
      }
    }

    const sameRecord = Boolean(previous && previous.recordId && previous.recordId === (matched?.id || ""));
    const preservedPassportUrl = rerender && sameRecord ? previous.passportUrl : "";
    const preservedPassportPromise = rerender && sameRecord ? previous.passportPromise : null;
    if (passportLink) {
      if (preservedPassportUrl) {
        try {
          const parsed = new URL(preservedPassportUrl);
          passportLink.href = `${parsed.pathname}${parsed.search}`;
        } catch {
          passportLink.href = preservedPassportUrl;
        }
        passportLink.textContent = t("passport.view", "View evidence passport");
        passportLink.hidden = false;
      } else {
        passportLink.hidden = true;
        passportLink.removeAttribute("href");
      }
    }

    lastResult = {
      name: matched?.product_name || payload.product_name || t("result.unnamed", "Unnamed product"),
      verdict,
      title: copy.title,
      text: summary.text,
      record: recordText,
      url,
      recordId: matched?.id || "",
      category: matched?.category || prefs.category,
      agency: matched?.agency || "",
      hazard: matched?.hazard_substance || "",
      registration: matched?.registration_no || "",
      batch: matched?.batch_no || "",
      manifest: data.manifest_id || "",
      passportUrl: preservedPassportUrl || "",
      passportPromise: preservedPassportPromise || null,
      summaryFallback: Boolean(summary.note),
      explanation: [],
    };
    lastResultData = data;
    lastResultPayload = payload;

    const bundleBtn = $("v-bundle");
    if (bundleBtn) {
      const canBundle = verdict === "RED" && Boolean(matched);
      bundleBtn.hidden = !canBundle;
      const bundleLabel = $("v-bundle-label");
      if (bundleLabel) bundleLabel.textContent = t("share.bundle", "Share alert + evidence");
    }

    const result = $("result");
    $("scanner-area").hidden = true;
    result.hidden = false;
    result.setAttribute("aria-labelledby", "v-label v-title");
    updateHeaderMetrics();
    if (!rerender) {
      scrollToBelowHeader(result);
      result.focus({ preventScroll: true });
    }
    const announce = $("result-announce");
    if (announce) {
      announce.textContent = fmt(t("result.announce", "{label}: {title}. Check the details and next steps."), {
        label: copy.label,
        title: copy.title,
      });
    }

    loadExplanation(seq, verdict, matched, payload);

    if (rerender) {
      if (preservedPassportPromise) {
        preservedPassportPromise
          .then((passport) => {
            if (seq !== resultSeq || !passport?.code) return;
            const path = `/p/${encodeURIComponent(passport.code)}`;
            if (passportLink) {
              passportLink.href = path;
              passportLink.textContent = t("passport.view", "View evidence passport");
              passportLink.hidden = false;
            }
            if (lastResult) lastResult.passportUrl = `${location.origin}${path}`;
          })
          .catch(() => {});
      }
      return;
    }

    addScan({
      name: lastResult.name,
      verdict,
      agency: matched?.agency || "",
      date: matched?.recall_date || "",
      category: prefs.category,
      registration_no: matched?.registration_no || "",
      batch_no: matched?.batch_no || "",
      url,
    });

    if (matched?.id && consentCounts()) {
      fetchWithTimeout(
        "/api/community/scan",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            record_id: matched.id,
            product_name: matched.product_name || lastResult.name,
            agency: matched.agency || "",
            category: matched.category || prefs.category,
            country: prefs.country,
          }),
        },
        12000
      )
        .then(() => {
          trendingLoaded = false;
          searchTrendingKey = "";
        })
        .catch(() => {});
    }

    if (matched) {
      const targetId = matched.id || "";
      const targetName = lastResult.name;
      lastResult.passportPromise = fetchWithTimeout(
        "/api/passports",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...payload, lang: "en" }),
        },
        20000
      )
        .then((res) => (res.ok ? res.json() : null))
        .then((passport) => {
          if (!isValidPassport(passport)) return null;
          const path = `/p/${encodeURIComponent(passport.code)}`;
          if (lastResult && lastResult.recordId === targetId && lastResult.name === targetName) {
            lastResult.passportUrl = `${location.origin}${path}`;
          }
          if (!$("result")?.hidden && lastResult && lastResult.recordId === targetId && lastResult.name === targetName && passportLink) {
            passportLink.href = path;
            passportLink.textContent = t("passport.view", "View evidence passport");
            passportLink.hidden = false;
          }
          return passport;
        })
        .catch(() => null);
    }

    if (!rerender && prefs.autoRead && (verdict === "RED" || verdict === "AMBER")) {
      setTimeout(() => {
        if (resultSeq === seq && lastResult && !$("result")?.hidden) readResultAloud();
      }, 350);
    }
  }

  let pendingOfflineMatch = null;
  function retryPendingOfflineMatch() {
    const pending = pendingOfflineMatch;
    if (!pending || !appBooted || flowBusy || navigator.onLine === false) return;
    setTimeout(() => {
      if (navigator.onLine === false || flowBusy || pendingOfflineMatch !== pending) return;
      pendingOfflineMatch = null;
      runMatch(pending);
    }, 0);
  }
  addEventListener("online", retryPendingOfflineMatch);

  async function runMatch(payload) {
    if (flowBusy) return;
    pendingOfflineMatch = null;
    clearFormError();
    const token = beginFlow("match", "status.checking", "Checking official lists…");
    try {
      const res = await fetchWithTimeout(
        "/api/match",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...payload, lang: apiLang() }),
        },
        20000
      );
      if (!flowAlive(token)) return;
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        if (!flowAlive(token)) return;
        if (res.status === 429) {
          if (!endFlow(token)) return;
          const wait = res.headers.get("Retry-After") || "5";
          setStatus(
            fmt(t("status.rateLimited", "Too many checks. Please wait {n} seconds and try again."), { n: wait }),
            true
          );
          scrollToBelowHeader(statusEl);
          return;
        }
        throw new Error(data.error || "match");
      }
      const data = await res.json();
      if (!flowAlive(token)) return;
      if (!isValidMatchResponse(data)) throw new Error("contract");
      if (!endFlow(token)) return;
      setStatus("");
      renderResult(data, payload);
    } catch (error) {
      if (!flowAlive(token)) return;
      if (navigator.onLine === false) pendingOfflineMatch = payload;
      endFlow(token);
      const message =
        error?.code === "timeout"
          ? t("status.checkTimeout", "Checking took too long. Check your connection and try again.")
          : navigator.onLine === false
            ? t("offline.checkQueued", "You're offline. We'll check automatically when you're back online.")
            : t("status.unavailable", "The recall list is unavailable right now. Try again when connected.");
      setStatus(message, true);
      scrollToBelowHeader(statusEl);
    }
  }

  form?.addEventListener("submit", (event) => {
    event.preventDefault();
    if (flowBusy) return;
    clearFormError();
    const payload = {
      product_name: $("input-name").value.trim(),
      registration_no: $("input-reg").value.trim(),
      batch_no: $("input-batch").value.trim(),
    };
    if (!payload.product_name && !payload.registration_no && !payload.batch_no) {
      pendingOfflineMatch = null;
      setStatus("");
      showFormError(t("status.needFields", "Enter a product name, registration number, or batch first."));
      return;
    }
    runMatch(payload);
  });

  function resetScanView({ focus = true } = {}) {
    pendingOfflineMatch = null;
    cancelFlow();
    const result = $("result");
    const scanner = $("scanner-area");
    if (result) result.hidden = true;
    if (scanner) scanner.hidden = false;
    lastResult = null;
    lastResultData = null;
    lastResultPayload = null;
    resultSeq += 1;
    if (speechActive) stopSpeaking();
    if ($("v-explain")) $("v-explain").hidden = true;
    if ($("v-explain-list")) $("v-explain-list").replaceChildren();
    if ($("v-explain-source")) $("v-explain-source").textContent = "";
    if ($("result-announce")) $("result-announce").textContent = "";
    showForm(false);
    setStatus("");
    if (ocrNote) ocrNote.hidden = true;
    syncFieldAria();
    hideQualityGate();
    if ($("v-bundle")) $("v-bundle").hidden = true;
    const passport = $("v-passport");
    if (passport) {
      passport.hidden = true;
      passport.removeAttribute("href");
    }
    for (const id of ["input-name", "input-reg", "input-batch"]) $(id).value = "";
    window.scrollTo({ top: 0, behavior: "auto" });
    if (focus) $("cam-btn")?.focus({ preventScroll: true });
  }

  $("v-again")?.addEventListener("click", () => resetScanView({ focus: true }));

  $("v-share")?.addEventListener("click", shareResult);
  $("v-bundle")?.addEventListener("click", shareBundle);

  function readResultAloud() {
    if (!lastResult) return false;
    const pieces = [lastResult.title, lastResult.text, ...(lastResult.explanation || []), lastResult.record]
      .map((part) => String(part || "").trim())
      .filter(Boolean);
    return speakText(pieces.join(". "), {
      onError: (reason) => {
        showToast(
          reason === "no_voices" || reason === "unsupported" || reason === "empty"
            ? t("listen.unavailable", "Read aloud is not available on this device.")
            : t("listen.failed", "Could not read this aloud. Try again.")
        );
      },
    });
  }

  $("v-listen")?.addEventListener("click", () => {
    if (!lastResult) return;
    if (speechActive) {
      stopSpeaking();
      return;
    }
    readResultAloud();
  });

  /* ---------- Category chips ---------- */

  const chips = [...document.querySelectorAll(".category-row .chip")];
  function renderChips() {
    for (const chip of chips) {
      chip.setAttribute("aria-pressed", String((chip.dataset.category || "") === prefs.category));
    }
  }
  for (const chip of chips) {
    chip.addEventListener("click", () => {
      prefs.category = chip.dataset.category || "";
      savePrefs();
      renderChips();
      trendingLoaded = false;
      if (views.community && !views.community.hidden) loadTrending(true);
    });
  }

  /* ---------- Data controls ---------- */

  let clearArmed = false;
  let clearTimer = null;
  $("clear-data")?.addEventListener("click", (event) => {
    const button = event.currentTarget;
    if (!clearArmed) {
      clearArmed = true;
      button.textContent = t("clear.confirm", "Tap again to clear");
      clearTimer = setTimeout(() => {
        clearArmed = false;
        button.textContent = t("profile.clearAll", "Clear all my data");
      }, 4000);
      return;
    }
    clearTimeout(clearTimer);
    clearArmed = false;
    button.textContent = t("profile.clearAll", "Clear all my data");
    scans = [];
    alerts = [];
    clearChat();
    clearShares();
    try {
      localStorage.removeItem(SCANS_KEY);
      localStorage.removeItem(ALERTS_KEY);
    } catch {}
    renderScans();
    renderBell();
    showToast(t("clear.done", "Your scans, alerts and chat were removed from this device."));
  });

  /* ---------- Assistant (lazy js/app-assistant.js) ---------- */

  $("assistant-btn")?.addEventListener("click", () => {
    ensureModule("assistant").then((m) => m?.openAssistant($("assistant-btn"))).catch(() => {});
  });
  $("aside-assistant")?.addEventListener("click", () => {
    ensureModule("assistant").then((m) => m?.openAssistant($("aside-assistant"))).catch(() => {});
  });

  /* ---------- Forwarded warning check (lazy js/app-warning.js) ---------- */

  /* ---------- Header actions ---------- */

  $("warning-btn")?.addEventListener("click", () => {
    ensureModule("warning").then((m) => m?.openWarning($("warning-btn"))).catch(() => {});
  });
  $("settings-btn")?.addEventListener("click", () => {
    if (maybeAutoAreaHelp("settings", $("settings-btn"))) return;
    openSheet(t("sheet.settings", "Settings"), buildSettings, $("settings-btn"), "settings");
  });
  $("help-btn")?.addEventListener("click", () => {
    openSheet(t("help.title", "Need help?"), buildHelp, $("help-btn"), "help");
  });
  $("community-help-btn")?.addEventListener("click", (event) => {
    openAreaHelp("community", event.currentTarget);
  });
  $("profile-help-btn")?.addEventListener("click", (event) => {
    openAreaHelp("profile", event.currentTarget);
  });
  $("notif-btn")?.addEventListener("click", () => {
    openSheet(t("sheet.notifications", "Notifications"), buildNotifications, $("notif-btn"), "notifications");
  });

  /* ---------- Demo profile (lazy js/app-demo.js) ---------- */

  function loadDemoProfile() {
    ensureModule("demo").then((m) => m?.loadDemoProfile()).catch(() => {});
  }

  function removeDemoProfile() {
    ensureModule("demo").then((m) => m?.removeDemoProfile()).catch(() => {});
  }

  function renderDemoBanner() {
    const m = window.RRappModules.demo;
    if (m) { m.renderDemoBanner(); return; }
    if (prefs.demo) ensureModule("demo").then((mm) => mm?.renderDemoBanner()).catch(() => {});
  }

  function localizeChrome() {
    const setLabel = (id, key, fallback) => {
      const el = $(id);
      if (!el) return;
      const text = t(key, fallback);
      el.setAttribute("aria-label", text);
      el.setAttribute("title", text);
    };
    setLabel("assistant-btn", "nav.assistant", "Ask RecallRadar");
    setLabel("settings-btn", "nav.settings", "Settings");
    setLabel("help-btn", "nav.help", "Help");
    setLabel("community-help-btn", "nav.help", "Help");
    setLabel("profile-help-btn", "nav.help", "Help");
    setLabel("sheet-help-btn", "nav.help", "Help");
    setLabel("mic-name", "mic.speakName", "Speak product name");
    setLabel("mic-reg", "mic.speakReg", "Speak registration number");
    setLabel("mic-batch", "mic.speakBatch", "Speak batch number");
    renderBell();
    setLabel("app-search-mic", "voice.search", "Search by voice");
    setLabel("filter-btn", "nav.filter", "Filter recalls");
    setLabel("community-mic", "voice.search", "Search by voice");
    const appSearch = $("app-search");
    if (appSearch) appSearch.setAttribute("aria-label", t("nav.search", "Search recalls"));
    const communitySearch = $("community-search");
    if (communitySearch) communitySearch.setAttribute("aria-label", t("community.searchAria", "Search community"));
    const nav = document.querySelector(".app-nav");
    if (nav) nav.setAttribute("aria-label", t("nav.main", "Main"));
    const catGrid = $("cat-grid");
    if (catGrid) catGrid.setAttribute("aria-label", t("nav.categories", "Product category"));
    const sortGroup = document.querySelector(".community-sort");
    if (sortGroup) sortGroup.setAttribute("aria-label", t("community.sort", "Sort community"));
    const catGroup = $("community-categories");
    if (catGroup) catGroup.setAttribute("aria-label", t("community.filterCategory", "Filter by category"));
    const heroGroup = document.querySelector(".hero-dots");
    if (heroGroup) heroGroup.setAttribute("aria-label", t("hero.choose", "Choose an instruction"));
    const sheetClose = layer?.querySelector(".sheet-head button[data-close-sheet]");
    if (sheetClose) {
      sheetClose.setAttribute("aria-label", t("sheet.close", "Close"));
      sheetClose.setAttribute("title", t("sheet.close", "Close"));
    }
    syncFlowUI();
    if (flowBusy) setStatus(t(flowBusy.key, flowBusy.fallback));
    if (typeToggle) typeToggle.textContent = form.hidden ? t("ui.typeInstead", "Type the name instead") : t("ui.hideFields", "Hide the fields");
    const clearBtn = $("clear-data");
    if (clearBtn && !clearArmed) clearBtn.textContent = t("profile.clearAll", "Clear all my data");
    renderHeroLabels();
    syncListenButton();
    syncEasyRead();
    syncGuideButton();
  }

  function refreshLocalizedUI() {
    updateHeaderMetrics();
    localizeChrome();
    if (lastMeta) renderMeta(lastMeta);
    renderScans();
    renderBell();
    renderDemoBanner();
    renderChips();
    renderCatTiles();
    if (lastQualityIssues.length && $("quality-gate") && !$("quality-gate").hidden) renderQualityGate();
    if (activeSheetKind === "settings" && layer && !layer.hidden && document.body.classList.contains("sheet-open")) {
      sheetTitle.textContent = t("sheet.settings", "Settings");
      sheetBody.replaceChildren();
      buildSettings(sheetBody);
      window.RRi18n?.apply();
      const langButton = sheetBody.querySelector(`button[data-lang="${prefs.lang}"]`);
      (langButton || sheetBody.querySelector("button"))?.focus({ preventScroll: true });
    }
    if (activeSheetKind.endsWith("-help") && layer && !layer.hidden && document.body.classList.contains("sheet-open")) {
      const area = activeSheetKind.slice(0, -"-help".length);
      if (AREA_HELP_AREAS.includes(area)) {
        const focusedIndex = [...sheetBody.querySelectorAll("button")].indexOf(document.activeElement);
        sheetTitle.textContent = t("help.title", "Need help?");
        sheetBody.replaceChildren();
        buildAreaHelp(sheetBody, area);
        window.RRi18n?.apply();
        const rebuiltButtons = [...sheetBody.querySelectorAll("button")];
        if (focusedIndex >= 0) {
          (rebuiltButtons[focusedIndex] || rebuiltButtons[0])?.focus({ preventScroll: true });
        } else {
          layer.querySelector(".sheet-head button[data-close-sheet]")?.focus({ preventScroll: true });
        }
      }
    }
    if (lastResultData && lastResultPayload && $("result") && !$("result").hidden) {
      renderResult(lastResultData, lastResultPayload, { rerender: true });
    }
    if (views.community && !views.community.hidden && window.RRappModules.community) {
      if (trendingLoaded) window.RRappModules.community.renderTrending();
      else loadTrending(true);
    }
  }

  let appBooted = false;
  document.addEventListener("rri18n:change", () => {
    if (appBooted) refreshLocalizedUI();
  });
  addEventListener("resize", updateHeaderMetrics);

  /* ---------- Lazy module context ---------- */

  window.RRappCtx = {
    $, t, fmt, icon, voiceLang, apiLang, categoryLabel, countryLabel, topValue,
    consentCounts, consentChat, appendChat, clearChat, noteMemory, attachVoice,
    openSheet, closeSheet, maybeAutoAreaHelp, openAreaHelp, safeHttps, showToast, copyText, prepareImage,
    fetchWithTimeout, renderChips, renderCatTiles, renderListSkeleton, savePrefs,
    CATEGORY_LABELS, CONSENT_VERSION, PREFS_KEY, SCANS_KEY, ALERTS_KEY, SHARES_KEY, CHAT_KEY, MEMORY_KEY, views,
    loadTrending,
    get prefs() { return prefs; }, set prefs(v) { prefs = v; },
    get scans() { return scans; }, set scans(v) { scans = v; },
    get alerts() { return alerts; }, set alerts(v) { alerts = v; },
    get chat() { return chat; }, set chat(v) { chat = v; },
    get shares() { return shares; }, set shares(v) { shares = v; },
    get memory() { return memory; }, set memory(v) { memory = v; },
    get trending() { return trending; }, set trending(v) { trending = v; },
    get trendingLoaded() { return trendingLoaded; }, set trendingLoaded(v) { trendingLoaded = v; },
  };

  /* ---------- Boot ---------- */

  async function bootApp() {
    scans = loadScans();
    alerts = loadAlerts();
    chat = loadChat();
    shares = loadShares();
    memory = loadMemory();
    updateHeaderMetrics();
    const header = appHeader();
    if (header && "ResizeObserver" in window) new ResizeObserver(updateHeaderMetrics).observe(header);
    const langOk = window.RRi18n ? await window.RRi18n.setLang(prefs.lang || "en-SG") : true;
    if (!langOk) {
      prefs.lang = "en-SG";
      if (window.RRi18n) await window.RRi18n.setLang("en-SG");
    }
    syncAlerts();
    route();
    loadMeta();
    appBooted = true;
    refreshLocalizedUI();

    const lastAlertCheck = Number(localStorage.getItem(ALERT_CHECK_KEY) || 0);
    if (prefs.notify && Date.now() - lastAlertCheck > 6 * 60 * 60 * 1000) scheduleAlertCheck();
    startHero();
    maybeShowConsent();
  }

  bootApp();

  addEventListener("pagehide", () => {
    stopCamera();
    stopListening();
    if (speechActive) stopSpeaking();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      stopCamera();
      stopListening();
      if (speechActive) stopSpeaking();
    }
  });

  if ("serviceWorker" in navigator && !["localhost", "127.0.0.1"].includes(location.hostname)) {
    addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
  }
})();
