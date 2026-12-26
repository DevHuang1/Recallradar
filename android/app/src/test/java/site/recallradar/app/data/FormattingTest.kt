package site.recallradar.app.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import site.recallradar.app.ui.VerdictTone
import site.recallradar.app.ui.assistantSourceLabel
import site.recallradar.app.ui.assistantSuggestionPrompts
import site.recallradar.app.data.CommunityEntry
import site.recallradar.app.ui.buildQueryLabel
import site.recallradar.app.ui.buildShareAlertMessage
import site.recallradar.app.ui.rankCommunityEntries
import site.recallradar.app.ui.textSizeScale
import site.recallradar.app.ui.categoryLabel
import site.recallradar.app.ui.buildSavedCheck
import site.recallradar.app.ui.FreshnessState
import site.recallradar.app.ui.formatDateOnly
import site.recallradar.app.ui.formatDateOnlyUnix
import site.recallradar.app.ui.formatUnixSeconds
import site.recallradar.app.ui.freshnessState
import site.recallradar.app.ui.freshnessSummary
import site.recallradar.app.ui.isSafeHttpUrl
import site.recallradar.app.ui.legalPageUrl
import site.recallradar.app.ui.sourceStatusIsHealthy
import site.recallradar.app.ui.sourceStatusLabel
import site.recallradar.app.ui.tone
import site.recallradar.app.ui.verdictSortRank

class FormattingTest {

    private fun response(
        record: RecallRecord?,
        extractedInput: ScanInput = ScanInput(),
    ) = MatchResponse(
        verdict = VerdictLevel.AMBER,
        verdictLabel = "Possible Match — Verify Batch & Label",
        guardrailNotice = "Compare the label with the notice.",
        finalScore = 0.81,
        matchedRecord = record,
        extractedInput = extractedInput,
        plainLanguageSummary = "Check the official notice.",
        manifestId = "manifest-1",
    )

    @Test
    fun buildSavedCheckMapsMatchedRecord() {
        val record = RecallRecord(
            id = "SYNC-PH-1",
            productName = "4K PLUS WHITENING NIGHT CREAM",
            agency = "Philippines FDA",
            category = "Cosmetic",
            officialSourceUrl = "https://www.fda.gov.ph/advisories/",
        )
        val saved = buildSavedCheck(
            response = response(
                record = record,
                extractedInput = ScanInput(
                    productName = "GlowPure Whitening Night Cream",
                    registrationNo = "REG-1",
                    batchNo = "B42",
                ),
            ),
            query = "GlowPure Whitening Night Cream",
            timestampMs = 42L,
            id = "id-1",
        )

        assertEquals("id-1", saved.id)
        assertEquals(42L, saved.timestampMs)
        assertEquals("GlowPure Whitening Night Cream", saved.query)
        assertEquals(VerdictLevel.AMBER, saved.verdict)
        assertEquals("Possible Match — Verify Batch & Label", saved.verdictLabel)
        assertEquals("Check the official notice.", saved.summary)
        assertEquals("Philippines FDA", saved.agency)
        assertEquals("4K PLUS WHITENING NIGHT CREAM", saved.productName)
        assertEquals("SYNC-PH-1", saved.recordId)
        assertEquals("https://www.fda.gov.ph/advisories/", saved.sourceUrl)
        assertEquals("manifest-1", saved.manifestId)
        assertEquals("Cosmetic", saved.category)
        assertEquals("REG-1", saved.registrationNo)
        assertEquals("B42", saved.batchNo)
    }

    @Test
    fun buildSavedCheckPrefersRecordIdentifiersForAssistantContext() {
        val record = RecallRecord(
            id = "SYNC-PH-1",
            productName = "4K PLUS WHITENING NIGHT CREAM",
            agency = "Philippines FDA",
            registrationNo = "NOT200900123K",
            batchNo = "LOT-9",
        )
        val saved = buildSavedCheck(
            response = response(
                record = record,
                extractedInput = ScanInput(registrationNo = "OTHER-REG", batchNo = "OTHER-BATCH"),
            ),
            query = "Night cream",
            timestampMs = 1L,
            id = "id-x",
        )
        assertEquals("NOT200900123K", saved.registrationNo)
        assertEquals("LOT-9", saved.batchNo)
    }

    @Test
    fun assistantHelpersExposePromptsAndHonestSourceLabels() {
        val withoutSaved = assistantSuggestionPrompts(hasSavedChecks = false)
        assertTrue(withoutSaved.any { it.contains("no match", ignoreCase = true) })
        assertTrue(withoutSaved.none { it.contains("last check", ignoreCase = true) })

        val withSaved = assistantSuggestionPrompts(hasSavedChecks = true)
        assertTrue(withSaved.first().contains("last check", ignoreCase = true))

        assertEquals("Scope guardrail", assistantSourceLabel("guardrail"))
        assertEquals("Built-in guide", assistantSourceLabel("fallback"))
        assertEquals("AI helper (grounded)", assistantSourceLabel("groq"))
        assertEquals("AI helper (grounded)", assistantSourceLabel("openrouter"))
        assertEquals("Custom", assistantSourceLabel("custom"))
        assertEquals("RecallRadar", assistantSourceLabel("  "))
    }

