package site.recallradar.app.data

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class UpdateRulesTest {

    @Test
    fun newerVersionCodeOffersUpdate() {
        assertTrue(isUpdateAvailable(9, 8))
        assertFalse(isUpdateAvailable(8, 8))
        assertFalse(isUpdateAvailable(7, 8))
    }

    @Test
    fun resolvesRelativeAndAbsoluteSameOriginUrls() {
        assertEquals(
            "https://recallradar.site/downloads/recallradar-latest.apk",
            resolveSameOriginUrl("https://recallradar.site/", "/downloads/recallradar-latest.apk"),
        )
        assertEquals(
            "https://recallradar.site/downloads/recallradar-latest.apk",
            resolveSameOriginUrl(
                "https://recallradar.site/",
                "https://recallradar.site/downloads/recallradar-latest.apk",
            ),
        )
    }

    @Test
    fun rejectsCrossOriginAndInsecureUrls() {
        assertNull(resolveSameOriginUrl("https://recallradar.site/", "https://evil.example/app.apk"))
        assertNull(resolveSameOriginUrl("https://recallradar.site/", "http://recallradar.site/app.apk"))
        assertNull(resolveSameOriginUrl("https://recallradar.site/", "//evil.example/app.apk"))
        assertNull(resolveSameOriginUrl("https://recallradar.site/", "javascript:alert(1)"))
        assertNull(resolveSameOriginUrl("https://recallradar.site/", ""))
        assertNull(
            resolveSameOriginUrl(
                "https://recallradar.site/",
                "https://user@recallradar.site/app.apk",
            ),
        )
        assertNull(
            resolveSameOriginUrl(
                "https://recallradar.site/",
                "https://recallradar.site:8443/app.apk",
            ),
        )
    }

    @Test
    fun allowsLoopbackHttpForLocalDevelopment() {
        assertEquals(
            "http://10.0.2.2:8080/downloads/recallradar-latest.apk",
            resolveSameOriginUrl(
                "http://10.0.2.2:8080/",
                "/downloads/recallradar-latest.apk",
            ),
        )
        assertNull(
            resolveSameOriginUrl("http://10.0.2.2:8080/", "http://evil.example/app.apk"),
        )
    }

    @Test
    fun validatesSha256FormatAndComputesDigest() {
        val emptySha = "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
        assertTrue(isValidSha256Hex(emptySha))
        assertFalse(isValidSha256Hex("abc"))
        assertFalse(isValidSha256Hex("z".repeat(64)))
        assertEquals(emptySha, bytesSha256Hex(ByteArray(0)))

        val file = File.createTempFile("recallradar-update", ".bin")
        try {
            file.writeBytes("abc".toByteArray())
            assertEquals(
                "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
                fileSha256Hex(file),
            )
        } finally {
            file.delete()
        }
    }

    @Test
    fun decodesUpdateInfoFromServerShape() {
        val info = RecallRadarJson.decodeFromString(
            UpdateInfo.serializer(),
            """{"status":"ok","version":"0.4.0","version_code":9,"apk_url":"/downloads/recallradar-latest.apk","min_android":"8.0 (API 26)","size_bytes":12669719,"apk_sha256":null}""",
        )
        assertEquals("0.4.0", info.version)
        assertEquals(9, info.versionCode)
        assertEquals("/downloads/recallradar-latest.apk", info.apkUrl)
        assertEquals(12669719L, info.sizeBytes)
        assertNull(info.apkSha256)
    }
}
