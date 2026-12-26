package site.recallradar.app.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import java.util.Locale
import site.recallradar.app.data.MetaResponse
import site.recallradar.app.data.SourceCoverage
import site.recallradar.app.ui.theme.RadarColors

@Composable
fun SourcesScreen(vm: CheckViewModel) {
    val ui = vm.ui
    val scrollState = rememberScrollState()

    LaunchedEffect(Unit) {
        vm.loadMeta()
    }

    Box(
        modifier = Modifier.fillMaxSize(),
        contentAlignment = Alignment.TopCenter,
    ) {
        Column(
            modifier = Modifier
                .widthIn(max = 640.dp)
                .fillMaxWidth()
                .verticalScroll(scrollState)
                .padding(start = 16.dp, end = 16.dp, top = 24.dp, bottom = 40.dp),
        ) {
            WebScreenTitle(text = "Source health")
            Spacer(Modifier.size(8.dp))
            Text(
                text = "The official sources behind RecallRadar. A stale or missing source is shown as a limitation, not hidden.",
                style = MaterialTheme.typography.bodyLarge,
                color = RadarColors.Ink2,
            )

            if (ui.metaLoading && ui.meta == null) {
                Spacer(Modifier.size(16.dp))
                Text(
                    text = "Loading sources…",
                    style = MaterialTheme.typography.bodyMedium,
                    color = RadarColors.Ink2,
                )
            }

            ui.metaError?.let { error ->
                Spacer(Modifier.size(16.dp))
                WebErrorCard(
                    message = error,
                    onRetry = { vm.loadMeta(force = true) },
                )
            }

            ui.meta?.let { meta ->
                Spacer(Modifier.size(20.dp))
                SourcesCard(meta = meta)
                Spacer(Modifier.size(12.dp))
                Text(
                    text = metaLine(meta),
                    style = MaterialTheme.typography.bodyMedium,
                    color = RadarColors.Ink2,
                )
            }

            Spacer(Modifier.size(16.dp))
            WebButton(
                text = if (ui.metaLoading) "Refreshing…" else "Refresh source status",
                onClick = { vm.loadMeta(force = true) },
                style = WebButtonStyle.SECONDARY,
                enabled = !ui.metaLoading,
                loading = ui.metaLoading,
                icon = if (ui.metaLoading) null else WebIcon.Globe,
            )
        }
    }
}

@Composable
private fun SourcesCard(meta: MetaResponse) {
    val uriHandler = LocalUriHandler.current
    Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(18.dp),
        color = RadarColors.Surface,
    ) {
        Column(modifier = Modifier.padding(horizontal = 20.dp, vertical = 2.dp)) {
            meta.sourceCoverage.forEachIndexed { index, source ->
                if (index > 0) {
                    WebDivider()
                }
                SourceRow(source = source) { url ->
                    runCatching { uriHandler.openUri(url) }
                }
            }
        }
    }
}

@Composable
private fun SourceRow(source: SourceCoverage, onOpenSource: (String) -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth().padding(vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = source.agency.ifBlank { "Official source" },
                style = MaterialTheme.typography.titleMedium,
                color = RadarColors.Ink,
            )
            Spacer(Modifier.size(2.dp))
            val records = String.format(Locale.US, "%,d", source.recordCount)
            val status = sourceStatusLabel(source.status)
            val whenText = formatDateOnlyUnix(source.lastSuccessUnix)
            Text(
                text = "$records records · $status · last sync $whenText",
                style = MaterialTheme.typography.bodyMedium,
                color = RadarColors.Ink3,
            )
            if (source.errors.isNotEmpty()) {
                Spacer(Modifier.size(4.dp))
                source.errors.forEach { error ->
                    Text(
                        text = error,
                        style = MaterialTheme.typography.bodySmall,
                        color = RadarColors.Danger,
                    )
                }
            }
        }
        val url = source.sourceUrl.takeIf { isSafeHttpUrl(it) }
        if (url != null) {
            Spacer(Modifier.size(8.dp))
            val interaction = remember { MutableInteractionSource() }
            Text(
                text = "Source",
                style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                color = RadarColors.Green700,
                modifier = Modifier
                    .clip(RoundedCornerShape(8.dp))
                    .clickable(
                        interactionSource = interaction,
                        indication = null,
                        onClick = { onOpenSource(url) },
                    )
                    .padding(horizontal = 8.dp, vertical = 10.dp),
            )
        }
    }
}

private fun metaLine(meta: MetaResponse): String {
    val records = String.format(Locale.US, "%,d", meta.recordCount)
    val manifest = meta.manifestId?.takeIf { it.isNotBlank() } ?: "—"
    val status = meta.manifestStatus.ifBlank { "unknown" }
    return "$records records · manifest $manifest · $status"
}
