package site.recallradar.app.ui

import android.app.Application
import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import java.util.UUID
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import site.recallradar.app.BuildConfig
import site.recallradar.app.data.ApiException
import site.recallradar.app.data.AppUpdater
import site.recallradar.app.data.AssistantBlock
import site.recallradar.app.data.AssistantContext
import site.recallradar.app.data.AssistantRequest
import site.recallradar.app.data.AssistantScan
import site.recallradar.app.data.ClaimVerificationResponse
import site.recallradar.app.data.CommunityEntry
import site.recallradar.app.data.CommunityEventRequest
import site.recallradar.app.data.EvidencePassport
import site.recallradar.app.data.ExplainRequest
import site.recallradar.app.data.ExplainResponse
import site.recallradar.app.data.HistoryStore
import site.recallradar.app.data.ImagePrep
import site.recallradar.app.data.LabelScanRequest
import site.recallradar.app.data.MatchRequest
import site.recallradar.app.data.MatchResponse
import site.recallradar.app.data.MetaResponse
import site.recallradar.app.data.PassportRequest
import site.recallradar.app.data.RecallRadarApi
import site.recallradar.app.data.RecallRecord
import site.recallradar.app.data.SavedCheck
import site.recallradar.app.data.UpdateInfo
import site.recallradar.app.data.VerifyClaimRequest
import site.recallradar.app.data.isUpdateAvailable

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
    val showForm: Boolean = false,
    val isLoading: Boolean = false,
    val isExtracting: Boolean = false,
    val error: String? = null,
    val extractionNotice: String? = null,
    val result: MatchResponse? = null,
    val explanation: ExplainResponse? = null,
    val explanationLoading: Boolean = false,
    val passport: EvidencePassport? = null,
    val passportLoading: Boolean = false,
    val meta: MetaResponse? = null,
    val metaLoading: Boolean = false,
    val metaError: String? = null,
)

class CheckViewModel(application: Application) : AndroidViewModel(application) {
    private val api = RecallRadarApi()
    private val historyStore = HistoryStore(application)
    private val appUpdater = AppUpdater(application)
    private val prefs = application.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    var updateState by mutableStateOf<UpdateUiState>(UpdateUiState.Idle)
        private set

    private var updateChecked = false
    private var updateJob: Job? = null

    var ui by mutableStateOf(
        CheckUiState(lang = prefs.getString(KEY_LANG, "en") ?: "en"),
    )
        private set

    var saved by mutableStateOf(historyStore.load())
        private set

    var assistantMessages by mutableStateOf(listOf<AssistantMessage>())
        private set

    var assistantSending by mutableStateOf(false)
        private set

    var assistantShareContext by mutableStateOf(prefs.getBoolean(KEY_ASSISTANT_CONTEXT, false))
        private set

    var country by mutableStateOf(prefs.getString(KEY_COUNTRY, "SG") ?: "SG")
        private set

    var easyRead by mutableStateOf(prefs.getBoolean(KEY_EASY_READ, false))
        private set

    var textSize by mutableStateOf(prefs.getString(KEY_TEXT_SIZE, "normal") ?: "normal")
        private set

    var communityCounts by mutableStateOf(prefs.getBoolean(KEY_COMMUNITY_COUNTS, false))
        private set

    var privacyDecided by mutableStateOf(prefs.getBoolean(KEY_PRIVACY_DECIDED, false))
        private set

    var scanAction by mutableStateOf<String?>(null)
        private set

    var communityEntries by mutableStateOf(listOf<CommunityEntry>())
        private set

    var communityLoading by mutableStateOf(false)
        private set

    var communityError by mutableStateOf<String?>(null)
        private set

    var communitySort by mutableStateOf("foryou")
        private set

    var communitySearch by mutableStateOf("")
        private set

    var communityHasLoaded by mutableStateOf(false)
        private set

    var warningSheetVisible by mutableStateOf(false)
        private set

    var warningText by mutableStateOf("")
        private set

