package site.recallradar.app.data

import android.content.Context
import kotlinx.serialization.encodeToString

/**
 * Local-only scan history. Stored in SharedPreferences as a JSON array —
 * no accounts, no sync, no analytics.
 */
class HistoryStore(context: Context) {
    private val prefs = context.applicationContext
        .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun load(): List<SavedCheck> = HistoryCodec.decode(prefs.getString(KEY_ENTRIES, null))

    fun add(entry: SavedCheck): List<SavedCheck> {
        val updated = HistoryCodec.add(load(), entry)
        save(updated)
        return updated
    }

    fun remove(id: String): List<SavedCheck> {
        val updated = load().filterNot { it.id == id }
        save(updated)
        return updated
    }

    fun clear(): List<SavedCheck> {
        save(emptyList())
        return emptyList()
    }

    private fun save(entries: List<SavedCheck>) {
        prefs.edit().putString(KEY_ENTRIES, HistoryCodec.encode(entries)).apply()
    }

    companion object {
        const val PREFS_NAME = "recallradar_history"
        const val KEY_ENTRIES = "saved_checks_v1"
    }
}

/** Pure list/JSON operations for [SavedCheck], unit-tested on the JVM. */
object HistoryCodec {
    const val MAX_ENTRIES = 50

    fun encode(entries: List<SavedCheck>): String =
        RecallRadarJson.encodeToString(entries)

    fun decode(raw: String?): List<SavedCheck> {
        if (raw.isNullOrBlank()) return emptyList()
        return runCatching {
            RecallRadarJson.decodeFromString(ListSerializerCompat.savedChecks, raw)
        }.getOrDefault(emptyList())
    }

    fun add(
        existing: List<SavedCheck>,
        entry: SavedCheck,
        maxEntries: Int = MAX_ENTRIES,
    ): List<SavedCheck> {
        val withoutDuplicate = existing.filterNot { item ->
            item.id == entry.id ||
                (entry.recordId != null && item.recordId == entry.recordId && item.query == entry.query)
        }
        return (listOf(entry) + withoutDuplicate).take(maxEntries)
    }
}

private object ListSerializerCompat {
    val savedChecks = kotlinx.serialization.builtins.ListSerializer(SavedCheck.serializer())
}
