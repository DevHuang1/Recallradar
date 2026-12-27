package site.recallradar.app.ui

import android.app.Activity
import android.content.Intent
import android.speech.RecognizerIntent
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.FileProvider
import java.io.File
import java.util.Locale
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import site.recallradar.app.R
import site.recallradar.app.data.EvidencePassport
import site.recallradar.app.data.ExplainResponse
import site.recallradar.app.data.ImagePrep
import site.recallradar.app.data.MatchResponse
import site.recallradar.app.data.PhotoReader
import site.recallradar.app.data.RecallRecord
import site.recallradar.app.data.VerdictLevel
import site.recallradar.app.ui.theme.RadarColors
import site.recallradar.app.ui.theme.verdictPalette

private enum class FieldTarget { Name, Registration, Batch }

private data class HeroSlide(
    val eyebrow: String,
    val title: String,
    val text: String,
    val artRes: Int,
)

private val HeroSlides = listOf(
    HeroSlide(
        eyebrow = "Before you scan",
        title = "How to Scan",
        text = "Point the camera at the label. Keep the name and batch in frame.",
        artRes = R.drawable.web_hero_scan,
    ),
    HeroSlide(
        eyebrow = "Step two",
        title = "Check the batch",
        text = "Compare the batch on your pack with the one in the notice.",
        artRes = R.drawable.web_hero_check,
    ),
    HeroSlide(
        eyebrow = "Step three",
        title = "Act on the result",
        text = "Read the official notice, then alert the people you shop for.",
        artRes = R.drawable.web_hero_act,
    ),
)

private data class CategoryTile(val code: String, val label: String, val artRes: Int)

private val CategoryTiles = listOf(
    CategoryTile("Medicine", "Drugs", R.drawable.web_cat_medicine),
    CategoryTile("Food", "Food", R.drawable.web_cat_food),
    CategoryTile("Cosmetic", "Cosmetics", R.drawable.web_cat_cosmetics),
    CategoryTile("Medical Devices", "Medical Devices", R.drawable.web_cat_devices),
)

private fun buildListenText(response: MatchResponse, lang: String): String {
    val record = response.matchedRecord
    val copy = translateText(
        lang,
        when (response.verdict) {
            VerdictLevel.RED -> "On the official list"
            VerdictLevel.AMBER -> "Possible match"
            VerdictLevel.SLATE_GRAY -> "No match found"
        },
    )
    val summary = response.plainLanguageSummary.ifBlank {
        record?.plainLanguageSummary?.forLang(lang).orEmpty()
    }.ifBlank { response.guardrailNotice }
    return listOfNotNull(
        copy,
        record?.productName,
        summary,
        response.guardrailNotice.takeIf { it.isNotBlank() && it != summary },
    ).joinToString(". ")
}

