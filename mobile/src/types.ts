export type LangCode = "en" | "fil" | "ms" | "th";
export type VerdictLevel = "RED" | "AMBER" | "SLATE_GRAY";

export interface LocalizedSummary {
  en: string;
  my: string;
  ms: string;
  th: string;
  fil?: string;
}

export type TranslationStatus =
  | "official"
  | "human_reviewed"
  | "machine_translated"
  | "fallback"
  | "not_available";

export interface TranslationMetadata {
  status: TranslationStatus;
  source_language?: string | null;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  note?: string | null;
}

export interface RecallRecord {
  id: string;
  product_name: string;
  brand: string;
  category: string;
  registration_no: string;
  batch_no: string;
  agency: string;
  country_code: string;
  hazard_substance: string;
  warning_level: string;
  recall_date: string;
  official_source_url: string;
  plain_language_summary: LocalizedSummary;
  reporting_steps: string[];
  translation_metadata?: Partial<Record<LangCode, TranslationMetadata>>;
}

export interface ScanInput {
  product_name?: string;
  registration_no?: string;
  batch_no?: string;
  lang?: LangCode;
}

export interface FieldScoreBreakdown {
  field: string;
  input_value: string;
  matched_value: string;
  jaro_winkler: number;
  levenshtein: number;
  blended_score: number;
  base_weight: number;
  effective_weight: number;
  weighted_contribution: number;
}

export interface MatchResponse {
  verdict: VerdictLevel;
  verdict_label: string;
  guardrail_notice: string;
  final_score: number;
  active_weight_sum: number;
  field_breakdown: FieldScoreBreakdown[];
  matched_record: RecallRecord | null;
  extracted_input: ScanInput;
  plain_language_summary: string;
  reporting_steps: string[];
  manifest_id?: string | null;
  evidence_record_ids?: string[];
}

export interface A2uiAction {
  name: string;
  context?: Record<string, any>;
}

export interface A2uiChatResponse {
  protocol: string;
  surface_id: string;
  messages: any[];
}

export interface CabinetItem {
  id: string;
  product_name: string;
  registration_no: string;
  batch_no: string;
  last_verdict: VerdictLevel | null;
  last_checked: string | null;
}

export interface SourceCoverage {
  agency: string;
  country_code: string;
  record_count: number;
  status: string;
  last_success_unix: number | null;
  source_url: string | null;
  errors: string[];
}

export interface RecallMeta {
  record_count: number;
  last_synced_unix: number;
  data_mode: string;
  source_label: string;
  manifest_id: string | null;
  source_coverage: SourceCoverage[];
}

export type SourceHealthStatus =
  | "healthy"
  | "stale"
  | "failed"
  | "degraded"
  | "not_configured";

export interface SourceHealthItem {
  source_id: string;
  agency: string;
  country_code: string;
  dataset_kind: string;
  source_url: string;
  status: SourceHealthStatus | string;
  last_success_unix: number | null;
  last_success_at: string | null;
  freshness_age_hours: number | null;
  freshness_sla_hours: number;
  snapshot_id: string | null;
  record_count: number;
  parser_version: string | null;
  errors: string[];
  limitation: string;
}

export interface SourceHealthResponse {
  generated_at_unix: number;
  manifest_id: string | null;
  manifest_status: string | null;
  data_mode: string;
  mode: string;
  sources: SourceHealthItem[];
}

export interface ClaimVerification {
  verdict: string;
  title: string;
  explanation: string;
  matched_record: RecallRecord | null;
  extracted_text: string;
  share_correction: string;
  source: string;
  confidence: number;
  manifest_id?: string | null;
  evidence_record_ids?: string[];
}

export interface ExplainResponse {
  bullets: string[];
  source: string;
  guardrail_enforced: boolean;
}

export interface MobileAlert {
  id: string;
  key: string;
  cabinet_id: string;
  product_name: string;
  registration_no: string;
  batch_no: string;
  hazard: string;
  agency: string;
  source_url: string;
  created_at: number;
  read: boolean;
}