    var warningImageBase64 by mutableStateOf<String?>(null)
        private set

    var warningPreparingImage by mutableStateOf(false)
        private set

    var warningLoading by mutableStateOf(false)
        private set

    var warningError by mutableStateOf<String?>(null)
        private set

    var warningResult by mutableStateOf<ClaimVerificationResponse?>(null)
        private set

    var selectedCategory by mutableStateOf<String?>(null)
        private set

    var officialRecalls by mutableStateOf(listOf<RecallRecord>())
        private set

    var officialRecallsLoading by mutableStateOf(false)
        private set

    var officialRecallsError by mutableStateOf<String?>(null)
        private set

    var categorySheetCategory by mutableStateOf<String?>(null)
        private set

    var categorySheetRecalls by mutableStateOf(listOf<RecallRecord>())
        private set

    var categorySheetLoading by mutableStateOf(false)
        private set

    var categorySheetError by mutableStateOf<String?>(null)
        private set

    var searchSheetVisible by mutableStateOf(false)
        private set

    var searchQuery by mutableStateOf("")
        private set

    var searchCategory by mutableStateOf<String?>(null)
        private set

    var searchResults by mutableStateOf(listOf<RecallRecord>())
        private set

    var searchLoading by mutableStateOf(false)
        private set

    var searchError by mutableStateOf<String?>(null)
        private set

    var searchHasSearched by mutableStateOf(false)
        private set

    private var recallsRequestId = 0
    private var categorySheetRequestId = 0
    private var searchRequestId = 0
    private var resultRequestId = 0
    private var communityRequestId = 0
    private var searchDebounceJob: Job? = null

    init {
        AppLocale.language = ui.lang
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
        prefs.edit().putBoolean(KEY_ASSISTANT_CONTEXT, enabled).apply()
    }

    fun updateCountry(code: String) {
        country = code
        prefs.edit().putString(KEY_COUNTRY, code).apply()
        if (communityHasLoaded) loadCommunity()
    }

    fun updateCommunityCounts(enabled: Boolean) {
        communityCounts = enabled
        prefs.edit().putBoolean(KEY_COMMUNITY_COUNTS, enabled).apply()
    }

    fun savePrivacyChoices(counts: Boolean, assistantContext: Boolean) {
        updateCommunityCounts(counts)
        updateAssistantShareContext(assistantContext)
        privacyDecided = true
        prefs.edit().putBoolean(KEY_PRIVACY_DECIDED, true).apply()
    }

    fun requestScanAction(action: String) {
        scanAction = action
    }

    fun clearScanAction() {
        scanAction = null
    }

    fun isTourSeen(area: String): Boolean = prefs.getBoolean("tour_seen_$area", false)

    fun markTourSeen(area: String) {
        prefs.edit().putBoolean("tour_seen_$area", true).apply()
    }

    fun isAreaHelpSeen(area: String): Boolean = prefs.getBoolean("area_help_seen_$area", false)

    fun markAreaHelpSeen(area: String) {
        prefs.edit().putBoolean("area_help_seen_$area", true).apply()
    }

    fun updateEasyRead(enabled: Boolean) {
        easyRead = enabled
        prefs.edit().putBoolean(KEY_EASY_READ, enabled).apply()
    }

    fun updateTextSize(value: String) {
        textSize = value
        prefs.edit().putString(KEY_TEXT_SIZE, value).apply()
    }

    fun setShowForm(show: Boolean) {
        ui = ui.copy(showForm = show)
    }

    fun toggleShowForm() {
        ui = ui.copy(showForm = !ui.showForm)
    }

    fun onLanguageChange(code: String) {
        ui = ui.copy(lang = code)
        AppLocale.language = code
        prefs.edit().putString(KEY_LANG, code).apply()
    }

    fun reportError(message: String) {
        ui = ui.copy(error = message)
    }

