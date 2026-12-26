package site.recallradar.app.data

import android.content.Context
import android.net.Uri
import java.io.ByteArrayOutputStream
import java.io.InputStream

/**
 * Reads a user-picked photo with a hard byte cap so a huge or malformed file
 * cannot exhaust memory. Returns null when the file is too large or unreadable.
 */
object PhotoReader {
    const val MAX_PHOTO_BYTES = 20 * 1024 * 1024
    private const val BUFFER_SIZE = 64 * 1024

    fun readBounded(context: Context, uri: Uri, maxBytes: Int = MAX_PHOTO_BYTES): ByteArray? {
        val stream: InputStream = context.contentResolver.openInputStream(uri) ?: return null
        return stream.use { input ->
            val out = ByteArrayOutputStream()
            val buffer = ByteArray(BUFFER_SIZE)
            var total = 0
            while (true) {
                val read = input.read(buffer)
                if (read < 0) break
                total += read
                if (total > maxBytes) return null
                out.write(buffer, 0, read)
            }
            if (total == 0) null else out.toByteArray()
        }
    }
}
