package site.recallradar.app.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import site.recallradar.app.data.EvidencePassport
import site.recallradar.app.ui.theme.RadarColors

@Composable
fun PassportDialog(passport: EvidencePassport, onClose: () -> Unit) {
    val uriHandler = LocalUriHandler.current
    Dialog(onDismissRequest = onClose) {
        Surface(
            shape = RoundedCornerShape(24.dp),
            color = RadarColors.Surface,
            shadowElevation = 24.dp,
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .heightIn(max = 560.dp)
                    .verticalScroll(rememberScrollState())
                    .padding(24.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                Text(
                    text = "Evidence passport",
                    style = MaterialTheme.typography.titleLarge,
                    color = RadarColors.Ink,
                )
                Text(
                    text = "Hash-backed record of this check tied to the active manifest. It is not a guarantee that a product is safe.",
                    style = MaterialTheme.typography.bodySmall,
                    color = RadarColors.Ink2,
                )
                DetailLine("Code", passport.code)
                DetailLine("Verdict", passport.verdictLabel.ifBlank { passport.verdict })
                DetailLine("Manifest", passport.manifestId ?: "—")
                DetailLine("Manifest status", passport.manifestStatus ?: "—")
                DetailLine("Agencies", passport.agencies.joinToString(", "))
                DetailLine("Evidence records", passport.evidenceRecordIds.joinToString(", "))
                DetailLine("Rule version", passport.ruleVersion)
                DetailLine("Sign-off", passport.signoffStatus)
                if (passport.uncertainty.isNotBlank()) {
                    DetailLine("Limitations", passport.uncertainty)
                }
                val urls = passport.sourceUrls.filter { isSafeHttpUrl(it) }
                urls.forEach { url ->
                    WebButton(
                        text = "Open official source",
                        onClick = { runCatching { uriHandler.openUri(url) } },
                        style = WebButtonStyle.SECONDARY,
                        icon = WebIcon.External,
                    )
                }
                Row(
                    modifier = Modifier.fillMaxWidth().padding(top = 8.dp),
                    horizontalArrangement = Arrangement.End,
                ) {
                    WebButton(
                        text = "Close",
                        onClick = onClose,
                        style = WebButtonStyle.PRIMARY,
                    )
                }
            }
        }
    }
}

@Composable
private fun DetailLine(label: String, value: String) {
    if (value.isBlank()) return
    Column {
        Text(
            text = label,
            style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.SemiBold),
            color = RadarColors.Ink3,
        )
        Text(
            text = value,
            style = MaterialTheme.typography.bodyMedium,
            color = RadarColors.Ink,
        )
    }
}