    @Test
    fun buildSavedCheckHandlesNoMatchAndUnsafeUrl() {
        val saved = buildSavedCheck(
            response = response(record = null),
            query = "Unknown product",
            timestampMs = 7L,
            id = "id-2",
        )
        assertNull(saved.agency)
        assertNull(saved.productName)
        assertNull(saved.recordId)
        assertNull(saved.sourceUrl)
        assertEquals(VerdictLevel.AMBER, saved.verdict)

        val unsafe = buildSavedCheck(
            response = response(
                RecallRecord(
                    id = "r",
                    productName = "p",
                    agency = "a",
                    officialSourceUrl = "javascript:alert(1)",
                ),
            ),
            query = "q",
            timestampMs = 8L,
            id = "id-3",
        )
        assertNull(unsafe.sourceUrl)
    }

    @Test
    fun buildQueryLabelJoinsOptionalFields() {
        assertEquals(
            "Night Cream · Reg. REG-1 · Batch B42",
            buildQueryLabel(" Night Cream ", "REG-1", "B42"),
        )
        assertEquals("Night Cream", buildQueryLabel("Night Cream", "", ""))
        assertEquals("Product check", buildQueryLabel("", "", ""))
    }

    @Test
    fun safeUrlCheckAllowsOnlyHttpSchemes() {
        assertTrue(isSafeHttpUrl("https://www.fda.gov.ph/advisories/"))
        assertTrue(isSafeHttpUrl("http://localhost:8080/x"))
        assertFalse(isSafeHttpUrl("javascript:alert(1)"))
        assertFalse(isSafeHttpUrl("file:///etc/passwd"))
        assertFalse(isSafeHttpUrl("data:text/html,hi"))
        assertFalse(isSafeHttpUrl(""))
        assertFalse(isSafeHttpUrl(null))
    }

    @Test
    fun safeUrlCheckRejectsMaliciousOrMalformedValues() {
        assertFalse(isSafeHttpUrl("https://user:pass@example.com/notice"))
        assertFalse(isSafeHttpUrl("https://example.com@evil.example/"))
        assertFalse(isSafeHttpUrl("https://example.com/notice with space"))
        assertFalse(isSafeHttpUrl("https://example.com/notice\nInjected"))
        assertFalse(isSafeHttpUrl("https://example.com/\u0000"))
        assertFalse(isSafeHttpUrl("https://example.com:99999/"))
        assertFalse(isSafeHttpUrl("https://example.com:0/"))
        assertFalse(isSafeHttpUrl("https://"))
        assertFalse(isSafeHttpUrl("https:///path"))
        assertFalse(isSafeHttpUrl("//example.com/path"))
        assertFalse(isSafeHttpUrl("https://example.com/" + "a".repeat(2100)))
        assertTrue(isSafeHttpUrl("https://www.fda.gov.ph/fda-advisory-no-2023-1491-public-health-warning/"))
    }

    @Test
    fun legalPageUrlBuildsValidatedUrls() {
        assertEquals(
            "https://recallradar.site/about.html",
            legalPageUrl("https://recallradar.site/", "about.html"),
        )
        assertEquals(
            "https://recallradar.site/about.html",
            legalPageUrl("https://recallradar.site", "/about.html"),
        )
        assertNull(legalPageUrl("javascript:alert(1)", "about.html"))
        assertNull(legalPageUrl("https://recallradar.site/", "  "))
        assertNull(legalPageUrl("", "about.html"))
    }

    @Test
    fun textSizeScaleFollowsSettings() {
        assertEquals(1f, textSizeScale("normal", false))
        assertEquals(1.12f, textSizeScale("large", false))
        assertEquals(1.24f, textSizeScale("xlarge", false))
        assertEquals(1.25f, textSizeScale("normal", true))
        assertEquals(1.25f, textSizeScale("xlarge", true))
    }

    @Test
    fun rankCommunityEntriesAddsLocalReasonsForYou() {
        val entries = listOf(
            CommunityEntry(recordId = "R1", productName = "Alpha", agency = "Agency A", category = "Food", count = 10),
            CommunityEntry(recordId = "R2", productName = "Beta", agency = "Agency B", category = "Medicine", count = 2),
        )
        val saved = listOf(
            SavedCheck(
                id = "s1",
                timestampMs = 1L,
                query = "Beta",
                verdict = VerdictLevel.RED,
                verdictLabel = "On the official list",
                summary = "x",
                agency = "Agency B",
                productName = "Beta",
                recordId = "R2",
                category = "Medicine",
            ),
        )
        val ranked = rankCommunityEntries(entries, saved, "foryou")
        assertEquals("Beta", ranked.first().entry.productName)
        assertEquals("You checked this", ranked.first().reason)

        val plain = rankCommunityEntries(entries, saved, "alerts")
        assertEquals(listOf("Alpha", "Beta"), plain.map { it.entry.productName })
        assertTrue(plain.all { it.reason.isEmpty() })
    }