@OptIn(ExperimentalLayoutApi::class, ExperimentalFoundationApi::class)
@Composable
fun CheckScreen(vm: CheckViewModel) {
    val ui = vm.ui
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val scrollState = rememberScrollState()
    val config = LocalConfiguration.current
    val showForm = ui.showForm
    var slideIndex by rememberSaveable { mutableIntStateOf(0) }
    var paused by rememberSaveable { mutableStateOf(false) }
    var showGuide by rememberSaveable { mutableStateOf(false) }
    var qualityIssues by remember { mutableStateOf(listOf<String>()) }
    var pendingPhotoBytes by remember { mutableStateOf<ByteArray?>(null) }
    var speechTarget by remember { mutableStateOf(FieldTarget.Name) }
    var cameraFile by remember { mutableStateOf<File?>(null) }
    val resultRequester = remember { BringIntoViewRequester() }

    var ttsReady by remember { mutableStateOf(false) }
    var speaking by remember { mutableStateOf(false) }
    val tts = remember {
        TextToSpeech(context) { status ->
            if (status == TextToSpeech.SUCCESS) ttsReady = true
        }
    }
    DisposableEffect(Unit) {
        onDispose {
            runCatching { tts.stop() }
            runCatching { tts.shutdown() }
        }
    }
    val speak: (String) -> Unit = { text ->
        if (ttsReady) {
            if (speaking) {
                runCatching { tts.stop() }
                speaking = false
            } else if (text.isNotBlank()) {
                tts.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                    override fun onStart(utteranceId: String?) {
                        speaking = true
                    }

                    override fun onDone(utteranceId: String?) {
                        speaking = false
                    }

                    @Deprecated("Deprecated in Java")
                    override fun onError(utteranceId: String?) {
                        speaking = false
                    }

                    override fun onError(utteranceId: String?, errorCode: Int) {
                        speaking = false
                    }
                })
                speaking = true
                tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, "recallradar-${System.currentTimeMillis()}")
            }
        }
    }

    val busy = ui.isLoading || ui.isExtracting
    val languageTag = when (ui.lang) {
        "ms" -> "ms-MY"
        "zh" -> "zh-CN"
        "fil" -> "fil-PH"
        else -> "en-SG"
    }

    LaunchedEffect(slideIndex, paused) {
        if (!paused) {
            delay(6000)
            slideIndex = (slideIndex + 1) % HeroSlides.size
        }
    }

    LaunchedEffect(ui.result) {
        if (ui.result != null) {
            delay(150)
            runCatching { resultRequester.bringIntoView() }
        }
    }

    LaunchedEffect(ui.meta) {
        if (ui.meta != null && vm.officialRecalls.isEmpty() && !vm.officialRecallsLoading) {
            vm.loadOfficialRecalls()
        }
    }

    val speechLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.StartActivityForResult(),
    ) { result ->
        if (result.resultCode == Activity.RESULT_OK) {
            val text = result.data
                ?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)
                ?.firstOrNull()
            if (!text.isNullOrBlank()) {
                when (speechTarget) {
                    FieldTarget.Name -> vm.onProductNameChange(text)
                    FieldTarget.Registration -> vm.onRegistrationNoChange(text)
                    FieldTarget.Batch -> vm.onBatchNoChange(text)
                }
            }
        }
    }

    val startVoice: (FieldTarget, String) -> Unit = { target, prompt ->
        speechTarget = target
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, languageTag)
            putExtra(RecognizerIntent.EXTRA_PROMPT, prompt)
        }
        runCatching { speechLauncher.launch(intent) }
            .onFailure { vm.reportError("Voice input is not available on this device.") }
    }

    val analyzeOrGate: (ByteArray) -> Unit = { bytes ->
        scope.launch {
            val issues = withContext(Dispatchers.IO) {
                runCatching { ImagePrep.qualityIssues(bytes) }.getOrDefault(emptyList())
            }
            if (issues.isEmpty()) {
                vm.setShowForm(true)
                vm.analyzePhoto(bytes)
            } else {
                pendingPhotoBytes = bytes
                qualityIssues = issues
            }
        }
    }

    val photoPicker = rememberLauncherForActivityResult(
        ActivityResultContracts.PickVisualMedia(),
    ) { uri ->
        if (uri != null) {
            scope.launch {
                val bytes = withContext(Dispatchers.IO) {
                    runCatching { PhotoReader.readBounded(context, uri) }.getOrNull()
                }
                if (bytes != null && bytes.isNotEmpty()) {
                    analyzeOrGate(bytes)
                } else {
                    vm.reportError("Could not open that photo, or it is larger than 20 MB. Try another one.")
                }
            }
        }
    }

    val cameraLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.TakePicture(),
    ) { success ->
        val file = cameraFile
        if (success && file != null && file.exists()) {
            scope.launch {
                val bytes = withContext(Dispatchers.IO) {
                    val read = runCatching { file.readBytes() }.getOrNull()
                    runCatching { file.delete() }
                    read
                }
                if (bytes != null && bytes.isNotEmpty()) {
                    analyzeOrGate(bytes)
                } else {
                    vm.reportError("Could not read that photo. Try again.")
                }
            }
        } else {
            runCatching { file?.delete() }
        }
    }

    val launchCamera: () -> Unit = {
        runCatching {
            val dir = File(context.cacheDir, "captures").apply { mkdirs() }
            dir.listFiles()?.forEach { old -> if (old.isFile) runCatching { old.delete() } }
            val file = File(dir, "label-${System.currentTimeMillis()}.jpg")
            cameraFile = file
            val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
            cameraLauncher.launch(uri)
        }.onFailure { vm.reportError("Camera is not available on this device.") }
    }

    val launchPhotoPicker: () -> Unit = {
        photoPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
    }

    LaunchedEffect(vm.scanAction) {
        when (vm.scanAction) {
            "camera" -> {
                vm.clearScanAction()
                launchCamera()
            }
            "form" -> {
                vm.setShowForm(true)
                vm.clearScanAction()
            }
            "sample" -> {
                vm.clearScanAction()
                vm.trySample()
            }
            "guide" -> {
                showGuide = true
                vm.clearScanAction()
            }
        }
    }

    Box(
        modifier = Modifier.fillMaxSize(),
        contentAlignment = Alignment.TopCenter,
    ) {
        Image(
            painter = painterResource(R.drawable.web_sk_bottle),
            contentDescription = null,
            modifier = Modifier
                .align(Alignment.TopEnd)
                .offset(x = 48.dp, y = 48.dp)
                .size(210.dp)
                .alpha(0.12f),
            colorFilter = ColorFilter.tint(RadarColors.Green700),
        )
        Image(
            painter = painterResource(R.drawable.web_sk_label),
            contentDescription = null,
            modifier = Modifier
                .align(Alignment.TopEnd)
                .offset(x = 96.dp, y = 150.dp)
                .size(170.dp)
                .alpha(0.10f),
            colorFilter = ColorFilter.tint(RadarColors.Green700),
        )
        Column(
            modifier = Modifier
                .widthIn(max = 560.dp)
                .fillMaxWidth()
                .verticalScroll(scrollState)
                .padding(start = 16.dp, end = 16.dp, top = 24.dp, bottom = 40.dp),
        ) {
            // Search row
            Row(
                modifier = Modifier.fillMaxWidth().padding(bottom = 16.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                WebSearchField(
                    value = ui.productName,
                    onValueChange = vm::onProductNameChange,
                    modifier = Modifier.weight(1f),
                    placeholder = "Search",
                    onSearch = { vm.submit() },
                    onMic = { startVoice(FieldTarget.Name, "Say the product name") },
                    enabled = !ui.isLoading,
                    contentDescription = "Product name",
                )
                Spacer(Modifier.width(8.dp))
                WebFilterButton(
                    onClick = vm::toggleShowForm,
                    contentDescription = if (showForm) "Hide manual details" else "Show manual details",
                )
            }

            // Hero carousel
            HeroCarousel(
                slide = HeroSlides[slideIndex],
                narrowScreen = config.screenWidthDp < 420,
            )
            HeroControls(
                count = HeroSlides.size,
                current = slideIndex,
                paused = paused,
                onSelect = { slideIndex = it },
                onTogglePause = { paused = !paused },
            )

            WebSectionTitle(
                text = "Scan a label",
                modifier = Modifier.padding(top = 28.dp),
            )

            if (showGuide) {
                GuideCard(
                    onClose = { showGuide = false },
                    onCamera = launchCamera,
                    onSample = vm::trySample,
                )
            }

            Viewfinder(
                isExtracting = ui.isExtracting,
                onClick = launchCamera,
            )

            Column(
                modifier = Modifier.fillMaxWidth().padding(top = 16.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                WebButton(
                    text = if (ui.isExtracting) "Reading label…" else "Start camera",
                    onClick = launchCamera,
                    style = WebButtonStyle.PRIMARY,
                    enabled = !busy,
                    loading = ui.isExtracting,
                    icon = if (ui.isExtracting) null else WebIcon.Camera,
                    fillWidth = true,
                )
                WebButton(
                    text = "Choose a photo",
                    onClick = launchPhotoPicker,
                    style = WebButtonStyle.SECONDARY,
                    enabled = !busy,
                    icon = WebIcon.Image,
                    fillWidth = true,
                )
                WebButton(
                    text = "Check a forwarded warning",
                    onClick = vm::openWarningSheet,
                    style = WebButtonStyle.SECONDARY,
                    enabled = !busy,
                    icon = WebIcon.Alert,
                    fillWidth = true,
                )
            }

            FlowRow(
                modifier = Modifier.fillMaxWidth().padding(top = 4.dp),
                horizontalArrangement = Arrangement.spacedBy(4.dp),
                verticalArrangement = Arrangement.spacedBy(0.dp),
            ) {
                WebButton(
                    text = if (showForm) "Hide the fields" else "Type the name instead",
                    onClick = vm::toggleShowForm,
                    style = WebButtonStyle.QUIET,
                    enabled = !busy,
                )
                WebButton(
                    text = "Try a sample check",
                    onClick = vm::trySample,
                    style = WebButtonStyle.QUIET,
                    enabled = !busy,
                )
                WebButton(
                    text = "Step-by-step help",
                    onClick = { showGuide = !showGuide },
                    style = WebButtonStyle.QUIET,
                    enabled = !busy,
                )
            }

            if (qualityIssues.isNotEmpty()) {
                QualityGateCard(
                    issues = qualityIssues,
                    onRetake = {
                        qualityIssues = emptyList()
                        pendingPhotoBytes = null
                        launchCamera()
                    },
                    onUseAnyway = {
                        val bytes = pendingPhotoBytes
                        qualityIssues = emptyList()
                        pendingPhotoBytes = null
                        if (bytes != null) {
                            vm.setShowForm(true)
                            vm.analyzePhoto(bytes)
                        }
                    },
                    onTypeInstead = {
                        qualityIssues = emptyList()
                        pendingPhotoBytes = null
                        vm.setShowForm(true)
                    },
                )
            }

            if (busy) {
                StatusCard(
                    text = if (ui.isExtracting) "Reading label…" else "Checking official lists…",
                    modifier = Modifier.padding(top = 12.dp),
                )
            }

            ui.error?.let { message ->
                WebErrorCard(
                    message = message,
                    modifier = Modifier.padding(top = 12.dp),
                )
            }

            ui.extractionNotice?.let { notice ->
                Surface(
                    modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
                    shape = RoundedCornerShape(14.dp),
                    color = RadarColors.Green50,
                    border = BorderStroke(1.dp, RadarColors.Green200),
                ) {
                    Text(
                        text = notice,
                        style = MaterialTheme.typography.bodyMedium,
                        color = RadarColors.Ink2,
                        modifier = Modifier.padding(horizontal = 16.dp, vertical = 12.dp),
                    )
                }
            }

            if (showForm) {
                Surface(
                    modifier = Modifier.fillMaxWidth().padding(top = 16.dp),
                    shape = RoundedCornerShape(20.dp),
                    color = RadarColors.Surface,
                    border = BorderStroke(1.dp, RadarColors.Line),
                ) {
                    Column(
                        modifier = Modifier.padding(20.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        WebField(
                            label = "Product name",
                            value = ui.productName,
                            onValueChange = vm::onProductNameChange,
                            placeholder = "Name on the package",
                            enabled = !ui.isLoading,
                            onMic = { startVoice(FieldTarget.Name, "Say the product name") },
                        )
                        WebField(
                            label = "Registration number",
                            value = ui.registrationNo,
                            onValueChange = vm::onRegistrationNoChange,
                            placeholder = "Product registration number",
                            enabled = !ui.isLoading,
                            onMic = { startVoice(FieldTarget.Registration, "Say the registration number") },
                        )
                        WebField(
                            label = "Batch number",
                            value = ui.batchNo,
                            onValueChange = vm::onBatchNoChange,
                            placeholder = "Batch or lot code",
                            enabled = !ui.isLoading,
                            onMic = { startVoice(FieldTarget.Batch, "Say the batch number") },
                            imeAction = ImeAction.Done,
                            keyboardActions = KeyboardActions(onDone = { vm.submit() }),
                        )
                        Column {
                            Text(
                                text = "Response language",
                                style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                                color = RadarColors.Ink,
                                modifier = Modifier.padding(bottom = 8.dp),
                            )
                            FlowRow(
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp),
                            ) {
                                LanguageOptions.forEach { option ->
                                    WebChip(
                                        text = option.label,
                                        selected = ui.lang == option.code,
                                        onClick = { vm.onLanguageChange(option.code) },
                                        enabled = !ui.isLoading,
                                    )
                                }
                            }
                        }
                        WebButton(
                            text = if (ui.isLoading) "Checking…" else "Check",
                            onClick = vm::submit,
                            style = WebButtonStyle.PRIMARY,
                            enabled = !busy,
                            loading = ui.isLoading,
                            fillWidth = true,
                            modifier = Modifier.padding(top = 4.dp),
                        )
                        Text(
                            text = "Label photos are sent to the RecallRadar server for field reading. Review the details before checking.",
                            style = MaterialTheme.typography.bodySmall,
                            color = RadarColors.Ink3,
                        )
                    }
                }
            }

            ui.result?.let { result ->
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .bringIntoViewRequester(resultRequester),
                ) {
                    WebVerdictResult(
                        response = result,
                        lang = ui.lang,
                        explanation = ui.explanation,
                        explanationLoading = ui.explanationLoading,
                        passport = ui.passport,
                        passportLoading = ui.passportLoading,
                        onRequestPassport = vm::createPassportForResult,
                        isSpeaking = speaking,
                        onListen = { speak(buildListenText(result, ui.lang)) },
                        onShareAlert = {
                            vm.recordCommunityAlertIfConsent()
                            shareText(
                                context,
                                translateForDisplay("RecallRadar recall alert"),
                                buildShareAlertMessage(result, ui.lang),
                            )
                        },
                        onCheckAnother = { vm.clearResult() },
                    )
                }
            }

            CategorySection(
                selectedCategory = vm.selectedCategory,
                onSelectCategory = { code -> vm.openCategorySheet(code) },
                onSeeAll = { vm.openSearchSheet("") },
            )

            OfficialRecallsSection(
                recalls = vm.officialRecalls,
                loading = vm.officialRecallsLoading,
                error = vm.officialRecallsError,
                selectedCategory = vm.selectedCategory,
                onSeeAll = { vm.openSearchSheet("") },
                onRetry = { vm.loadOfficialRecalls() },
                onSelectRecord = { record -> vm.useRecallRecord(record) },
            )
        }
    }
}

