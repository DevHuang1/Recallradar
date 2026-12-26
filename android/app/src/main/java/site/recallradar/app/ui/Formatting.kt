package site.recallradar.app.ui

import java.net.URI
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import site.recallradar.app.data.MatchResponse
import site.recallradar.app.data.SavedCheck
import site.recallradar.app.data.VerdictLevel

/** Supported interface/query languages, aligned with the web PWA. */
data class LanguageOption(val code: String, val label: String)

val LanguageOptions = listOf(
    LanguageOption("en", "English"),
    LanguageOption("ms", "Bahasa Melayu"),
    LanguageOption("zh", "中文"),
    LanguageOption("fil", "Filipino"),
)

private val DateFormatter: DateTimeFormatter =
    DateTimeFormatter.ofPattern("d MMM yyyy, HH:mm", Locale.US).withZone(ZoneId.systemDefault())

fun formatUnixSeconds(unix: Long?): String {
    if (unix == null || unix <= 0) return "Not recorded"
    return DateFormatter.format(Instant.ofEpochSecond(unix))
}

fun formatTimestamp(ms: Long): String {
    if (ms <= 0) return ""
    return DateFormatter.format(Instant.ofEpochMilli(ms))
}

fun sourceStatusLabel(status: String): String = when (status.lowercase(Locale.US)) {
    "ok" -> "Fresh"
    "fresh" -> "Fresh"
    "stale" -> "Stale"
    "error" -> "Error"
    "partial" -> "Partial"
    else -> status.replaceFirstChar { it.titlecase(Locale.US) }.ifBlank { "Unknown" }
}

fun sourceStatusIsHealthy(status: String): Boolean =
    status.lowercase(Locale.US) in setOf("ok", "fresh")

private const val MAX_EXTERNAL_URL_LENGTH = 2048

/**
 * Only explicit HTTP(S) URLs with a real host are allowed to open in the browser.
 * Rejects control characters, whitespace, embedded credentials (userinfo),
 * non-HTTP schemes, malformed URIs, and overly long values.
 */
fun isSafeHttpUrl(url: String?): Boolean {
    val trimmed = url?.trim().orEmpty()
    if (trimmed.isEmpty() || trimmed.length > MAX_EXTERNAL_URL_LENGTH) return false
    if (trimmed.any { it.isWhitespace() || it.isISOControl() }) return false
    return try {
        val uri = URI(trimmed)
        val scheme = uri.scheme?.lowercase(Locale.US)
        val host = uri.host
        (scheme == "https" || scheme == "http") &&
            !host.isNullOrBlank() &&
            uri.userInfo == null &&
            (uri.port == -1 || uri.port in 1..65535)
    } catch (e: Exception) {
        false
    }
}

fun buildSavedCheck(response: MatchResponse, query: String, timestampMs: Long, id: String): SavedCheck {
    val record = response.matchedRecord
    val summary = response.plainLanguageSummary.ifBlank {
        record?.plainLanguageSummary?.forLang("en").orEmpty()
    }
    return SavedCheck(
        id = id,
        timestampMs = timestampMs,
        query = query,
        verdict = response.verdict,
        verdictLabel = response.verdictLabel,
        summary = summary,
        agency = record?.agency?.takeIf { it.isNotBlank() },
        productName = record?.productName?.takeIf { it.isNotBlank() },
        recordId = record?.id?.takeIf { it.isNotBlank() },
        sourceUrl = record?.officialSourceUrl?.takeIf { isSafeHttpUrl(it) },
        manifestId = response.manifestId,
        category = record?.category?.takeIf { it.isNotBlank() },
        registrationNo = (record?.registrationNo?.takeIf { it.isNotBlank() }
            ?: response.extractedInput.registrationNo?.takeIf { it.isNotBlank() }),
        batchNo = (record?.batchNo?.takeIf { it.isNotBlank() }
            ?: response.extractedInput.batchNo?.takeIf { it.isNotBlank() }),
    )
}

fun legalPageUrl(baseUrl: String, page: String): String? {
    val base = baseUrl.trim().trimEnd('/')
    val cleanPage = page.trim().trimStart('/')
    if (base.isEmpty() || cleanPage.isEmpty()) return null
    return "$base/$cleanPage".takeIf { isSafeHttpUrl(it) }
}

fun buildQueryLabel(productName: String, registrationNo: String, batchNo: String): String {
    val parts = listOf(
        productName.trim(),
        registrationNo.trim().takeIf { it.isNotEmpty() }?.let { "Reg. $it" },
        batchNo.trim().takeIf { it.isNotEmpty() }?.let { "Batch $it" },
    ).filterNotNull().filter { it.isNotEmpty() }
    return parts.joinToString(" · ").ifBlank { "Product check" }
}

fun verdictSortRank(level: VerdictLevel): Int = when (level) {
    VerdictLevel.RED -> 0
    VerdictLevel.AMBER -> 1
    VerdictLevel.SLATE_GRAY -> 2
}

fun assistantSuggestionPrompts(hasSavedChecks: Boolean): List<String> = buildList {
    if (hasSavedChecks) add("What should I do about my last check?")
    add("What does no match mean?")
    add("How do I scan a product label?")
}

fun assistantSourceLabel(source: String): String = when (source.trim().lowercase(Locale.US)) {
    "guardrail" -> "Scope guardrail"
    "fallback" -> "Built-in guide"
    "groq", "openrouter" -> "AI helper (grounded)"
    else -> source.trim().replaceFirstChar { it.titlecase(Locale.US) }.ifBlank { "RecallRadar" }
}
