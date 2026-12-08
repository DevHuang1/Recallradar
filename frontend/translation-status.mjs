export const TRANSLATION_STATUS_LABELS = {
  official: "Official language",
  human_reviewed: "Human-reviewed translation",
  machine_translated: "Machine translation",
  fallback: "English fallback",
  not_available: "Translation status not recorded",
};

export const TRANSLATION_STATUS_NOTICES = {
  official: "This summary is in the official source language.",
  human_reviewed: "This translation has a recorded human review.",
  machine_translated: "This is a machine translation; a human review is not recorded.",
  fallback: "The requested translation is unavailable; English is shown.",
  not_available: "Translation review metadata is not available for this language.",
};

const VALID_STATUSES = new Set(Object.keys(TRANSLATION_STATUS_LABELS));

export function translationMetadataFor(record, lang) {
  const metadata = record?.translation_metadata?.[lang];
  return metadata && VALID_STATUSES.has(metadata.status) ? metadata : null;
}

export function translationStatusFor(record, lang) {
  const metadata = translationMetadataFor(record, lang);
  if (metadata) return metadata.status;
  return lang === "en" ? "official" : "not_available";
}

export function translationLabel(record, lang) {
  return TRANSLATION_STATUS_LABELS[translationStatusFor(record, lang)];
}

export function translationNotice(record, lang) {
  return TRANSLATION_STATUS_NOTICES[translationStatusFor(record, lang)];
}

export function needsReviewNotice(record, lang) {
  return ["machine_translated", "fallback", "not_available"].includes(
    translationStatusFor(record, lang)
  );
}