    @Test
    fun buildShareAlertMessageIncludesRecordAndOfficialNotice() {
        val record = RecallRecord(
            id = "SYNC-PH-1",
            productName = "4K PLUS WHITENING NIGHT CREAM",
            agency = "Philippines FDA",
            recallDate = "2023-06-30",
            hazardSubstance = "See official notice",
            officialSourceUrl = "https://www.fda.gov.ph/advisories/",
        )
        val message = buildShareAlertMessage(response(record), "en")
        assertTrue(message.contains("RecallRadar: Possible recall match"))
        assertTrue(message.contains("4K PLUS WHITENING NIGHT CREAM"))
        assertTrue(message.contains("Official notice: https://www.fda.gov.ph/advisories/"))
        assertTrue(message.contains("not a guarantee of safety"))
    }

    @Test
    fun categoryLabelsMatchWebCopy() {
        assertEquals("Medicine", categoryLabel("Medicine"))
        assertEquals("Cosmetics", categoryLabel("Cosmetic"))
        assertEquals("Food", categoryLabel("Food"))
        assertEquals("Devices", categoryLabel("Medical Devices"))
        assertEquals("", categoryLabel(null))
        assertEquals("Other", categoryLabel("Other"))
    }

    @Test
    fun toneAndSortRankFollowVerdictSeverity() {
        assertEquals(VerdictTone.DANGER, VerdictLevel.RED.tone())
        assertEquals(VerdictTone.WARN, VerdictLevel.AMBER.tone())
        assertEquals(VerdictTone.NEUTRAL, VerdictLevel.SLATE_GRAY.tone())
        assertTrue(verdictSortRank(VerdictLevel.RED) < verdictSortRank(VerdictLevel.AMBER))
        assertTrue(verdictSortRank(VerdictLevel.AMBER) < verdictSortRank(VerdictLevel.SLATE_GRAY))
    }

    @Test
    fun sourceStatusHelpers() {
        assertEquals("Fresh", sourceStatusLabel("ok"))
        assertEquals("Fresh", sourceStatusLabel("FRESH"))
        assertEquals("Stale", sourceStatusLabel("stale"))
        assertEquals("Error", sourceStatusLabel("error"))
        assertEquals("Partial", sourceStatusLabel("partial"))
        assertEquals("Unknown", sourceStatusLabel("  "))
        assertTrue(sourceStatusIsHealthy("ok"))
        assertTrue(sourceStatusIsHealthy("fresh"))
        assertFalse(sourceStatusIsHealthy("stale"))
        assertFalse(sourceStatusIsHealthy("error"))
    }

    @Test
    fun freshnessHelpersMirrorWebThresholds() {
        val synced = 1_000_000L
        val liveMeta = MetaResponse(
            dataMode = "live",
            lastSyncedUnix = synced,
            recordCount = 23696,
        )
        assertEquals(FreshnessState.FRESH, freshnessState(liveMeta, synced + 3600))
        assertEquals(FreshnessState.AGING, freshnessState(liveMeta, synced + 2 * 86400))
        assertEquals(FreshnessState.STALE, freshnessState(liveMeta, synced + 7 * 86400))
        assertEquals(FreshnessState.DEMO, freshnessState(liveMeta.copy(dataMode = "demo"), synced + 3600))
        assertEquals(FreshnessState.UNKNOWN, freshnessState(null, synced))

        val fresh = freshnessSummary(liveMeta, synced + 3600)
        assertEquals("Official data · 23,696 records · 1h ago", fresh.text)
        assertEquals(FreshnessState.FRESH, fresh.state)

        val stale = freshnessSummary(liveMeta, synced + 7 * 86400)
        assertEquals("Official data · 23,696 records · 7d ago", stale.text)
        assertEquals(FreshnessState.STALE, stale.state)

        val unknown = freshnessSummary(null, synced)
        assertEquals("Official data", unknown.text)
        assertEquals(FreshnessState.UNKNOWN, unknown.state)

        assertEquals("7d ago", freshnessSummary(liveMeta, synced + 7 * 86400).text.substringAfterLast(" · "))
        assertEquals("just now", freshnessSummary(liveMeta, synced + 10).text.substringAfterLast(" · "))
        assertEquals("30m ago", freshnessSummary(liveMeta, synced + 1800).text.substringAfterLast(" · "))
    }

    @Test
    fun dateOnlyFormattersHandleMissingAndValidValues() {
        assertEquals("never", formatDateOnlyUnix(null))
        assertEquals("never", formatDateOnlyUnix(0L))
        assertEquals("", formatDateOnly(0L))
        assertTrue(formatDateOnlyUnix(1797690022L).contains("2026"))
        assertTrue(formatDateOnly(1797690022000L).contains("2026"))
    }

    @Test
    fun formatUnixSecondsHandlesMissingAndValidValues() {
        assertEquals("Not recorded", formatUnixSeconds(null))
        assertEquals("Not recorded", formatUnixSeconds(0L))
        assertTrue(formatUnixSeconds(1797690022L).contains("2026"))
    }
}
