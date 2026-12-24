import { STORAGE_KEYS } from "./app-storage.mjs";

export const COUNTRIES = Object.freeze([
  Object.freeze(["SG", "Singapore"]),
  Object.freeze(["MY", "Malaysia"]),
  Object.freeze(["PH", "Philippines"]),
]);

export const SUPPORTED_LANGS = Object.freeze(["en-SG", "ms", "zh", "fil"]);

export const PREFS_DEFAULTS = Object.freeze({
  country: "SG",
  category: "",
  lang: "en-SG",
  notify: false,
  consent: null,
  easyRead: false,
  guideSeen: false,
  tourSeen: false,
});

export const CATEGORY_LABELS = Object.freeze({
  Medicine: "Medicine",
  Cosmetic: "Cosmetics",
  Food: "Food",
  "Medical Devices": "Devices",
});

const CATEGORY_LABELS_ZH = Object.freeze({
  Medicine: "药品",
  Cosmetic: "化妆品",
  Food: "食品",
  "Medical Devices": "医疗器械",
});

const CATEGORY_LABELS_MS = Object.freeze({
  Medicine: "Ubat",
  Cosmetic: "Kosmetik",
  Food: "Makanan",
  "Medical Devices": "Peranti",
});

const CATEGORY_LABELS_FIL = Object.freeze({
  Medicine: "Gamot",
  Cosmetic: "Kosmetiko",
  Food: "Pagkain",
  "Medical Devices": "Mga medikal na device",
});

export function normalizePrefs(saved) {
  const prefs = { ...PREFS_DEFAULTS, ...(saved && typeof saved === "object" ? saved : {}) };
  if (prefs.category === "Cosmetics") prefs.category = "Cosmetic";
  if (!COUNTRIES.some(([code]) => code === prefs.country)) prefs.country = PREFS_DEFAULTS.country;
  if (!SUPPORTED_LANGS.includes(prefs.lang)) prefs.lang = PREFS_DEFAULTS.lang;
  return prefs;
}

export function loadPrefs(storage) {
  try {
    const raw = storage?.getItem(STORAGE_KEYS.prefs);
    if (!raw) return normalizePrefs(null);
    return normalizePrefs(JSON.parse(raw));
  } catch {
    return normalizePrefs(null);
  }
}

export function savePrefs(storage, prefs) {
  try {
    storage?.setItem(STORAGE_KEYS.prefs, JSON.stringify(prefs));
    return true;
  } catch {
    return false;
  }
}

export function categoryLabel(lang, code) {
  const labels =
    lang === "zh"
      ? CATEGORY_LABELS_ZH
      : lang === "ms"
        ? CATEGORY_LABELS_MS
        : lang === "fil"
          ? CATEGORY_LABELS_FIL
          : CATEGORY_LABELS;
  return labels[code] || code;
}
