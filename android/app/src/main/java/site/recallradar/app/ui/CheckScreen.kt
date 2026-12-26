package site.recallradar.app.ui

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.PhotoCamera
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import java.util.Locale
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import site.recallradar.app.data.MatchResponse
import site.recallradar.app.data.PhotoReader
import site.recallradar.app.data.RecallRecord
import site.recallradar.app.ui.theme.verdictPalette

@OptIn(ExperimentalLayoutApi::class, ExperimentalMaterial3Api::class)
@Composable
fun CheckScreen(vm: CheckViewModel) {
    val ui = vm.ui
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    val photoPicker = rememberLauncherForActivityResult(
        ActivityResultContracts.PickVisualMedia(),
    ) { uri ->
        if (uri != null) {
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

    LazyColumn(
        modifier = Modifier.fillMaxSize(),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        item {
            ScreenHeader(
                title = "RecallRadar",
                subtitle = "Check a product against official ASEAN recall lists.",
            )
        }

        item {
            SectionCard {
                Text(
                    text = "Check a product",
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onSurface,
                )
                Spacer(Modifier.height(10.dp))
                OutlinedTextField(
                    value = ui.productName,
                    onValueChange = vm::onProductNameChange,
                    label = { Text("Product name") },
                    singleLine = true,
                    enabled = !ui.isLoading,
                    modifier = Modifier.fillMaxWidth(),
                )
                Spacer(Modifier.height(8.dp))
                OutlinedTextField(
                    value = ui.registrationNo,
                    onValueChange = vm::onRegistrationNoChange,
                    label = { Text("Registration / notification no. (optional)") },
                    singleLine = true,
                    enabled = !ui.isLoading,
                    modifier = Modifier.fillMaxWidth(),
                )
                Spacer(Modifier.height(8.dp))
                OutlinedTextField(
                    value = ui.batchNo,
                    onValueChange = vm::onBatchNoChange,
                    label = { Text("Batch no. (optional)") },
                    singleLine = true,
                    enabled = !ui.isLoading,
                    modifier = Modifier.fillMaxWidth(),
                )
                Spacer(Modifier.height(12.dp))
                OutlinedButton(
                    onClick = {
                        photoPicker.launch(
                            PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly),
                        )
                    },
                    enabled = !ui.isExtracting && !ui.isLoading,
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    if (ui.isExtracting) {
                        CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                        Spacer(Modifier.width(8.dp))
                        Text("Reading label…")
                    } else {
                        Icon(
                            imageVector = Icons.Outlined.PhotoCamera,
                            contentDescription = null,
                            modifier = Modifier.size(18.dp),
                        )
                        Spacer(Modifier.width(8.dp))
                        Text("Scan product label")
                    }
                }
                ui.extractionNotice?.let { notice ->
                    Spacer(Modifier.height(8.dp))
                    Text(
                        text = notice,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                Spacer(Modifier.height(12.dp))
                Text(
                    text = "Response language",
                    style = MaterialTheme.typography.labelMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Spacer(Modifier.height(4.dp))
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(2.dp),
                ) {
                    LanguageOptions.forEach { option ->
                        FilterChip(
                            selected = ui.lang == option.code,
                            onClick = { vm.onLanguageChange(option.code) },
                            label = { Text(option.label) },
                            enabled = !ui.isLoading,
                        )
                    }
                }
                Spacer(Modifier.height(12.dp))
                Button(
                    onClick = vm::submit,
                    enabled = !ui.isLoading && !ui.isExtracting,
                    modifier = Modifier.fillMaxWidth().height(52.dp),
                ) {
                    if (ui.isLoading) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(20.dp),
                            strokeWidth = 2.dp,
                            color = MaterialTheme.colorScheme.onPrimary,
                        )
                        Spacer(Modifier.width(8.dp))
                        Text("Checking…")
                    } else {
                        Text("Check against official lists")
                    }
                }
                Spacer(Modifier.height(8.dp))
                Text(
                    text = "Label photos are sent to the RecallRadar server for field reading. Review the details before checking.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }

        ui.error?.let { message ->
            item { ErrorCard(message) }
        }

        ui.result?.let { result ->
            item { ResultSection(response = result, lang = ui.lang) }
        }

        item {
            Text(
                text = "No account, no ads, no tracking. Checks you run are saved only on this device.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}

@Composable
private fun ResultSection(response: MatchResponse, lang: String) {
    val palette = verdictPalette(response.verdict)
    val record = response.matchedRecord
    val summary = response.plainLanguageSummary.ifBlank {
        record?.plainLanguageSummary?.forLang(lang).orEmpty()
    }

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Surface(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(20.dp),
            color = palette.container,
            border = BorderStroke(1.dp, palette.border),
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    VerdictPill(verdict = response.verdict, label = response.verdict.name.replace('_', ' '))
                }
                Text(
                    text = response.verdictLabel,
                    style = MaterialTheme.typography.titleLarge,
                    color = palette.content,
                )
                Text(
                    text = response.guardrailNotice,
                    style = MaterialTheme.typography.bodyMedium,
                    color = palette.content,
                )
                if (summary.isNotBlank()) {
                    HorizontalDivider(color = palette.border)
                    Text(
                        text = summary,
                        style = MaterialTheme.typography.bodyLarge,
                        color = palette.content,
                    )
                }
            }
        }

        if (record != null) {
            MatchedRecordCard(record = record, lang = lang)
        }

        val steps = response.reportingSteps.ifEmpty { record?.reportingSteps.orEmpty() }
        if (steps.isNotEmpty()) {
            SectionCard {
                Text(
                    text = "What to do next",
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onSurface,
                )
                Spacer(Modifier.height(6.dp))
                steps.forEachIndexed { index, step ->
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp),
                        verticalAlignment = Alignment.Top,
                    ) {
                        Text(
                            text = "${index + 1}.",
                            style = MaterialTheme.typography.bodyMedium,
                            fontWeight = FontWeight.SemiBold,
                            color = MaterialTheme.colorScheme.primary,
                            modifier = Modifier.width(22.dp),
                        )
                        Text(
                            text = step,
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurface,
                            modifier = Modifier.weight(1f),
                        )
                    }
                }
            }
        }

        val score = String.format(Locale.US, "%.2f", response.finalScore)
        val manifest = response.manifestId?.takeIf { it.isNotBlank() } ?: "not reported"
        Text(
            text = "Match score $score (similarity, not a safety rating) · Manifest $manifest",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}

@Composable
private fun MatchedRecordCard(record: RecallRecord, lang: String) {
    SectionCard {
        Text(
            text = "Official recall record",
            style = MaterialTheme.typography.titleMedium,
            color = MaterialTheme.colorScheme.onSurface,
        )
        Spacer(Modifier.height(6.dp))
        DetailRow("Product", record.productName)
        DetailRow("Brand", record.brand)
        DetailRow("Agency", record.agency)
        DetailRow("Country", record.countryCode)
        DetailRow("Category", record.category)
        DetailRow("Registration", record.registrationNo)
        DetailRow("Batch", record.batchNo)
        DetailRow("Hazard", record.hazardSubstance)
        DetailRow("Warning level", record.warningLevel)
        DetailRow("Notice date", record.recallDate)

        val localized = record.plainLanguageSummary.forLang(lang)
        if (localized.isNotBlank()) {
            Spacer(Modifier.height(8.dp))
            Text(
                text = localized,
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurface,
            )
        }

        Spacer(Modifier.height(10.dp))
        ExternalLinkButton(url = record.officialSourceUrl, label = "Open official notice")

        val provenance = record.provenance
        if (provenance != null) {
            Spacer(Modifier.height(10.dp))
            HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
            Spacer(Modifier.height(8.dp))
            DetailRow("Record ID", record.id)
            DetailRow("Source", provenance.sourceId)
            DetailRow("Snapshot", provenance.snapshotId)
            DetailRow("Retrieved", provenance.retrievedAt)
            DetailRow("Parser", provenance.parserVersion)
            DetailRow("Record hash", provenance.recordSha256.take(16).let { if (it.isBlank()) null else "$it…" })
        }
    }
}
