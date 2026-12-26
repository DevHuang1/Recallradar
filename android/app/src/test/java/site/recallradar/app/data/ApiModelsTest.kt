package site.recallradar.app.data

import kotlinx.serialization.encodeToString
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ApiModelsTest {

    @Test
    fun decodesAmberMatchResponseFromLiveShape() {
        val response = RecallRadarJson.decodeFromString(
            MatchResponse.serializer(),
            sampleAmberMatchJson,
        )

        assertEquals(VerdictLevel.AMBER, response.verdict)
        assertEquals("Possible Match — Verify Batch & Label", response.verdictLabel)
        assertEquals(0.8059, response.finalScore, 0.0001)
        assertEquals("manifest-20261219T125125Z-fc9ab6e3", response.manifestId)
        assertEquals(listOf("SYNC-PH-6048A9629380"), response.evidenceRecordIds)
        assertEquals("GlowPure Whitening Night Cream", response.extractedInput.productName)
        assertNull(response.extractedInput.registrationNo)

        val record = response.matchedRecord
        assertNotNull(record)
        record!!
        assertEquals("SYNC-PH-6048A9629380", record.id)
        assertEquals("4K PLUS WHITENING NIGHT CREAM", record.productName)
        assertEquals("4K", record.brand)
        assertEquals("Philippines FDA", record.agency)
        assertEquals("PH", record.countryCode)
        assertEquals("2023-06-30", record.recallDate)
        assertEquals("See official notice", record.hazardSubstance)
        assertEquals("philippines_fda", record.provenance?.sourceId)
        assertEquals("snap-mixed-3da258aba53f3ebf", record.provenance?.snapshotId)
        assertEquals(1, record.reportingSteps.size)
        assertTrue(record.officialSourceUrl!!.startsWith("https://www.fda.gov.ph/"))
        assertEquals(
            "Semak notis rasmi Philippines FDA untuk produk, kelompok dan arahan yang berkenaan.",
            record.plainLanguageSummary.forLang("ms"),
        )
        assertEquals(
            "Check the official Philippines FDA notice for affected products, batches, and instructions.",
            record.plainLanguageSummary.forLang("en"),
        )

        val breakdown = response.fieldBreakdown.single()
        assertEquals("product_name", breakdown.field)
        assertEquals(0.8451, breakdown.jaroWinkler, 0.0001)
        assertEquals(0.8059, breakdown.blendedScore, 0.0001)
        assertEquals(1.0, breakdown.effectiveWeight, 0.0001)
    }

    @Test
    fun decodesSlateGrayNoMatchWithMinimalFields() {
        val response = RecallRadarJson.decodeFromString(
            MatchResponse.serializer(),
            """{"verdict":"SLATE_GRAY","verdict_label":"No Active Recall Found","guardrail_notice":"Absence from synced lists does not guarantee safety.","final_score":0.45,"plain_language_summary":"No active recall found."}""",
        )

        assertEquals(VerdictLevel.SLATE_GRAY, response.verdict)
        assertNull(response.matchedRecord)
        assertTrue(response.fieldBreakdown.isEmpty())
        assertTrue(response.evidenceRecordIds.isEmpty())
        assertEquals("No active recall found.", response.plainLanguageSummary)
    }

    @Test
    fun decodesRedVerdict() {
        val response = RecallRadarJson.decodeFromString(
            MatchResponse.serializer(),
            """{"verdict":"RED","verdict_label":"Recalled","guardrail_notice":"Stop use and check the official notice.","final_score":1.0}""",
        )
        assertEquals(VerdictLevel.RED, response.verdict)
    }

    @Test
    fun encodesMatchRequestOmittingUnsetFields() {
        val json = RecallRadarJson.encodeToString(
            MatchRequest(productName = "GlowPure Whitening Night Cream", lang = "en"),
        )
        assertEquals(
            """{"product_name":"GlowPure Whitening Night Cream","lang":"en"}""",
            json,
        )
    }

    @Test
    fun encodesMatchRequestWithRegistrationAndBatch() {
        val json = RecallRadarJson.encodeToString(
            MatchRequest(
                productName = "Night Cream",
                registrationNo = "NOT200900123K",
                batchNo = "B42",
                lang = "ms",
            ),
        )
        assertEquals(
            """{"product_name":"Night Cream","registration_no":"NOT200900123K","batch_no":"B42","lang":"ms"}""",
            json,
        )
    }

    @Test
    fun encodesLabelScanRequestWithSnakeCaseKeys() {
        val json = RecallRadarJson.encodeToString(
            LabelScanRequest(imageBase64 = "YWJj", mimeType = "image/jpeg", lang = "en"),
        )
        assertEquals(
            """{"image_base64":"YWJj","mime_type":"image/jpeg","lang":"en"}""",
            json,
        )
    }

    @Test
    fun decodesExtractedLabelFieldsAndHandlesMissingValues() {
        val input = RecallRadarJson.decodeFromString(
            ScanInput.serializer(),
            """{"product_name":"GlowPure Night Cream","registration_no":null,"batch_no":"A1","lang":"en"}""",
        )
        assertEquals("GlowPure Night Cream", input.productName)
        assertNull(input.registrationNo)
        assertEquals("A1", input.batchNo)
        assertTrue(!input.isEmpty())

        val empty = RecallRadarJson.decodeFromString(ScanInput.serializer(), "{}")
        assertTrue(empty.isEmpty())
    }

    @Test
    fun decodesMetaResponse() {
        val meta = RecallRadarJson.decodeFromString(
            MetaResponse.serializer(),
            sampleMetaJson,
        )
        assertEquals("live", meta.dataMode)
        assertEquals("ok", meta.manifestStatus)
        assertEquals(23696, meta.recordCount)
        assertEquals("manifest-20261219T125125Z-fc9ab6e3", meta.manifestId)
        assertEquals(1797690022L, meta.lastSyncedUnix)
        assertEquals(listOf("Malaysia NPRA", "Philippines FDA", "Singapore HSA"), meta.agencies)
        assertEquals(3, meta.sourceCoverage.size)

        val ph = meta.sourceCoverage[1]
        assertEquals("Philippines FDA", ph.agency)
        assertEquals("PH", ph.countryCode)
        assertEquals("stale", ph.status)
        assertEquals(23096, ph.recordCount)
        assertEquals(1797684685L, ph.lastSuccessUnix)
        assertTrue(ph.errors.isEmpty())
        assertEquals("https://www.fda.gov.ph/advisories/", ph.sourceUrl)
    }

    @Test
    fun localizedSummaryFallsBackToEnglishWhenTranslationBlank() {
        val summary = LocalizedSummary(
            en = "English text",
            my = "Myanmar text",
            ms = "Teks Melayu",
            th = "",
            fil = "Tekstong Filipino",
        )
        assertEquals("Teks Melayu", summary.forLang("ms"))
        assertEquals("Myanmar text", summary.forLang("my"))
        assertEquals("Tekstong Filipino", summary.forLang("fil"))
        assertEquals("English text", summary.forLang("th"))
        assertEquals("English text", summary.forLang("zh"))
        assertEquals("English text", summary.forLang("unknown"))
    }

    @Test
    fun decodesServerErrorBody() {
        val body = RecallRadarJson.decodeFromString(
            ApiErrorBody.serializer(),
            """{"error":"image too large"}""",
        )
        assertEquals("image too large", body.error)
    }

    @Test
    fun decodesAssistantResponseWithTextCardAndActions() {
        val response = RecallRadarJson.decodeFromString(
            AssistantResponse.serializer(),
            sampleAssistantJson,
        )
        assertEquals("groq", response.source)
        assertEquals(3, response.blocks.size)

        val text = response.blocks[0]
        assertEquals("text", text.type)
        assertEquals("'No match' means the product was not found in synced lists.", text.text)

        val card = response.blocks[1]
        assertEquals("card", card.type)
        assertEquals("RecallRadar only", card.title)
        assertEquals("I can help with product recalls.", card.body)
        assertEquals("warn", card.tone)

        val actions = response.blocks[2]
        assertEquals("actions", actions.type)
        assertEquals(1, actions.actions.size)
        assertEquals("Watch Medicine", actions.actions.single().label)
        assertEquals("set_category", actions.actions.single().kind)
        assertEquals("Medicine", actions.actions.single().value)
    }

    @Test
    fun decodesGuardrailAssistantRefusal() {
        val response = RecallRadarJson.decodeFromString(
            AssistantResponse.serializer(),
            """{"blocks":[{"type":"card","title":"RecallRadar only","body":"Scope refusal.","tone":"warn"}],"source":"guardrail"}""",
        )
        assertEquals("guardrail", response.source)
        assertEquals("card", response.blocks.single().type)
        assertEquals("Scope refusal.", response.blocks.single().body)
    }

    @Test
    fun decodesAssistantResponseWithMissingFields() {
        val response = RecallRadarJson.decodeFromString(AssistantResponse.serializer(), "{}")
        assertEquals("", response.source)
        assertTrue(response.blocks.isEmpty())
    }

    @Test
    fun encodesAssistantRequestWithLocalScanContext() {
        val request = AssistantRequest(
            message = "What should I do about my last check?",
            context = AssistantContext(
                lang = "en",
                scans = listOf(
                    AssistantScan(
                        name = "4K PLUS WHITENING NIGHT CREAM",
                        verdict = "AMBER",
                        agency = "Philippines FDA",
                        category = "Cosmetic",
                        registrationNo = "REG-1",
                        batchNo = "B42",
                    ),
                ),
            ),
        )
        val json = RecallRadarJson.encodeToString(request)
        assertEquals(
            """{"message":"What should I do about my last check?","context":{"lang":"en","scans":[{"name":"4K PLUS WHITENING NIGHT CREAM","verdict":"AMBER","agency":"Philippines FDA","category":"Cosmetic","registration_no":"REG-1","batch_no":"B42"}]}}""",
            json,
        )
    }

    @Test
    fun encodesAssistantRequestWithoutScans() {
        val json = RecallRadarJson.encodeToString(
            AssistantRequest(message = "What does no match mean?", context = AssistantContext(lang = "ms")),
        )
        assertEquals(
            """{"message":"What does no match mean?","context":{"lang":"ms","scans":[]}}""",
            json,
        )
    }

    private val sampleAssistantJson = """
        {
          "blocks": [
            {
              "type": "text",
              "text": "'No match' means the product was not found in synced lists."
            },
            {
              "type": "card",
              "title": "RecallRadar only",
              "body": "I can help with product recalls.",
              "tone": "warn"
            },
            {
              "type": "actions",
              "actions": [
                { "label": "Watch Medicine", "kind": "set_category", "value": "Medicine" }
              ]
            }
          ],
          "source": "groq"
        }
    """.trimIndent()

    private val sampleAmberMatchJson = """
        {
          "verdict": "AMBER",
          "verdict_label": "Possible Match — Verify Batch & Label",
          "guardrail_notice": "Some label details resemble this record. Compare the product and registration number with the notice before treating it as a match.",
          "final_score": 0.8059,
          "active_weight_sum": 0.35,
          "field_breakdown": [
            {
              "field": "product_name",
              "input_value": "GlowPure Whitening Night Cream",
              "matched_value": "4K PLUS WHITENING NIGHT CREAM",
              "jaro_winkler": 0.8451,
              "levenshtein": 0.7667,
              "blended_score": 0.8059,
              "base_weight": 0.35,
              "effective_weight": 1.0,
              "weighted_contribution": 0.8059
            }
          ],
          "matched_record": {
            "id": "SYNC-PH-6048A9629380",
            "product_name": "4K PLUS WHITENING NIGHT CREAM",
            "brand": "4K",
            "category": "Cosmetic",
            "registration_no": "",
            "batch_no": "",
            "agency": "Philippines FDA",
            "country_code": "PH",
            "hazard_substance": "See official notice",
            "warning_level": "Official public alert",
            "recall_date": "2023-06-30",
            "official_source_url": "https://www.fda.gov.ph/fda-advisory-no-2023-1491-public-health-warning-against-the-purchase-and-use-of-unauthorized-cosmetic-4k-plus-whitening-night-cream/",
            "plain_language_summary": {
              "en": "Check the official Philippines FDA notice for affected products, batches, and instructions.",
              "my": "Myanmar text",
              "ms": "Semak notis rasmi Philippines FDA untuk produk, kelompok dan arahan yang berkenaan.",
              "th": "Thai text",
              "fil": "Tingnan ang opisyal na abiso ng Philippines FDA."
            },
            "reporting_steps": [
              "Compare your product and batch with the official notice and follow its instructions."
            ],
            "provenance": {
              "source_id": "philippines_fda",
              "snapshot_id": "snap-mixed-3da258aba53f3ebf",
              "record_sha256": "434dc5e19886956c076dc817bad49efe0fc684a202708ca8501ae511aeac2fa0",
              "source_published_at": "2023-06-30T00:00:00Z",
              "retrieved_at": "2026-12-19T12:51:25Z",
              "parser_version": "philippines-fda@1.3.0",
              "normalization_version": "recall-schema@1.0.0",
              "raw_retained": false
            }
          },
          "extracted_input": {
            "product_name": "GlowPure Whitening Night Cream",
            "registration_no": null,
            "batch_no": null,
            "lang": "en"
          },
          "plain_language_summary": "Check the official Philippines FDA notice for affected products, batches, and instructions.",
          "reporting_steps": [
            "Compare your product and batch with the official notice and follow its instructions."
          ],
          "manifest_id": "manifest-20261219T125125Z-fc9ab6e3",
          "evidence_record_ids": ["SYNC-PH-6048A9629380"]
        }
    """.trimIndent()

    private val sampleMetaJson = """
        {
          "agencies": ["Malaysia NPRA", "Philippines FDA", "Singapore HSA"],
          "data_mode": "live",
          "default_lang": "en",
          "last_synced_unix": 1797690022,
          "manifest_id": "manifest-20261219T125125Z-fc9ab6e3",
          "manifest_status": "ok",
          "record_count": 23696,
          "source_coverage": [
            {
              "agency": "Malaysia NPRA",
              "country_code": "MY",
              "errors": [],
              "last_success_unix": 1797684685,
              "record_count": 370,
              "source_url": "https://www.npra.gov.my/index.php/en/consumers/safety-information/cancellation-of-notified-cosmetic-products.html",
              "status": "stale"
            },
            {
              "agency": "Philippines FDA",
              "country_code": "PH",
              "errors": [],
              "last_success_unix": 1797684685,
              "record_count": 23096,
              "source_url": "https://www.fda.gov.ph/advisories/",
              "status": "stale"
            },
            {
              "agency": "Singapore HSA",
              "country_code": "SG",
              "errors": [],
              "last_success_unix": 1797684685,
              "record_count": 230,
              "source_url": "https://www.hsa.gov.sg/announcements",
              "status": "stale"
            }
          ],
          "source_label": "Official recall sources"
        }
    """.trimIndent()
}
