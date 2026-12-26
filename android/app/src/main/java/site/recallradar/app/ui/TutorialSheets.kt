package site.recallradar.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import site.recallradar.app.ui.theme.RadarColors

private data class TourCopy(val intro: String, val steps: List<String>)

private fun areaHelpCopy(area: String): TourCopy? = when (area) {
    "community" -> TourCopy(
        intro = "Community shows what people near you are checking. No account needed.",
        steps = listOf(
            "Sort the list: For you, everything, or most alerted first.",
            "Search by product name or agency.",
            "Filter by category, then tap a product for details.",
        ),
    )
    "profile" -> TourCopy(
        intro = "Profile is your private cabinet on this device.",
        steps = listOf(
            "Every product you check is saved here.",
            "Tap a saved product to see its result and evidence again.",
            "Clear all my data removes scans and alerts from this device only.",
        ),
    )
    "settings" -> TourCopy(
        intro = "Settings change how the app looks, sounds, and speaks.",
        steps = listOf(
            "Choose your country and language.",
            "Make text bigger, or turn on easy read and high contrast.",
            "Choose reading speed, or turn on automatic reading and browser alerts.",
        ),
    )
    "assistant" -> TourCopy(
        intro = "Ask RecallRadar questions about your scans and results.",
        steps = listOf(
            "Type your question, or tap the microphone to speak.",
            "Tap a suggestion if you do not know what to ask.",
            "Answers use your checks and the official lists. Memory stays on this device unless you turn it off in Settings.",
        ),
    )
    else -> null
}

private fun tourSteps(area: String): List<String> = when (area) {
    "community" -> listOf(
        "Sort the list: For you, everything, or most alerted first.",
        "Search by product name or agency.",
        "Filter by category, then tap a product for details.",
    )
    "profile" -> listOf(
        "Products you check are saved here, on this device only.",
        "Clear all my data removes your scans and alerts from this device only.",
        "About, privacy and source health links live here.",
    )
    else -> listOf(
        "Tap the camera button to scan a product label.",
        "Or tap here to choose a photo from your device.",
        "No photo? Tap here to type the product name or registration number.",
        "Tap here to try a sample check and see a full result.",
    )
}

@Composable
private fun SheetHandleBar() {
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
}

@Composable
private fun SheetTitleRow(title: String, onClose: () -> Unit, closeDescription: String) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            text = title,
            style = MaterialTheme.typography.titleLarge.copy(fontSize = 20.sp),
            color = RadarColors.Ink,
            modifier = Modifier.weight(1f),
        )
        WebIconButton(
            onClick = onClose,
            icon = WebIcon.X,
            contentDescription = closeDescription,
            iconSize = 22.dp,
        )
    }
}

