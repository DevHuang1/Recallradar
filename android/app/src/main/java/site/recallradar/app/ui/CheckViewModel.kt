package site.recallradar.app.ui

import android.app.Application
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import java.util.UUID
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import site.recallradar.app.data.ApiException
import site.recallradar.app.data.AssistantBlock
import site.recallradar.app.data.AssistantContext
import site.recallradar.app.data.AssistantRequest
import site.recallradar.app.data.AssistantScan
import site.recallradar.app.data.HistoryStore
import site.recallradar.app.data.ImagePrep
import site.recallradar.app.data.LabelScanRequest
import site.recallradar.app.data.MatchRequest
import site.recallradar.app.data.MatchResponse
import site.recallradar.app.data.MetaResponse
import site.recallradar.app.data.RecallRadarApi
import site.recallradar.app.data.RecallRecord
import site.recallradar.app.data.SavedCheck

data class AssistantMessage(
    val id: String,
    val isUser: Boolean,
    val blocks: List<AssistantBlock> = emptyList(),
    val source: String? = null,
    val error: String? = null,
)

private const val MAX_ASSISTANT_SCANS = 8

data class CheckUiState(
    val productName: String = "",
    val registrationNo: String = "",
    val batchNo: String = "",
    val lang: String = "en",
    val isLoading: Boolean = false,
    val isExtracting: Boolean = false,
    val error: String? = null,
    val extractionNotice: String? = null,
    val result: MatchResponse? = null,
    val meta: MetaResponse? = null,
    val metaLoading: Boolean = false,
    val metaError: String? = null,
)

class CheckViewModel(application: Application) : AndroidViewModel(application) {
    private val api = RecallRadarApi()
    private val historyStore = HistoryStore(application)

    var ui by mutableStateOf(CheckUiState())
        private set

    var saved by mutableStateOf(historyStore.load())
        private set

    var assistantMessages by mutableStateOf(listOf<AssistantMessage>())
        private set

    var assistantSending by mutableStateOf(false)
        private set

    var assistantShareContext by mutableStateOf(false)
        private set

    var selectedCategory by mutableStateOf<String?>(null)
        private set

    var officialRecalls by mutableStateOf(listOf<RecallRecord>())
        private set

    var officialRecallsLoading by mutableStateOf(false)
        private set

    var officialRecallsError by mutableStateOf<String?>(null)
        private set

    var officialRecallsExpanded by mutableStateOf(false)
        private set

    private var recallsRequestId = 0

    init {
        loadOfficialRecalls()
    }

    fun onProductNameChange(value: String) {
        ui = ui.copy(productName = clampFieldInput(value, MAX_PRODUCT_NAME_LENGTH))
    }

    fun onRegistrationNoChange(value: String) {
        ui = ui.copy(registrationNo = clampFieldInput(value, MAX_REGISTRATION_LENGTH))
    }

    fun onBatchNoChange(value: String) {
        ui = ui.copy(batchNo = clampFieldInput(value, MAX_BATCH_LENGTH))
    }

    fun updateAssistantShareContext(enabled: Boolean) {
        assistantShareContext = enabled
    }

    fun onLanguageChange(code: String) {
        ui = ui.copy(lang = code)
    }

    fun reportError(message: String) {
        ui = ui.copy(error = message)
    }

    fun clearResult() {
        ui = ui.copy(result = null, error = null, extractionNotice = null)
    }

    fun trySample() {
        if (ui.isLoading) return
        ui = ui.copy(
            productName = "GlowPure Whitening Night Cream",
            registrationNo = "",
            batchNo = "",
            error = null,
            extractionNotice = null,
        )
        submit()
    }

    fun selectCategory(category: String?) {
        selectedCategory = category
        officialRecallsExpanded = false
        loadOfficialRecalls(category)
    }

    fun toggleRecallsExpanded() {
        officialRecallsExpanded = !officialRecallsExpanded
        loadOfficialRecalls()
    }

    fun loadOfficialRecalls(category: String? = selectedCategory) {
        val requestId = ++recallsRequestId
        val limit = if (officialRecallsExpanded) 20 else 4
        viewModelScope.launch {
            officialRecallsLoading = true
            officialRecallsError = null
            try {
                val rows = api.recalls(category, limit)
                if (requestId == recallsRequestId) {
                    officialRecalls = rows
                    officialRecallsLoading = false
                }
            } catch (e: ApiException) {
                if (requestId == recallsRequestId) {
                    officialRecalls = emptyList()
                    officialRecallsError = e.message ?: "Recalls are unavailable right now."
                    officialRecallsLoading = false
                }
            } catch (e: Exception) {
                if (requestId == recallsRequestId) {
                    officialRecalls = emptyList()
                    officialRecallsError = "Recalls are unavailable right now."
                    officialRecallsLoading = false
                }
            }
        }
    }

    fun useRecallRecord(record: RecallRecord) {
        if (ui.isLoading) return
        ui = ui.copy(
            productName = record.productName,
            registrationNo = record.registrationNo.orEmpty(),
            batchNo = record.batchNo.orEmpty(),
            error = null,
            extractionNotice = null,
            result = null,
        )
        submit()
    }

