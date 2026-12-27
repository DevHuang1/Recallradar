package site.recallradar.app.ui

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.serialization.decodeFromString
import kotlinx.serialization.json.Json

/** In-app interface language chosen in Settings (en, ms, zh, fil). */
object AppLocale {
    var language by mutableStateOf("en")
}

/**
 * Runtime UI translations bundled in assets/app_i18n.json.
 *
 * English is the source text and fallback. Lookup is exact-match first, then
 * a small set of rules for dynamic strings (counts, freshness, update text).
 */
object AppStrings {
    private var maps: Map<String, Map<String, String>> = emptyMap()
    private var loaded = false
    private val json = Json { ignoreUnknownKeys = true }

    fun ensureLoaded(context: Context) {
        if (loaded) return
        synchronized(this) {
            if (loaded) return
            maps = runCatching {
                val raw = context.assets.open("app_i18n.json").bufferedReader().use { it.readText() }
                json.decodeFromString<Map<String, Map<String, String>>>(raw)
            }.getOrDefault(emptyMap())
            loaded = true
        }
    }

    internal fun lookup(language: String, text: String): String? {
        if (language == "en" || language.isBlank()) return null
        return maps[language]?.get(text)
    }

    internal fun translationCount(language: String): Int = maps[language]?.size ?: 0

    internal fun installForTest(data: Map<String, Map<String, String>>) {
        maps = data
        loaded = true
    }

    internal fun resetForTest() {
        maps = emptyMap()
        loaded = false
    }
}

internal fun translateForDisplay(text: String): String = translateText(AppLocale.language, text)

internal fun translateText(language: String, text: String): String {
    if (language == "en" || text.isBlank()) return text
    AppStrings.lookup(language, text)?.let { return it }
    return translatePattern(language, text) ?: translateFragments(language, text)
}

