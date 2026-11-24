export type LangCode = "en" | "fil" | "my" | "ms" | "th";
export type VerdictLevel = "RED" | "AMBER" | "SLATE_GRAY";

export interface LocalizedSummary {
  en: string;
  my: string;
  ms: string;
  th: string;
  fil?: string;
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
  source_coverage: SourceCoverage[];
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
