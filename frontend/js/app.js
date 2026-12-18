(() => {
  const $ = (id) => document.getElementById(id);
  const t = (key, fallback) => window.RRi18n?.t(key, fallback) ?? fallback;
  const voiceLang = () => (prefs.lang === "ms" ? "ms-MY" : prefs.lang === "th" ? "th-TH" : prefs.lang === "zh" ? "zh-CN" : prefs.lang === "fil" ? "fil-PH" : "en-SG");
  const apiLang = () => (prefs.lang === "en-SG" ? "en" : prefs.lang);
  const fmt = (template, vars) => template.replace(/\{(\w+)\}/g, (_, key) => vars[key] ?? "");
  const SVG_NS = "http://www.w3.org/2000/svg";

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
      }).catch((err) => { delete modulePromises[name]; throw err; });
    }
    return modulePromises[name];
  }

  /* ---------- Preferences ---------- */

  const PREFS_KEY = "recallradar_app_v1";
  const COUNTRIES = [
    ["SG", "Singapore"],
    ["MY", "Malaysia"],
    ["PH", "Philippines"],
  ];
  const defaults = { country: "SG", category: "", lang: "en-SG", notify: false, consent: null, easyRead: false, guideSeen: false, tourSeen: false };
  let prefs = { ...defaults };
  try {
    const saved = JSON.parse(localStorage.getItem(PREFS_KEY) || "{}");
    if (saved && typeof saved === "object") prefs = { ...defaults, ...saved };
  } catch {}
  document.documentElement.classList.toggle("large-text", Boolean(prefs.easyRead));
  if (prefs.category === "Cosmetics") prefs.category = "Cosmetic";
  if (!COUNTRIES.some(([code]) => code === prefs.country)) prefs.country = defaults.country;
  if (!["en-SG", "ms", "zh", "fil"].includes(prefs.lang)) prefs.lang = defaults.lang;
  const CATEGORY_LABELS = {
    Medicine: "Medicine",
    Cosmetic: "Cosmetics",
    Food: "Food",
    "Medical Devices": "Devices",
  };
  const CATEGORY_LABELS_ZH = {
    Medicine: "药品",
    Cosmetic: "化妆品",
    Food: "食品",
    "Medical Devices": "医疗器械",
  };
  const CATEGORY_LABELS_MS = {
    Medicine: "Ubat",
    Cosmetic: "Kosmetik",
    Food: "Makanan",
    "Medical Devices": "Peranti",
  };
  const CATEGORY_LABELS_FIL = {
    Medicine: "Gamot",
    Cosmetic: "Kosmetiko",
    Food: "Pagkain",
    "Medical Devices": "Mga medikal na device",
  };
  const categoryLabel = (code) =>
    (prefs.lang === "zh" ? CATEGORY_LABELS_ZH[code] : prefs.lang === "ms" ? CATEGORY_LABELS_MS[code] : prefs.lang === "fil" ? CATEGORY_LABELS_FIL[code] : CATEGORY_LABELS[code]) || code;
  const savePrefs = () => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {}
  };

  /* ---------- Consent + local memory ---------- */

  const CONSENT_VERSION = 1;
  const CHAT_KEY = "recallradar_chat_v1";
  const SHARES_KEY = "recallradar_shares_v1";
  const MEMORY_KEY = "recallradar_assistant_memory_v1";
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
    const focused = document.activeElement;
    if (focused instanceof HTMLElement && Object.values(views).some((view) => view.contains(focused))) {
      focused.blur();
    }
    for (const [name, view] of Object.entries(views)) view.hidden = name !== active;
    for (const item of navItems) {
      if (item.dataset.tab === active) item.setAttribute("aria-current", "page");
      else item.removeAttribute("aria-current");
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
    if (active === "community") ensureModule("community").then((m) => m?.loadTrending()).catch(() => {});
  }

  addEventListener("hashchange", route);

  /* ---------- Freshness + app meta ---------- */

  function setFreshness(meta) {
    const badge = document.querySelector("[data-meta-freshness]");
    if (!badge) return;
    const now = Math.floor(Date.now() / 1000);
    const age = Math.max(0, now - (meta.last_synced_unix || now));
    const state = meta.data_mode === "demo" ? "demo" : age < 86400 ? "fresh" : age < 604800 ? "aging" : "stale";
    const when = !meta.last_synced_unix
      ? t("meta.time.unknown", "unknown")
      : age < 60
        ? t("meta.time.justNow", "just now")
        : age < 3600
          ? fmt(t("meta.time.minutes", "{n}m ago"), { n: Math.floor(age / 60) })
          : age < 86400
            ? fmt(t("meta.time.hours", "{n}h ago"), { n: Math.floor(age / 3600) })
            : fmt(t("meta.time.days", "{n}d ago"), { n: Math.floor(age / 86400) });
    badge.classList.remove("freshness-fresh", "freshness-aging", "freshness-stale", "freshness-demo", "freshness-unknown", "freshness-unavailable");
    badge.classList.add(`freshness-${state}`);
    badge.textContent = fmt(t("meta.badge", "{tag} · {state} · {n} records · {when}"), {
      tag: meta.data_mode === "demo" ? t("meta.tag.demo", "Demo data") : t("meta.tag.official", "Official data"),
      state: t(`meta.state.${state}`, state),
      n: meta.record_count.toLocaleString(),
      when,
    });
  }

  let lastMeta = null;

  function renderMeta(meta) {
    setFreshness(meta);
    const appMeta = $("app-meta");
    if (appMeta) {
      appMeta.textContent = fmt(t("meta.summary", "{n} official records from {a} agencies."), {
        n: meta.record_count.toLocaleString(),
        a: meta.agencies?.length || 0,
      });
    }
    const asideMeta = $("aside-meta");
    if (asideMeta) {
      asideMeta.textContent = fmt(t("meta.aside", "{n} records · {a} agencies · manifest {status}"), {
        n: meta.record_count.toLocaleString(),
        a: meta.agencies?.length || 0,
        status: meta.manifest_status || "unknown",
      });
    }
  }

  async function loadMeta() {
    try {
      const res = await fetch("/api/meta");
      if (!res.ok) return;
      lastMeta = await res.json();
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

  const SCANS_KEY = "recallradar_scans_v1";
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
      note.textContent = "No checks yet. Your last three will appear here.";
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
      meta.textContent = [scan.agency, scan.date, scan.category ? categoryLabel(scan.category) : ""].filter(Boolean).join(" · ") || "Checked on this device";
      body.append(name, meta);
      row.appendChild(body);

      const time = document.createElement("span");
      time.className = "saved__meta";
      time.textContent = new Date(scan.at).toLocaleDateString();
      row.appendChild(time);

      list.appendChild(row);
    }
    renderAsideScans();
  }

  /* ---------- Alerts ---------- */

  const ALERTS_KEY = "recallradar_alerts_v1";
  const ALERT_CHECK_KEY = "recallradar_alert_check_v1";
  const ALERT_MANIFEST_KEY = "recallradar_alert_manifest_v1";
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
    if (!dot) return;
    dot.hidden = !alerts.some((alert) => !alert.read);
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
      if (showResult) showToast("No saved products yet.");
      return;
    }
    let changed = false;
    for (const scan of scans) {
      try {
        const res = await fetch("/api/match", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            product_name: scan.name,
            registration_no: scan.registration_no || "",
            batch_no: scan.batch_no || "",
            lang: "en",
          }),
        });
        if (!res.ok) continue;
        const data = await res.json();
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
    if (showResult) showToast(changed ? "New alerts added." : "No new alerts.");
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
  let lastTrigger = null;
  let closeTimer = null;
  let sheetDrag = null;
  let sheetTouchStart = null;

  function setSheetExpanded(expanded) {
    if (!sheetEl) return;
    sheetEl.classList.toggle("is-expanded", expanded);
    sheetEl.style.height = "";
    sheetHandle?.setAttribute("aria-expanded", String(expanded));
    requestAnimationFrame(updateSheetShort);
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
    sheetHandle?.setAttribute("aria-expanded", String(atTop));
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

  function openSheet(title, build, trigger) {
    clearTimeout(closeTimer);
    lastTrigger = trigger || null;
    sheetTitle.textContent = title;
    sheetBody.replaceChildren();
    build(sheetBody);
    resetSheetSize();
    window.RRi18n?.apply();
    layer.hidden = false;
    document.body.style.overflow = "hidden";
    requestAnimationFrame(() => {
      layer.classList.add("is-open");
      updateSheetShort();
    });
    layer.querySelector(".sheet-head .icon-btn")?.focus();
  }

  function closeSheet() {
    if (!layer || layer.hidden) return;
    if (consentPrompt) {
      consentPrompt = false;
      if (!consentDecided()) setConsent(false, false);
      queueTourAfterConsent();
    }
    resetSheetSize();
    layer.classList.remove("is-open");
    document.body.style.overflow = "";
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    closeTimer = setTimeout(() => {
      layer.hidden = true;
      lastTrigger?.focus();
      lastTrigger = null;
    }, reduce ? 0 : 340);
  }

  layer?.addEventListener("click", (event) => {
    if (event.target.closest("[data-close-sheet]")) closeSheet();
  });

  addEventListener("keydown", (event) => {
    if (event.key === "Escape" && layer && !layer.hidden) closeSheet();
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
    countsLabel.textContent = t("consent.countsLabel", "Personalisation & anonymous counts");
    const countsNote = document.createElement("div");
    countsNote.className = "settings-note";
    countsNote.textContent = t(
      "consent.countsNote",
      "Use your checks for For you and assistant suggestions. Count scans and shared alerts by product and country — no device ID, no profile."
    );
    countsLeft.append(countsLabel, countsNote);
    const countsSwitch = consentSwitch(countsLabel.textContent, firstRun ? true : consentCounts());
    countsRow.append(countsLeft, countsSwitch);
    body.appendChild(countsRow);

    const chatRow = document.createElement("div");
    chatRow.className = "settings-row";
    const chatLeft = document.createElement("div");
    const chatLabel = document.createElement("div");
    chatLabel.className = "settings-row__label";
    chatLabel.textContent = t("consent.chatLabel", "Assistant memory");
    const chatNote = document.createElement("div");
    chatNote.className = "settings-note";
    chatNote.textContent = t(
      "consent.chatNote",
      "Keep our conversation on this device so you can review or clear it. The assistant still sees only your current message."
    );
    chatLeft.append(chatLabel, chatNote);
    const chatSwitch = consentSwitch(chatLabel.textContent, firstRun ? true : consentChat());
    chatRow.append(chatLeft, chatSwitch);
    body.appendChild(chatRow);

    const privacy = document.createElement("a");
    privacy.className = "settings-note";
    privacy.href = "/about.html";
    privacy.target = "_blank";
    privacy.rel = "noopener noreferrer";
    privacy.textContent = t("consent.privacyLink", "Read the privacy note");
    privacy.style.display = "inline-block";
    privacy.style.marginTop = "var(--space-3)";
    body.appendChild(privacy);

    const save = document.createElement("button");
    save.type = "button";
    save.className = "btn btn--primary btn--block";
    save.textContent = editing
      ? t("consent.save", "Save choices")
      : t("consent.allow", "Allow selected");
    save.style.marginTop = "var(--space-4)";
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
    openSheet(t("consent.title", "Your privacy choices"), (body) => buildConsent(body, editing), trigger);
  }

  function maybeShowConsent() {
    if (consentDecided()) return;
    if (!prefs.tourSeen && !prefs.demo) tourPending = true;
    setTimeout(() => {
      if (!consentDecided() && layer?.hidden) openConsent(false);
    }, 900);
  }

  function buildSettings(body) {
    const field = document.createElement("div");
    field.className = "field";
    const label = document.createElement("label");
    label.className = "field__label";
    label.htmlFor = "set-country";
    label.textContent = "Country";
    const select = document.createElement("select");
    select.className = "select";
    select.id = "set-country";
    for (const [code, name] of COUNTRIES) {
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
    lang.className = "settings-row";
    const langLabel = document.createElement("div");
    langLabel.className = "settings-row__label";
    langLabel.textContent = "Language";
    const segmented = document.createElement("div");
    segmented.className = "segmented";
    segmented.id = "set-language";
    segmented.setAttribute("role", "group");
    segmented.setAttribute("aria-label", "Language");
    for (const [code, label] of [["en-SG", "English"], ["ms", "Melayu"], ["zh", "中文"], ["fil", "Tagalog"]]) {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.dataset.lang = code;
      button.setAttribute("aria-pressed", String(prefs.lang === code));
      button.addEventListener("click", () => {
        prefs.lang = code;
        savePrefs();
        window.RRi18n?.setLang(code);
        for (const sibling of segmented.children) {
          sibling.setAttribute("aria-pressed", String(sibling.dataset.lang === code));
        }
        renderScans();
        if (views.community && !views.community.hidden) {
          trendingLoaded = false;
          loadTrending(true);
        }
        if (camBtnLabel && !live) camBtnLabel.textContent = t("ui.startCamera", "Start camera");
        typeToggle.textContent = form.hidden ? t("ui.typeInstead", "Type the name instead") : t("ui.hideFields", "Hide the fields");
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
    easyLabel.textContent = t("guide.easyRead", "Easy read: larger text");
    const easyNote = document.createElement("div");
    easyNote.className = "settings-note";
    easyNote.textContent = t("guide.easyNote", "Bigger text and buttons for easier reading.");
    easyLeft.append(easyLabel, easyNote);
    const easySwitch = document.createElement("button");
    easySwitch.type = "button";
    easySwitch.className = "switch";
    easySwitch.setAttribute("role", "switch");
    easySwitch.setAttribute("aria-label", easyLabel.textContent);
    easySwitch.setAttribute("aria-checked", String(Boolean(prefs.easyRead)));
    easySwitch.dataset.easySwitch = "";
    easySwitch.addEventListener("click", () => setEasyRead(!prefs.easyRead));
    easyRow.append(easyLeft, easySwitch);
    body.appendChild(easyRow);

    const notifyRow = document.createElement("div");
    notifyRow.className = "settings-row";
    const notifyLeft = document.createElement("div");
    const notifyLabel = document.createElement("div");
    notifyLabel.className = "settings-row__label";
    notifyLabel.textContent = "Browser alerts";
    const notifyNote = document.createElement("div");
    notifyNote.className = "settings-note";
    notifyNote.textContent = "While the app is open.";
    notifyLeft.append(notifyLabel, notifyNote);
    const notifySwitch = document.createElement("button");
    notifySwitch.type = "button";
    notifySwitch.className = "switch";
    notifySwitch.setAttribute("role", "switch");
    notifySwitch.setAttribute("aria-label", "Browser alerts");
    notifySwitch.setAttribute("aria-checked", String(Boolean(prefs.notify)));
    notifySwitch.addEventListener("click", async () => {
      try {
        if (!prefs.notify) {
          if (!("Notification" in window)) {
            showToast("This browser does not support alerts.");
            return;
          }
          const permission = await Notification.requestPermission();
          if (permission !== "granted") {
            showToast("Alerts were not allowed.");
            return;
          }
        }
        prefs.notify = !prefs.notify;
        savePrefs();
        notifySwitch.setAttribute("aria-checked", String(prefs.notify));
        showToast(prefs.notify ? "Browser alerts on" : "Browser alerts off");
      } catch {
        showToast("Could not change alerts.");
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
    privacyButton.addEventListener("click", () => openConsent(true, privacyButton));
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
      check.textContent = "Check saved products now";
      check.addEventListener("click", () => checkSavedScans(true));
      body.appendChild(check);
    }

    const links = document.createElement("div");
    links.className = "link-list";
    const mine = document.createElement("a");
    mine.href = "#profile";
    mine.textContent = "My scans";
    mine.addEventListener("click", () => closeSheet());
    links.append(mine);
    body.appendChild(links);

    const privacy = document.createElement("p");
    privacy.className = "settings-note";
    privacy.textContent = "No account. Scans, alerts and preferences stay on this device.";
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
      action.textContent = "Scan a product";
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
      meta.textContent = [alert.verdict === "RED" ? "On an official recall list" : "Possible match", alert.agency, alert.date].filter(Boolean).join(" · ");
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
    if (!result) return "Check this product on RecallRadar.";
    const verdict = result.verdict === "RED"
      ? "is on an official recall list"
      : result.verdict === "AMBER"
        ? "may match an official recall notice"
        : "is not on the synced recall lists";
    const url = result.url || `${location.origin}/recall.html`;
    return `RecallRadar: ${result.name} ${verdict}. ${url}`;
  }

  const alertShared = new Set();

  function recordAlertShare() {
    if (!consentCounts() || !lastResult) return;
    const recordId = lastResult.recordId || `name:${lastResult.name.toLowerCase()}`;
    const key = `${recordId}|${prefs.country}`;
    if (alertShared.has(key)) return;
    alertShared.add(key);
    bumpShare(recordId, lastResult.name);
    fetch("/api/community/alert", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        record_id: recordId,
        product_name: lastResult.name,
        agency: lastResult.agency || "",
        category: lastResult.category || prefs.category,
        country: prefs.country,
      }),
    })
      .then(() => {
        trendingLoaded = false;
        searchTrendingKey = "";
      })
      .catch(() => {});
  }

  function buildShare(body) {
    const message = shareMessage();
    const url = lastResult?.url || `${location.origin}/recall.html`;
    const text = shareMessage().replace(url, "").trim();

    const note = document.createElement("p");
    note.className = "settings-note";
    note.textContent = t("share.note", "Send the product name and the official link.");
    body.appendChild(note);

    const list = document.createElement("div");
    list.className = "link-list";
    const links = [
      ["WhatsApp", `https://wa.me/?text=${encodeURIComponent(message)}`],
      ["Telegram", `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`],
      ["SMS", `sms:?&body=${encodeURIComponent(message)}`],
      ["Email", `mailto:?subject=${encodeURIComponent("RecallRadar alert")}&body=${encodeURIComponent(message)}`],
    ];
    for (const [name, href] of links) {
      const link = document.createElement("a");
      link.href = href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = name;
      link.addEventListener("click", recordAlertShare);
      list.appendChild(link);
    }
    body.appendChild(list);

    const copy = document.createElement("button");
    copy.className = "btn btn--primary btn--block";
    copy.type = "button";
    copy.textContent = t("share.copy", "Copy message");
    copy.addEventListener("click", async () => {
      const ok = await copyText(message);
      if (ok) recordAlertShare();
      showToast(ok ? t("share.copied", "Copied the alert and link") : t("share.copyFailed", "Could not copy."));
    });
    body.appendChild(copy);
  }

  async function shareResult() {
    if (!lastResult) return;
    const message = shareMessage();
    const url = lastResult.url || `${location.origin}/recall.html`;
    if (navigator.share) {
      try {
        await navigator.share({ title: "RecallRadar", text: message, url });
        recordAlertShare();
        return;
      } catch (error) {
        if (error?.name === "AbortError") return;
      }
    }
    const ok = await copyText(message);
    if (ok) recordAlertShare();
    showToast(ok ? t("share.copied", "Copied the alert and link") : t("share.copyFailed", "Could not copy."));
    openSheet("Alert others", buildShare, $("v-share"));
  }

  function bundleMessage() {
    const r = lastResult;
    if (!r) return "";
    const lines = [`[OFFICIAL RECALL ALERT — ${r.agency || "Regulator"}]`, `Product: ${r.name}`];
    const ids = [
      r.registration ? `Reg: ${r.registration}` : "",
      r.batch ? `Batch: ${r.batch}` : "",
      r.hazard ? `Hazard: ${r.hazard}` : "",
    ].filter(Boolean);
    if (ids.length) lines.push(ids.join(" · "));
    if (r.text) lines.push(r.text);
    if (r.url) lines.push(`Official notice: ${r.url}`);
    if (r.passportUrl) lines.push(`Evidence passport: ${r.passportUrl}`);
    if (r.manifest) lines.push(`Evidence manifest: ${r.manifest}`);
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
    const url = lastResult?.url || `${location.origin}/recall.html`;
    const text = message.replace(url, "").trim();
    const channels = [
      ["WhatsApp", `https://wa.me/?text=${encodeURIComponent(message)}`],
      ["Telegram", `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`],
      ["SMS", `sms:?&body=${encodeURIComponent(message)}`],
      ["Email", `mailto:?subject=${encodeURIComponent("RecallRadar recall alert")}&body=${encodeURIComponent(message)}`],
    ];
    for (const [name, href] of channels) {
      const link = document.createElement("a");
      link.href = href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = name;
      link.addEventListener("click", recordAlertShare);
      links.appendChild(link);
    }
    body.appendChild(links);

    const copy = document.createElement("button");
    copy.type = "button";
    copy.className = "btn btn--primary btn--block";
    copy.textContent = t("share.copy", "Copy message");
    copy.addEventListener("click", async () => {
      const ok = await copyText(message);
      if (ok) recordAlertShare();
      showToast(ok ? t("share.bundleCopied", "Copied the alert with the official link and evidence passport.") : t("share.copyFailed", "Could not copy."));
      if (!ok) area.focus();
    });
    body.appendChild(copy);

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
    openSheet(t("share.bundle", "Share alert + evidence"), (body) => buildBundleShare(body, message), $("v-bundle"));
  }

  /* ---------- Community (shared state; lazy js/app-community.js) ---------- */

  const COUNTRY_NAMES = Object.fromEntries(COUNTRIES.map(([code, name]) => [code, name]));
  const COUNTRY_NAMES_ZH = { SG: "新加坡", MY: "马来西亚", PH: "菲律宾" };
  const COUNTRY_NAMES_FIL = { SG: "Singapore", MY: "Malaysia", PH: "Pilipinas" };
  const countryLabel = (code) =>
    prefs.lang === "zh"
      ? COUNTRY_NAMES_ZH[code] || COUNTRY_NAMES[code] || code
      : prefs.lang === "fil"
        ? COUNTRY_NAMES_FIL[code] || COUNTRY_NAMES[code] || code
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
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let heroIndex = 0;
  let heroTimer = null;

  function showHero(index) {
    if (!heroSlides.length) return;
    heroIndex = (index + heroSlides.length) % heroSlides.length;
    heroSlides.forEach((slide, i) => slide.classList.toggle("is-active", i === heroIndex));
    heroDots.forEach((dot, i) => {
      dot.classList.toggle("is-active", i === heroIndex);
      dot.setAttribute("aria-selected", String(i === heroIndex));
    });
  }

  function stopHero() {
    if (heroTimer) {
      clearInterval(heroTimer);
      heroTimer = null;
    }
  }

  function startHero() {
    if (reduceMotion.matches || heroSlides.length < 2) return;
    stopHero();
    heroTimer = setInterval(() => showHero(heroIndex + 1), 5200);
  }

  for (const dot of heroDots) {
    dot.addEventListener("click", () => {
      showHero(Number(dot.dataset.dot) || 0);
      startHero();
    });
  }
  const hero = $("hero");
  hero?.addEventListener("mouseenter", stopHero);
  hero?.addEventListener("mouseleave", startHero);
  hero?.addEventListener("focusin", stopHero);
  hero?.addEventListener("focusout", startHero);
  document.addEventListener("visibilitychange", () => (document.hidden ? stopHero() : startHero()));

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
    if (status) status.textContent = "Loading recalls…";
    const params = new URLSearchParams();
    params.set("limit", "4");
    if (prefs.category) params.set("category", prefs.category);
    try {
      const res = await fetch(`/api/recalls?${params}`);
      if (!res.ok) throw new Error("unavailable");
      const rows = await res.json();
      if (seq !== homeRecallsSeq) return;
      list.replaceChildren();
      if (!rows.length) {
        if (status) status.textContent = "No official recalls in this category yet.";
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
          location.hash = "#scan";
          showForm(true);
          $("input-name").value = record.product_name || "";
          $("input-reg").value = record.registration_no || "";
          $("input-batch").value = record.batch_no || "";
          runMatch({
            product_name: record.product_name || "",
            registration_no: record.registration_no || "",
            batch_no: record.batch_no || "",
          });
        });
        list.appendChild(row);
      }
    } catch {
      if (seq === homeRecallsSeq && status) status.textContent = "Recalls are unavailable right now.";
    }
  }

  /* ---------- Search ---------- */

  function attachVoice(button, input, onDone) {
    if (!button || !input) return;
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      button.hidden = true;
      return;
    }
    button.hidden = false;
    button.addEventListener("click", () => {
      const recognition = new SpeechRecognition();
      recognition.lang = voiceLang();
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.onstart = () => showToast("Listening…");
      recognition.onerror = () => showToast("Could not hear that. Try again.");
      recognition.onresult = (event) => {
        const text = event.results?.[0]?.[0]?.transcript || "";
        if (!text) return;
        input.value = text;
        onDone?.(text);
      };
      try {
        recognition.start();
      } catch {}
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
      const res = await fetch(`/api/community/trending?${params}`);
      if (!res.ok) return;
      const rows = await res.json();
      searchTrending = Array.isArray(rows) ? rows : [];
      searchTrendingKey = key;
    } catch {}
  }

  function checkRecord(record) {
    closeSheet();
    location.hash = "#scan";
    showForm(true);
    $("input-name").value = record.product_name || "";
    $("input-reg").value = record.registration_no || "";
    $("input-batch").value = record.batch_no || "";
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
      const res = await fetch(`/api/recalls?${params}`);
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
    } catch {
      status.textContent = t("category.unavailable", "Recalls are unavailable right now.");
    }
  }

  function openCategorySheet(category, trigger) {
    openSheet(
      fmt(t("category.title", "{category} recalls"), { category: categoryLabel(category) }),
      (body) => buildCategory(body, category),
      trigger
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
        const res = await fetch(`/api/recalls?${params}`);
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
      } catch {
        status.textContent = t("search.unavailable", "Search is unavailable right now.");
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
    openSheet(t("search.title", "Search recalls"), (body) => buildSearch(body, query), document.activeElement);
  }

  const appSearch = $("app-search");
  appSearch?.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      openSearch(appSearch.value.trim());
    }
  });
  attachVoice($("app-search-mic"), appSearch, (text) => openSearch(text));
  $("filter-btn")?.addEventListener("click", () => openSearch(""));
  $("see-all")?.addEventListener("click", () => openSearch(""));
  $("recalls-see-all")?.addEventListener("click", () => openSearch(""));

  /* ---------- Camera ---------- */

  const viewfinder = $("viewfinder");
  const video = $("vf-video");
  const camBtn = $("cam-btn");
  const camBtnLabel = $("cam-btn-label");
  let stream = null;
  let live = false;

  function stopCamera() {
    if (stream) {
      for (const track of stream.getTracks()) track.stop();
      stream = null;
    }
    if (video) {
      video.srcObject = null;
      video.hidden = true;
    }
    viewfinder?.classList.remove("is-live");
    viewfinder?.setAttribute("aria-label", "Start camera");
    live = false;
    if (camBtnLabel) camBtnLabel.textContent = t("ui.startCamera", "Start camera");
  }

  async function startCamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus(t("status.cameraUnavailable", "Camera is not available in this browser. Choose a photo or type the name instead."), true);
      return;
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      video.srcObject = stream;
      await video.play();
      video.hidden = false;
      viewfinder.classList.add("is-live");
      viewfinder.setAttribute("aria-label", "Take photo");
      if (camBtnLabel) camBtnLabel.textContent = t("ui.takePhoto", "Take photo");
      live = true;
      setStatus(t("status.cameraHint", "Keep the product name and batch inside the frame."));
    } catch {
      stopCamera();
      setStatus(t("status.cameraDenied", "Camera permission was not given. Choose a photo or type the name instead."), true);
    }
  }

  function captureFrame() {
    const width = video.videoWidth;
    const height = video.videoHeight;
    if (!width || !height) return null;
    const scale = Math.min(1, 1280 / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.85);
  }

  camBtn?.addEventListener("click", () => {
    if (!live) {
      startCamera();
      return;
    }
    const frame = captureFrame();
    stopCamera();
    if (frame) reviewPhoto({ dataUrl: frame, mimeType: "image/jpeg" });
  });

  viewfinder?.addEventListener("click", () => camBtn?.click());
  viewfinder?.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      camBtn?.click();
    }
  });

  $("photo")?.addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(new Error("read failed"));
      reader.readAsDataURL(file);
    }).catch(() => null);
    if (dataUrl) {
      const prepared = await prepareImage(String(dataUrl), file.type || "image/jpeg");
      reviewPhoto(prepared);
    }
  });

  /* ---------- Status + form ---------- */

  const statusEl = $("scan-status");
  const form = $("check-form");
  const typeToggle = $("type-toggle");

  function setStatus(message, isError = false) {
    if (!statusEl) return;
    statusEl.textContent = message || "";
    statusEl.classList.toggle("is-error", Boolean(isError));
  }

  function showForm(show) {
    if (!form || !typeToggle) return;
    form.hidden = !show;
    typeToggle.textContent = show ? t("ui.hideFields", "Hide the fields") : t("ui.typeInstead", "Type the name instead");
  }

  typeToggle?.addEventListener("click", () => {
    showForm(form.hidden);
    if (!form.hidden) $("input-name")?.focus();
  });

  function runSampleCheck() {
    showForm(true);
    $("input-name").value = "La Bliss Skin Brightening Cream";
    $("input-reg").value = "NOT100200697K";
    $("input-batch").value = "";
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
    if (opening) guideCard?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  });

  $("guide-close")?.addEventListener("click", () => {
    setGuide(false, true);
    guideBtn?.focus();
  });

  $("guide-photo")?.addEventListener("click", () => {
    if (!prefs.guideSeen) {
      prefs.guideSeen = true;
      savePrefs();
    }
    const input = $("photo");
    if (input) {
      input.value = "";
      input.click();
    }
  });

  $("guide-sample")?.addEventListener("click", () => {
    setGuide(false, true);
    runSampleCheck();
  });

  $("guide-listen")?.addEventListener("click", () => {
    if (!("speechSynthesis" in window)) {
      showToast(t("guide.speakUnavailable", "Read aloud is not available in this browser."));
      return;
    }
    const steps = [...document.querySelectorAll("#guide-steps li")].map((li) => li.textContent.trim()).filter(Boolean);
    const text = [t("guide.title", "Need help? Follow three steps"), ...steps].join(". ");
    speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = /[\u4e00-\u9fff]/.test(text) ? "zh-CN" : voiceLang();
    speechSynthesis.speak(utterance);
  });

  function syncEasyRead() {
    const on = Boolean(prefs.easyRead);
    document.documentElement.classList.toggle("large-text", on);
    const btn = $("easy-read-btn");
    if (btn) {
      btn.setAttribute("aria-pressed", String(on));
      btn.textContent = t(on ? "guide.easyReadOff" : "guide.easyRead", on ? "Easy read: normal text" : "Easy read: larger text");
    }
    document.querySelectorAll("[data-easy-switch]").forEach((el) => el.setAttribute("aria-checked", String(on)));
  }

  function setEasyRead(on) {
    prefs.easyRead = Boolean(on);
    savePrefs();
    syncEasyRead();
    showToast(prefs.easyRead ? t("guide.easyOn", "Easy read on") : t("guide.easyOff", "Easy read off"));
  }

  $("easy-read-btn")?.addEventListener("click", () => setEasyRead(!prefs.easyRead));
  document.addEventListener("rri18n:change", () => {
    syncEasyRead();
    syncGuideButton();
  });

  /* ---------- First-run guided tour ---------- */

  const tourSteps = [
    { selector: "#cam-btn", key: "tour.step1", fallback: "Tap the camera button to scan a product label." },
    { selector: 'label[for="photo"]', key: "tour.step2", fallback: "Or tap here to choose a photo from your device." },
    { selector: "#type-toggle", key: "tour.step3", fallback: "No photo? Tap here to type the product name or registration number." },
    { selector: "#sample-btn", key: "tour.step4", fallback: "Tap here to try a sample check and see a full result." },
  ];
  let tourPending = false;
  let tourState = null;

  function endTour({ skipped = false } = {}) {
    if (!tourState) return;
    const state = tourState;
    tourState = null;
    if (state.target && state.onTargetClick) {
      state.target.removeEventListener("click", state.onTargetClick, true);
    }
    window.removeEventListener("resize", state.reposition);
    window.removeEventListener("scroll", state.reposition, true);
    document.removeEventListener("keydown", state.onKeydown, true);
    if (state.root && state.onWheel) state.root.removeEventListener("wheel", state.onWheel);
    state.root?.remove();
    prefs.tourSeen = true;
    prefs.guideSeen = true;
    savePrefs();
    if (!skipped) {
      // Completed; the user can now use the highlighted actions.
    }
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
    tip.style.width = `${tipW}px`;
    const tipH = tip.offsetHeight || 140;
    const tipLeft = Math.min(Math.max(margin, left + (right - left) / 2 - tipW / 2), vw - tipW - margin);
    let tipTop = bottom + 14;
    if (tipTop + tipH > vh - margin) tipTop = Math.max(margin, top - tipH - 14);
    tip.style.left = `${tipLeft}px`;
    tip.style.top = `${tipTop}px`;
  }

  function showTourStep(index) {
    if (!tourState) return;
    if (tourState.target && tourState.onTargetClick) {
      tourState.target.removeEventListener("click", tourState.onTargetClick, true);
      tourState.target = null;
      tourState.onTargetClick = null;
    }
    const step = tourSteps[index];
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
    tourState.index = index;
    tourState.target = target;
    const onTargetClick = (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.stopImmediatePropagation) event.stopImmediatePropagation();
      advanceTour(1);
    };
    tourState.onTargetClick = onTargetClick;
    target.addEventListener("click", onTargetClick, true);
    const count = tourSteps.length;
    tourState.title.textContent = fmt(t("tour.stepOf", "Step {n} of {total}"), { n: index + 1, total: count });
    tourState.body.textContent = t(step.key, step.fallback);
    tourState.hint.textContent = t("tour.hint", "Tap the highlighted button or press Next.");
    tourState.next.textContent = index + 1 >= count ? t("tour.done", "Done") : t("tour.next", "Next");
    tourState.dots.textContent = tourSteps.map((_, i) => (i === index ? "●" : "○")).join(" ");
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
    if (nextIndex >= tourSteps.length) {
      endTour();
      return;
    }
    showTourStep(nextIndex);
  }

  function startTour() {
    if (tourState || prefs.tourSeen || prefs.demo) return;
    const scanView = $("view-scan");
    if (!scanView || scanView.hidden) {
      if (location.hash && location.hash !== "#scan") location.hash = "scan";
      setTimeout(() => {
        if (!tourState && !prefs.tourSeen && scanView && !scanView.hidden) startTour();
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
    const title = document.createElement("p");
    title.className = "tour-title";
    title.id = "tour-title";
    title.setAttribute("aria-live", "polite");
    const body = document.createElement("p");
    body.className = "tour-body";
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
      if (tourState && tourState.index + 1 >= tourSteps.length) endTour();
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
        endTour({ skipped: true });
      } else if (event.key === "Tab") {
        const focusables = [tourState.skip, tourState.next];
        const current = focusables.indexOf(document.activeElement);
        if (event.shiftKey && current <= 0) {
          event.preventDefault();
          focusables[1].focus();
        } else if (!event.shiftKey && current === focusables.length - 1) {
          event.preventDefault();
          focusables[0].focus();
        }
      }
    };
    const onWheel = (event) => event.preventDefault();
    root.addEventListener("wheel", onWheel, { passive: false });
    document.body.classList.add("tour-active");
    tourState = {
      root, blocks, ring, tip, title, body, hint, dots, skip, next,
      index: -1, target: null, onTargetClick: null,
      onWheel,
      reposition: () => positionTour(),
      onKeydown,
    };
    window.addEventListener("resize", tourState.reposition);
    window.addEventListener("scroll", tourState.reposition, true);
    document.addEventListener("keydown", onKeydown, true);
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
      return { issues, metrics: {} };
    }
  }

  async function prepareImage(dataUrl, mimeType = "image/jpeg") {
    try {
      const img = await loadImage(dataUrl);
      const maxDim = 1600;
      const width = img.naturalWidth || img.width;
      const height = img.naturalHeight || img.height;
      const scale = Math.min(1, maxDim / Math.max(width || 1, height || 1));
      if (scale === 1 && dataUrl.length < 1_500_000) return { dataUrl, mimeType };
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(width * scale));
      canvas.height = Math.max(1, Math.round(height * scale));
      const context = canvas.getContext("2d");
      if (!context) return { dataUrl, mimeType };
      context.drawImage(img, 0, 0, canvas.width, canvas.height);
      return { dataUrl: canvas.toDataURL("image/jpeg", 0.85), mimeType: "image/jpeg" };
    } catch {
      return { dataUrl, mimeType };
    }
  }

  let pendingPhoto = null;
  const qualityMessages = {
    small: () => t("quality.small", "The label looks small. Move closer so it fills the frame."),
    dark: () => t("quality.dark", "Too dark. Move to a brighter place or turn on the light."),
    glare: () => t("quality.glare", "Glare or flash reflection. Tilt the pack slightly and avoid direct flash."),
    blur: () => t("quality.blur", "Too blurry. Hold still and tap the label to focus."),
  };

  function hideQualityGate() {
    pendingPhoto = null;
    const gate = $("quality-gate");
    if (gate) gate.hidden = true;
    const list = $("quality-issues");
    if (list) list.replaceChildren();
  }

  function showQualityGate(issues) {
    const gate = $("quality-gate");
    if (!gate) return;
    const list = $("quality-issues");
    if (list) {
      list.replaceChildren();
      for (const issue of issues) {
        const li = document.createElement("li");
        li.textContent = (qualityMessages[issue] || (() => issue))();
        list.appendChild(li);
      }
    }
    gate.hidden = false;
  }

  async function reviewPhoto(prepared) {
    hideQualityGate();
    if ($("ocr-note")) $("ocr-note").hidden = true;
    pendingPhoto = prepared;
    const quality = await assessPhotoQuality(prepared.dataUrl);
    if (!quality.issues?.length) {
      const photo = pendingPhoto;
      hideQualityGate();
      handleImage(photo.dataUrl, photo.mimeType);
      return;
    }
    showQualityGate(quality.issues);
    setStatus(t("status.photoQuality", "Check the photo before reading the label."));
  }

  $("quality-use")?.addEventListener("click", () => {
    const photo = pendingPhoto;
    hideQualityGate();
    if (photo) handleImage(photo.dataUrl, photo.mimeType);
  });

  $("quality-retake")?.addEventListener("click", () => {
    hideQualityGate();
    setStatus(t("quality.retakeHint", "Retake or choose another clear photo."));
    const input = $("photo");
    if (input) {
      input.value = "";
      input.click();
    }
  });

  $("quality-type")?.addEventListener("click", () => {
    hideQualityGate();
    setStatus("");
    showForm(true);
    $("input-name")?.focus();
  });

  async function handleImage(dataUrl, mimeType) {
    hideQualityGate();
    if ($("ocr-note")) $("ocr-note").hidden = true;
    setStatus(t("status.reading", "Reading the label…"));
    try {
      const res = await fetch("/api/label-fields", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image_base64: dataUrl, mime_type: mimeType, lang: "en" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not read the label.");

      $("input-name").value = data.product_name || "";
      $("input-reg").value = data.registration_no || "";
      $("input-batch").value = data.batch_no || "";

      const hasAny = data.product_name || data.registration_no || data.batch_no;
      const ocrNote = $("ocr-note");
      if (!hasAny) {
        showForm(true);
        if (ocrNote) ocrNote.hidden = true;
        setStatus(t("status.readFailed", "Could not read the label. Type the details instead."), true);
        return;
      }
      showForm(true);
      setStatus(t("status.review", "Label read. Check the fields, then tap Check."));
      if (ocrNote) {
        const missing = !data.product_name || !data.registration_no || !data.batch_no;
        ocrNote.hidden = false;
        ocrNote.textContent = missing
          ? t("ocr.aiMissing", "AI-assisted extraction — some fields were not readable; type them in.")
          : t("ocr.aiNote", "AI-assisted extraction — review the fields before checking.");
      }
      $("input-name").focus();
    } catch (error) {
      showForm(true);
      setStatus(t("status.readFailed", "Could not read the label. Type the details instead."), true);
    }
  }

  let lastResult = null;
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
      const res = await fetch("/api/explain", {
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
      });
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
          ? fmt(t("explain.aiSource", "AI-assisted explanation · grounded in the official record · {source}"), { source: rawSource })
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

  function renderResult(data, payload) {
    const seq = ++resultSeq;
    const passportLink = $("v-passport");
    if (passportLink) {
      passportLink.hidden = true;
      passportLink.removeAttribute("href");
    }
    const explainBox = $("v-explain");
    if (explainBox) explainBox.hidden = true;
    if ($("v-explain-list")) $("v-explain-list").replaceChildren();
    if ($("v-explain-source")) $("v-explain-source").textContent = "";
    const zh = prefs.lang === "zh";
    const fil = prefs.lang === "fil";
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
    $("v-text").textContent = data.plain_language_summary || data.guardrail_notice || "";

    const record = $("v-record");
    const matched = data.matched_record;
    record.replaceChildren();
    let recordText = "";
    if (matched) {
      const title = document.createElement("strong");
      title.textContent = matched.product_name || "";
      const details = [
        matched.agency,
        matched.recall_date,
        matched.hazard_substance ? `${zh ? "危害" : fil ? "Panganib" : "Hazard"}: ${matched.hazard_substance}` : "",
        matched.registration_no ? `${zh ? "注册" : fil ? "Rehistro" : "Reg."} ${matched.registration_no}` : "",
        matched.batch_no ? `${zh ? "批号" : fil ? "Batch" : "Batch"} ${matched.batch_no}` : "",
      ].filter(Boolean);
      const line = document.createElement("div");
      line.textContent = details.join(" · ");
      record.append(title, line);
      record.hidden = false;
      recordText = `${title.textContent}. ${details.join(". ")}`;
    } else {
      record.hidden = true;
    }

    const breakdown = $("v-breakdown");
    if (breakdown) {
      breakdown.replaceChildren();
      const rows = matched && Array.isArray(data.field_breakdown) ? data.field_breakdown : [];
      const fieldLabel = (field) => field === "product_name"
        ? (zh ? "产品名称" : fil ? "Pangalan ng produkto" : "Product name")
        : field === "registration_no"
          ? (zh ? "注册号" : fil ? "Rehistro" : "Registration")
          : (zh ? "批号" : fil ? "Batch" : "Batch");
      for (const row of rows) {
        const score = Number(row.blended_score ?? 0);
        const symbol = score >= 0.85 ? "✓" : score >= 0.6 ? "~" : "✗";
        const word = score >= 0.85
          ? (zh ? "匹配" : fil ? "Tugma" : "Matches")
          : score >= 0.6
            ? (zh ? "接近" : fil ? "Malapit" : "Close")
            : (zh ? "不同" : fil ? "Iba" : "Different");
        const li = document.createElement("li");
        li.textContent = `${symbol} ${fieldLabel(row.field)}: ${row.input_value || "—"} → ${row.matched_value || "—"} · ${word} (${Math.round(score * 100)}%)`;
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

    $("v-listen").hidden = !("speechSynthesis" in window);
    const shownCategory = matched?.category || prefs.category;
    const summaryNote = zh && matched && !matched.plain_language_summary?.zh
      ? "官方摘要暂无中文版本，显示英文"
      : fil && matched && !matched.plain_language_summary?.fil
        ? "Wala pang nasuring salin sa Filipino ang opisyal na buod; English ang ipinapakita."
        : "";
    $("v-meta").textContent = [
      data.manifest_id ? `${zh ? "证据清单" : fil ? "Manifest ng ebidensya" : "Evidence manifest"}: ${data.manifest_id}` : "",
      shownCategory ? `${zh ? "类别" : fil ? "Kategorya" : "Category"}: ${categoryLabel(shownCategory)}` : "",
      summaryNote,
    ].filter(Boolean).join(" · ");

    lastResult = {
      name: matched?.product_name || payload.product_name || "Unnamed product",
      verdict,
      title: copy.title,
      text: $("v-text").textContent,
      record: recordText,
      url,
      recordId: matched?.id || "",
      category: matched?.category || prefs.category,
      agency: matched?.agency || "",
      hazard: matched?.hazard_substance || "",
      registration: matched?.registration_no || "",
      batch: matched?.batch_no || "",
      manifest: data.manifest_id || "",
      passportUrl: "",
      passportPromise: null,
      explanation: [],
    };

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
    result.scrollIntoView({ behavior: "smooth", block: "start" });
    loadExplanation(seq, verdict, matched, payload);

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
      fetch("/api/community/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          record_id: matched.id,
          product_name: matched.product_name || lastResult.name,
          agency: matched.agency || "",
          category: matched.category || prefs.category,
          country: prefs.country,
        }),
      })
        .then(() => {
          trendingLoaded = false;
          searchTrendingKey = "";
        })
        .catch(() => {});
    }

    lastResult.passportPromise = fetch("/api/passports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, lang: "en" }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((passport) => {
        if (!passport?.code || seq !== resultSeq || !passportLink) return null;
        const path = `/p/${encodeURIComponent(passport.code)}`;
        passportLink.href = path;
        passportLink.textContent = t("passport.view", "View evidence passport");
        passportLink.hidden = false;
        if (lastResult && seq === resultSeq) lastResult.passportUrl = `${location.origin}${path}`;
        return passport;
      })
      .catch(() => null);
  }

  async function runMatch(payload) {
    const checkBtn = $("check-btn");
    if (checkBtn) { checkBtn.disabled = true; checkBtn.setAttribute("aria-busy", "true"); }
    setStatus(t("status.checking", "Checking official lists…"));
    try {
      const res = await fetch("/api/match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, lang: apiLang() }),
      });
      if (!res.ok) throw new Error("Match failed");
      const data = await res.json();
      setStatus("");
      renderResult(data, payload);
    } catch {
      setStatus(t("status.unavailable", "The recall list is unavailable right now. Try again when connected."), true);
    } finally {
      if (checkBtn) { checkBtn.disabled = false; checkBtn.removeAttribute("aria-busy"); }
    }
  }

  form?.addEventListener("submit", (event) => {
    event.preventDefault();
    const payload = {
      product_name: $("input-name").value.trim(),
      registration_no: $("input-reg").value.trim(),
      batch_no: $("input-batch").value.trim(),
    };
    if (!payload.product_name && !payload.registration_no && !payload.batch_no) {
      setStatus(t("status.needFields", "Enter a product name, registration number, or batch first."), true);
      $("input-name").focus();
      return;
    }
    runMatch(payload);
  });

  $("v-again")?.addEventListener("click", () => {
    $("result").hidden = true;
    $("scanner-area").hidden = false;
    lastResult = null;
    resultSeq += 1;
    if ($("v-explain")) $("v-explain").hidden = true;
    if ($("v-explain-list")) $("v-explain-list").replaceChildren();
    if ($("v-explain-source")) $("v-explain-source").textContent = "";
    showForm(false);
    setStatus("");
    if ($("ocr-note")) $("ocr-note").hidden = true;
    hideQualityGate();
    if ($("v-bundle")) $("v-bundle").hidden = true;
    for (const id of ["input-name", "input-reg", "input-batch"]) $(id).value = "";
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  $("v-share")?.addEventListener("click", shareResult);
  $("v-bundle")?.addEventListener("click", shareBundle);

  $("v-listen")?.addEventListener("click", () => {
    if (!("speechSynthesis" in window) || !lastResult) return;
    speechSynthesis.cancel();
    const spoken = [lastResult.title, lastResult.text, ...(lastResult.explanation || []), lastResult.record].filter(Boolean).join(". ");
    const utterance = new SpeechSynthesisUtterance(spoken);
    utterance.lang = /[\u4e00-\u9fff]/.test(spoken) ? "zh-CN" : voiceLang();
    speechSynthesis.speak(utterance);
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
        button.textContent = "Clear all my data";
      }, 4000);
      return;
    }
    clearTimeout(clearTimer);
    clearArmed = false;
    button.textContent = "Clear all my data";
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
    openSheet("Settings", buildSettings, $("settings-btn"));
  });
  $("notif-btn")?.addEventListener("click", () => {
    openSheet("Notifications", buildNotifications, $("notif-btn"));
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

  /* ---------- Lazy module context ---------- */

  window.RRappCtx = {
    $, t, fmt, icon, voiceLang, apiLang, categoryLabel, countryLabel, topValue,
    consentCounts, consentChat, appendChat, clearChat, noteMemory, attachVoice,
    openSheet, closeSheet, safeHttps, showToast, copyText, prepareImage,
    renderChips, renderCatTiles, savePrefs,
    CATEGORY_LABELS, CONSENT_VERSION, PREFS_KEY, SCANS_KEY, ALERTS_KEY, SHARES_KEY, CHAT_KEY, MEMORY_KEY, views,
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

  scans = loadScans();
  alerts = loadAlerts();
  chat = loadChat();
  shares = loadShares();
  memory = loadMemory();
  window.RRi18n?.setLang(prefs.lang || "en-SG");
  syncEasyRead();
  renderScans();
  syncAlerts();
  renderDemoBanner();
  renderChips();
  renderCatTiles();
  route();
  loadMeta();

  const lastAlertCheck = Number(localStorage.getItem(ALERT_CHECK_KEY) || 0);
  if (prefs.notify && Date.now() - lastAlertCheck > 6 * 60 * 60 * 1000) scheduleAlertCheck();
  startHero();
  maybeShowConsent();

  addEventListener("pagehide", stopCamera);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stopCamera();
  });

  if ("serviceWorker" in navigator && !["localhost", "127.0.0.1"].includes(location.hostname)) {
    addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch(() => {}));
  }
})();