@Composable
fun PrivacyChoicesSheet(
    vm: CheckViewModel,
    editing: Boolean,
    onClose: () -> Unit,
    onDecided: () -> Unit,
    onOpenPrivacy: () -> Unit,
) {
    var counts by remember {
        mutableStateOf(if (editing) vm.communityCounts else false)
    }
    var assistantContext by remember {
        mutableStateOf(if (editing) vm.assistantShareContext else false)
    }
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .imePadding()
            .pointerInput(Unit) { detectTapGestures { } },
        shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp),
        color = RadarColors.Surface,
        shadowElevation = 24.dp,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .navigationBarsPadding()
                .padding(start = 20.dp, end = 20.dp, bottom = 24.dp),
        ) {
            SheetHandleBar()
            SheetTitleRow(
                title = "Your privacy choices",
                onClose = onClose,
                closeDescription = "Close privacy choices",
            )
            Text(
                text = "You decide what RecallRadar keeps. Scanning and checking work either way.",
                style = MaterialTheme.typography.bodySmall,
                color = RadarColors.Ink3,
                modifier = Modifier.padding(top = 4.dp, bottom = 8.dp),
            )
            Row(
                modifier = Modifier.fillMaxWidth().padding(vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "Personalisation & anonymous counts",
                        style = MaterialTheme.typography.bodyLarge.copy(
                            fontSize = 16.sp,
                            fontWeight = FontWeight.Medium,
                        ),
                        color = RadarColors.Ink,
                    )
                    Spacer(Modifier.size(2.dp))
                    Text(
                        text = "Use your checks for For you and assistant suggestions. Count scans and shared alerts by product and country — no device ID, no profile.",
                        style = MaterialTheme.typography.bodySmall,
                        color = RadarColors.Ink3,
                    )
                }
                Spacer(Modifier.size(12.dp))
                WebSwitch(checked = counts, onCheckedChange = { counts = it })
            }
            WebDivider()
            Row(
                modifier = Modifier.fillMaxWidth().padding(vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "Assistant saved-check context",
                        style = MaterialTheme.typography.bodyLarge.copy(
                            fontSize = 16.sp,
                            fontWeight = FontWeight.Medium,
                        ),
                        color = RadarColors.Ink,
                    )
                    Spacer(Modifier.size(2.dp))
                    Text(
                        text = "Send up to 8 recent saved checks with assistant questions. Off by default; chat stays in memory only.",
                        style = MaterialTheme.typography.bodySmall,
                        color = RadarColors.Ink3,
                    )
                }
                Spacer(Modifier.size(12.dp))
                WebSwitch(checked = assistantContext, onCheckedChange = { assistantContext = it })
            }
            val linkInteraction = remember { MutableInteractionSource() }
            Text(
                text = "Read the privacy note",
                style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Medium),
                color = RadarColors.Green700,
                modifier = Modifier
                    .clip(RoundedCornerShape(8.dp))
                    .clickable(
                        interactionSource = linkInteraction,
                        indication = null,
                        onClick = onOpenPrivacy,
                    )
                    .padding(vertical = 8.dp),
            )
            Spacer(Modifier.size(6.dp))
            WebButton(
                text = "Save choices",
                onClick = {
                    vm.savePrivacyChoices(counts, assistantContext)
                    onDecided()
                },
                style = WebButtonStyle.PRIMARY,
                fillWidth = true,
            )
            Spacer(Modifier.size(6.dp))
            WebButton(
                text = if (editing) "Cancel" else "Not now",
                onClick = {
                    if (editing) {
                        onClose()
                    } else {
                        vm.savePrivacyChoices(false, false)
                        onDecided()
                    }
                },
                style = WebButtonStyle.QUIET,
                fillWidth = true,
            )
        }
    }
}

@Composable
fun HelpSheet(
    onClose: () -> Unit,
    onPhoto: () -> Unit,
    onType: () -> Unit,
    onSample: () -> Unit,
    onGuide: () -> Unit,
    onReplayTour: () -> Unit,
    onChooseLanguage: () -> Unit,
    onBiggerText: () -> Unit,
    onAllSettings: () -> Unit,
) {
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .fillMaxHeight(0.9f)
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
            SheetHandleBar()
            SheetTitleRow(title = "Need help?", onClose = onClose, closeDescription = "Close help")
            Column(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState())
                    .padding(top = 4.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Text(
                    text = "Choose what you need. These large buttons work at any age.",
                    style = MaterialTheme.typography.bodySmall,
                    color = RadarColors.Ink3,
                    modifier = Modifier.padding(bottom = 4.dp),
                )
                WebButton("Take or choose a photo", onPhoto, style = WebButtonStyle.SECONDARY, icon = WebIcon.Camera, fillWidth = true)
                WebButton("Type the product name", onType, style = WebButtonStyle.SECONDARY, icon = WebIcon.Search, fillWidth = true)
                WebButton("Try a sample check", onSample, style = WebButtonStyle.SECONDARY, fillWidth = true)
                WebButton("Show the 3-step guide", onGuide, style = WebButtonStyle.SECONDARY, fillWidth = true)
                WebButton("Replay the tour", onReplayTour, style = WebButtonStyle.SECONDARY, fillWidth = true)
                WebButton("Choose language", onChooseLanguage, style = WebButtonStyle.SECONDARY, icon = WebIcon.Globe, fillWidth = true)
                WebButton("Make text bigger", onBiggerText, style = WebButtonStyle.SECONDARY, fillWidth = true)
                WebButton("Open all settings", onAllSettings, style = WebButtonStyle.SECONDARY, icon = WebIcon.Settings, fillWidth = true)
            }
        }
    }
}