@Composable
private fun GuideCard(
    onClose: () -> Unit,
    onCamera: () -> Unit,
    onSample: () -> Unit,
) {
    Surface(
        modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
        shape = RoundedCornerShape(20.dp),
        color = RadarColors.Surface,
        border = BorderStroke(1.dp, RadarColors.Line),
    ) {
        Column(modifier = Modifier.padding(16.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = "Need help? Follow three steps",
                    style = MaterialTheme.typography.titleMedium,
                    color = RadarColors.Ink,
                    modifier = Modifier.weight(1f),
                )
                WebButton(
                    text = "Got it",
                    onClick = onClose,
                    style = WebButtonStyle.QUIET,
                )
            }
            listOf(
                "1. Take or choose a clear photo of the label.",
                "2. Check the name, registration number and batch fields.",
                "3. Tap Check, then read or listen to the result.",
            ).forEachIndexed { index, step ->
                Spacer(Modifier.size(if (index == 0) 8.dp else 4.dp))
                Text(
                    text = step,
                    style = MaterialTheme.typography.bodyMedium,
                    color = RadarColors.Ink2,
                )
            }
            FlowRow(
                modifier = Modifier.padding(top = 12.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                WebButton(
                    text = "1. Add a photo",
                    onClick = onCamera,
                    style = WebButtonStyle.PRIMARY,
                )
                WebButton(
                    text = "2. Try a sample check",
                    onClick = onSample,
                    style = WebButtonStyle.SECONDARY,
                )
            }
        }
    }
}