private fun translatePattern(language: String, text: String): String? {
    val lang = when (language) {
        "ms", "zh", "fil" -> language
        else -> return null
    }
    // Freshness summary: "Official data · 23,696 records · 2h ago"
    Regex("""^(Official data|Demo data) · ([\d,]+) records(?: · (just now|(\d+)m ago|(\d+)h ago|(\d+)d ago))?$""")
        .matchEntire(text)?.let { m ->
            val prefix = trExact(lang, m.groupValues[1])
            val count = m.groupValues[2]
            val countText = when (lang) {
                "ms" -> "$count rekod"
                "zh" -> "$count 条记录"
                else -> "$count tala"
            }
            val whenText = if (m.groupValues[3].isEmpty()) {
                null
            } else {
                val justNow = m.groupValues[3] == "just now"
                when {
                    justNow -> when (lang) {
                        "ms" -> "baru sahaja"
                        "zh" -> "刚刚"
                        else -> "kanina lang"
                    }
                    m.groupValues[4].isNotEmpty() -> when (lang) {
                        "ms" -> "${m.groupValues[4]} minit lalu"
                        "zh" -> "${m.groupValues[4]} 分钟前"
                        else -> "${m.groupValues[4]} minuto ang nakalipas"
                    }
                    m.groupValues[5].isNotEmpty() -> when (lang) {
                        "ms" -> "${m.groupValues[5]} jam lalu"
                        "zh" -> "${m.groupValues[5]} 小时前"
                        else -> "${m.groupValues[5]} oras ang nakalipas"
                    }
                    else -> when (lang) {
                        "ms" -> "${m.groupValues[6]} hari lalu"
                        "zh" -> "${m.groupValues[6]} 天前"
                        else -> "${m.groupValues[6]} araw ang nakalipas"
                    }
                }
            }
            return listOfNotNull(prefix, countText, whenText).joinToString(" · ")
        }

    // Sources: "12 records · Fresh · last sync 19 Dec 2026" / manifest line
    Regex("""^([\d,]+) records · (.+?) · last sync (.+)$""").matchEntire(text)?.let { m ->
        val count = m.groupValues[1]
        val status = translateText(lang, m.groupValues[2])
        val whenText = translateText(lang, m.groupValues[3])
        return when (lang) {
            "ms" -> "$count rekod · $status · penyegerakan terakhir $whenText"
            "zh" -> "$count 条记录 · $status · 上次同步 $whenText"
            else -> "$count tala · $status · huling sync $whenText"
        }
    }
    Regex("""^([\d,]+) records · manifest (.+?) · (.+)$""").matchEntire(text)?.let { m ->
        val count = m.groupValues[1]
        val manifest = m.groupValues[2]
        val status = translateText(lang, m.groupValues[3])
        return when (lang) {
            "ms" -> "$count rekod · manifes $manifest · $status"
            "zh" -> "$count 条记录 · 清单 $manifest · $status"
            else -> "$count tala · manifest $manifest · $status"
        }
    }

    // Category recall lists
    Regex("""^(\d+) official recalls$""").matchEntire(text)?.let { m ->
        val n = m.groupValues[1]
        return when (lang) {
            "ms" -> "$n tarik balik rasmi"
            "zh" -> "$n 条官方召回"
            else -> "$n opisyal na recall"
        }
    }
    Regex("""^(.+) recalls$""").matchEntire(text)?.let { m ->
        val category = translateText(lang, m.groupValues[1])
        return when (lang) {
            "ms" -> "$category tarik balik"
            "zh" -> "${category}召回"
            else -> "$category na recall"
        }
    }

    // Community counters and hints
    Regex("""^No scans yet in (.+)$""").matchEntire(text)?.let { m ->
        val country = translateText(lang, m.groupValues[1])
        return when (lang) {
            "ms" -> "Belum ada imbasan di $country"
            "zh" -> "$country 尚无扫描"
            else -> "Wala pang scan sa $country"
        }
    }
    Regex("""^No alerts shared yet in (.+)$""").matchEntire(text)?.let { m ->
        val country = translateText(lang, m.groupValues[1])
        return when (lang) {
            "ms" -> "Belum ada amaran dikongsi di $country"
            "zh" -> "$country 尚无分享的警报"
            else -> "Wala pang naibahaging alerto sa $country"
        }
    }
    Regex("""^([\d,]+) (scan|scans|alert|alerts) shared across ([\d,]+) (product|products) in (.+)$""")
        .matchEntire(text)?.let { m ->
            val total = m.groupValues[1]
            val alerts = m.groupValues[2].startsWith("alert")
            val products = m.groupValues[3]
            val country = translateText(lang, m.groupValues[5])
            return when (lang) {
                "ms" -> if (alerts) {
                    "$total amaran dikongsi merentas $products produk di $country"
                } else {
                    "$total imbasan dikongsi merentas $products produk di $country"
                }
                "zh" -> (if (alerts) "$total 条警报" else "$total 次扫描") + "已在 $country 的 $products 个产品间分享"
                else -> if (alerts) {
                    "$total alerto na ibinahagi sa $products produkto sa $country"
                } else {
                    "$total scan na ibinahagi sa $products produkto sa $country"
                }
            }
        }
    Regex("""^([\d,]+) (scan|scans|alert|alerts) across ([\d,]+) (product|products) in (.+)$""")
        .matchEntire(text)?.let { m ->
            val total = m.groupValues[1]
            val alerts = m.groupValues[2].startsWith("alert")
            val products = m.groupValues[3]
            val country = translateText(lang, m.groupValues[5])
            return when (lang) {
                "ms" -> if (alerts) {
                    "$total amaran merentas $products produk di $country"
                } else {
                    "$total imbasan merentas $products produk di $country"
                }
                "zh" -> (if (alerts) "$total 条警报" else "$total 次扫描") + "，覆盖 $country 的 $products 个产品"
                else -> if (alerts) {
                    "$total alerto sa $products produkto sa $country"
                } else {
                    "$total scan sa $products produkto sa $country"
                }
            }
        }
    Regex("""^([\d,]+) (scan|scans|alert|alerts)$""").matchEntire(text)?.let { m ->
        val total = m.groupValues[1]
        val alerts = m.groupValues[2].startsWith("alert")
        return when (lang) {
            "ms" -> if (alerts) "$total amaran" else "$total imbasan"
            "zh" -> if (alerts) "$total 条警报" else "$total 次扫描"
            else -> if (alerts) "$total alerto" else "$total scan"
        }
    }
    Regex("""^Personalised from your (\d+) check(?:s)?\.$""").matchEntire(text)?.let { m ->
        val n = m.groupValues[1]
        return when (lang) {
            "ms" -> "Diperibadikan daripada $n semakan anda."
            "zh" -> "根据你的 $n 次检查个性化。"
            else -> "Naka-personalize mula sa $n check mo."
        }
    }
    Regex("""^Because you check (.+)$""").matchEntire(text)?.let { m ->
        val subject = translateText(lang, m.groupValues[1])
        return when (lang) {
            "ms" -> "Kerana anda menyemak $subject"
            "zh" -> "因为你检查了 $subject"
            else -> "Dahil sinuri mo ang $subject"
        }
    }

    // Settings privacy summary
    Regex("""^Anonymous counts (on|off) · Assistant context (on|off)$""").matchEntire(text)?.let { m ->
        val counts = m.groupValues[1]
        val context = m.groupValues[2]
        return when (lang) {
            "ms" -> "Kiraan tanpa nama ${if (counts == "on") "dihidupkan" else "dimatikan"} · Konteks pembantu ${if (context == "on") "dihidupkan" else "dimatikan"}"
            "zh" -> "匿名计数${if (counts == "on") "开启" else "关闭"} · 助手上下文${if (context == "on") "开启" else "关闭"}"
            else -> "Anonymous na bilang ${if (counts == "on") "naka-on" else "naka-off"} · Konteksto ng assistant ${if (context == "on") "naka-on" else "naka-off"}"
        }
    }

    // Field breakdown: "Product name ✓ Matches 85%"
    Regex("""^(Product name|Registration|Batch) ([✓~✗]) (Matches|Close|Different) (\d+)%$""").matchEntire(text)?.let { m ->
        val field = when (m.groupValues[1]) {
            "Product name" -> when (lang) {
                "ms" -> "Nama produk"
                "zh" -> "产品名称"
                else -> "Pangalan ng produkto"
            }
            "Registration" -> when (lang) {
                "ms" -> "Pendaftaran"
                "zh" -> "注册号"
                else -> "Rehistro"
            }
            else -> when (lang) {
                "ms" -> "Kelompok"
                "zh" -> "批次"
                else -> "Batch"
            }
        }
        val word = when (m.groupValues[3]) {
            "Matches" -> when (lang) {
                "ms" -> "Sepadan"
                "zh" -> "匹配"
                else -> "Tugma"
            }
            "Close" -> when (lang) {
                "ms" -> "Hampir"
                "zh" -> "接近"
                else -> "Malapit"
            }
            else -> when (lang) {
                "ms" -> "Berbeza"
                "zh" -> "不同"
                else -> "Iba"
            }
        }
        return "$field ${m.groupValues[2]} $word ${m.groupValues[4]}%"
    }

    // Evidence metadata / match score
    Regex("""^Match score ([\d.]+)(?: · Manifest (.+))?$""").matchEntire(text)?.let { m ->
        val score = m.groupValues[1]
        val manifest = m.groupValues[2]
        val base = when (lang) {
            "ms" -> "Skor padanan $score"
            "zh" -> "匹配分数 $score"
            else -> "Score ng tugma $score"
        }
        if (manifest.isBlank()) return base
        return base + when (lang) {
            "ms" -> " · Manifes $manifest"
            "zh" -> " · 清单 $manifest"
            else -> " · Manifest $manifest"
        }
    }

    // Update sheet dynamic sentences
    Regex("""^RecallRadar v([\w.-]+) is ready to install\. Your saved checks and settings stay on this device\.$""")
        .matchEntire(text)?.let { m ->
            val v = m.groupValues[1]
            return when (lang) {
                "ms" -> "RecallRadar v$v sedia untuk dipasang. Semakan tersimpan dan tetapan anda kekal pada peranti ini."
                "zh" -> "RecallRadar v$v 已可安装。你保存的检查和设置会保留在本设备上。"
                else -> "Ready nang i-install ang RecallRadar v$v. Mananatili sa device na ito ang mga naka-save na check at settings mo."
            }
        }
    Regex("""^Download size: (.+)$""").matchEntire(text)?.let { m ->
        val size = m.groupValues[1]
        return when (lang) {
            "ms" -> "Saiz muat turun: $size"
            "zh" -> "下载大小：$size"
            else -> "Laki ng download: $size"
        }
    }
    Regex("""^Downloading RecallRadar v([\w.-]+)… (\d+)%$""").matchEntire(text)?.let { m ->
        val v = m.groupValues[1]
        val pct = m.groupValues[2]
        return when (lang) {
            "ms" -> "Memuat turun RecallRadar v$v… $pct%"
            "zh" -> "正在下载 RecallRadar v$v… $pct%"
            else -> "Nagda-download ng RecallRadar v$v… $pct%"
        }
    }
    Regex("""^RecallRadar v([\w.-]+) is downloaded and verified\. Tap Install now to finish\. Android will ask you to confirm\.$""")
        .matchEntire(text)?.let { m ->
            val v = m.groupValues[1]
            return when (lang) {
                "ms" -> "RecallRadar v$v telah dimuat turun dan disahkan. Ketik Pasang sekarang untuk selesai. Android akan meminta pengesahan anda."
                "zh" -> "RecallRadar v$v 已下载并验证。点击“立即安装”完成。Android 会要求你确认。"
                else -> "Na-download at na-verify ang RecallRadar v$v. I-tap ang I-install ngayon para matapos. Hihilingin ng Android ang kumpirmasyon mo."
            }
        }
    Regex("""^You have the latest RecallRadar version \(v([\w.-]+)\)\.$""").matchEntire(text)?.let { m ->
        val v = m.groupValues[1]
        return when (lang) {
            "ms" -> "Anda mempunyai versi RecallRadar terkini (v$v)."
            "zh" -> "你使用的是最新 RecallRadar 版本（v$v）。"
            else -> "Nasa pinakabagong bersyon ka ng RecallRadar (v$v)."
        }
    }

    // Tutorial progress
    Regex("""^Step (\d+) of (\d+)$""").matchEntire(text)?.let { m ->
        val n = m.groupValues[1]
        val total = m.groupValues[2]
        return when (lang) {
            "ms" -> "Langkah $n daripada $total"
            "zh" -> "第 $n 步，共 $total 步"
            else -> "Hakbang $n ng $total"
        }
    }

    // Assistant source line
    Regex("""^Source: (.+)$""").matchEntire(text)?.let { m ->
        val label = translateText(lang, m.groupValues[1])
        return when (lang) {
            "ms" -> "Sumber: $label"
            "zh" -> "来源：$label"
            else -> "Pinagmulan: $label"
        }
    }

    // App version line
    Regex("""^RecallRadar for Android ([\w.-]+)$""").matchEntire(text)?.let { m ->
        val v = m.groupValues[1]
        return when (lang) {
            "ms" -> "RecallRadar untuk Android $v"
            "zh" -> "RecallRadar Android 版 $v"
            else -> "RecallRadar para sa Android $v"
        }
    }

    return null
}

