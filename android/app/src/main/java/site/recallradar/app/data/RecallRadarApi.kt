package site.recallradar.app.data

import java.io.File
import java.io.IOException
import java.util.concurrent.TimeUnit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.encodeToString
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody

class ApiException(message: String, val statusCode: Int? = null) : Exception(message)

/**
 * Thin OkHttp client for the RecallRadar JSON API.
 *
 * The base URL is injected at build time (see `recallradar.apiBaseUrl` in Gradle)
 * and defaults to https://recallradar.site/.
 */
class RecallRadarApi(
    baseUrl: String = BuildConfigHolder.API_BASE_URL,
    private val client: OkHttpClient = defaultClient(),
) {
    private val base: String = baseUrl.trimEnd('/')

    suspend fun match(request: MatchRequest): MatchResponse =
        post("/api/match", RecallRadarJson.encodeToString(request), MatchResponse.serializer())

    suspend fun labelFields(request: LabelScanRequest): ScanInput =
        post("/api/label-fields", RecallRadarJson.encodeToString(request), ScanInput.serializer())

    suspend fun assistant(request: AssistantRequest): AssistantResponse =
        post("/api/assistant", RecallRadarJson.encodeToString(request), AssistantResponse.serializer())

    suspend fun explain(request: ExplainRequest): ExplainResponse =
        post("/api/explain", RecallRadarJson.encodeToString(request), ExplainResponse.serializer())

    suspend fun verifyClaim(request: VerifyClaimRequest): ClaimVerificationResponse =
        post("/api/verify-claim", RecallRadarJson.encodeToString(request), ClaimVerificationResponse.serializer())

    suspend fun createPassport(request: PassportRequest): EvidencePassport =
        post("/api/passports", RecallRadarJson.encodeToString(request), EvidencePassport.serializer())

    suspend fun recordCommunityScan(request: CommunityEventRequest): CommunityEventResponse =
        post("/api/community/scan", RecallRadarJson.encodeToString(request), CommunityEventResponse.serializer())

    suspend fun recordCommunityAlert(request: CommunityEventRequest): CommunityEventResponse =
        post("/api/community/alert", RecallRadarJson.encodeToString(request), CommunityEventResponse.serializer())

    suspend fun meta(): MetaResponse = withContext(Dispatchers.IO) {
        val request = Request.Builder()
            .url("$base/api/meta")
            .header("Accept", "application/json")
            .get()
            .build()
        client.newCall(request).execute().use { response ->
            val body = response.body?.string().orEmpty()
            if (!response.isSuccessful) {
                throw ApiException(errorMessage(body, response.code), response.code)
            }
            parse { RecallRadarJson.decodeFromString(MetaResponse.serializer(), body) }
        }
    }

    suspend fun recalls(
        category: String? = null,
        limit: Int = 4,
        query: String? = null,
    ): List<RecallRecord> =
        withContext(Dispatchers.IO) {
            val builder = "$base/api/recalls".toHttpUrlOrNull()?.newBuilder()
                ?: throw ApiException("Invalid RecallRadar API address.")
            builder.addQueryParameter("limit", limit.toString())
            if (!category.isNullOrBlank()) builder.addQueryParameter("category", category)
            if (!query.isNullOrBlank()) builder.addQueryParameter("q", query)
            val request = Request.Builder()
                .url(builder.build())
                .header("Accept", "application/json")
                .get()
                .build()
            try {
                client.newCall(request).execute().use { response ->
                    val body = response.body?.string().orEmpty()
                    if (!response.isSuccessful) {
                        throw ApiException(errorMessage(body, response.code), response.code)
                    }
                    parse {
                        RecallRadarJson.decodeFromString(
                            ListSerializer(RecallRecord.serializer()),
                            body,
                        )
                    }
                }
            } catch (e: IOException) {
                throw ApiException("Could not reach RecallRadar. Check your connection and try again.")
            }
        }

    suspend fun communityTrending(
        country: String,
        category: String? = null,
        sort: String = "scans",
    ): List<CommunityEntry> = withContext(Dispatchers.IO) {
        val builder = "$base/api/community/trending".toHttpUrlOrNull()?.newBuilder()
            ?: throw ApiException("Invalid RecallRadar API address.")
        builder.addQueryParameter("country", country)
        builder.addQueryParameter("sort", sort)
        builder.addQueryParameter("limit", "20")
        if (!category.isNullOrBlank()) builder.addQueryParameter("category", category)
        val request = Request.Builder()
            .url(builder.build())
            .header("Accept", "application/json")
            .get()
            .build()
        try {
            client.newCall(request).execute().use { response ->
                val body = response.body?.string().orEmpty()
                if (!response.isSuccessful) {
                    throw ApiException(errorMessage(body, response.code), response.code)
                }
                parse {
                    RecallRadarJson.decodeFromString(
                        ListSerializer(CommunityEntry.serializer()),
                        body,
                    )
                }
            }
        } catch (e: IOException) {
            throw ApiException("Could not reach RecallRadar. Check your connection and try again.")
        }
    }

    suspend fun updateInfo(): UpdateInfo = withContext(Dispatchers.IO) {
        val request = Request.Builder()
            .url("$base/api/android/update")
            .header("Accept", "application/json")
            .get()
            .build()
        try {
            client.newCall(request).execute().use { response ->
                val body = response.body?.string().orEmpty()
                if (!response.isSuccessful) {
                    throw ApiException(errorMessage(body, response.code), response.code)
                }
                parse { RecallRadarJson.decodeFromString(UpdateInfo.serializer(), body) }
            }
        } catch (e: IOException) {
            throw ApiException("Could not check for updates.")
        }
    }

    fun resolveUpdateUrl(apkUrl: String): String? = resolveSameOriginUrl(base, apkUrl)

    suspend fun downloadApk(
        url: String,
        destination: File,
        onProgress: (Int) -> Unit,
    ): Long = withContext(Dispatchers.IO) {
        if (url != resolveSameOriginUrl(base, url)) {
            throw ApiException("Update link is not allowed.")
        }
        val request = Request.Builder()
            .url(url)
            .header("Accept", "application/vnd.android.package-archive")
            .get()
            .build()
        try {
            client.newCall(request).execute().use { response ->
                if (url != resolveSameOriginUrl(base, response.request.url.toString())) {
                    throw ApiException("Update download was redirected off-site.")
                }
                if (!response.isSuccessful) {
                    throw ApiException("Download failed (HTTP ${response.code}).", response.code)
                }
                val body = response.body ?: throw ApiException("Download failed.")
                val total = body.contentLength()
                if (total > MAX_UPDATE_APK_BYTES) {
                    throw ApiException("Update file is larger than expected.")
                }
                destination.parentFile?.mkdirs()
                val partial = File(destination.parentFile, "${destination.name}.part")
                var bytes = 0L
                var lastPercent = -1
                body.byteStream().use { input ->
                    partial.outputStream().use { output ->
                        val buffer = ByteArray(64 * 1024)
                        while (true) {
                            val read = input.read(buffer)
                            if (read <= 0) break
                            output.write(buffer, 0, read)
                            bytes += read
                            if (bytes > MAX_UPDATE_APK_BYTES) {
                                partial.delete()
                                throw ApiException("Update file is larger than expected.")
                            }
                            if (total > 0) {
                                val percent = ((bytes * 100) / total).toInt().coerceIn(0, 100)
                                if (percent != lastPercent) {
                                    lastPercent = percent
                                    withContext(Dispatchers.Main.immediate) { onProgress(percent) }
                                }
                            }
                        }
                    }
                }
                if (bytes <= 0L) {
                    partial.delete()
                    throw ApiException("Download failed.")
                }
                if (destination.exists()) destination.delete()
                if (!partial.renameTo(destination)) {
                    partial.delete()
                    throw ApiException("Could not save the update.")
                }
                if (total <= 0L) {
                    withContext(Dispatchers.Main.immediate) { onProgress(100) }
                }
                bytes
            }
        } catch (e: ApiException) {
            throw e
        } catch (e: IOException) {
            throw ApiException("Could not download the update. Check your connection and try again.")
        }
    }

    private suspend fun <T> post(
        path: String,
        json: String,
        deserializer: kotlinx.serialization.DeserializationStrategy<T>,
    ): T = withContext(Dispatchers.IO) {
        val request = Request.Builder()
            .url("$base$path")
            .header("Accept", "application/json")
            .post(json.toRequestBody(JSON_MEDIA_TYPE))
            .build()
        try {
            client.newCall(request).execute().use { response ->
                val body = response.body?.string().orEmpty()
                if (!response.isSuccessful) {
                    throw ApiException(errorMessage(body, response.code), response.code)
                }
                parse { RecallRadarJson.decodeFromString(deserializer, body) }
            }
        } catch (e: IOException) {
            throw ApiException("Could not reach RecallRadar. Check your connection and try again.")
        }
    }

    private inline fun <T> parse(block: () -> T): T = try {
        block()
    } catch (e: ApiException) {
        throw e
    } catch (e: Exception) {
        throw ApiException("RecallRadar returned an unexpected response. Try again later.")
    }

    private fun errorMessage(body: String, code: Int): String {
        val parsed = runCatching {
            RecallRadarJson.decodeFromString(ApiErrorBody.serializer(), body)
        }.getOrNull()
        val plainBody = body.trim()
            .takeIf { it.isNotBlank() && it.length <= 200 && !it.startsWith("{") && !it.startsWith("<") }
        val detail = parsed?.error?.takeIf { it.isNotBlank() }
            ?: parsed?.message?.takeIf { it.isNotBlank() }
            ?: plainBody
        return when {
            detail != null -> detail
            code == 422 -> "Check the details and try again."
            code == 429 -> "Too many checks right now. Wait a moment and try again."
            code == 503 -> "Label photo reading is not available on the server right now. Enter details manually."
            code >= 500 -> "RecallRadar is having trouble right now. Try again shortly."
            else -> "Request failed (HTTP $code)."
        }
    }

    companion object {
        private const val MAX_UPDATE_APK_BYTES = 150L * 1024 * 1024
        private val JSON_MEDIA_TYPE = "application/json; charset=utf-8".toMediaType()

        fun defaultClient(): OkHttpClient = OkHttpClient.Builder()
            .connectTimeout(15, TimeUnit.SECONDS)
            .readTimeout(30, TimeUnit.SECONDS)
            .writeTimeout(30, TimeUnit.SECONDS)
            .build()
    }
}

/**
 * Indirection so unit tests on the JVM do not need Android's generated BuildConfig
 * when constructing [RecallRadarApi] with an explicit base URL.
 */
internal object BuildConfigHolder {
    val API_BASE_URL: String
        get() = site.recallradar.app.BuildConfig.API_BASE_URL
}
