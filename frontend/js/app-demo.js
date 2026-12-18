(() => {
  const ctx = window.RRappCtx;
  const { $, ALERTS_KEY, CHAT_KEY, CONSENT_VERSION, MEMORY_KEY, PREFS_KEY, SCANS_KEY, SHARES_KEY, savePrefs, t } = ctx;


function loadDemoProfile() {
  const now = Date.now();
  const demoScans = [
    {
      name: "La Bliss Skin Brightening Cream",
      verdict: "RED",
      agency: "Malaysia NPRA",
      date: "2026-11-26",
      category: "Cosmetic",
      registration_no: "NOT100200697K",
      batch_no: "",
      url: "https://www.npra.gov.my/index.php/en/consumers/safety-information/cancellation-of-notified-cosmetic-products.html",
      key: "La Bliss Skin Brightening Cream|RED",
      at: now - 2 * 60 * 60 * 1000,
      count: 4,
    },
    {
      name: "Sahaana Fairness Cream",
      verdict: "RED",
      agency: "Malaysia NPRA",
      date: "2023-10-24",
      category: "Cosmetic",
      registration_no: "",
      batch_no: "",
      url: "https://www.npra.gov.my/easyarticles/images/users/1052/2023 Oktober/10-2023-Sahaana-Fairness-Cream.pdf",
      key: "Sahaana Fairness Cream|RED",
      at: now - 26 * 60 * 60 * 1000,
      count: 2,
    },
    {
      name: "Rissa Skin Moisturiser",
      verdict: "RED",
      agency: "Malaysia NPRA",
      date: "2023-01-04",
      category: "Cosmetic",
      registration_no: "",
      batch_no: "",
      url: "https://www.npra.gov.my/easyarticles/images/users/1052/2023 Januari/01-2023-b-Rissa-Skin-Moisturiser.pdf",
      key: "Rissa Skin Moisturiser|RED",
      at: now - 2 * 24 * 60 * 60 * 1000,
      count: 1,
    },
    {
      name: "Agelmin Tablet 10 mg (cetirizine)",
      verdict: "RED",
      agency: "Singapore HSA",
      date: "2026-11-03",
      category: "Medicine",
      registration_no: "SIN12396P",
      batch_no: "231871",
      url: "https://www.hsa.gov.sg/announcements/retail-level-recall-of-agelmin-tablet-10-mg--batch--231871-/",
      key: "Agelmin Tablet 10 mg (cetirizine)|RED",
      at: now - 3 * 24 * 60 * 60 * 1000,
      count: 2,
    },
    {
      name: "Fucithalmic Eye Drops 1% (fusidic acid)",
      verdict: "RED",
      agency: "Singapore HSA",
      date: "2026-11-18",
      category: "Medicine",
      registration_no: "SIN00726P",
      batch_no: "L54121",
      url: "https://www.hsa.gov.sg/announcements/recall-of-fucithalmic-eye-drops-1---fusidic-acid/",
      key: "Fucithalmic Eye Drops 1% (fusidic acid)|RED",
      at: now - 4 * 24 * 60 * 60 * 1000,
      count: 1,
    },
    {
      name: "Body Luxe Wonder Liniment 60mL",
      verdict: "RED",
      agency: "Philippines FDA",
      date: "2019-10-11",
      category: "Medicine",
      registration_no: "",
      batch_no: "",
      url: "https://www.fda.gov.ph/fda-advisory-no-2019-359-public-health-warning-against-the-purchase-and-use-of-the-unregistered-drug-product-body-luxe-wonder-liniment-60ml/",
      key: "Body Luxe Wonder Liniment 60mL|RED",
      at: now - 6 * 24 * 60 * 60 * 1000,
      count: 1,
    },
    {
      name: "DAVAO BREAD STICKS, CRISP!CRACKLE!",
      verdict: "RED",
      agency: "Philippines FDA",
      date: "2019-09-11",
      category: "Food",
      registration_no: "",
      batch_no: "",
      url: "https://www.fda.gov.ph/fda-advisory-no-2019-271-public-health-warning-against-the-purchase-and-consumption-of-the-following-unregistered-food-products/",
      key: "DAVAO BREAD STICKS, CRISP!CRACKLE!|RED",
      at: now - 7 * 24 * 60 * 60 * 1000,
      count: 2,
    },
    {
      name: "Aloe vera soothing gel",
      verdict: "NEUTRAL",
      agency: "",
      date: "",
      category: "Cosmetic",
      registration_no: "",
      batch_no: "",
      url: "",
      key: "Aloe vera soothing gel|NEUTRAL",
      at: now - 9 * 24 * 60 * 60 * 1000,
      count: 1,
    },
  ];
  const demoAlerts = [
    {
      key: "La Bliss Skin Brightening Cream|RED",
      name: "La Bliss Skin Brightening Cream",
      verdict: "RED",
      agency: "Malaysia NPRA",
      date: "2026-11-26",
      at: now - 2 * 60 * 60 * 1000,
      read: false,
    },
    {
      key: "Sahaana Fairness Cream|RED",
      name: "Sahaana Fairness Cream",
      verdict: "RED",
      agency: "Malaysia NPRA",
      date: "2023-10-24",
      at: now - 26 * 60 * 60 * 1000,
      read: false,
    },
    {
      key: "Rissa Skin Moisturiser|RED",
      name: "Rissa Skin Moisturiser",
      verdict: "RED",
      agency: "Malaysia NPRA",
      date: "2023-01-04",
      at: now - 2 * 24 * 60 * 60 * 1000,
      read: true,
    },
    {
      key: "Agelmin Tablet 10 mg (cetirizine)|RED",
      name: "Agelmin Tablet 10 mg (cetirizine)",
      verdict: "RED",
      agency: "Singapore HSA",
      date: "2026-11-03",
      at: now - 3 * 24 * 60 * 60 * 1000,
      read: false,
    },
    {
      key: "Fucithalmic Eye Drops 1% (fusidic acid)|RED",
      name: "Fucithalmic Eye Drops 1% (fusidic acid)",
      verdict: "RED",
      agency: "Singapore HSA",
      date: "2026-11-18",
      at: now - 4 * 24 * 60 * 60 * 1000,
      read: false,
    },
    {
      key: "Body Luxe Wonder Liniment 60mL|RED",
      name: "Body Luxe Wonder Liniment 60mL",
      verdict: "RED",
      agency: "Philippines FDA",
      date: "2019-10-11",
      at: now - 6 * 24 * 60 * 60 * 1000,
      read: true,
    },
    {
      key: "DAVAO BREAD STICKS, CRISP!CRACKLE!|RED",
      name: "DAVAO BREAD STICKS, CRISP!CRACKLE!",
      verdict: "RED",
      agency: "Philippines FDA",
      date: "2019-09-11",
      at: now - 7 * 24 * 60 * 60 * 1000,
      read: true,
    },
  ];
  const demoChat = [
    {
      role: "user",
      text: "What does no match mean?",
      at: now - 3 * 60 * 60 * 1000,
    },
    {
      role: "bot",
      text: "It means no match was found in the snapshots we hold. It is not a guarantee that a product is safe or genuine. Always open the official source before acting.",
      at: now - 3 * 60 * 60 * 1000 + 4000,
    },
    {
      role: "user",
      text: "What should I do about my last scan?",
      at: now - 60 * 60 * 1000,
    },
    {
      role: "bot",
      text: "Your last check, La Bliss Skin Brightening Cream, is on Malaysia NPRA's recall list. Read the official notice and alert the people you shop for.",
      at: now - 60 * 60 * 1000 + 4000,
    },
    {
      role: "user",
      text: "Alert me about cosmetics",
      at: now - 45 * 60 * 1000,
    },
    {
      role: "bot",
      text: "I can watch a category for you. Choose one below.",
      at: now - 45 * 60 * 1000 + 4000,
    },
    {
      role: "user",
      text: "What is an Evidence Passport?",
      at: now - 20 * 60 * 1000,
    },
    {
      role: "bot",
      text: "An Evidence Passport is a hash-backed record of one product check. It shows the agency, the official notice and the snapshot it came from — not a guarantee that a product is safe.",
      at: now - 20 * 60 * 1000 + 4000,
    },
  ];
  ctx.prefs = {
    ...ctx.prefs,
    country: "MY",
    category: "Cosmetic",
    lang: "en-SG",
    notify: false,
    demo: true,
    consent: { version: CONSENT_VERSION, counts: true, chat: true, at: now },
  };
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(ctx.prefs));
    localStorage.setItem(SCANS_KEY, JSON.stringify(demoScans));
    localStorage.setItem(ALERTS_KEY, JSON.stringify(demoAlerts));
    localStorage.setItem(SHARES_KEY, JSON.stringify({
      "SYNC-MY-007EBF7F7B07": { name: "La Bliss Skin Brightening Cream", count: 2, at: now - 60 * 60 * 1000 },
      "SYNC-MY-01F16CA2A173": { name: "Sahaana Fairness Cream", count: 1, at: now - 25 * 60 * 60 * 1000 },
      "SYNC-MY-02A42357CA97": { name: "Natasya Gold Krim Herba", count: 1, at: now - 4 * 60 * 60 * 1000 },
      "SYNC-PH-0036C750AEF8": { name: "PUBLIC HEALTH ADVISORY ON US-FDA ANNOUNCEMENT ON EXTENSIVELY DRUG-RESISTANT SALMONELLA IN MORINGA POWDER", count: 1, at: now - 5 * 60 * 60 * 1000 },
    }));
    localStorage.setItem(CHAT_KEY, JSON.stringify(demoChat));
    localStorage.setItem(MEMORY_KEY, JSON.stringify({
      topics: { scan: 4, recall: 5, safety: 2, alert: 2, passport: 1 },
      lastCategory: "Cosmetic",
      updated: now - 20 * 60 * 1000,
    }));
  } catch {}
  location.reload();
}

