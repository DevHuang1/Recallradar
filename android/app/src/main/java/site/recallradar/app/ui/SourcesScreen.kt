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
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import java.util.Locale
import site.recallradar.app.data.MetaResponse
import site.recallradar.app.data.SourceCoverage

@Composable
fun SourcesScreen(vm: CheckViewModel) {
    val ui = vm.ui

    LaunchedEffect(Unit) {
        vm.loadMeta()
    }

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        item {
            ScreenHeader(
                title = "Sources",
                subtitle = "Official recall lists RecallRadar syncs and verifies.",
            )
        }

        if (ui.metaLoading && ui.meta == null) {
            item {
                Row(
                    modifier = Modifier.fillMaxWidth().padding(vertical = 24.dp),
                    horizontalArrangement = Arrangement.Center,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    CircularProgressIndicator(modifier = Modifier.size(22.dp), strokeWidth = 2.dp)
                    Spacer(Modifier.width(10.dp))
                    Text("Loading source status…", style = MaterialTheme.typography.bodyMedium)
                }
            }
        }

        ui.metaError?.let { error ->
            item { ErrorCard(message = error, onRetry = { vm.loadMeta(force = true) }) }
        }

        ui.meta?.let { meta ->
            item { MetaSummaryCard(meta) }
            items(meta.sourceCoverage, key = { "${it.agency}-${it.countryCode}" }) { source ->
                SourceCard(source)
            }
        }

        item {
            OutlinedButton(
                onClick = { vm.loadMeta(force = true) },
                enabled = !ui.metaLoading,
                modifier = Modifier.fillMaxWidth(),
            ) {
                if (ui.metaLoading) {
                    CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                } else {
                    Icon(
                        imageVector = Icons.Outlined.Refresh,
                        contentDescription = null,
                        modifier = Modifier.size(18.dp),
                    )
                }
                Spacer(Modifier.width(8.dp))
                Text(if (ui.metaLoading) "Refreshing…" else "Refresh source status")
            }
        }
    }
}

@Composable
private fun MetaSummaryCard(meta: MetaResponse) {
    SectionCard {
        Text(
            text = "Registry snapshot",
            style = MaterialTheme.typography.titleMedium,
            color = MaterialTheme.colorScheme.onSurface,
        )
        Spacer(Modifier.height(8.dp))
        DetailRow("Records", String.format(Locale.US, "%,d", meta.recordCount))
        DetailRow("Agencies", meta.agencies.ifEmpty { meta.sourceCoverage.map { it.agency } }.joinToString(", "))
        DetailRow("Manifest", meta.manifestStatus.ifBlank { "unknown" })
        DetailRow("Manifest ID", meta.manifestId)
        DetailRow("Data mode", meta.dataMode)
        DetailRow("Last synced", formatUnixSeconds(meta.lastSyncedUnix))
        if (meta.sourceLabel.isNotBlank()) {
            Spacer(Modifier.height(8.dp))
            Text(
                text = meta.sourceLabel,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

@Composable
private fun SourceCard(source: SourceCoverage) {
    SectionCard {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = source.agency.ifBlank { "Official source" },
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onSurface,
                )
                if (source.countryCode.isNotBlank()) {
                    Text(
                        text = source.countryCode,
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
            StatusPill(source.status)
        }
        Spacer(Modifier.height(8.dp))
        DetailRow("Records", String.format(Locale.US, "%,d", source.recordCount))
        DetailRow("Last success", formatUnixSeconds(source.lastSuccessUnix))
        if (source.errors.isNotEmpty()) {
            Spacer(Modifier.height(6.dp))
            Text(
                text = "Sync errors",
                style = MaterialTheme.typography.labelMedium,
                fontWeight = FontWeight.SemiBold,
                color = MaterialTheme.colorScheme.error,
            )
            source.errors.forEach { error ->
                Text(
                    text = "• $error",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.error,
                )
            }
        }
        if (source.sourceUrl.isNotBlank()) {
            Spacer(Modifier.height(8.dp))
            ExternalLinkButton(url = source.sourceUrl, label = "Open source page")
        }
    }
}
