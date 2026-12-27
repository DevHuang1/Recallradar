package site.recallradar.app.ui

import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

class AppStringsTest {

    @Before
    fun setUp() {
        AppStrings.installForTest(
            mapOf(
                "ms" to mapOf(
                    "Close" to "Tutup",
                    "Fresh" to "Segar",
                    "Official data" to "Data rasmi",
                    "never" to "tidak pernah",
                ),
                "zh" to mapOf(
                    "Close" to "关闭",
                    "Fresh" to "最新",
                    "Official data" to "官方数据",
                    "never" to "从未",
                ),
                "fil" to mapOf(
                    "Close" to "Isara",
                    "Fresh" to "Sariwa",
                    "Official data" to "Opisyal na data",
                    "never" to "hindi kailanman",
                ),
            ),
        )
    }

    @After
    fun tearDown() {
        AppStrings.resetForTest()
        AppLocale.language = "en"
    }

    @Test
    fun exactLookupAndMissingFallback() {
        assertEquals("Tutup", translateText("ms", "Close"))
        assertEquals("关闭", translateText("zh", "Close"))
        assertEquals("Isara", translateText("fil", "Close"))
        assertEquals("Close", translateText("en", "Close"))
        assertEquals("Unlisted phrase", translateText("ms", "Unlisted phrase"))
    }

    @Test
    fun translatesDynamicCountAndFreshnessPatterns() {
        assertEquals("3 tarik balik rasmi", translateText("ms", "3 official recalls"))
        assertEquals("12 条官方召回", translateText("zh", "12 official recalls"))
        assertEquals(
            "23,696 rekod · Segar · penyegerakan terakhir 19 Dec 2026",
            translateText("ms", "23,696 records · Fresh · last sync 19 Dec 2026"),
        )
        assertEquals(
            "23,696 条记录 · 最新 · 上次同步 19 Dec 2026",
            translateText("zh", "23,696 records · Fresh · last sync 19 Dec 2026"),
        )
        assertEquals(
            "Data rasmi · 23,696 rekod · baru sahaja",
            translateText("ms", "Official data · 23,696 records · just now"),
        )
    }

    @Test
    fun translatesFieldBreakdownAndFragments() {
        assertEquals(
            "Pangalan ng produkto ✓ Tugma 85%",
            translateText("fil", "Product name ✓ Matches 85%"),
        )
        assertEquals(
            "Philippines FDA · 2023-06-30 · Panganib: Mercury",
            translateText("fil", "Philippines FDA · 2023-06-30 · Hazard: Mercury"),
        )
        assertTrue(
            translateText("ms", "2 scan across 1 product in Singapura")
                .contains("imbasan"),
        )
    }
}