@Composable
private fun QualityGateCard(
    issues: List<String>,
    onRetake: () -> Unit,
    onUseAnyway: () -> Unit,
    onTypeInstead: () -> Unit,
) {
    Surface(
        modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
        shape = RoundedCornerShape(14.dp),
        color = RadarColors.WarnSoft,
        border = BorderStroke(2.dp, RadarColors.WarnLine),
    ) {
        Column(modifier = Modifier.padding(16.dp)) {
            Text(
                text = "This photo may be hard to read",
                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                color = RadarColors.Ink,
            )
            Spacer(Modifier.size(6.dp))
            issues.forEach { issue ->
                Text(
                    text = "• $issue",
                    style = MaterialTheme.typography.bodyMedium,
                    color = RadarColors.Ink2,
                )
            }
            FlowRow(
                modifier = Modifier.padding(top = 10.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                WebButton(
                    text = "Retake photo",
                    onClick = onRetake,
                    style = WebButtonStyle.PRIMARY,
                )
                WebButton(
                    text = "Use this photo anyway",
                    onClick = onUseAnyway,
                    style = WebButtonStyle.SECONDARY,
                )
                WebButton(
                    text = "Type the details instead",
                    onClick = onTypeInstead,
                    style = WebButtonStyle.QUIET,
                )
            }
        }
    }
}

@Composable
private fun SeeAllButton(label: String, onClick: () -> Unit) {
    val interaction = remember { MutableInteractionSource() }
    Box(
        modifier = Modifier
            .heightIn(min = 44.dp)
            .clip(RoundedCornerShape(8.dp))
            .clickable(
                interactionSource = interaction,
                indication = null,
                onClick = onClick,
            )
            .padding(horizontal = 8.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
            color = RadarColors.Ink2,
        )
    }
}

@Composable
private fun CategorySection(
    selectedCategory: String?,
    onSelectCategory: (String) -> Unit,
    onSeeAll: () -> Unit,
) {
    Row(
        modifier = Modifier.fillMaxWidth().padding(top = 28.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        WebSectionTitle(text = "Category")
        SeeAllButton(label = "See All ›", onClick = onSeeAll)
    }
    Row(
        modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        CategoryTiles.forEach { tile ->
            val selected = selectedCategory == tile.code
            val interaction = remember { MutableInteractionSource() }
            Column(
                modifier = Modifier
                    .weight(1f)
                    .clip(RoundedCornerShape(12.dp))
                    .clickable(
                        interactionSource = interaction,
                        indication = null,
                        onClick = { onSelectCategory(tile.code) },
                    )
                    .padding(vertical = 4.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Box(
                    modifier = Modifier
                        .size(64.dp)
                        .clip(CircleShape)
                        .background(if (selected) RadarColors.Green50 else RadarColors.Surface)
                        .border(
                            width = if (selected) 2.dp else 1.dp,
                            color = if (selected) RadarColors.Green600 else RadarColors.GreenBorder,
                            shape = CircleShape,
                        ),
                    contentAlignment = Alignment.Center,
                ) {
                    Image(
                        painter = painterResource(tile.artRes),
                        contentDescription = null,
                        modifier = Modifier.size(46.dp),
                        contentScale = ContentScale.Fit,
                    )
                }
                Spacer(Modifier.size(8.dp))
                Text(
                    text = tile.label,
                    style = MaterialTheme.typography.bodyMedium.copy(
                        fontWeight = FontWeight.Medium,
                        lineHeight = 17.sp,
                    ),
                    color = RadarColors.Ink,
                    textAlign = TextAlign.Center,
                    maxLines = 2,
                )
            }
        }
    }
}

@Composable
private fun OfficialRecallsSection(
    recalls: List<RecallRecord>,
    loading: Boolean,
    error: String?,
    selectedCategory: String?,
    onSeeAll: () -> Unit,
    onRetry: () -> Unit,
    onSelectRecord: (RecallRecord) -> Unit,
) {
    Row(
        modifier = Modifier.fillMaxWidth().padding(top = 28.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        WebSectionTitle(text = "Official recalls")
        val categoryTag = selectedCategory?.takeIf { it.isNotBlank() }
        if (categoryTag != null) {
            Spacer(Modifier.width(8.dp))
            Surface(shape = CircleShape, color = RadarColors.SurfaceTint) {
                Text(
                    text = categoryLabel(categoryTag),
                    style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.SemiBold),
                    color = RadarColors.Ink2,
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                )
            }
        }
        Spacer(Modifier.weight(1f))
        SeeAllButton(label = "See all", onClick = onSeeAll)
    }
    Spacer(Modifier.size(12.dp))

    when {
        loading && recalls.isEmpty() -> Text(
            text = "Loading recalls…",
            style = MaterialTheme.typography.bodyMedium,
            color = RadarColors.Ink2,
        )
        error != null && recalls.isEmpty() -> WebErrorCard(
            message = error,
            onRetry = onRetry,
        )
        recalls.isEmpty() -> Text(
            text = "No official recalls in this category yet.",
            style = MaterialTheme.typography.bodyMedium,
            color = RadarColors.Ink2,
        )
        else -> {
            Surface(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(18.dp),
                color = RadarColors.Surface,
            ) {
                Column(modifier = Modifier.padding(horizontal = 20.dp, vertical = 2.dp)) {
                    recalls.forEachIndexed { index, record ->
                        if (index > 0) {
                            WebDivider()
                        }
                        RecallListRow(
                            record = record,
                            onClick = { onSelectRecord(record) },
                        )
                    }
                }
            }
            if (loading) {
                Spacer(Modifier.size(8.dp))
                Text(
                    text = "Loading recalls…",
                    style = MaterialTheme.typography.bodyMedium,
                    color = RadarColors.Ink2,
                )
            }
        }
    }
}

@Composable
fun RecallListRow(record: RecallRecord, onClick: () -> Unit) {
    val interaction = remember { MutableInteractionSource() }
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(
                interactionSource = interaction,
                indication = null,
                onClick = onClick,
            )
            .padding(vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = record.productName.ifBlank { "Unnamed product" },
                style = MaterialTheme.typography.bodyLarge.copy(
                    fontSize = 16.sp,
                    lineHeight = 21.sp,
                    fontWeight = FontWeight.SemiBold,
                ),
                color = RadarColors.Ink,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
            )
            Spacer(Modifier.size(2.dp))
            val meta = listOfNotNull(
                record.agency.takeIf { it.isNotBlank() },
                record.recallDate?.takeIf { it.isNotBlank() },
            ).joinToString(" · ")
            if (meta.isNotBlank()) {
                Text(
                    text = meta,
                    style = MaterialTheme.typography.bodyMedium,
                    color = RadarColors.Ink3,
                )
            }
        }
        if (record.category?.isNotBlank() == true) {
            Spacer(Modifier.width(12.dp))
            Surface(shape = CircleShape, color = RadarColors.SurfaceTint) {
                Text(
                    text = categoryLabel(record.category),
                    style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.SemiBold),
                    color = RadarColors.Ink2,
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                )
            }
        }
    }
}

