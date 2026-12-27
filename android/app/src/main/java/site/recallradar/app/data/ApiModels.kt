package site.recallradar.app.data

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

/**
 * Shared JSON configuration for the RecallRadar API.
 *
 * The server serializes snake_case fields and omits optional values by sending
 * `null`. Unknown keys are ignored so additive server changes never break the app.
 */
val RecallRadarJson: Json = Json {
    ignoreUnknownKeys = true
    explicitNulls = false
    encodeDefaults = true
    isLenient = false
}

@Serializable
enum class VerdictLevel {
    @SerialName("RED")
    RED,

    @SerialName("AMBER")
    AMBER,

    @SerialName("SLATE_GRAY")
    SLATE_GRAY,
}

@Serializable
data class ScanInput(
    @SerialName("product_name") val productName: String? = null,
    @SerialName("registration_no") val registrationNo: String? = null,
    @SerialName("batch_no") val batchNo: String? = null,
    val lang: String? = null,
) {
    fun isEmpty(): Boolean =
        productName.isNullOrBlank() && registrationNo.isNullOrBlank() && batchNo.isNullOrBlank()
}

@Serializable
data class MatchRequest(
    @SerialName("product_name") val productName: String? = null,
    @SerialName("registration_no") val registrationNo: String? = null,
    @SerialName("batch_no") val batchNo: String? = null,
    val lang: String = "en",
)

@Serializable
data class LabelScanRequest(
    @SerialName("image_base64") val imageBase64: String,
    @SerialName("mime_type") val mimeType: String = "image/jpeg",
    val lang: String = "en",
)

@Serializable
data class FieldScoreBreakdown(
    val field: String = "",
    @SerialName("input_value") val inputValue: String = "",
    @SerialName("matched_value") val matchedValue: String = "",
    @SerialName("jaro_winkler") val jaroWinkler: Double = 0.0,
    val levenshtein: Double = 0.0,
    @SerialName("blended_score") val blendedScore: Double = 0.0,
    @SerialName("base_weight") val baseWeight: Double = 0.0,
    @SerialName("effective_weight") val effectiveWeight: Double = 0.0,
    @SerialName("weighted_contribution") val weightedContribution: Double = 0.0,
)

@Serializable
data class LocalizedSummary(
    val en: String = "",
    val my: String = "",
    val ms: String = "",
    val th: String = "",
    val fil: String = "",
) {
    fun forLang(lang: String): String {
        val preferred = when (lang) {
            "my" -> my
            "ms" -> ms
            "th" -> th
            "fil" -> fil
            else -> ""
        }
        return preferred.ifBlank { en }
    }
}

@Serializable
data class RecordProvenance(
    @SerialName("source_id") val sourceId: String = "",
    @SerialName("snapshot_id") val snapshotId: String = "",
    @SerialName("record_sha256") val recordSha256: String = "",
    @SerialName("source_published_at") val sourcePublishedAt: String? = null,
    @SerialName("retrieved_at") val retrievedAt: String = "",
    @SerialName("parser_version") val parserVersion: String = "",
    @SerialName("normalization_version") val normalizationVersion: String = "",
    @SerialName("raw_retained") val rawRetained: Boolean = false,
)

@Serializable
data class RecallRecord(
    val id: String = "",
    @SerialName("product_name") val productName: String = "",
    val brand: String? = null,
    val category: String? = null,
    @SerialName("registration_no") val registrationNo: String? = null,
    @SerialName("batch_no") val batchNo: String? = null,
    val agency: String = "",
    @SerialName("country_code") val countryCode: String = "",
    @SerialName("hazard_substance") val hazardSubstance: String? = null,
    @SerialName("warning_level") val warningLevel: String? = null,
    @SerialName("recall_date") val recallDate: String? = null,
    @SerialName("official_source_url") val officialSourceUrl: String? = null,
    @SerialName("plain_language_summary") val plainLanguageSummary: LocalizedSummary = LocalizedSummary(),
    @SerialName("reporting_steps") val reportingSteps: List<String> = emptyList(),
    val provenance: RecordProvenance? = null,
)

@Serializable
data class MatchResponse(
    val verdict: VerdictLevel = VerdictLevel.SLATE_GRAY,
    @SerialName("verdict_label") val verdictLabel: String = "",
    @SerialName("guardrail_notice") val guardrailNotice: String = "",
    @SerialName("final_score") val finalScore: Double = 0.0,
    @SerialName("active_weight_sum") val activeWeightSum: Double = 0.0,
    @SerialName("field_breakdown") val fieldBreakdown: List<FieldScoreBreakdown> = emptyList(),
    @SerialName("matched_record") val matchedRecord: RecallRecord? = null,
    @SerialName("extracted_input") val extractedInput: ScanInput = ScanInput(),
    @SerialName("plain_language_summary") val plainLanguageSummary: String = "",
    @SerialName("reporting_steps") val reportingSteps: List<String> = emptyList(),
    @SerialName("manifest_id") val manifestId: String? = null,
    @SerialName("evidence_record_ids") val evidenceRecordIds: List<String> = emptyList(),
)

@Serializable
data class SourceCoverage(
    val agency: String = "",
    @SerialName("country_code") val countryCode: String = "",
    val errors: List<String> = emptyList(),
    @SerialName("last_success_unix") val lastSuccessUnix: Long? = null,
    @SerialName("record_count") val recordCount: Int = 0,
    @SerialName("source_url") val sourceUrl: String = "",
    val status: String = "",
)

