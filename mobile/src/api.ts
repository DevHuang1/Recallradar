import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  A2uiAction,
  A2uiChatResponse,
  ClaimVerification,
  ExplainResponse,
  LangCode,
  MatchResponse,
  RecallRecord,
  RecallMeta,
  SourceHealthResponse,
  ScanInput,
} from "./types";
import { displayedSummary, summaryForLang, translationLabel, translationNotice, translationStatusFor } from "./translation";

const CACHE_RECALLS_KEY = "recallradar_mobile_recalls_v1";
const CACHE_RECALLS_META_KEY = "recallradar_mobile_recalls_meta_v1";
const CACHE_SOURCE_HEALTH_KEY = "recallradar_mobile_source_health_v1";

export async function clearCachedRecalls(): Promise<void> {
  await AsyncStorage.multiRemove([CACHE_RECALLS_KEY, CACHE_RECALLS_META_KEY]);
}

export async function getCachedRecallsSavedAt(): Promise<number | null> {
  const value = await AsyncStorage.getItem(CACHE_RECALLS_META_KEY);
  const savedAt = Number(value);
  return Number.isFinite(savedAt) && savedAt > 0 ? savedAt : null;
}

export const TTS_LOCALE: Record<LangCode, string> = {
  en: "en-US",
  fil: "fil-PH",
  ms: "ms-MY",
  th: "th-TH",
};

export function buildFamilyShareText(rec: RecallRecord, lang: LangCode): string {
  const summary = displayedSummary(rec, lang, summaryForLang(rec, lang));
  const status = translationStatusFor(rec, lang);
  const fallback = status === "official"
    ? ""
    : `\n${translationLabel(rec, lang)}: ${translationNotice(rec, lang)}`;
  return `[OFFICIAL RECALL ALERT — ${rec.agency}]\nProduct: ${rec.product_name}\nBatch: ${rec.batch_no} | Reg: ${rec.registration_no}\nHazard: ${rec.hazard_substance}\n${summary}${fallback}\nOfficial source: ${rec.official_source_url}`;
}

export async function fetchMeta(baseUrl: string): Promise<RecallMeta> {
  const res = await fetch(`${baseUrl}/api/meta`);
  if (!res.ok) throw new Error("Could not load source status.");
  return await res.json();
}

export async function fetchSourceHealth(baseUrl: string): Promise<SourceHealthResponse> {
  try {
    const res = await fetch(`${baseUrl}/api/sources`);
    if (!res.ok) throw new Error("Source health request failed.");
    const data: SourceHealthResponse = await res.json();
    await AsyncStorage.setItem(CACHE_SOURCE_HEALTH_KEY, JSON.stringify(data));
    return data;
  } catch {
    const cached = await AsyncStorage.getItem(CACHE_SOURCE_HEALTH_KEY);
    if (cached) return JSON.parse(cached);
    throw new Error("Source health is unavailable offline and no cached report exists.");
  }
}

export async function fetchRecalls(baseUrl: string): Promise<RecallRecord[]> {
  try {
    const res = await fetch(`${baseUrl}/api/recalls`);
    if (!res.ok) throw new Error("HTTP error");
    const data: RecallRecord[] = await res.json();
    await AsyncStorage.setItem(CACHE_RECALLS_KEY, JSON.stringify(data));
    await AsyncStorage.setItem(CACHE_RECALLS_META_KEY, String(Date.now()));
    return data;
  } catch {
    const cached = await AsyncStorage.getItem(CACHE_RECALLS_KEY);
    return cached ? JSON.parse(cached) : [];
  }
}