@Composable
private fun HeroCarousel(slide: HeroSlide, narrowScreen: Boolean) {
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .heightIn(min = if (narrowScreen) 226.dp else 240.dp)
            .clip(RoundedCornerShape(20.dp)),
        color = RadarColors.Green100,
        border = BorderStroke(1.dp, RadarColors.GreenBorder),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(min = if (narrowScreen) 226.dp else 240.dp)
                .padding(20.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = slide.eyebrow,
                    style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium),
                    color = RadarColors.Green700,
                )
                Spacer(Modifier.size(4.dp))
                Text(
                    text = slide.title,
                    style = TextStyle(
                        fontFamily = FontFamily.SansSerif,
                        fontWeight = FontWeight.Bold,
                        fontSize = if (narrowScreen) 25.sp else 28.sp,
                        lineHeight = if (narrowScreen) 26.sp else 29.sp,
                        letterSpacing = (-0.84).sp,
                    ),
                    color = RadarColors.Green700,
                )
                Spacer(Modifier.size(8.dp))
                Text(
                    text = slide.text,
                    style = MaterialTheme.typography.bodyMedium.copy(lineHeight = 19.sp),
                    color = RadarColors.Ink2,
                )
            }
            Spacer(Modifier.width(12.dp))
            Image(
                painter = painterResource(slide.artRes),
                contentDescription = null,
                modifier = Modifier.size(
                    width = if (narrowScreen) 118.dp else 150.dp,
                    height = if (narrowScreen) 102.dp else 130.dp,
                ),
                contentScale = ContentScale.Fit,
            )
        }
    }
}

