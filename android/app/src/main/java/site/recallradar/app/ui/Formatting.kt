package site.recallradar.app.ui

import java.net.URI
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.ln
import site.recallradar.app.data.CommunityEntry
import site.recallradar.app.data.MatchResponse
import site.recallradar.app.data.MetaResponse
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

private val DateOnlyFormatter: DateTimeFormatter =
    DateTimeFormatter.ofPattern("d MMM yyyy", Locale.US).withZone(ZoneId.systemDefault())

fun formatUnixSeconds(unix: Long?): String {
    if (unix == null || unix <= 0) return "Not recorded"
    return DateFormatter.format(Instant.ofEpochSecond(unix))
}

fun formatDateOnlyUnix(unix: Long?): String {
    if (unix == null || unix <= 0) return "never"
    return DateOnlyFormatter.format(Instant.ofEpochSecond(unix))
}

fun formatTimestamp(ms: Long): String {
    if (ms <= 0) return ""
    return DateFormatter.format(Instant.ofEpochMilli(ms))
}

fun formatDateOnly(ms: Long): String {
    if (ms <= 0) return ""
    return DateOnlyFormatter.format(Instant.ofEpochMilli(ms))
}

enum class FreshnessState { FRESH, AGING, STALE, DEMO, UNKNOWN }

data class FreshnessSummary(val text: String, val state: FreshnessState)

/** Mirrors frontend/js/app-format.mjs freshnessState thresholds. */
fun freshnessState(meta: MetaResponse?, nowSeconds: Long): FreshnessState {
    if (meta == null) return FreshnessState.UNKNOWN
    if (meta.dataMode == "demo") return FreshnessState.DEMO
    val synced = meta.lastSyncedUnix ?: return FreshnessState.UNKNOWN
    val age = maxOf(0L, nowSeconds - synced)
    return when {
        age < 86_400L -> FreshnessState.FRESH
        age < 604_800L -> FreshnessState.AGING
        else -> FreshnessState.STALE
    }
}

fun freshnessSummary(meta: MetaResponse?, nowSeconds: Long): FreshnessSummary {
    if (meta == null) return FreshnessSummary("Official data", FreshnessState.UNKNOWN)
    val count = String.format(Locale.US, "%,d", meta.recordCount)
    val prefix = if (meta.dataMode == "demo") "Demo data" else "Official data"
    val base = "$prefix · $count records"
    val synced = meta.lastSyncedUnix
    val state = freshnessState(meta, nowSeconds)
    if (synced == null || synced <= 0) return FreshnessSummary(base, state)
    val age = maxOf(0L, nowSeconds - synced)
    val ageText = when {
        age < 60 -> "just now"
        age < 3_600 -> "${age / 60}m ago"
        age < 86_400 -> "${age / 3_600}h ago"
        else -> "${age / 86_400}d ago"
    }
    return FreshnessSummary("$base · $ageText", state)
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

fun categoryLabel(code: String?): String = when (code) {
    "Medicine" -> "Medicine"
    "Cosmetic" -> "Cosmetics"
    "Food" -> "Food"
    "Medical Devices" -> "Devices"
    else -> code.orEmpty()
}

fun textSizeScale(textSize: String, easyRead: Boolean): Float = when {
    easyRead -> 1.25f
    textSize == "large" -> 1.12f
    textSize == "xlarge" -> 1.24f
    else -> 1f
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

data class RankedCommunityEntry(val entry: CommunityEntry, val reason: String)

/** Local "For you" ranking mirroring the web community sort (no data leaves the device). */
fun rankCommunityEntries(
    entries: List<CommunityEntry>,
    saved: List<SavedCheck>,
    sort: String,
): List<RankedCommunityEntry> {
    if (sort != "foryou" || saved.isEmpty()) {
        return entries.map { RankedCommunityEntry(it, "") }
    }
    val categories = saved.mapNotNull { it.category?.takeIf { c -> c.isNotBlank() } }
    val agencies = saved.mapNotNull { it.agency?.takeIf { a -> a.isNotBlank() } }
    val topCategory = categories.groupingBy { it }.eachCount().maxByOrNull { it.value }?.key
    val topAgency = agencies.groupingBy { it }.eachCount().maxByOrNull { it.value }?.key
    val ownRecordIds = saved.mapNotNull { it.recordId }.toSet()
    val ownNames = saved.mapNotNull { it.productName?.lowercase(Locale.US) }.toSet()

    return entries.map { entry ->
        val count = entry.count.coerceAtLeast(0)
        val alerts = entry.alerts.coerceAtLeast(0)
        var score = ln((count + 1).toDouble()) / ln(2.0) + 0.5 * ln((alerts + 1).toDouble()) / ln(2.0)
        var reason = ""
        if (ownRecordIds.contains(entry.recordId) || ownNames.contains(entry.productName.lowercase(Locale.US))) {
            score += 3.0
            reason = "You checked this"
        } else if (topCategory != null && entry.category == topCategory) {
            score += 2.0
            reason = "Because you check ${categoryLabel(entry.category)}"
        }
        if (reason.isBlank() && topAgency != null && entry.agency == topAgency) {
            score += 1.0
            reason = "Because you check ${entry.agency}"
        }
        RankedCommunityEntry(entry, reason)
    }.sortedWith(compareByDescending<RankedCommunityEntry> { r ->
        val c = r.entry.count.coerceAtLeast(0)
        val a = r.entry.alerts.coerceAtLeast(0)
        ln((c + 1).toDouble()) / ln(2.0) + 0.5 * ln((a + 1).toDouble()) / ln(2.0) +
            (if (r.reason == "You checked this") 3.0 else if (r.reason.startsWith("Because you check ")) 2.0 else 0.0)
    }.thenByDescending { it.entry.count })
}

/** Plain-text alert message used by Android's share sheet. */
fun buildShareAlertMessage(response: MatchResponse, lang: String): String {
    val record = response.matchedRecord
    val copy = translateText(
        lang,
        when (response.verdict) {
            VerdictLevel.RED -> "Official recall alert"
            VerdictLevel.AMBER -> "Possible recall match — check the pack"
            VerdictLevel.SLATE_GRAY -> "Not on the synced recall lists"
        },
    )
    val summary = response.plainLanguageSummary.ifBlank {
        record?.plainLanguageSummary?.forLang(lang).orEmpty()
    }.ifBlank { response.guardrailNotice }
    val lines = buildList {
        add("RecallRadar: $copy")
        if (record != null) {
            add(record.productName)
            val details = listOfNotNull(
                record.agency.takeIf { it.isNotBlank() },
                record.recallDate?.takeIf { it.isNotBlank() },
                record.hazardSubstance?.takeIf { it.isNotBlank() }
                    ?.let { translateText(lang, "Hazard: $it") },
            ).joinToString(" · ")
            if (details.isNotBlank()) add(details)
        }
        if (summary.isNotBlank()) add(summary)
        record?.officialSourceUrl?.takeIf { isSafeHttpUrl(it) }
            ?.let { add(translateText(lang, "Official notice: $it")) }
        add(translateText(lang, "Checked with RecallRadar. Absence from synced lists is not a guarantee of safety."))
    }
    return lines.joinToString("\n")
}
