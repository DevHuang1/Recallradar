package site.recallradar.app.data

import java.io.File
import java.security.MessageDigest
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull

private val LOOPBACK_HOSTS = setOf("localhost", "127.0.0.1", "10.0.2.2")

/** Android only installs an update when its versionCode is strictly greater. */
fun isUpdateAvailable(remoteVersionCode: Int, currentVersionCode: Int): Boolean =
    remoteVersionCode > currentVersionCode

/**
 * Resolve the server-provided APK path against the configured API base and
 * refuse any URL that leaves the API origin (scheme, host or port). Plain HTTP
 * is accepted only for local development loopback hosts; everything else must
 * use HTTPS.
 */
fun resolveSameOriginUrl(baseUrl: String, path: String): String? {
    val trimmedPath = path.trim()
    if (trimmedPath.isEmpty()) return null
    val base = baseUrl.trimEnd('/').toHttpUrlOrNull() ?: return null
    val candidate = base.resolve(trimmedPath) ?: return null
    if (candidate.scheme != base.scheme) return null
    if (candidate.host != base.host) return null
    if (candidate.port != base.port) return null
    if (candidate.username.isNotEmpty() || candidate.password.isNotEmpty()) return null
    if (candidate.scheme != "https") {
        if (candidate.scheme != "http" || candidate.host !in LOOPBACK_HOSTS) return null
    }
    return candidate.toString()
}

fun isValidSha256Hex(value: String): Boolean =
    value.length == 64 && value.all { it in '0'..'9' || it in 'a'..'f' || it in 'A'..'F' }

fun bytesSha256Hex(bytes: ByteArray): String =
    MessageDigest.getInstance("SHA-256")
        .digest(bytes)
        .joinToString("") { byte -> "%02x".format(byte) }

fun fileSha256Hex(file: File): String? = runCatching {
    val digest = MessageDigest.getInstance("SHA-256")
    file.inputStream().use { input ->
        val buffer = ByteArray(64 * 1024)
        while (true) {
            val read = input.read(buffer)
            if (read <= 0) break
            digest.update(buffer, 0, read)
        }
    }
    digest.digest().joinToString("") { byte -> "%02x".format(byte) }
}.getOrNull()