@Composable
private fun HeroControls(
    count: Int,
    current: Int,
    paused: Boolean,
    onSelect: (Int) -> Unit,
    onTogglePause: () -> Unit,
) {
    Row(
        modifier = Modifier.fillMaxWidth().padding(top = 4.dp),
        horizontalArrangement = Arrangement.Center,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        for (index in 0 until count) {
            val interaction = remember { MutableInteractionSource() }
            Box(
                modifier = Modifier
                    .size(44.dp)
                    .clip(CircleShape)
                    .clickable(
                        interactionSource = interaction,
                        indication = null,
                        onClick = { onSelect(index) },
                    ),
                contentAlignment = Alignment.Center,
            ) {
                Box(
                    modifier = Modifier
                        .size(10.dp)
                        .clip(CircleShape)
                        .background(if (index == current) RadarColors.Green700 else RadarColors.Green300),
                )
            }
        }
        Spacer(Modifier.width(12.dp))
        val pauseInteraction = remember { MutableInteractionSource() }
        Box(
            modifier = Modifier
                .heightIn(min = 44.dp)
                .clip(CircleShape)
                .background(RadarColors.Surface)
                .border(1.dp, RadarColors.Line, CircleShape)
                .clickable(
                    interactionSource = pauseInteraction,
                    indication = null,
                    onClick = onTogglePause,
                )
                .padding(horizontal = 12.dp),
            contentAlignment = Alignment.Center,
        ) {
            Text(
                text = if (paused) "Play" else "Pause",
                style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.SemiBold),
                color = RadarColors.Ink2,
            )
        }
    }
}

@Composable
private fun Viewfinder(isExtracting: Boolean, onClick: () -> Unit) {
    val interaction = remember { MutableInteractionSource() }
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .padding(top = 16.dp)
            .heightIn(min = 300.dp)
            .clip(RoundedCornerShape(20.dp))
            .clickable(
                interactionSource = interaction,
                indication = null,
                enabled = !isExtracting,
                onClick = onClick,
            ),
        color = RadarColors.SurfaceTint,
        border = BorderStroke(1.dp, RadarColors.Line),
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(min = 300.dp)
                .padding(20.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
        ) {
            Image(
                painter = painterResource(R.drawable.web_sk_camera),
                contentDescription = null,
                modifier = Modifier
                    .size(150.dp)
                    .alpha(0.22f),
                colorFilter = ColorFilter.tint(RadarColors.Green700),
            )
            Spacer(Modifier.size(8.dp))
            Text(
                text = "Point at the label",
                style = MaterialTheme.typography.titleLarge.copy(fontSize = 20.sp),
                color = RadarColors.Ink,
            )
            Spacer(Modifier.size(4.dp))
            Text(
                text = "Name and batch in frame",
                style = MaterialTheme.typography.bodyMedium,
                color = RadarColors.Ink3,
            )
            Spacer(Modifier.size(8.dp))
            Text(
                text = "Tap to scan",
                style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                color = RadarColors.Green700,
            )
        }
    }
}

