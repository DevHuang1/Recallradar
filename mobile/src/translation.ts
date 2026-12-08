import { LangCode, RecallRecord, TranslationStatus } from "./types";

const LABELS: Record<TranslationStatus, string> = {
  official: "Official language",
  human_reviewed: "Human-reviewed translation",
  machine_translated: "Machine translation",
  fallback: "English fallback",
  not_available: "Translation status not recorded",
};

const NOTICES: Record<TranslationStatus, string> = {
  official: "This summary is in the official source language.",
  human_reviewed: "This translation has a recorded human review.",
  machine_translated: "Machine translation; a human review is not recorded.",
  fallback: "The requested translation is unavailable; English is shown.",
  not_available: "Translation review metadata is not available for this language.",
};

const VALID: TranslationStatus[] = [
  "official",
  "human_reviewed",
  "machine_translated",
  "fallback",
  "not_available",
];

export function translationStatusFor(record: RecallRecord | null | undefined, lang: LangCode): TranslationStatus {
  const status = record?.translation_metadata?.[lang]?.status;
  if (status && VALID.includes(status)) return status;
  return lang === "en" ? "official" : "not_available";
}

export function translationLabel(record: RecallRecord | null | undefined, lang: LangCode): string {
  return LABELS[translationStatusFor(record, lang)];
}

export function translationNotice(record: RecallRecord | null | undefined, lang: LangCode): string {
  return NOTICES[translationStatusFor(record, lang)];
}

export function summaryForLang(record: RecallRecord, lang: LangCode): string {
  return record.plain_language_summary[lang] || record.plain_language_summary.en;
}

export function displayedSummary(
  record: RecallRecord | null | undefined,
  lang: LangCode,
  fallback: string
): string {
  if (!record) return fallback;
  const status = translationStatusFor(record, lang);
  if (
    lang !== "en" &&
    (status === "fallback" || status === "not_available") &&
    record.plain_language_summary.en
  ) {
    return record.plain_language_summary.en;
  }
  return fallback;
}

export function speechLangFor(record: RecallRecord | null | undefined, lang: LangCode): LangCode {
  const status = translationStatusFor(record, lang);
  return lang !== "en" && (status === "fallback" || status === "not_available") ? "en" : lang;
}