@Composable
fun AreaHelpSheet(
    area: String,
    onClose: () -> Unit,
    onShowTour: () -> Unit,
    onBackToSettings: () -> Unit,
    onBackToAssistant: () -> Unit,
) {
    val copy = areaHelpCopy(area) ?: return
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .imePadding()
            .pointerInput(Unit) { detectTapGestures { } },
        shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp),
        color = RadarColors.Surface,
        shadowElevation = 24.dp,
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .navigationBarsPadding()
                .padding(start = 20.dp, end = 20.dp, bottom = 24.dp),
        ) {
            SheetHandleBar()
            SheetTitleRow(title = "Need help?", onClose = onClose, closeDescription = "Close help")
            Text(
                text = copy.intro,
                style = MaterialTheme.typography.bodySmall,
                color = RadarColors.Ink3,
                modifier = Modifier.padding(top = 4.dp, bottom = 10.dp),
            )
            copy.steps.forEachIndexed { index, step ->
                Row(
                    modifier = Modifier.fillMaxWidth().padding(bottom = 8.dp),
                    verticalAlignment = Alignment.Top,
                ) {
                    Text(
                        text = "${index + 1}.",
                        style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                        color = RadarColors.Green700,
                        modifier = Modifier.widthIn(min = 22.dp),
                    )
                    Text(
                        text = step,
                        style = MaterialTheme.typography.bodyMedium,
                        color = RadarColors.Ink2,
                        modifier = Modifier.weight(1f),
                    )
                }
            }
            Spacer(Modifier.size(8.dp))
            if (area == "community" || area == "profile") {
                WebButton(
                    text = "Show step-by-step tour",
                    onClick = onShowTour,
                    style = WebButtonStyle.PRIMARY,
                    fillWidth = true,
                )
                Spacer(Modifier.size(8.dp))
            }
            if (area == "settings") {
                WebButton(
                    text = "Back to Settings",
                    onClick = onBackToSettings,
                    style = WebButtonStyle.SECONDARY,
                    fillWidth = true,
                )
                Spacer(Modifier.size(8.dp))
            }
            if (area == "assistant") {
                WebButton(
                    text = "Back to assistant",
                    onClick = onBackToAssistant,
                    style = WebButtonStyle.SECONDARY,
                    fillWidth = true,
                )
                Spacer(Modifier.size(8.dp))
            }
            WebButton(
                text = "Got it",
                onClick = onClose,
                style = WebButtonStyle.SECONDARY,
                fillWidth = true,
            )
        }
    }
}

@Composable
fun TourOverlay(area: String, onEnd: () -> Unit) {
    val steps = tourSteps(area)
    var index by remember(area) { mutableIntStateOf(0) }
    val last = index >= steps.lastIndex
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xC7122A1D))
            .pointerInput(Unit) { detectTapGestures { } },
        contentAlignment = Alignment.Center,
    ) {
        Surface(
            modifier = Modifier
                .padding(horizontal = 20.dp)
                .widthIn(max = 340.dp)
                .fillMaxWidth(),
            shape = RoundedCornerShape(20.dp),
            color = RadarColors.Surface,
            shadowElevation = 24.dp,
        ) {
            Column(modifier = Modifier.padding(18.dp)) {
                Text(
                    text = "Step ${index + 1} of ${steps.size}",
                    style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                    color = RadarColors.Ink2,
                )
                Spacer(Modifier.size(6.dp))
                Text(
                    text = steps[index],
                    style = MaterialTheme.typography.bodyLarge,
                    color = RadarColors.Ink,
                )
                Spacer(Modifier.size(8.dp))
                Text(
                    text = "Tap the highlighted button or press Next.",
                    style = MaterialTheme.typography.bodySmall,
                    color = RadarColors.Ink3,
                )
                Spacer(Modifier.size(8.dp))
                Text(
                    text = steps.indices.joinToString(" ") { if (it == index) "●" else "○" },
                    style = MaterialTheme.typography.bodyMedium,
                    color = RadarColors.Green700,
                )
                Spacer(Modifier.size(10.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    WebButton(
                        text = "Skip",
                        onClick = onEnd,
                        style = WebButtonStyle.QUIET,
                    )
                    WebButton(
                        text = if (last) "Done" else "Next",
                        onClick = {
                            if (last) onEnd() else index += 1
                        },
                        style = WebButtonStyle.PRIMARY,
                    )
                }
            }
        }
    }
}
