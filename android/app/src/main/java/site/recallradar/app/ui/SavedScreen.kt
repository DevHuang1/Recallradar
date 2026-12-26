package site.recallradar.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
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
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import site.recallradar.app.BuildConfig
import site.recallradar.app.data.SavedCheck
import site.recallradar.app.data.VerdictLevel
import site.recallradar.app.ui.theme.RadarColors
import site.recallradar.app.ui.theme.verdictPalette

@Composable
fun ProfileScreen(
    vm: CheckViewModel,
    aboutUrl: String?,
    onOpenSources: () -> Unit,
) {
    val saved = vm.saved
    var showClearDialog by remember { mutableStateOf(false) }
    val uriHandler = LocalUriHandler.current
    val scrollState = rememberScrollState()

    if (showClearDialog) {
        WebConfirmDialog(
            title = "Clear all my data?",
            body = "This removes your saved checks from this device. It cannot be undone.",
            confirmLabel = "Clear all",
            onConfirm = {
                vm.clearSaved()
                showClearDialog = false
            },
            onDismiss = { showClearDialog = false },
        )
    }

    Box(
        modifier = Modifier.fillMaxSize(),
        contentAlignment = Alignment.TopCenter,
    ) {
        Column(
            modifier = Modifier
                .widthIn(max = 560.dp)
                .fillMaxWidth()
                .verticalScroll(scrollState)
                .padding(start = 16.dp, end = 16.dp, top = 24.dp, bottom = 40.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.Bottom,
            ) {
                WebScreenTitle(text = "Profile")
                val interaction = remember { MutableInteractionSource() }
                Text(
                    text = "About",
                    style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                    color = RadarColors.Ink2,
                    modifier = Modifier
                        .clip(RoundedCornerShape(8.dp))
                        .clickable(
                            interactionSource = interaction,
                            indication = null,
                            onClick = {
                                aboutUrl?.let { url -> runCatching { uriHandler.openUri(url) } }
                            },
                        )
                        .padding(horizontal = 8.dp, vertical = 12.dp),
                )
            }
            Spacer(Modifier.size(8.dp))
            Text(
                text = "Everything here stays on this device.",
                style = MaterialTheme.typography.bodyLarge,
                color = RadarColors.Ink2,
            )

            Spacer(Modifier.size(28.dp))
            WebSectionTitle(text = "My scans")
            Spacer(Modifier.size(12.dp))

            if (saved.isEmpty()) {
                Text(
                    text = "No scans yet. Products you check will appear here.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = RadarColors.Ink2,
                )
            } else {
                Surface(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(18.dp),
                    color = RadarColors.Surface,
                ) {
                    Column(modifier = Modifier.padding(horizontal = 20.dp, vertical = 2.dp)) {
                        saved.forEachIndexed { index, entry ->
                            if (index > 0) {
                                WebDivider()
                            }
                            SavedRow(entry = entry, onRemove = { vm.removeSaved(entry.id) })
                        }
                    }
                }
                Spacer(Modifier.size(4.dp))
                WebButton(
                    text = "Clear all my data",
                    onClick = { showClearDialog = true },
                    style = WebButtonStyle.QUIET,
                )
            }

            Spacer(Modifier.size(28.dp))
            WebSectionTitle(text = "App")
            Spacer(Modifier.size(12.dp))
            Surface(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(18.dp),
                color = RadarColors.Surface,
            ) {
                Column(modifier = Modifier.padding(20.dp)) {
                    LinkRow(
                        label = "About, privacy & terms",
                        onClick = {
                            aboutUrl?.let { url -> runCatching { uriHandler.openUri(url) } }
                        },
                    )
                    WebDivider(modifier = Modifier.padding(horizontal = 4.dp))
                    LinkRow(
                        label = "Source health",
                        onClick = onOpenSources,
                    )
                    Spacer(Modifier.size(12.dp))
                    Text(
                        text = "History is stored locally. Clearing the app's data or uninstalling removes it.",
                        style = MaterialTheme.typography.bodySmall,
                        color = RadarColors.Ink3,
                    )
                    Spacer(Modifier.size(2.dp))
                    Text(
                        text = "RecallRadar for Android ${BuildConfig.VERSION_NAME}",
                        style = MaterialTheme.typography.bodySmall,
                        color = RadarColors.Ink3,
                    )
                }
            }
        }
    }
}

@Composable
private fun SavedRow(entry: SavedCheck, onRemove: () -> Unit) {
    val palette = verdictPalette(entry.verdict)
    val isNeutral = entry.verdict == VerdictLevel.SLATE_GRAY
    val markBorder = if (isNeutral) RadarColors.Neutral else palette.content
    val markBackground = if (isNeutral) RadarColors.NeutralSoft else palette.container
    val markColor = if (isNeutral) RadarColors.Neutral else palette.content

    Row(
        modifier = Modifier.fillMaxWidth().padding(vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            modifier = Modifier
                .size(36.dp)
                .clip(CircleShape)
                .background(markBackground)
                .border(2.dp, markBorder, CircleShape),
            contentAlignment = Alignment.Center,
        ) {
            when (entry.verdict) {
                VerdictLevel.RED -> Text(
                    text = "✗",
                    style = TextStyle(
                        fontFamily = FontFamily.SansSerif,
                        fontWeight = FontWeight.Bold,
                        fontSize = 16.sp,
                    ),
                    color = markColor,
                )
                VerdictLevel.AMBER -> Text(
                    text = "?",
                    style = TextStyle(
                        fontFamily = FontFamily.SansSerif,
                        fontWeight = FontWeight.Bold,
                        fontSize = 16.sp,
                    ),
                    color = markColor,
                )
                VerdictLevel.SLATE_GRAY -> WebIcon(
                    icon = WebIcon.Unverified,
                    contentDescription = null,
                    tint = markColor,
                    size = 20.dp,
                )
            }
        }
        Spacer(Modifier.width(12.dp))
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = entry.productName?.takeIf { it.isNotBlank() } ?: entry.query,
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
                entry.agency?.takeIf { it.isNotBlank() },
                entry.category?.takeIf { it.isNotBlank() },
                formatDateOnly(entry.timestampMs).takeIf { it.isNotBlank() },
            ).joinToString(" · ").ifBlank { entry.query }
            Text(
                text = meta,
                style = MaterialTheme.typography.bodyMedium,
                color = RadarColors.Ink3,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
            )
        }
        Spacer(Modifier.width(4.dp))
        WebIconButton(
            onClick = onRemove,
            icon = WebIcon.Trash,
            contentDescription = "Remove saved check",
            tint = RadarColors.Ink3,
            size = 40.dp,
            iconSize = 20.dp,
        )
    }
}

@Composable
private fun LinkRow(label: String, onClick: () -> Unit) {
    val interaction = remember { MutableInteractionSource() }
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .heightIn(min = 48.dp)
            .clickable(
                interactionSource = interaction,
                indication = null,
                onClick = onClick,
            )
            .padding(horizontal = 4.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.bodyLarge,
            color = RadarColors.Ink,
        )
        WebIcon(
            icon = WebIcon.ChevronRight,
            contentDescription = null,
            tint = RadarColors.Ink3,
            size = 22.dp,
        )
    }
}