function removeDemoProfile() {
  ctx.prefs.demo = false;
  savePrefs();
  try {
    localStorage.removeItem(SCANS_KEY);
    localStorage.removeItem(ALERTS_KEY);
    localStorage.removeItem(SHARES_KEY);
    localStorage.removeItem(CHAT_KEY);
    localStorage.removeItem(MEMORY_KEY);
  } catch {}
  location.reload();
}

function renderDemoBanner() {
  const banner = $("demo-banner");
  if (!banner) return;
  banner.hidden = !ctx.prefs.demo;
  if (!ctx.prefs.demo) {
    banner.replaceChildren();
    return;
  }
  banner.replaceChildren();
  const body = document.createElement("div");
  body.className = "demo-banner__body";
  const title = document.createElement("h2");
  title.textContent = t("demo.bannerTitle", "Demo profile");
  const text = document.createElement("p");
  text.textContent = t(
    "demo.bannerText",
    "Sample history previews For you, assistant suggestions and search. Products are real official records; scan counts are illustrative."
  );
  body.append(title, text);
  const remove = document.createElement("button");
  remove.type = "button";
  remove.className = "btn btn--secondary";
  remove.textContent = t("demo.remove", "Remove demo");
  remove.addEventListener("click", removeDemoProfile);
  banner.append(body, remove);
}


  window.RRappModules = window.RRappModules || {};
  window.RRappModules.demo = { loadDemoProfile, removeDemoProfile, renderDemoBanner };
})();