    fun clearResult() {
        resultRequestId += 1
        ui = ui.copy(
            result = null,
            explanation = null,
            explanationLoading = false,
            passport = null,
            passportLoading = false,
            error = null,
            extractionNotice = null,
        )
    }

    fun trySample() {
        if (ui.isLoading) return
        ui = ui.copy(
            productName = "GlowPure Whitening Night Cream",
            registrationNo = "",
            batchNo = "",
            showForm = false,
            error = null,
            extractionNotice = null,
        )
        submit()
    }

    fun selectCategory(category: String?) {
        selectedCategory = category
        loadOfficialRecalls(category)
        if (communityHasLoaded) loadCommunity()
    }

    fun openCategorySheet(category: String) {
        selectedCategory = category
        loadOfficialRecalls(category)
        if (communityHasLoaded) loadCommunity()
        categorySheetCategory = category
        loadCategorySheet(category)
    }

    fun closeCategorySheet() {
        categorySheetCategory = null
    }

    fun clearCategoryFilter() {
        selectedCategory = null
        categorySheetCategory = null
        searchCategory = null
        loadOfficialRecalls(null)
        if (communityHasLoaded) loadCommunity()
    }

    fun updateCommunitySort(sort: String) {
        communitySort = sort
        loadCommunity()
    }

    fun updateCommunitySearch(query: String) {
        communitySearch = clampFieldInput(query, MAX_PRODUCT_NAME_LENGTH)
    }

    fun setCommunityCategory(category: String?) {
        selectedCategory = category
        loadOfficialRecalls(category)
        loadCommunity()
    }

    fun loadCommunity() {
        val requestId = ++communityRequestId
        viewModelScope.launch {
            communityLoading = true
            communityError = null
            try {
                val rows = api.communityTrending(
                    country = country,
                    category = selectedCategory,
                    sort = if (communitySort == "alerts") "alerts" else "scans",
                )
                if (requestId == communityRequestId) {
                    communityEntries = rows
                    communityHasLoaded = true
                    communityLoading = false
                }
            } catch (e: ApiException) {
                if (requestId == communityRequestId) {
                    communityEntries = emptyList()
                    communityHasLoaded = true
                    communityError = e.message ?: "Community scans are unavailable right now."
                    communityLoading = false
                }
            } catch (e: Exception) {
                if (requestId == communityRequestId) {
                    communityEntries = emptyList()
                    communityHasLoaded = true
                    communityError = "Community scans are unavailable right now."
                    communityLoading = false
                }
            }
        }
    }

    fun openWarningSheet() {
        warningSheetVisible = true
        warningError = null
    }

    fun closeWarningSheet() {
        warningSheetVisible = false
        warningText = ""
        warningImageBase64 = null
        warningPreparingImage = false
        warningLoading = false
        warningError = null
        warningResult = null
    }

    fun onWarningTextChange(value: String) {
        warningText = clampWarningText(value)
    }

    fun reportWarningError(message: String) {
        warningError = message
    }

    fun attachWarningImage(bytes: ByteArray) {
        viewModelScope.launch {
            warningPreparingImage = true
            warningError = null
            try {
                warningImageBase64 = withContext(Dispatchers.Default) {
                    ImagePrep.prepareJpegBase64(bytes)
                }
            } catch (e: IllegalArgumentException) {
                warningError = e.message ?: "Could not read that screenshot."
            } catch (e: Exception) {
                warningError = "Could not read that screenshot."
            } finally {
                warningPreparingImage = false
            }
        }
    }

    fun clearWarningImage() {
        warningImageBase64 = null
    }

    fun submitWarning() {
        if (warningLoading || warningPreparingImage) return
        val text = warningText.trim()
        val image = warningImageBase64
        if (text.isEmpty() && image == null) {
            warningError = "Paste a forwarded warning or add a screenshot."
            return
        }
        viewModelScope.launch {
            warningLoading = true
            warningError = null
            warningResult = null
            try {
                warningResult = api.verifyClaim(
                    VerifyClaimRequest(
                        text = text.ifEmpty { null },
                        imageBase64 = image,
                        mimeType = if (image != null) "image/jpeg" else null,
                        lang = ui.lang,
                    ),
                )
                warningLoading = false
            } catch (e: ApiException) {
                warningError = e.message ?: "Could not check that warning."
                warningLoading = false
            } catch (e: Exception) {
                warningError = "Could not check that warning."
                warningLoading = false
            }
        }
    }