function offlineFallbackMatch(
  input: ScanInput,
  records: RecallRecord[],
  lang: LangCode
): MatchResponse {
  const q = (input.product_name || "").trim().toLowerCase();
  const reg = (input.registration_no || "").replace(/[^a-z0-9]/gi, "").toUpperCase();
  const inputBatch = (input.batch_no || "").replace(/[^a-z0-9]/gi, "").toUpperCase();
  let best: RecallRecord | null = null;
  let bestScore = 0;
  let bestBatchMatches = false;

  for (const r of records) {
    const rReg = r.registration_no.replace(/[^a-z0-9]/gi, "").toUpperCase();
    const rName = r.product_name.toLowerCase();
    let score = 0;
    if (reg && rReg === reg) score = 1.0;
    else if (q && rName === q) score = 0.95;
    else if (q && (rName.includes(q) || q.includes(rName))) score = 0.72;
    const batchMatches = Boolean(inputBatch) &&
      (r.batch_no || "").replace(/[^a-z0-9]/gi, "").toUpperCase() === inputBatch;
    if (score > bestScore || (score > 0 && score === bestScore && batchMatches && !bestBatchMatches)) {
      bestScore = score;
      bestBatchMatches = batchMatches;
      best = r;
    }
  }

  const expectedBatch = (best?.batch_no || "").replace(/[^a-z0-9]/gi, "").toUpperCase();
  const batchConfirmed = !expectedBatch || expectedBatch === inputBatch;
  const verdict = bestScore >= 0.85 && batchConfirmed ? "RED" : bestScore >= 0.6 ? "AMBER" : "SLATE_GRAY";
  let notice = "Compared with a saved copy of the registry. Re-check online for current records.";
  if (verdict === "SLATE_GRAY") {
    notice = "A missing match in your offline copy does not guarantee safety.";
  } else if (!batchConfirmed) {
    notice = inputBatch
      ? "Your batch differs from the batch in this cached record."
      : "Enter the batch code to compare it with this cached record.";
  }
  return {
    verdict,
    verdict_label:
      verdict === "RED"
        ? "Official Recall Match (Offline Cache)"
        : verdict === "AMBER"
        ? "Possible Match — Verify Batch & Label (Offline)"
        : "No Active Recall Found in Cached List (Unverified)",
    guardrail_notice: notice,
    final_score: bestScore,
    active_weight_sum: 1.0,
    field_breakdown: [],
    matched_record: verdict === "SLATE_GRAY" ? null : best,
    extracted_input: input,
    plain_language_summary:
      verdict === "SLATE_GRAY"
        ? "No active recall found in your offline cache. Re-check when online."
        : best?.plain_language_summary[lang] || best?.plain_language_summary.en || "",
    reporting_steps: best?.reporting_steps || [],
  };
}

export async function matchProduct(
  baseUrl: string,
  input: ScanInput,
  lang: LangCode,
  cachedRecalls: RecallRecord[],
  allowOfflineFallback = true
): Promise<MatchResponse> {
  try {
    const res = await fetch(`${baseUrl}/api/match`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...input, lang }),
    });
    if (!res.ok) throw new Error("Match failed");
    return await res.json();
  } catch {
    if (!allowOfflineFallback) throw new Error("Automatic alerts need an online connection.");
    return offlineFallbackMatch(input, cachedRecalls, lang);
  }
}

export async function scanLabelPhoto(
  baseUrl: string,
  imageBase64: string,
  lang: LangCode,
  mimeType = "image/jpeg"
): Promise<ScanInput> {
  const res = await fetch(`${baseUrl}/api/label-fields`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      image_base64: imageBase64,
      mime_type: mimeType,
      lang,
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || "Could not read photo.");
  }
  return data;
}

export async function sendA2uiChat(
  baseUrl: string,
  message: string | null,
  action: A2uiAction | null,
  lang: LangCode,
  profile = "general"
): Promise<A2uiChatResponse> {
  const res = await fetch(`${baseUrl}/api/a2ui/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, action, lang, profile }),
  });
  if (!res.ok) throw new Error("Helper server unreachable");
  return await res.json();
}

export async function verifyClaim(
  baseUrl: string,
  text: string,
  imageBase64: string | null,
  lang: LangCode,
  mimeType = "image/jpeg"
): Promise<ClaimVerification> {
  const res = await fetch(`${baseUrl}/api/verify-claim`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, image_base64: imageBase64, mime_type: mimeType, lang }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Could not check this message.");
  return data;
}

export async function explainVerdict(
  baseUrl: string,
  verdict: MatchResponse["verdict"],
  lang: LangCode,
  matchedRecord: RecallRecord | null,
  input: ScanInput
): Promise<ExplainResponse> {
  const res = await fetch(`${baseUrl}/api/explain`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      verdict,
      lang,
      matched_record: matchedRecord,
      extracted_input: { ...input, lang },
    }),
  });
  if (!res.ok) throw new Error("Explanation unavailable");
  return await res.json();
}

export async function submitRecordReport(
  baseUrl: string,
  recordId: string,
  category: string,
  message: string
): Promise<void> {
  const res = await fetch(`${baseUrl}/api/record-reports`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ record_id: recordId, category, message }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Could not send the report.");
}