@Serializable
data class MetaResponse(
    val agencies: List<String> = emptyList(),
    @SerialName("data_mode") val dataMode: String = "",
    @SerialName("default_lang") val defaultLang: String = "en",
    @SerialName("last_synced_unix") val lastSyncedUnix: Long? = null,
    @SerialName("manifest_id") val manifestId: String? = null,
    @SerialName("manifest_status") val manifestStatus: String = "",
    @SerialName("record_count") val recordCount: Int = 0,
    @SerialName("source_coverage") val sourceCoverage: List<SourceCoverage> = emptyList(),
    @SerialName("source_label") val sourceLabel: String = "",
)

@Serializable
data class ApiErrorBody(
    val error: String? = null,
    val message: String? = null,
)

@Serializable
data class AssistantRequest(
    val message: String,
    val context: AssistantContext = AssistantContext(),
)

@Serializable
data class AssistantContext(
    val lang: String = "en",
    val scans: List<AssistantScan> = emptyList(),
)

@Serializable
data class AssistantScan(
    val name: String? = null,
    val verdict: String? = null,
    val agency: String? = null,
    val category: String? = null,
    @SerialName("registration_no") val registrationNo: String = "",
    @SerialName("batch_no") val batchNo: String = "",
)

@Serializable
data class AssistantAction(
    val label: String = "",
    val kind: String = "",
    val value: String? = null,
)

@Serializable
data class AssistantBlock(
    val type: String = "",
    val text: String? = null,
    val title: String? = null,
    val body: String? = null,
    val tone: String? = null,
    val actions: List<AssistantAction> = emptyList(),
)

@Serializable
data class AssistantResponse(
    val blocks: List<AssistantBlock> = emptyList(),
    val source: String = "",
)

@Serializable
data class ExplainRequest(
    val verdict: VerdictLevel,
    val lang: String = "en",
    @SerialName("matched_record") val matchedRecord: RecallRecord? = null,
    @SerialName("extracted_input") val extractedInput: ScanInput = ScanInput(),
)

@Serializable
data class ExplainResponse(
    val bullets: List<String> = emptyList(),
    val source: String = "",
    @SerialName("guardrail_enforced") val guardrailEnforced: Boolean = false,
)

@Serializable
data class VerifyClaimRequest(
    val text: String? = null,
    @SerialName("image_base64") val imageBase64: String? = null,
    @SerialName("mime_type") val mimeType: String? = null,
    val lang: String = "en",
)

@Serializable
data class ClaimVerificationResponse(
    val verdict: String = "",
    val title: String = "",
    val explanation: String = "",
    @SerialName("matched_record") val matchedRecord: RecallRecord? = null,
    @SerialName("extracted_text") val extractedText: String = "",
    @SerialName("share_correction") val shareCorrection: String = "",
    val source: String = "",
    val confidence: Double = 0.0,
    @SerialName("manifest_id") val manifestId: String? = null,
    @SerialName("evidence_record_ids") val evidenceRecordIds: List<String> = emptyList(),
    @SerialName("ocr_status") val ocrStatus: String = "",
    @SerialName("ocr_retry_after") val ocrRetryAfter: Long? = null,
)

@Serializable
data class PassportRequest(
    @SerialName("product_name") val productName: String? = null,
    @SerialName("registration_no") val registrationNo: String? = null,
    @SerialName("batch_no") val batchNo: String? = null,
    val lang: String = "en",
)

@Serializable
data class EvidencePassport(
    val code: String = "",
    @SerialName("created_at_unix") val createdAtUnix: Long = 0,
    @SerialName("manifest_id") val manifestId: String? = null,
    @SerialName("manifest_status") val manifestStatus: String? = null,
    val verdict: String = "",
    @SerialName("verdict_label") val verdictLabel: String = "",
    @SerialName("evidence_record_ids") val evidenceRecordIds: List<String> = emptyList(),
    val agencies: List<String> = emptyList(),
    @SerialName("source_urls") val sourceUrls: List<String> = emptyList(),
    @SerialName("rule_version") val ruleVersion: String = "",
    @SerialName("model_version") val modelVersion: String? = null,
    val uncertainty: String = "",
    @SerialName("signoff_status") val signoffStatus: String = "",
    @SerialName("matched_record") val matchedRecord: RecallRecord? = null,
)

@Serializable
data class CommunityEntry(
    @SerialName("record_id") val recordId: String = "",
    @SerialName("product_name") val productName: String = "",
    val agency: String = "",
    val category: String = "",
    val country: String = "",
    val count: Long = 0,
    val alerts: Long = 0,
)

@Serializable
data class CommunityEventRequest(
    @SerialName("record_id") val recordId: String,
    @SerialName("product_name") val productName: String,
    val agency: String = "",
    val category: String = "",
    val country: String = "SG",
)

@Serializable
data class CommunityEventResponse(
    val ok: Boolean = false,
    val count: Long = 0,
    val alerts: Long = 0,
)

@Serializable
data class UpdateInfo(
    val status: String = "",
    val version: String = "",
    @SerialName("version_code") val versionCode: Int = 0,
    @SerialName("apk_url") val apkUrl: String = "",
    @SerialName("min_android") val minAndroid: String = "",
    @SerialName("size_bytes") val sizeBytes: Long = 0,
    @SerialName("apk_sha256") val apkSha256: String? = null,
)

@Serializable
data class SavedCheck(
    val id: String,
    val timestampMs: Long,
    val query: String,
    val verdict: VerdictLevel,
    val verdictLabel: String,
    val summary: String,
    val agency: String? = null,
    val productName: String? = null,
    val recordId: String? = null,
    val sourceUrl: String? = null,
    val manifestId: String? = null,
    val category: String? = null,
    val registrationNo: String? = null,
    val batchNo: String? = null,
)
