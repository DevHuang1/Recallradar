// Shared language switch for the public pages. Load order at the end of <body>:
// /i18n/common.js, the page's own /i18n/<page>.js, then this file. See frontend/README.md.
const SITE_PREFS_KEY = "recallradar_prefs_v1";
const SITE_LANG_OPTIONS = [
  { code: "en", label: "English", locale: "en-US" },
  { code: "my", label: "မြန်မာ", locale: "my-MM" },
  { code: "ms", label: "Bahasa Melayu", locale: "ms-MY" },
  { code: "th", label: "ไทย", locale: "th-TH" },
  { code: "fil", label: "Filipino", locale: "fil-PH" },
];
const SITE_LANG_CODES = SITE_LANG_OPTIONS.map((option) => option.code);
const siteDictionary = Object.fromEntries(SITE_LANG_CODES.map((code) => [code, {}]));
let siteLang = "en";

function mergeSiteDictionary(dictionary) {
  for (const code of SITE_LANG_CODES) Object.assign(siteDictionary[code], dictionary?.[code] || {});
}

function siteText(key, vars) {
  const text = siteDictionary[siteLang]?.[key] || siteDictionary.en[key] || "";
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (match, name) => (name in vars ? String(vars[name]) : match));
}

function readSitePrefs() {
  try {
    const prefs = JSON.parse(localStorage.getItem(SITE_PREFS_KEY) || "{}");
    return prefs && typeof prefs === "object" ? prefs : {};
  } catch {
    return {};
  }
}

function applySiteLanguage() {
  document.documentElement.lang = siteLang;
  for (const node of document.querySelectorAll("[data-site-i18n]")) {
    const value = siteText(node.dataset.siteI18n);
    if (value) node.textContent = value;
  }
  for (const node of document.querySelectorAll("[data-site-i18n-aria]")) {
    const value = siteText(node.dataset.siteI18nAria);
    if (value) node.setAttribute("aria-label", value);
  }
  for (const node of document.querySelectorAll("[data-site-i18n-title]")) {
    const value = siteText(node.dataset.siteI18nTitle);
    if (value) node.setAttribute("title", value);
  }
  for (const node of document.querySelectorAll("[data-site-i18n-ph]")) {
    const value = siteText(node.dataset.siteI18nPh);
    if (value) node.setAttribute("placeholder", value);
  }
  for (const select of document.querySelectorAll("select[data-site-lang]")) select.value = siteLang;
  document.dispatchEvent(new CustomEvent("sitelangchange", { detail: { lang: siteLang } }));
}

function setSiteLanguage(code) {
  if (!SITE_LANG_CODES.includes(code)) return;
  siteLang = code;
  try {
    localStorage.setItem(SITE_PREFS_KEY, JSON.stringify({ ...readSitePrefs(), lang: code }));
  } catch {
    // localStorage can be unavailable in private mode; the choice then lasts for this page only.
  }
  applySiteLanguage();
}

for (const dictionary of window.SITE_I18N_DICTIONARIES || []) mergeSiteDictionary(dictionary);

window.siteI18n = {
  get lang() {
    return siteLang;
  },
  t: siteText,
  locale() {
    return SITE_LANG_OPTIONS.find((option) => option.code === siteLang)?.locale || "en-US";
  },
  register(dictionary) {
    mergeSiteDictionary(dictionary);
    applySiteLanguage();
  },
};

document.addEventListener("change", (event) => {
  if (event.target instanceof HTMLSelectElement && event.target.matches("select[data-site-lang]")) {
    setSiteLanguage(event.target.value);
  }
});

const savedLang = readSitePrefs().lang;
siteLang = SITE_LANG_CODES.includes(savedLang) ? savedLang : "en";
for (const select of document.querySelectorAll("select[data-site-lang]")) {
  if (!select.options.length) {
    select.append(...SITE_LANG_OPTIONS.map((option) => new Option(option.label, option.code)));
  }
}
applySiteLanguage();
