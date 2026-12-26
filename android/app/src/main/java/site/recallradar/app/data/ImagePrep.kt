package site.recallradar.app.data

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.Base64
import java.io.ByteArrayOutputStream
import kotlin.math.max

/**
 * Downscales a picked label photo before sending it to `/api/label-fields`.
 * The original photo never leaves the device at full resolution.
 */
object ImagePrep {
    const val MAX_DIMENSION = 1600
    const val JPEG_QUALITY = 82
    const val FALLBACK_DIMENSION = 1024
    const val FALLBACK_QUALITY = 70
    const val MAX_JPEG_BYTES = 1_500_000

    fun prepareJpegBase64(original: ByteArray): String {
        val jpeg = compressForUpload(original)
        return Base64.encodeToString(jpeg, Base64.NO_WRAP)
    }

    /**
     * Decode, downscale, and re-encode as a fresh JPEG. Re-encoding drops EXIF
     * metadata (including GPS location) from the original photo and keeps the
     * upload bounded.
     */
    fun compressForUpload(original: ByteArray): ByteArray {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(original, 0, original.size, bounds)
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
            throw IllegalArgumentException("Could not read that image. Try another photo.")
        }

        var sampleSize = 1
        var longEdge = max(bounds.outWidth, bounds.outHeight)
        while (longEdge / (sampleSize * 2) >= MAX_DIMENSION) {
            sampleSize *= 2
            longEdge = max(bounds.outWidth, bounds.outHeight) / sampleSize
        }

        val decoded = try {
            BitmapFactory.decodeByteArray(
                original,
                0,
                original.size,
                BitmapFactory.Options().apply {
                    inSampleSize = sampleSize
                    inPreferredConfig = Bitmap.Config.ARGB_8888
                },
            )
        } catch (e: OutOfMemoryError) {
            null
        } ?: throw IllegalArgumentException("That photo is too large to process. Try a smaller photo.")

        var first: Bitmap? = null
        var second: Bitmap? = null
        try {
            val primary = scaleDownIfNeeded(decoded, MAX_DIMENSION)
            first = primary
            var jpeg = encodeJpeg(primary, JPEG_QUALITY)
            if (jpeg.size > MAX_JPEG_BYTES) {
                val fallback = scaleDownIfNeeded(decoded, FALLBACK_DIMENSION)
                second = fallback
                jpeg = encodeJpeg(fallback, FALLBACK_QUALITY)
            }
            if (jpeg.size > MAX_JPEG_BYTES) {
                throw IllegalArgumentException("That photo is too large to process. Try a smaller photo.")
            }
            return jpeg
        } finally {
            val firstBitmap = first
            val secondBitmap = second
            if (secondBitmap != null && secondBitmap !== decoded) secondBitmap.recycle()
            if (firstBitmap != null && firstBitmap !== decoded) firstBitmap.recycle()
            decoded.recycle()
        }
    }

    private fun encodeJpeg(bitmap: Bitmap, quality: Int): ByteArray =
        ByteArrayOutputStream().use { out ->
            val ok = bitmap.compress(Bitmap.CompressFormat.JPEG, quality, out)
            if (!ok) throw IllegalStateException("Could not prepare that photo.")
            out.toByteArray()
        }

    private fun scaleDownIfNeeded(bitmap: Bitmap, maxDimension: Int): Bitmap {
        val width = bitmap.width
        val height = bitmap.height
        val longEdge = max(width, height)
        if (longEdge <= maxDimension) return bitmap
        val ratio = maxDimension.toFloat() / longEdge.toFloat()
        val targetWidth = max(1, (width * ratio).toInt())
        val targetHeight = max(1, (height * ratio).toInt())
        return Bitmap.createScaledBitmap(bitmap, targetWidth, targetHeight, true)
    }
}
