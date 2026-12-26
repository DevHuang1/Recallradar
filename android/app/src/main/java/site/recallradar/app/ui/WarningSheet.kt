package site.recallradar.app.ui

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.util.Locale
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import site.recallradar.app.data.ClaimVerificationResponse
import site.recallradar.app.data.PhotoReader
import site.recallradar.app.ui.theme.RadarColors

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun WarningSheet(vm: CheckViewModel, onClose: () -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val uriHandler = LocalUriHandler.current
    var textInteraction by remember { mutableStateOf<androidx.compose.foundation.interaction.MutableInteractionSource?>(null) }
    val interaction = remember { androidx.compose.foundation.interaction.MutableInteractionSource() }
    textInteraction = interaction

    val imagePicker = rememberLauncherForActivityResult(
        ActivityResultContracts.PickVisualMedia(),
    ) { uri ->
        if (uri != null) {
            scope.launch {
                val bytes = withContext(Dispatchers.IO) {
                    runCatching { PhotoReader.readBounded(context, uri) }.getOrNull()
                }
                if (bytes != null && bytes.isNotEmpty()) {
                    vm.attachWarningImage(bytes)
                } else {
                    vm.reportWarningError("Could not open that screenshot. Try another image.")
                }
            }
        }
    }

    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .fillMaxHeight(0.92f)
            .imePadding()
            .pointerInput(Unit) { detectTapGestures { } },
        shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp),
        color = RadarColors.Surface,
        shadowElevation = 24.dp,
    ) {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .navigationBarsPadding()
                .padding(start = 20.dp, end = 20.dp, bottom = 20.dp),
        ) {
            Box(
                modifier = Modifier.fillMaxWidth().height(30.dp),
                contentAlignment = Alignment.Center,
            ) {
                Box(
                    modifier = Modifier
                        .size(width = 40.dp, height = 5.dp)
                        .clip(CircleShape)
                        .background(RadarColors.LineStrong),
                )
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = "Check a forwarded warning",
                    style = MaterialTheme.typography.titleLarge.copy(fontSize = 20.sp),
                    color = RadarColors.Ink,
                    modifier = Modifier.weight(1f),
                )
                WebIconButton(
                    onClick = onClose,
                    icon = WebIcon.X,
                    contentDescription = "Close forwarded warning check",
                    iconSize = 22.dp,
                )
            }
            Text(
                text = "Paste a warning from Viber, WhatsApp, LINE or a message, or add a screenshot. Do not include personal information.",
                style = MaterialTheme.typography.bodySmall,
                color = RadarColors.Ink3,
                modifier = Modifier.padding(top = 4.dp, bottom = 10.dp),
            )
            Column(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState()),
            ) {
                BasicTextField(
                    value = vm.warningText,
                    onValueChange = vm::onWarningTextChange,
                    enabled = !vm.warningLoading,
                    textStyle = TextStyle(
                        fontFamily = FontFamily.SansSerif,
                        fontSize = 16.sp,
                        lineHeight = 23.sp,
                        color = RadarColors.Ink,
                    ),
                    cursorBrush = SolidColor(RadarColors.Green600),
                    interactionSource = interaction,
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 130.dp)
                        .clip(RoundedCornerShape(14.dp))
                        .background(RadarColors.Surface)
                        .border(1.dp, RadarColors.LineStrong, RoundedCornerShape(14.dp)),
                    decorationBox = { inner ->
                        Box(modifier = Modifier.padding(14.dp)) {
                            if (vm.warningText.isEmpty()) {
                                Text(
                                    text = "Paste the forwarded message here…",
                                    style = MaterialTheme.typography.bodyLarge,
                                    color = RadarColors.Ink3,
                                )
                            }
                            inner()
                        }
                    },
                )
                Spacer(Modifier.size(8.dp))
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    WebButton(
                        text = if (vm.warningPreparingImage) "Preparing screenshot…" else if (vm.warningImageBase64 != null) "Replace screenshot" else "Add screenshot",
                        onClick = {
                            imagePicker.launch(
                                PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly),
                            )
                        },
                        style = WebButtonStyle.SECONDARY,
                        icon = if (vm.warningPreparingImage) null else WebIcon.Image,
                        loading = vm.warningPreparingImage,
                        enabled = !vm.warningLoading && !vm.warningPreparingImage,
                    )
                    if (vm.warningImageBase64 != null) {
                        WebButton(
                            text = "Remove screenshot",
                            onClick = vm::clearWarningImage,
                            style = WebButtonStyle.QUIET,
                            enabled = !vm.warningLoading,
                        )
                    }
                }
                Spacer(Modifier.size(10.dp))
                WebButton(
                    text = if (vm.warningLoading) "Checking warning…" else "Check warning",
                    onClick = vm::submitWarning,
                    style = WebButtonStyle.PRIMARY,
                    loading = vm.warningLoading,
                    enabled = !vm.warningLoading && !vm.warningPreparingImage,
                    fillWidth = true,
                )
                vm.warningError?.let { error ->
                    Spacer(Modifier.size(12.dp))
                    WebErrorCard(message = error)
                }
                vm.warningResult?.let { result ->
                    Spacer(Modifier.size(16.dp))
                    WarningResultCard(
                        data = result,
                        lang = vm.ui.lang,
                        onOpenUrl = { url -> runCatching { uriHandler.openUri(url) } },
                    )
                }
                Spacer(Modifier.size(16.dp))
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun WarningResultCard(
    data: ClaimVerificationResponse,
    lang: String,
    onOpenUrl: (String) -> Unit,
) {
    val context = LocalContext.current
    val verdict = data.verdict.uppercase(Locale.US)
    val (tone, label, symbol) = when (verdict) {
        "VERIFIED" -> Triple(site.recallradar.app.data.VerdictLevel.RED, "Verified official recall", "✗")
        "PARTIAL" -> Triple(site.recallradar.app.data.VerdictLevel.AMBER, "Official recall found — check details", "?")
        "NOT_A_RECALL_CLAIM" -> Triple(site.recallradar.app.data.VerdictLevel.SLATE_GRAY, "Not a recall claim", null)
        else -> Triple(site.recallradar.app.data.VerdictLevel.SLATE_GRAY, "No official match found", null)
    }
    val palette = site.recallradar.app.ui.theme.verdictPalette(tone)

    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Surface(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(20.dp),
            color = palette.container,
            border = BorderStroke(1.dp, palette.border),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth().padding(16.dp),
                verticalAlignment = Alignment.Top,
            ) {
                if (symbol != null) {
                    Box(
                        modifier = Modifier
                            .size(60.dp)
                            .clip(CircleShape)
                            .background(RadarColors.Surface)
                            .border(3.dp, palette.content, CircleShape),
                        contentAlignment = Alignment.Center,
                    ) {
                        Text(
                            text = symbol,
                            style = TextStyle(
                                fontFamily = FontFamily.SansSerif,
                                fontWeight = FontWeight.Bold,
                                fontSize = 28.sp,
                            ),
                            color = palette.content,
                        )
                    }
                } else {
                    Box(modifier = Modifier.size(60.dp), contentAlignment = Alignment.Center) {
                        WebIcon(
                            icon = WebIcon.Unverified,
                            contentDescription = null,
                            tint = RadarColors.Neutral,
                            size = 60.dp,
                        )
                    }
                }
                Spacer(Modifier.width(14.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = label,
                        style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium),
                        color = palette.label,
                    )
                    Spacer(Modifier.size(2.dp))
                    Text(
                        text = data.title,
                        style = MaterialTheme.typography.titleLarge.copy(
                            fontSize = 21.sp,
                            fontWeight = FontWeight.Bold,
                        ),
                        color = RadarColors.Ink,
                    )
                    if (data.explanation.isNotBlank()) {
                        Spacer(Modifier.size(8.dp))
                        Text(
                            text = data.explanation,
                            style = MaterialTheme.typography.bodyLarge,
                            color = RadarColors.Ink2,
                        )
                    }
                    data.matchedRecord?.let { record ->
                        Spacer(Modifier.size(10.dp))
                        WebDivider(color = RadarColors.DividerOnGreen)
                        Spacer(Modifier.size(10.dp))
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
                            Spacer(Modifier.size(3.dp))
                            Text(
                                text = details,
                                style = MaterialTheme.typography.bodyMedium,
                                color = RadarColors.Ink2,
                            )
                        }
                    }
                }
            }
        }

        val noticeUrl = data.matchedRecord?.officialSourceUrl?.takeIf { isSafeHttpUrl(it) }
        if (noticeUrl != null) {
            WebButton(
                text = "Official notice",
                onClick = { onOpenUrl(noticeUrl) },
                style = WebButtonStyle.SECONDARY,
                icon = WebIcon.External,
            )
        }

        if (data.extractedText.isNotBlank()) {
            Surface(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(14.dp),
                color = RadarColors.Surface,
                border = BorderStroke(1.dp, RadarColors.Line),
            ) {
                Column(modifier = Modifier.padding(14.dp)) {
                    Text(
                        text = if (data.ocrStatus.isNotBlank() && data.ocrStatus != "succeeded" && data.ocrStatus != "not_provided") {
                            "Checked text (screenshot not read)"
                        } else {
                            "Extracted message"
                        },
                        style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                        color = RadarColors.Ink,
                    )
                    Spacer(Modifier.size(4.dp))
                    Text(
                        text = data.extractedText,
                        style = MaterialTheme.typography.bodyMedium,
                        color = RadarColors.Ink2,
                    )
                }
            }
        }

        if (data.shareCorrection.isNotBlank()) {
            Surface(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(14.dp),
                color = RadarColors.Surface,
                border = BorderStroke(1.dp, RadarColors.Line),
            ) {
                Column(modifier = Modifier.padding(14.dp)) {
                    Text(
                        text = "Correction to share",
                        style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                        color = RadarColors.Ink,
                    )
                    Spacer(Modifier.size(4.dp))
                    Text(
                        text = data.shareCorrection,
                        style = MaterialTheme.typography.bodyMedium,
                        color = RadarColors.Ink2,
                    )
                    Spacer(Modifier.size(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        WebButton(
                            text = "Copy",
                            onClick = { copyText(context, data.shareCorrection) },
                            style = WebButtonStyle.SECONDARY,
                            icon = WebIcon.Check,
                        )
                        WebButton(
                            text = "Share",
                            onClick = {
                                shareText(context, "RecallRadar correction", data.shareCorrection)
                            },
                            style = WebButtonStyle.SECONDARY,
                            icon = WebIcon.Share,
                        )
                    }
                }
            }
        }

        val sourceText = when {
            data.source.startsWith("groq:") -> "AI-assisted check"
            data.source == "deterministic-guard" -> "Rule-based safety check (AI wording rejected for safety)"
            else -> "Rule-based check (AI unavailable)"
        }
        val confidenceText = if (data.source.startsWith("groq:") && data.confidence > 0) {
            " · Confidence ${kotlin.math.round(data.confidence * 100).toInt()}%"
        } else {
            ""
        }
        Text(
            text = "$sourceText$confidenceText · Official lists decide. Check the official notice before acting.",
            style = MaterialTheme.typography.bodySmall,
            color = RadarColors.Ink3,
        )
        val metaParts = buildList {
            data.manifestId?.takeIf { it.isNotBlank() }?.let { add("Evidence manifest: $it") }
            val evidenceId = data.matchedRecord?.id ?: data.evidenceRecordIds.firstOrNull()
            evidenceId?.takeIf { it.isNotBlank() }?.let { add("Evidence record: $it") }
        }.joinToString(" · ")
        if (metaParts.isNotBlank()) {
            Text(
                text = metaParts,
                style = MaterialTheme.typography.bodySmall,
                color = RadarColors.Ink3,
            )
        }
    }
}
