package site.recallradar.app.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class HistoryStoreTest {

    private fun entry(
        id: String,
        query: String = "GlowPure Night Cream",
        recordId: String? = "SYNC-PH-1",
        timestampMs: Long = 1000L,
    ) = SavedCheck(
        id = id,
        timestampMs = timestampMs,
        query = query,
        verdict = VerdictLevel.AMBER,
        verdictLabel = "Possible Match — Verify Batch & Label",
        summary = "Check the official notice.",
        agency = "Philippines FDA",
        productName = "4K PLUS WHITENING NIGHT CREAM",
        recordId = recordId,
        sourceUrl = "https://www.fda.gov.ph/advisories/",
        manifestId = "manifest-1",
    )

    @Test
    fun encodeDecodeRoundTripPreservesEntries() {
        val entries = listOf(
            entry("a", timestampMs = 1000L),
            entry("b", query = "Other product", recordId = null, timestampMs = 2000L).copy(
                verdict = VerdictLevel.SLATE_GRAY,
            ),
        )

        val decoded = HistoryCodec.decode(HistoryCodec.encode(entries))

        assertEquals(entries, decoded)
    }

    @Test
    fun decodeHandlesMissingAndCorruptData() {
        assertTrue(HistoryCodec.decode(null).isEmpty())
        assertTrue(HistoryCodec.decode("").isEmpty())
        assertTrue(HistoryCodec.decode("   ").isEmpty())
        assertTrue(HistoryCodec.decode("not json at all").isEmpty())
        assertTrue(HistoryCodec.decode("""{"unexpected":"object"}""").isEmpty())
    }

    @Test
    fun addPrependsNewestEntry() {
        val existing = listOf(entry("old", recordId = "SYNC-PH-2", timestampMs = 1000L))
        val updated = HistoryCodec.add(existing, entry("new", recordId = "SYNC-PH-3", timestampMs = 2000L))
        assertEquals(listOf("new", "old"), updated.map { it.id })
    }

    @Test
    fun addReplacesSameIdWithoutDuplicating() {
        val existing = listOf(entry("same", timestampMs = 1000L))
        val updated = HistoryCodec.add(existing, entry("same", timestampMs = 3000L))
        assertEquals(1, updated.size)
        assertEquals(3000L, updated.single().timestampMs)
    }

    @Test
    fun addReplacesSameRecordAndQuery() {
        val existing = listOf(
            entry("first", recordId = "SYNC-PH-1", timestampMs = 1000L),
            entry("other", recordId = "SYNC-PH-2", timestampMs = 1500L),
        )
        val updated = HistoryCodec.add(
            existing,
            entry("repeat", recordId = "SYNC-PH-1", timestampMs = 2000L),
        )
        assertEquals(listOf("repeat", "other"), updated.map { it.id })
    }

    @Test
    fun addKeepsDistinctQueriesForSameRecord() {
        val existing = listOf(entry("first", query = "Night cream", recordId = "SYNC-PH-1"))
        val updated = HistoryCodec.add(
            existing,
            entry("second", query = "Whitening cream", recordId = "SYNC-PH-1"),
        )
        assertEquals(listOf("second", "first"), updated.map { it.id })
    }

    @Test
    fun addCapsHistoryAtMaxEntries() {
        var list = emptyList<SavedCheck>()
        repeat(60) { i ->
            list = HistoryCodec.add(
                list,
                entry("id-$i", query = "Query $i", recordId = "REC-$i", timestampMs = i.toLong()),
            )
        }
        assertEquals(HistoryCodec.MAX_ENTRIES, list.size)
        assertEquals("id-59", list.first().id)
        assertEquals("id-10", list.last().id)
    }

    @Test
    fun customMaxEntriesIsRespected() {
        var list = emptyList<SavedCheck>()
        list = HistoryCodec.add(list, entry("1", recordId = "R1"), maxEntries = 2)
        list = HistoryCodec.add(list, entry("2", recordId = "R2"), maxEntries = 2)
        list = HistoryCodec.add(list, entry("3", recordId = "R3"), maxEntries = 2)
        assertEquals(listOf("3", "2"), list.map { it.id })
    }
}
