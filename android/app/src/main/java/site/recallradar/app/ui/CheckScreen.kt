package site.recallradar.app.ui

import android.app.Activity
import android.content.Intent
import android.speech.RecognizerIntent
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
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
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
import java.util.Locale
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import site.recallradar.app.R
import site.recallradar.app.data.MatchResponse
import site.recallradar.app.data.PhotoReader
import site.recallradar.app.data.RecallRecord
import site.recallradar.app.data.VerdictLevel
import site.recallradar.app.ui.theme.RadarColors
import site.recallradar.app.ui.theme.verdictPalette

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

@OptIn(ExperimentalLayoutApi::class, ExperimentalFoundationApi::class)
@Composable
fun CheckScreen(vm: CheckViewModel) {
    val ui = vm.ui
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val scrollState = rememberScrollState()
    val config = LocalConfiguration.current
    var showForm by rememberSaveable { mutableStateOf(false) }
    var slideIndex by rememberSaveable { mutableIntStateOf(0) }
    var paused by rememberSaveable { mutableStateOf(false) }
    val resultRequester = remember { BringIntoViewRequester() }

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
                vm.onProductNameChange(text)
            }
        }
    }

    val startVoiceSearch: () -> Unit = {
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(
                RecognizerIntent.EXTRA_LANGUAGE,
                when (ui.lang) {
                    "ms" -> "ms-MY"
                    "zh" -> "zh-CN"
                    "fil" -> "fil-PH"
                    else -> "en-SG"
                },
            )
            putExtra(RecognizerIntent.EXTRA_PROMPT, "Say the product name")
        }
        runCatching { speechLauncher.launch(intent) }
            .onFailure { vm.reportError("Voice input is not available on this device.") }
    }

    val photoPicker = rememberLauncherForActivityResult(
        ActivityResultContracts.PickVisualMedia(),
    ) { uri ->
        if (uri != null) {
            showForm = true
            scope.launch {
                val bytes = withContext(Dispatchers.IO) {
                    runCatching { PhotoReader.readBounded(context, uri) }.getOrNull()
                }
                if (bytes != null && bytes.isNotEmpty()) {
                    vm.analyzePhoto(bytes)
                } else {
                    vm.reportError("Could not open that photo, or it is larger than 20 MB. Try another one.")
                }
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
                    onMic = startVoiceSearch,
                    enabled = !ui.isLoading,
                    contentDescription = "Product name",
                )
                Spacer(Modifier.width(8.dp))
                WebFilterButton(
                    onClick = { showForm = !showForm },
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

            Viewfinder(
                isExtracting = ui.isExtracting,
                onClick = {
                    photoPicker.launch(
                        PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly),
                    )
                },
            )

            Column(
                modifier = Modifier.fillMaxWidth().padding(top = 16.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                WebButton(
                    text = if (ui.isExtracting) "Reading label…" else "Scan product label",
                    onClick = {
                        photoPicker.launch(
                            PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly),
                        )
                    },
                    style = WebButtonStyle.PRIMARY,
                    enabled = !ui.isLoading && !ui.isExtracting,
                    loading = ui.isExtracting,
                    icon = if (ui.isExtracting) null else WebIcon.Camera,
                    fillWidth = true,
                )
                WebButton(
                    text = if (showForm) "Hide details" else "Enter details manually",
                    onClick = { showForm = !showForm },
                    style = WebButtonStyle.SECONDARY,
                    enabled = !ui.isLoading && !ui.isExtracting,
                    icon = WebIcon.Search,
                    fillWidth = true,
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth().padding(top = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                WebButton(
                    text = "Try a sample check",
                    onClick = {
                        showForm = false
                        vm.trySample()
                    },
                    style = WebButtonStyle.QUIET,
                    enabled = !ui.isLoading && !ui.isExtracting,
                )
            }

            if (ui.isLoading || ui.isExtracting) {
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
                        )
                        WebField(
                            label = "Registration number",
                            value = ui.registrationNo,
                            onValueChange = vm::onRegistrationNoChange,
                            placeholder = "Product registration number",
                            enabled = !ui.isLoading,
                        )
                        WebField(
                            label = "Batch number",
                            value = ui.batchNo,
                            onValueChange = vm::onBatchNoChange,
                            placeholder = "Batch or lot code",
                            enabled = !ui.isLoading,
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
                            enabled = !ui.isLoading && !ui.isExtracting,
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
                        onCheckAnother = { vm.clearResult() },
                    )
                }
            }

            CategorySection(
                selectedCategory = vm.selectedCategory,
                onSelectCategory = { code ->
                    vm.selectCategory(if (vm.selectedCategory == code) null else code)
                },
                onSeeAll = { vm.selectCategory(null) },
            )

            OfficialRecallsSection(
                recalls = vm.officialRecalls,
                loading = vm.officialRecallsLoading,
                error = vm.officialRecallsError,
                selectedCategory = vm.selectedCategory,
                expanded = vm.officialRecallsExpanded,
                onToggleExpanded = { vm.toggleRecallsExpanded() },
                onRetry = { vm.loadOfficialRecalls() },
                onSelectRecord = { record ->
                    showForm = true
                    vm.useRecallRecord(record)
                },
            )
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
    expanded: Boolean,
    onToggleExpanded: () -> Unit,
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
        SeeAllButton(
            label = if (expanded) "Show less" else "See all",
            onClick = onToggleExpanded,
        )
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
                        OfficialRecallRow(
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
private fun OfficialRecallRow(record: RecallRecord, onClick: () -> Unit) {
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

                Spacer(Modifier.size(16.dp))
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
                    WebButton(
                        text = "Check another",
                        onClick = onCheckAnother,
                        style = WebButtonStyle.QUIET,
                    )
                }
            }
        }
    }
}
