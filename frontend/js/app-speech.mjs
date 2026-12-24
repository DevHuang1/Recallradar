// Pure speech helpers shared by read-aloud and microphone input.
export function speechLocale(lang) {
  return lang === "ms"
    ? "ms-MY"
    : lang === "zh"
      ? "zh-CN"
      : lang === "fil"
        ? "fil-PH"
        : lang === "th"
          ? "th-TH"
          : "en-SG";
}

export function speechFriendly(text) {
  return String(text || "")
    .replace(/https?:\/\/\S+/gi, " ")
    .replace(/\s*[.。!?！？]{2,}\s*/g, ". ")
    .replace(/\s+/g, " ")
    .trim();
}