    fun submit() {
        if (ui.isLoading) return
        val name = ui.productName.trim()
        val registration = ui.registrationNo.trim()
        val batch = ui.batchNo.trim()
        if (name.isEmpty() && registration.isEmpty() && batch.isEmpty()) {
            ui = ui.copy(error = "Enter a product name, registration number, or batch number.")
            return
        }

        viewModelScope.launch {
            ui = ui.copy(isLoading = true, error = null, extractionNotice = null)
            try {
                val response = api.match(
                    MatchRequest(
                        productName = name.ifEmpty { null },
                        registrationNo = registration.ifEmpty { null },
                        batchNo = batch.ifEmpty { null },
                        lang = ui.lang,
                    ),
                )
                val entry = buildSavedCheck(
                    response = response,
                    query = buildQueryLabel(name, registration, batch),
                    timestampMs = System.currentTimeMillis(),
                    id = UUID.randomUUID().toString(),
                )
                saved = historyStore.add(entry)
                ui = ui.copy(isLoading = false, result = response)
            } catch (e: ApiException) {
                ui = ui.copy(isLoading = false, error = e.message ?: "Check failed. Try again.")
            } catch (e: Exception) {
                ui = ui.copy(isLoading = false, error = "Check failed. Try again.")
            }
        }
    }

    fun analyzePhoto(originalBytes: ByteArray) {
        if (ui.isExtracting) return
        viewModelScope.launch {
            ui = ui.copy(isExtracting = true, error = null, extractionNotice = null)
            try {
                val prepared = withContext(Dispatchers.Default) {
                    ImagePrep.prepareJpegBase64(originalBytes)
                }
                val extracted = api.labelFields(
                    LabelScanRequest(
                        imageBase64 = prepared,
                        mimeType = "image/jpeg",
                        lang = ui.lang,
                    ),
                )
                val foundAny = !extracted.isEmpty()
                ui = ui.copy(
                    isExtracting = false,
                    productName = extracted.productName?.takeIf { it.isNotBlank() } ?: ui.productName,
                    registrationNo = extracted.registrationNo?.takeIf { it.isNotBlank() } ?: ui.registrationNo,
                    batchNo = extracted.batchNo?.takeIf { it.isNotBlank() } ?: ui.batchNo,
                    extractionNotice = if (foundAny) {
                        "Details read from the photo. Compare them with the package and edit before checking."
                    } else {
                        "No label details were recognized. Enter them manually."
                    },
                )
            } catch (e: ApiException) {
                ui = ui.copy(isExtracting = false, error = e.message ?: "Could not read that photo.")
            } catch (e: IllegalArgumentException) {
                ui = ui.copy(isExtracting = false, error = e.message ?: "Could not read that image.")
            } catch (e: Exception) {
                ui = ui.copy(isExtracting = false, error = "Could not read that photo. Try again or enter details manually.")
            }
        }
    }

    fun loadMeta(force: Boolean = false) {
        if (ui.metaLoading) return
        if (!force && ui.meta != null) return
        viewModelScope.launch {
            ui = ui.copy(metaLoading = true, metaError = null)
            try {
                val meta = api.meta()
                ui = ui.copy(metaLoading = false, meta = meta)
            } catch (e: ApiException) {
                ui = ui.copy(metaLoading = false, metaError = e.message ?: "Could not load source status.")
            } catch (e: Exception) {
                ui = ui.copy(metaLoading = false, metaError = "Could not load source status.")
            }
        }
    }

    fun sendAssistant(rawMessage: String) {
        val message = clampAssistantInput(rawMessage).trim()
        if (message.isEmpty() || assistantSending) return

        assistantMessages = assistantMessages + AssistantMessage(
            id = UUID.randomUUID().toString(),
            isUser = true,
            blocks = listOf(AssistantBlock(type = "text", text = message)),
        )
        assistantSending = true

        viewModelScope.launch {
            try {
                val scansContext = if (assistantShareContext) {
                    saved.take(MAX_ASSISTANT_SCANS).map { entry ->
                        AssistantScan(
                            name = entry.productName ?: entry.query,
                            verdict = entry.verdict.name,
                            agency = entry.agency,
                            category = entry.category,
                            registrationNo = entry.registrationNo.orEmpty(),
                            batchNo = entry.batchNo.orEmpty(),
                        )
                    }
                } else {
                    emptyList()
                }
                val context = AssistantContext(lang = ui.lang, scans = scansContext)
                val response = api.assistant(AssistantRequest(message = message, context = context))
                val blocks = response.blocks.filter { it.type in setOf("text", "card", "actions") }
                val reply = if (blocks.isEmpty()) {
                    AssistantMessage(
                        id = UUID.randomUUID().toString(),
                        isUser = false,
                        blocks = listOf(
                            AssistantBlock(
                                type = "text",
                                text = "The assistant returned no answer. Try asking in another way.",
                            ),
                        ),
                        source = response.source.ifBlank { null },
                    )
                } else {
                    AssistantMessage(
                        id = UUID.randomUUID().toString(),
                        isUser = false,
                        blocks = blocks,
                        source = response.source.ifBlank { null },
                    )
                }
                assistantMessages = assistantMessages + reply
            } catch (e: ApiException) {
                assistantMessages = assistantMessages + AssistantMessage(
                    id = UUID.randomUUID().toString(),
                    isUser = false,
                    error = e.message ?: "The assistant is unavailable right now. Try again in a moment.",
                )
            } catch (e: Exception) {
                assistantMessages = assistantMessages + AssistantMessage(
                    id = UUID.randomUUID().toString(),
                    isUser = false,
                    error = "The assistant is unavailable right now. Try again in a moment.",
                )
            } finally {
                assistantSending = false
            }
        }
    }

    fun clearAssistant() {
        if (!assistantSending) {
            assistantMessages = emptyList()
        }
    }

    fun removeSaved(id: String) {
        saved = historyStore.remove(id)
    }

    fun clearSaved() {
        saved = historyStore.clear()
    }
}