private fun trExact(language: String, text: String): String =
    AppStrings.lookup(language, text) ?: text

/** Translate label prefixes inside composed strings (e.g. "Agency · Hazard: X"). */
private fun translateFragments(language: String, text: String): String {
    val replacements: List<Pair<String, String>> = when (language) {
        "ms" -> listOf(
            "Hazard: " to "Bahaya: ",
            "Reg. " to "Pendaftaran ",
            "Batch " to "Kelompok ",
            "Official notice: " to "Notis rasmi: ",
            "Evidence manifest: " to "Manifes bukti: ",
            "Evidence record: " to "Rekod bukti: ",
            "Confidence " to "Keyakinan ",
        )
        "zh" -> listOf(
            "Hazard: " to "危害：",
            "Reg. " to "注册号 ",
            "Batch " to "批次 ",
            "Official notice: " to "官方公告：",
            "Evidence manifest: " to "证据清单：",
            "Evidence record: " to "证据记录：",
            "Confidence " to "置信度 ",
        )
        "fil" -> listOf(
            "Hazard: " to "Panganib: ",
            "Reg. " to "Rehistro ",
            "Batch " to "Batch ",
            "Official notice: " to "Opisyal na abiso: ",
            "Evidence manifest: " to "Evidence manifest: ",
            "Evidence record: " to "Evidence record: ",
            "Confidence " to "Confidence ",
        )
        else -> return text
    }
    var out = text
    for ((from, to) in replacements) {
        if (from == to) continue
        out = out.replace(from, to)
    }
    return out
}