    private fun recordCommunityScanIfConsent(response: MatchResponse) {
        if (!communityCounts) return
        val record = response.matchedRecord ?: return
        viewModelScope.launch {
            val sent = runCatching {
                api.recordCommunityScan(
                    CommunityEventRequest(
                        recordId = record.id,
                        productName = record.productName,
                        agency = record.agency,
                        category = record.category.orEmpty(),
                        country = country,
                    ),
                )
            }.isSuccess
            if (sent && communityHasLoaded) loadCommunity()
        }
    }

    fun recordCommunityAlertIfConsent() {
        if (!communityCounts) return
        val record = ui.result?.matchedRecord ?: return
        viewModelScope.launch {
            val sent = runCatching {
                api.recordCommunityAlert(
                    CommunityEventRequest(
                        recordId = record.id,
                        productName = record.productName,
                        agency = record.agency,
                        category = record.category.orEmpty(),
                        country = country,
                    ),
                )
            }.isSuccess
            if (sent && communityHasLoaded) loadCommunity()
        }
    }

    private fun loadExplanation(response: MatchResponse, requestId: Int) {
        viewModelScope.launch {
            try {
                val explanation = api.explain(
                    ExplainRequest(
                        verdict = response.verdict,
                        lang = ui.lang,
                        matchedRecord = response.matchedRecord,
                        extractedInput = response.extractedInput,
                    ),
                )
                if (requestId == resultRequestId) {
                    ui = ui.copy(explanation = explanation, explanationLoading = false)
                }
            } catch (e: Exception) {
                if (requestId == resultRequestId) {
                    ui = ui.copy(explanationLoading = false)
                }
            }
        }
    }

    /** Creates a public evidence passport only when the user explicitly asks. */
    fun createPassportForResult() {
        val response = ui.result ?: return
        if (ui.passportLoading || ui.passport != null) return
        val requestId = resultRequestId
        ui = ui.copy(passportLoading = true)
        loadPassport(response, requestId)
    }

    private fun loadPassport(response: MatchResponse, requestId: Int) {
        val record = response.matchedRecord ?: return
        viewModelScope.launch {
            try {
                val passport = api.createPassport(
                    PassportRequest(
                        productName = record.productName,
                        registrationNo = record.registrationNo,
                        batchNo = record.batchNo,
                        lang = "en",
                    ),
                )
                if (requestId == resultRequestId) {
                    ui = ui.copy(passport = passport, passportLoading = false)
                }
            } catch (e: Exception) {
                if (requestId == resultRequestId) {
                    ui = ui.copy(passportLoading = false)
                }
            }
        }
    }

    private fun loadCategorySheet(category: String) {
        val requestId = ++categorySheetRequestId
        viewModelScope.launch {
            categorySheetLoading = true
            categorySheetError = null
            categorySheetRecalls = emptyList()
            try {
                val rows = api.recalls(category, 8)
                if (requestId == categorySheetRequestId) {
                    categorySheetRecalls = rows
                    categorySheetLoading = false
                }
            } catch (e: ApiException) {
                if (requestId == categorySheetRequestId) {
                    categorySheetError = e.message ?: "Recalls are unavailable right now."
                    categorySheetLoading = false
                }
            } catch (e: Exception) {
                if (requestId == categorySheetRequestId) {
                    categorySheetError = "Recalls are unavailable right now."
                    categorySheetLoading = false
                }
            }
        }
    }

    fun retryCategorySheet() {
        categorySheetCategory?.let { loadCategorySheet(it) }
    }

