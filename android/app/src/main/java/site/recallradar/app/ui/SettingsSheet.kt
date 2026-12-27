package site.recallradar.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.interaction.MutableInteractionSource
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import site.recallradar.app.ui.theme.RadarColors

private val CountryOptions = listOf(
    "SG" to "Singapore",
    "MY" to "Malaysia",
    "PH" to "Philippines",
)

private val LanguageChoices = listOf(
    "en" to "English",
    "ms" to "Melayu",
    "zh" to "中文",
    "fil" to "Tagalog",
)

private val TextSizeOptions = listOf(
    "normal" to "Normal",
    "large" to "Large",
    "xlarge" to "Extra large",
)

@Composable
fun SettingsSheet(
    vm: CheckViewModel,
    onClose: () -> Unit,
    onOpenProfile: () -> Unit,
    onOpenAbout: () -> Unit,
    onHelp: () -> Unit = {},
    onOpenPrivacy: () -> Unit = {},
) {
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .fillMaxHeight(0.88f)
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
                    text = "Settings",
                    style = MaterialTheme.typography.titleLarge.copy(fontSize = 20.sp),
                    color = RadarColors.Ink,
                    modifier = Modifier.weight(1f),
                )
                WebButton(
                    text = "Help",
                    onClick = onHelp,
                    style = WebButtonStyle.QUIET,
                )
                WebIconButton(
                    onClick = onClose,
                    icon = WebIcon.X,
                    contentDescription = "Close settings",
                    iconSize = 22.dp,
                )
            }

            Column(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState())
                    .padding(top = 4.dp),
            ) {
                Text(
                    text = "Country",
                    style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                    color = RadarColors.Ink,
                    modifier = Modifier.padding(bottom = 8.dp),
                )
                WebSegmented(
                    options = CountryOptions,
                    selected = vm.country,
                    onSelect = vm::updateCountry,
                    modifier = Modifier.fillMaxWidth(),
                )

                WebDivider(modifier = Modifier.padding(top = 12.dp))

                SettingsChoiceRow(
                    label = "Language",
                    note = "Used for check results and assistant answers.",
                    options = LanguageChoices,
                    selected = vm.ui.lang,
                    onSelect = vm::onLanguageChange,
                )
                WebDivider()
                SettingsSwitchRow(
                    label = "Easy read: larger text",
                    note = "Bigger text and buttons for easier reading.",
                    checked = vm.easyRead,
                    onCheckedChange = vm::updateEasyRead,
                )
                WebDivider()
                SettingsChoiceRow(
                    label = "Text size",
                    note = "Make words easier to read.",
                    options = TextSizeOptions,
                    selected = vm.textSize,
                    onSelect = vm::updateTextSize,
                )
                WebDivider()
                SettingsSwitchRow(
                    label = "Assistant saved-check context",
                    note = "Send up to 8 recent saved checks with assistant questions. Off by default.",
                    checked = vm.assistantShareContext,
                    onCheckedChange = vm::updateAssistantShareContext,
                )
                WebDivider()
                SettingsSwitchRow(
                    label = "Share anonymous community counts",
                    note = "Counts the product and category anonymously when you check it. No account or device ID. Off by default.",
                    checked = vm.communityCounts,
                    onCheckedChange = vm::updateCommunityCounts,
                )
                WebDivider()
                Row(
                    modifier = Modifier.fillMaxWidth().padding(vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "Privacy choices",
                            style = MaterialTheme.typography.bodyLarge.copy(
                                fontSize = 16.sp,
                                fontWeight = FontWeight.Medium,
                            ),
                            color = RadarColors.Ink,
                        )
                        Spacer(Modifier.size(2.dp))
                        val summary = if (!vm.privacyDecided) {
                            "Not chosen yet"
                        } else {
                            "Anonymous counts ${if (vm.communityCounts) "on" else "off"} · Assistant context ${if (vm.assistantShareContext) "on" else "off"}"
                        }
                        Text(
                            text = summary,
                            style = MaterialTheme.typography.bodySmall,
                            color = RadarColors.Ink3,
                        )
                    }
                    Spacer(Modifier.size(12.dp))
                    WebButton(
                        text = "Review",
                        onClick = onOpenPrivacy,
                        style = WebButtonStyle.SECONDARY,
                    )
                }
                WebDivider()

                SettingsLinkRow(
                    label = "My scans",
                    onClick = {
                        onClose()
                        onOpenProfile()
                    },
                )
                WebDivider()
                SettingsLinkRow(
                    label = "Check for updates",
                    onClick = {
                        onClose()
                        vm.checkForUpdate(force = true, notifyIfCurrent = true)
                    },
                )
                WebDivider()
                SettingsLinkRow(
                    label = "About, privacy & terms",
                    onClick = {
                        onClose()
                        onOpenAbout()
                    },
                )

                Spacer(Modifier.size(12.dp))
                Text(
                    text = "No account. Scans, alerts and preferences stay on this device.",
                    style = MaterialTheme.typography.bodySmall,
                    color = RadarColors.Ink3,
                )
            }
        }
    }
}

@Composable
private fun SettingsChoiceRow(
    label: String,
    note: String,
    options: List<Pair<String, String>>,
    selected: String,
    onSelect: (String) -> Unit,
) {
    Column(modifier = Modifier.fillMaxWidth().padding(vertical = 12.dp)) {
        Text(
            text = label,
            style = MaterialTheme.typography.bodyLarge.copy(
                fontSize = 16.sp,
                fontWeight = FontWeight.Medium,
            ),
            color = RadarColors.Ink,
        )
        Spacer(Modifier.size(2.dp))
        Text(
            text = note,
            style = MaterialTheme.typography.bodySmall,
            color = RadarColors.Ink3,
        )
        Spacer(Modifier.size(8.dp))
        WebSegmented(
            options = options,
            selected = selected,
            onSelect = onSelect,
            modifier = Modifier.fillMaxWidth(),
        )
    }
}

@Composable
private fun SettingsSwitchRow(
    label: String,
    note: String,
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit,
) {
    Row(
        modifier = Modifier.fillMaxWidth().padding(vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = label,
                style = MaterialTheme.typography.bodyLarge.copy(
                    fontSize = 16.sp,
                    fontWeight = FontWeight.Medium,
                ),
                color = RadarColors.Ink,
            )
            Spacer(Modifier.size(2.dp))
            Text(
                text = note,
                style = MaterialTheme.typography.bodySmall,
                color = RadarColors.Ink3,
            )
        }
        Spacer(Modifier.size(12.dp))
        WebSwitch(
            checked = checked,
            onCheckedChange = onCheckedChange,
        )
    }
}

@Composable
private fun SettingsLinkRow(label: String, onClick: () -> Unit) {
    val interaction = remember { MutableInteractionSource() }
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(
                interactionSource = interaction,
                indication = null,
                onClick = onClick,
            )
            .padding(vertical = 14.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.bodyLarge,
            color = RadarColors.Ink,
            modifier = Modifier.weight(1f),
        )
        WebIcon(
            icon = WebIcon.ChevronRight,
            contentDescription = null,
            tint = RadarColors.Ink3,
            size = 22.dp,
        )
    }
}