@Composable
private fun StatusCard(text: String, modifier: Modifier = Modifier) {
    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(14.dp),
        color = RadarColors.Green50,
        border = BorderStroke(1.dp, RadarColors.Green200),
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 16.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            CircularProgressIndicator(
                modifier = Modifier.size(28.dp),
                strokeWidth = 3.dp,
                color = RadarColors.Green700,
            )
            Spacer(Modifier.width(12.dp))
            Text(
                text = text,
                style = MaterialTheme.typography.titleMedium.copy(
                    fontSize = 19.sp,
                    lineHeight = 24.sp,
                    fontWeight = FontWeight.SemiBold,
                ),
                color = RadarColors.Ink,
            )
        }
    }
}

private data class VerdictCopy(val label: String, val title: String, val symbol: String?)

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun WebVerdictResult(
    response: MatchResponse,
    lang: String,
    explanation: ExplainResponse?,
    explanationLoading: Boolean,
    passport: EvidencePassport?,
    passportLoading: Boolean,
    onRequestPassport: () -> Unit,
    isSpeaking: Boolean,
    onListen: () -> Unit,
    onShareAlert: () -> Unit,
    onCheckAnother: () -> Unit,
) {
    val palette = verdictPalette(response.verdict)
    val record = response.matchedRecord
    val copy = when (response.verdict) {
        VerdictLevel.RED -> VerdictCopy("Official notice", "On the official list", "✗")
        VerdictLevel.AMBER -> VerdictCopy("Check the pack", "Possible match", "?")
        VerdictLevel.SLATE_GRAY -> VerdictCopy("Not on synced lists", "No match found", null)
    }
    val summary = response.plainLanguageSummary.ifBlank {
        record?.plainLanguageSummary?.forLang(lang).orEmpty()
    }
    val uriHandler = LocalUriHandler.current
    var showPassport by remember { mutableStateOf(false) }

    if (showPassport && passport != null) {
        PassportDialog(passport = passport, onClose = { showPassport = false })
    }

    Surface(
        modifier = Modifier.fillMaxWidth().padding(top = 20.dp),
        shape = RoundedCornerShape(20.dp),
        color = palette.container,
        border = BorderStroke(1.dp, palette.border),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(20.dp),
            verticalAlignment = Alignment.Top,
        ) {
            if (copy.symbol != null) {
                Box(
                    modifier = Modifier
                        .size(72.dp)
                        .clip(CircleShape)
                        .background(RadarColors.Surface)
                        .border(3.dp, palette.content, CircleShape),
                    contentAlignment = Alignment.Center,
                ) {
                    Text(
                        text = copy.symbol,
                        style = TextStyle(
                            fontFamily = FontFamily.SansSerif,
                            fontWeight = FontWeight.Bold,
                            fontSize = 34.sp,
                            lineHeight = 36.sp,
                        ),
                        color = palette.content,
                    )
                }
            } else {
                Box(
                    modifier = Modifier.size(72.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    WebIcon(
                        icon = WebIcon.Unverified,
                        contentDescription = null,
                        tint = RadarColors.Neutral,
                        size = 72.dp,
                    )
                }
            }
            Spacer(Modifier.width(16.dp))
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = copy.label,
                    style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium),
                    color = palette.label,
                )
                Spacer(Modifier.size(2.dp))
                Text(
                    text = copy.title,
                    style = TextStyle(
                        fontFamily = FontFamily.SansSerif,
                        fontWeight = FontWeight.Bold,
                        fontSize = 25.sp,
                        lineHeight = 29.sp,
                        letterSpacing = (-0.5).sp,
                    ),
                    color = RadarColors.Ink,
                )
                if (summary.isNotBlank()) {
                    Spacer(Modifier.size(8.dp))
                    Text(
                        text = summary,
                        style = MaterialTheme.typography.bodyLarge,
                        color = RadarColors.Ink2,
                    )
                }

                if (record != null) {
                    Spacer(Modifier.size(12.dp))
                    WebDivider(color = RadarColors.DividerOnGreen)
                    Spacer(Modifier.size(12.dp))
                    Text(
                        text = record.productName,
                        style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                        color = RadarColors.Ink,
                    )
                    val details = listOfNotNull(
                        record.agency.takeIf { it.isNotBlank() },
                        record.recallDate?.takeIf { it.isNotBlank() },
                        record.hazardSubstance?.takeIf { it.isNotBlank() }?.let { "Hazard: $it" },
                        record.registrationNo?.takeIf { it.isNotBlank() }?.let { "Reg. $it" },
                        record.batchNo?.takeIf { it.isNotBlank() }?.let { "Batch $it" },
                    ).joinToString(" · ")
                    if (details.isNotBlank()) {
                        Spacer(Modifier.size(4.dp))
                        Text(
                            text = details,
                            style = MaterialTheme.typography.bodyMedium,
                            color = RadarColors.Ink2,
                        )
                    }
                }

                if (response.fieldBreakdown.isNotEmpty()) {
                    Spacer(Modifier.size(12.dp))
                    WebDivider(color = RadarColors.DividerOnGreen)
                    Spacer(Modifier.size(12.dp))
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        response.fieldBreakdown.forEach { row ->
                            val score = row.blendedScore
                            val symbol = if (score >= 0.85) "✓" else if (score >= 0.6) "~" else "✗"
                            val word = if (score >= 0.85) "Matches" else if (score >= 0.6) "Close" else "Different"
                            val fieldLabel = when (row.field) {
                                "product_name" -> "Product name"
                                "registration_no" -> "Registration"
                                else -> "Batch"
                            }
                            val percent = kotlin.math.round(score * 100).toInt()
                            Text(
                                text = "$fieldLabel $symbol $word $percent%",
                                style = MaterialTheme.typography.bodyMedium,
                                color = RadarColors.Ink2,
                            )
                        }
                    }
                }

                Spacer(Modifier.size(6.dp))
                val metaParts = buildList {
                    add("Match score ${String.format(Locale.US, "%.2f", response.finalScore)}")
                    response.manifestId?.takeIf { it.isNotBlank() }?.let { add("Manifest $it") }
                }.joinToString(" · ")
                Text(
                    text = metaParts,
                    style = MaterialTheme.typography.bodyMedium,
                    color = RadarColors.Ink2,
                )

                if (passportLoading) {
                    Spacer(Modifier.size(8.dp))
                    Text(
                        text = "Preparing evidence passport…",
                        style = MaterialTheme.typography.bodySmall,
                        color = RadarColors.Ink3,
                    )
                } else if (passport != null) {
                    Spacer(Modifier.size(6.dp))
                    val passportInteraction = remember { MutableInteractionSource() }
                    Text(
                        text = "View evidence passport",
                        style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                        color = RadarColors.Green700,
                        modifier = Modifier
                            .clip(RoundedCornerShape(8.dp))
                            .clickable(
                                interactionSource = passportInteraction,
                                indication = null,
                                onClick = { showPassport = true },
                            )
                            .padding(vertical = 6.dp),
                    )
                } else if (record != null) {
                    Spacer(Modifier.size(6.dp))
                    val passportInteraction = remember { MutableInteractionSource() }
                    Text(
                        text = "Create evidence passport",
                        style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                        color = RadarColors.Green700,
                        modifier = Modifier
                            .clip(RoundedCornerShape(8.dp))
                            .clickable(
                                interactionSource = passportInteraction,
                                indication = null,
                                onClick = onRequestPassport,
                            )
                            .padding(vertical = 6.dp),
                    )
                }

                Spacer(Modifier.size(14.dp))
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    val url = record?.officialSourceUrl?.takeIf { isSafeHttpUrl(it) }
                    if (url != null) {
                        WebButton(
                            text = "Official notice",
                            onClick = { runCatching { uriHandler.openUri(url) } },
                            style = WebButtonStyle.SECONDARY,
                            icon = WebIcon.External,
                        )
                    }
                    if (record != null) {
                        WebButton(
                            text = "Share alert + evidence",
                            onClick = onShareAlert,
                            style = WebButtonStyle.PRIMARY,
                            icon = WebIcon.Share,
                        )
                    }
                    WebButton(
                        text = "Alert others",
                        onClick = onShareAlert,
                        style = WebButtonStyle.SECONDARY,
                        icon = WebIcon.Share,
                    )
                    WebButton(
                        text = if (isSpeaking) "Stop" else "Listen",
                        onClick = onListen,
                        style = WebButtonStyle.QUIET,
                        icon = WebIcon.Speaker,
                    )
                    WebButton(
                        text = "Check another",
                        onClick = onCheckAnother,
                        style = WebButtonStyle.QUIET,
                    )
                }

                if (explanationLoading) {
                    Spacer(Modifier.size(12.dp))
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(16.dp),
                            strokeWidth = 2.dp,
                            color = RadarColors.Green700,
                        )
                        Spacer(Modifier.width(8.dp))
                        Text(
                            text = "Preparing explanation…",
                            style = MaterialTheme.typography.bodySmall,
                            color = RadarColors.Ink3,
                        )
                    }
                }

                explanation?.let { exp ->
                    if (exp.bullets.isNotEmpty()) {
                        Spacer(Modifier.size(12.dp))
                        WebDivider(color = RadarColors.DividerOnGreen)
                        Spacer(Modifier.size(10.dp))
                        Text(
                            text = if (exp.source.startsWith("groq:") || exp.source == "groq" || exp.source == "openrouter") {
                                "AI-assisted explanation · grounded in the official record"
                            } else {
                                "Deterministic explanation (AI unavailable)"
                            },
                            style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.SemiBold),
                            color = RadarColors.Ink2,
                        )
                        Spacer(Modifier.size(6.dp))
                        exp.bullets.forEach { bullet ->
                            Row(
                                modifier = Modifier.fillMaxWidth().padding(bottom = 4.dp),
                                verticalAlignment = Alignment.Top,
                            ) {
                                Text(
                                    text = "•",
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = RadarColors.Ink2,
                                    modifier = Modifier.width(16.dp),
                                )
                                Text(
                                    text = bullet,
                                    style = MaterialTheme.typography.bodyMedium,
                                    color = RadarColors.Ink2,
                                    modifier = Modifier.weight(1f),
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}