    fun openSearchSheet(initialQuery: String = "") {
        categorySheetCategory = null
        searchSheetVisible = true
        searchQuery = initialQuery
        searchCategory = selectedCategory
        runSearch(initialQuery, selectedCategory)
    }

    fun closeSearchSheet() {
        searchSheetVisible = false
        searchDebounceJob?.cancel()
    }

    fun onSearchQueryChange(value: String) {
        searchQuery = clampFieldInput(value, MAX_PRODUCT_NAME_LENGTH)
        searchDebounceJob?.cancel()
        searchDebounceJob = viewModelScope.launch {
            delay(250)
            runSearch(searchQuery, searchCategory)
        }
    }

    fun onSearchCategoryChange(category: String?) {
        searchCategory = category
        selectedCategory = category
        loadOfficialRecalls(category)
        runSearch(searchQuery, category)
    }

    fun submitSearch() {
        searchDebounceJob?.cancel()
        runSearch(searchQuery, searchCategory)
    }

    private fun runSearch(query: String, category: String?) {
        val requestId = ++searchRequestId
        viewModelScope.launch {
            searchLoading = true
            searchError = null
            searchHasSearched = true
            try {
                val rows = api.recalls(
                    category = category,
                    limit = 20,
                    query = query.trim().ifBlank { null },
                )
                if (requestId == searchRequestId) {
                    searchResults = rows
                    searchLoading = false
                }
            } catch (e: ApiException) {
                if (requestId == searchRequestId) {
                    searchResults = emptyList()
                    searchError = e.message ?: "Search is unavailable right now."
                    searchLoading = false
                }
            } catch (e: Exception) {
                if (requestId == searchRequestId) {
                    searchResults = emptyList()
                    searchError = "Search is unavailable right now."
                    searchLoading = false
                }
            }
        }
    }

