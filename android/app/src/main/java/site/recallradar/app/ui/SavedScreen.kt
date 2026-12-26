package site.recallradar.app.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.DeleteOutline
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.unit.dp
import site.recallradar.app.BuildConfig
import site.recallradar.app.data.SavedCheck

@Composable
fun SavedScreen(vm: CheckViewModel) {
    val saved = vm.saved
    var showClearDialog by remember { mutableStateOf(false) }

    if (showClearDialog) {
        AlertDialog(
            onDismissRequest = { showClearDialog = false },
            title = { Text("Clear saved checks?") },
            text = { Text("This removes the checks saved on this device. It cannot be undone.") },
            confirmButton = {
                TextButton(
                    onClick = {
                        vm.clearSaved()
                        showClearDialog = false
                    },
                ) { Text("Clear all") }
            },
            dismissButton = {
                TextButton(onClick = { showClearDialog = false }) { Text("Cancel") }
            },
        )
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.Bottom,
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    ScreenHeader(
                        title = "Saved",
                        subtitle = "Past checks stay on this device only.",
                    )
                }
                if (saved.isNotEmpty()) {
                    TextButton(onClick = { showClearDialog = true }) {
                        Text("Clear all")
                    }
                }
            }
        }

        if (saved.isEmpty()) {
            item {
                EmptyState(
                    title = "No saved checks yet",
                    body = "Run a check on the Check tab and it will appear here. Nothing is sent to an account or synced to another device.",
                )
            }
        } else {
            items(saved, key = { it.id }) { entry ->
                SavedCheckCard(
                    entry = entry,
                    onRemove = { vm.removeSaved(entry.id) },
                )
            }
        }

        item {
            val uriHandler = LocalUriHandler.current
            val baseUrl = BuildConfig.API_BASE_URL
            val aboutUrl = legalPageUrl(baseUrl, "about.html")
            Column {
                if (aboutUrl != null) {
                    TextButton(onClick = { runCatching { uriHandler.openUri(aboutUrl) } }) {
                        Text("About, privacy & terms")
                    }
                }
                Text(
                    text = "History is stored locally. Clearing the app's data or uninstalling removes it.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
    }
}

@Composable
private fun SavedCheckCard(entry: SavedCheck, onRemove: () -> Unit) {
    SectionCard {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.Top,
        ) {
            Column(modifier = Modifier.weight(1f)) {
                VerdictPill(
                    verdict = entry.verdict,
                    label = entry.verdict.name.replace('_', ' '),
                )
                Spacer(Modifier.height(6.dp))
                Text(
                    text = entry.query,
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onSurface,
                )
                if (!entry.verdictLabel.isBlank()) {
                    Spacer(Modifier.height(2.dp))
                    Text(
                        text = entry.verdictLabel,
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurface,
                    )
                }
            }
            IconButton(onClick = onRemove) {
                Icon(
                    imageVector = Icons.Outlined.DeleteOutline,
                    contentDescription = "Remove saved check",
                    modifier = Modifier.size(22.dp),
                )
            }
        }

        if (entry.summary.isNotBlank()) {
            Spacer(Modifier.height(6.dp))
            Text(
                text = entry.summary,
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }

        Spacer(Modifier.height(8.dp))
        DetailRow("Agency", entry.agency)
        DetailRow("Record", entry.productName)
        DetailRow("Checked", formatTimestamp(entry.timestampMs))

        if (isSafeHttpUrl(entry.sourceUrl)) {
            Spacer(Modifier.height(6.dp))
            ExternalLinkButton(url = entry.sourceUrl, label = "Open official notice")
        }
    }
}