    fun loadOfficialRecalls(category: String? = selectedCategory) {
        val requestId = ++recallsRequestId
        viewModelScope.launch {
            officialRecallsLoading = true
            officialRecallsError = null
            try {
                val rows = api.recalls(category, 4)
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
        categorySheetCategory = null
        searchSheetVisible = false
        ui = ui.copy(
            productName = record.productName,
            registrationNo = record.registrationNo.orEmpty(),
            batchNo = record.batchNo.orEmpty(),
            showForm = true,
            error = null,
            extractionNotice = null,
            result = null,
            explanation = null,
            explanationLoading = false,
            passport = null,
            passportLoading = false,
        )
        submit()
    }

    fun checkProductName(name: String) {
        if (ui.isLoading) return
        categorySheetCategory = null
        searchSheetVisible = false
        ui = ui.copy(
            productName = clampFieldInput(name, MAX_PRODUCT_NAME_LENGTH),
            registrationNo = "",
            batchNo = "",
            showForm = true,
            error = null,
            extractionNotice = null,
            result = null,
            explanation = null,
            explanationLoading = false,
            passport = null,
            passportLoading = false,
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

        val requestId = ++resultRequestId
        viewModelScope.launch {
            ui = ui.copy(
                isLoading = true,
                error = null,
                extractionNotice = null,
                explanation = null,
                explanationLoading = false,
                passport = null,
                passportLoading = false,
            )
            try {
                val response = api.match(
                    MatchRequest(
                        productName = name.ifEmpty { null },
                        registrationNo = registration.ifEmpty { null },
                        batchNo = batch.ifEmpty { null },
                        lang = ui.lang,
                    ),
                )
                if (requestId != resultRequestId) return@launch
                val entry = buildSavedCheck(
                    response = response,
                    query = buildQueryLabel(name, registration, batch),
                    timestampMs = System.currentTimeMillis(),
                    id = UUID.randomUUID().toString(),
                )
                saved = historyStore.add(entry)
                ui = ui.copy(
                    isLoading = false,
                    result = response,
                    explanationLoading = true,
                    passportLoading = false,
                )
                loadExplanation(response, requestId)
                recordCommunityScanIfConsent(response)
            } catch (e: ApiException) {
                if (requestId == resultRequestId) {
                    ui = ui.copy(isLoading = false, error = e.message ?: "Check failed. Try again.")
                }
            } catch (e: Exception) {
                if (requestId == resultRequestId) {
                    ui = ui.copy(isLoading = false, error = "Check failed. Try again.")
                }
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

    fun checkForUpdate(force: Boolean = false, notifyIfCurrent: Boolean = false) {
        if (updateChecked && !force) return
        if (updateJob?.isActive == true) return
        updateChecked = true
        viewModelScope.launch {
            try {
                val info = api.updateInfo()
                val state = updateState
                val busy = state is UpdateUiState.Downloading ||
                    state is UpdateUiState.NeedsPermission ||
                    state is UpdateUiState.ReadyToInstall
                if (busy) return@launch
                if (isUpdateAvailable(info.versionCode, BuildConfig.VERSION_CODE)) {
                    if (api.resolveUpdateUrl(info.apkUrl) != null) {
                        updateState = UpdateUiState.Available(info)
                    } else if (notifyIfCurrent) {
                        updateState = UpdateUiState.CheckFailed(
                            "The update link is not valid. Try again later.",
                        )
                    }
                } else if (notifyIfCurrent) {
                    updateState = UpdateUiState.UpToDate(BuildConfig.VERSION_NAME)
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                if (notifyIfCurrent) {
                    updateState = UpdateUiState.CheckFailed(
                        "Could not check for updates. Check your connection and try again.",
                    )
                }
            }
        }
    }

    fun startUpdate() {
        val info = when (val state = updateState) {
            is UpdateUiState.Available -> state.info
            is UpdateUiState.Error -> state.info
            is UpdateUiState.ReadyToInstall -> {
                installDownloadedUpdate()
                return
            }
            else -> return
        }
        if (!appUpdater.canRequestPackageInstalls()) {
            updateState = UpdateUiState.NeedsPermission(info, downloaded = false)
            if (!appUpdater.openInstallPermissionSettings()) {
                updateState = UpdateUiState.Error(
                    info,
                    "Open Android settings and allow installs from RecallRadar, then try again.",
                )
            }
            return
        }
        downloadUpdate(info)
    }

    fun openUpdatePermissionSettings() {
        val state = updateState as? UpdateUiState.NeedsPermission ?: return
        if (!appUpdater.openInstallPermissionSettings()) {
            updateState = UpdateUiState.Error(
                state.info,
                "Open Android settings and allow installs from RecallRadar, then try again.",
            )
        }
    }

    fun installDownloadedUpdate() {
        val state = updateState
        val info = when (state) {
            is UpdateUiState.ReadyToInstall -> state.info
            is UpdateUiState.NeedsPermission -> state.info
            else -> return
        }
        if (!appUpdater.canRequestPackageInstalls()) {
            updateState = UpdateUiState.NeedsPermission(info, downloaded = true)
            if (!appUpdater.openInstallPermissionSettings()) {
                updateState = UpdateUiState.Error(
                    info,
                    "Open Android settings and allow installs from RecallRadar, then try again.",
                )
            }
            return
        }
        val file = appUpdater.updateFile()
        if (!file.isFile) {
            updateState = UpdateUiState.Available(info)
            return
        }
        updateState = if (appUpdater.launchInstaller(file)) {
            UpdateUiState.ReadyToInstall(info)
        } else {
            UpdateUiState.Error(
                info,
                "Could not open the Android installer. Try again later.",
            )
        }
    }

    fun onAppResumed() {
        val state = updateState
        if (state !is UpdateUiState.NeedsPermission) return
        if (!appUpdater.canRequestPackageInstalls()) return
        if (state.downloaded && appUpdater.updateFile().isFile) {
            installDownloadedUpdate()
            return
        }
        downloadUpdate(state.info)
    }

    fun dismissUpdate() {
        if (updateState is UpdateUiState.Downloading) {
            updateJob?.cancel()
            updateJob = null
        }
        updateState = UpdateUiState.Idle
        viewModelScope.launch(Dispatchers.IO) { appUpdater.clearDownload() }
    }

    /** Re-fetches update metadata before retrying so stale URLs/versions are never reused. */
    fun retryUpdate() {
        val state = updateState
        if (state !is UpdateUiState.Error) {
            startUpdate()
            return
        }
        updateJob?.cancel()
        updateJob = viewModelScope.launch {
            val fresh = try {
                api.updateInfo()
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                updateState = UpdateUiState.Error(
                    state.info,
                    "Could not check for updates. Check your connection and try again.",
                )
                return@launch
            }
            if (!isUpdateAvailable(fresh.versionCode, BuildConfig.VERSION_CODE)) {
                updateState = UpdateUiState.UpToDate(BuildConfig.VERSION_NAME)
                return@launch
            }
            val url = api.resolveUpdateUrl(fresh.apkUrl)
            if (url == null) {
                updateState = UpdateUiState.Error(
                    fresh,
                    "The update link is not valid. Try again later.",
                )
                return@launch
            }
            if (!appUpdater.canRequestPackageInstalls()) {
                updateState = UpdateUiState.NeedsPermission(fresh, downloaded = false)
                if (!appUpdater.openInstallPermissionSettings()) {
                    updateState = UpdateUiState.Error(
                        fresh,
                        "Open Android settings and allow installs from RecallRadar, then try again.",
                    )
                }
                return@launch
            }
            performDownload(fresh, url)
        }
    }

    private fun downloadUpdate(info: UpdateInfo) {
        val url = api.resolveUpdateUrl(info.apkUrl)
        if (url == null) {
            updateState = UpdateUiState.Error(info, "The update link is not valid. Try again later.")
            return
        }
        updateJob?.cancel()
        updateJob = viewModelScope.launch { performDownload(info, url) }
    }

    private suspend fun performDownload(info: UpdateInfo, url: String) {
        updateState = UpdateUiState.Downloading(info, 0)
        val file = withContext(Dispatchers.IO) {
            appUpdater.clearDownload()
            appUpdater.updateFile()
        }
        try {
            api.downloadApk(url, file) { percent ->
                val state = updateState
                if (state is UpdateUiState.Downloading &&
                    state.info.versionCode == info.versionCode
                ) {
                    updateState = state.copy(percent = percent)
                }
            }
            val verified = withContext(Dispatchers.IO) {
                appUpdater.verifyDownloadedApk(file, info.versionCode, info.apkSha256)
            }
            if (!verified) {
                withContext(Dispatchers.IO) { appUpdater.clearDownload() }
                updateState = UpdateUiState.Error(
                    info,
                    "The downloaded update failed security verification. Try again later.",
                )
                return
            }
            updateState = UpdateUiState.ReadyToInstall(info)
            installDownloadedUpdate()
        } catch (e: CancellationException) {
            throw e
        } catch (e: ApiException) {
            withContext(Dispatchers.IO) { appUpdater.clearDownload() }
            updateState = UpdateUiState.Error(
                info,
                e.message ?: "Could not download the update.",
            )
        } catch (e: Exception) {
            withContext(Dispatchers.IO) { appUpdater.clearDownload() }
            updateState = UpdateUiState.Error(
                info,
                "Could not download the update. Check your connection and try again.",
            )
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

    companion object {
        private const val PREFS_NAME = "recallradar_settings"
        private const val KEY_LANG = "lang"
        private const val KEY_COUNTRY = "country"
        private const val KEY_EASY_READ = "easy_read"
        private const val KEY_TEXT_SIZE = "text_size"
        private const val KEY_ASSISTANT_CONTEXT = "assistant_share_context"
        private const val KEY_COMMUNITY_COUNTS = "community_counts"
        private const val KEY_PRIVACY_DECIDED = "privacy_choices_decided"
    }
}
