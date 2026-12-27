package site.recallradar.app.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import site.recallradar.app.R
import site.recallradar.app.ui.theme.RadarColors

private val CanDoBullets = listOf(
    "Check a product by typing its name, registration number, or batch number — or scan a label photo.",
    "Ask the RecallRadar assistant about recalls, labels, or what a result means.",
    "See which official sources are fresh or stale on the Sources page.",
    "Save checks on your device for later, with no account needed.",
)

private val PrivacyBullets = listOf(
    "No accounts, no trackers, no device ID.",
    "Scans, alerts, preferences, share history, assistant memory and privacy choices stay on this device. Clear all my data removes them.",
    "In the Android app, saved checks and app preferences stay in app storage on your device and are removed when you clear history or uninstall the app.",
    "Label photos and message text you submit are processed on this server. When an external AI provider is configured, the photo or text is sent to that provider for that request only. Do not submit identity documents or sensitive personal information.",
    "Server storage: anonymous counts, anonymous app-page rating totals, community flags, reports, hash-backed evidence passports and audit events are stored on the server. Server logs keep request paths and timing. Raw audio is not stored.",
    "In the Android app, an assistant question includes the selected language. Recent saved checks are sent only when you turn on the context switch, which is off by default; chat stays in memory only.",
    "Anonymous counts are optional. If you allow them, only the product, category, country and action are counted. Change this anytime in Settings.",
    "Community totals are anonymous counts only — never your chat or personal data.",
    "Microphone: the mic opens only when you tap it. Speech recognition uses your browser or operating system service and may send audio to that vendor's speech service. RecallRadar does not receive or store your audio; only the transcript in the text box is sent when you search or check. Tap the mic again or leave the page to stop.",
    "Read aloud uses your device's speech voice. RecallRadar does not receive a separate recording.",
    "You can clear local data, turn optional anonymous counts on or off, and choose not to submit photos, messages, reports, or assistant questions.",
    "Android voice input: microphone buttons open your device's speech recognition service only when you tap them. That service may send audio to its provider; RecallRadar does not request microphone permission or store your audio.",
    "Android camera and photos: camera captures stay in app-private cache only until processed and are then deleted; uploaded label photos are re-encoded as JPEG without EXIF/GPS metadata. Evidence passports are created only when you tap Create evidence passport.",
    "RecallRadar is a general-audience public information tool and is not directed at children.",
)

private val TermsBullets = listOf(
    "RecallRadar restates official notices to help you check quickly. It is not medical advice.",
    "RecallRadar is actively improving, with expanding label coverage, translation review and field testing.",
    "“Not on the synced lists” means no match was found in the snapshots we hold. It is not a guarantee that a product is safe or genuine.",
    "Always open the official source linked in a result before acting.",
    "For suspected poisoning or urgent medical concerns, contact local emergency or health services.",
    "AI output can be wrong or incomplete and is never official recall evidence. Review extracted fields and confirm them against the official notice.",
    "Do not misuse the service, disrupt it, attempt unauthorised access, or submit unlawful, abusive, or sensitive content.",
    "Official notices, agency websites, and third-party services are controlled by their own operators and may change without notice.",
    "RecallRadar software is licensed under the MIT License. Official notices, agency names, logos, and trademarks belong to their respective owners.",
    "The service is provided as-is for public information.",
    "We may update this document as the service changes; the date above shows the latest revision.",
)

private val ContactBullets = listOf(
    "Privacy questions or data requests: use the contact point shared with your test invitation.",
    "Questions about these terms: use the contact point shared with your test invitation.",
)

@Composable
fun AboutScreen(onBack: () -> Unit) {
    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(RadarColors.Paper)
            .statusBarsPadding()
            .navigationBarsPadding(),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Image(
                painter = painterResource(R.drawable.web_logo),
                contentDescription = null,
                modifier = Modifier.height(32.dp),
                contentScale = ContentScale.Fit,
            )
            Spacer(Modifier.width(6.dp))
            Text(
                text = "RecallRadar",
                style = MaterialTheme.typography.titleLarge.copy(
                    fontSize = 19.sp,
                    lineHeight = 24.sp,
                    fontWeight = FontWeight.SemiBold,
                    letterSpacing = (-0.3).sp,
                ),
                color = RadarColors.Ink,
                modifier = Modifier.weight(1f),
            )
            WebButton(
                text = "Back",
                onClick = onBack,
                style = WebButtonStyle.QUIET,
            )
        }
        WebDivider()
        Box(
            modifier = Modifier.fillMaxSize(),
            contentAlignment = Alignment.TopCenter,
        ) {
            Column(
                modifier = Modifier
                    .widthIn(max = 640.dp)
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState())
                    .padding(start = 16.dp, end = 16.dp, top = 24.dp, bottom = 64.dp),
            ) {
                WebScreenTitle(text = "About RecallRadar")
                Spacer(Modifier.height(12.dp))
                DocParagraph(
                    "RecallRadar helps families check food, medicine and cosmetics against official recall lists from ASEAN regulators. Type the name on the package or scan the label. Every answer shows the agency, a link to the official notice, and the snapshot it came from.",
                )
                DocParagraph(
                    "Our goal is simple: make official safety information easy to check in seconds, in the language you use every day, without accounts or tracking.",
                )
                DocParagraph(
                    "RecallRadar is free to use, works offline after first load on the web, and is also available as a native Android app.",
                )

                DocHeading("How it works")
                DocParagraph(
                    "Label photos are read into structured fields. A deterministic match compares those fields with snapshots of official notices. The model never decides whether a product is safe, and it cannot invent a recall.",
                )
                DocParagraph(
                    "When enabled by the operator, an external AI provider may read label photos or route assistant questions; AI output is never stored as recall evidence.",
                )
                DocParagraph(
                    "Every result points back to the official notice and the snapshot it came from, so you can verify the answer yourself. Sources, freshness, and limitations are always visible.",
                )

                DocHeading("What you can do")
                DocBullets(CanDoBullets)

                DocHeading("Privacy")
                Text(
                    text = "Last updated: 26 December 2026",
                    style = MaterialTheme.typography.bodySmall,
                    color = RadarColors.Ink3,
                    modifier = Modifier.padding(bottom = 12.dp),
                )
                DocBullets(PrivacyBullets)

                DocHeading("Terms")
                DocBullets(TermsBullets)

                DocHeading("Artwork")
                DocParagraph(
                    "The logo, launcher icon, icons and pencil sketches are original to this project. The interface uses the platform typeface so English, Malay, Mandarin and Tagalog stay legible without a download.",
                )
                DocParagraph(
                    "No third-party stock photos, icon packs, or UI templates are bundled in the web interface or the Android app. The RecallRadar logo, launcher icon, icon sprite, pencil sketches and illustrations were created for this project. Evaluation label photographs remain third-party test fixtures under their own licences and are not shipped as app artwork.",
                )

                DocHeading("Contact")
                DocBullets(ContactBullets)
            }
        }
    }
}

@Composable
private fun DocHeading(text: String) {
    Text(
        text = text,
        style = MaterialTheme.typography.headlineSmall,
        color = RadarColors.Ink,
        modifier = Modifier.padding(top = 32.dp, bottom = 12.dp),
    )
}

@Composable
private fun DocParagraph(text: String) {
    Text(
        text = text,
        style = MaterialTheme.typography.bodyLarge,
        color = RadarColors.Ink2,
        modifier = Modifier.padding(bottom = 12.dp),
    )
}

@Composable
private fun DocBullets(items: List<String>) {
    Column(modifier = Modifier.fillMaxWidth()) {
        items.forEach { item ->
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 8.dp),
                verticalAlignment = Alignment.Top,
            ) {
                Text(
                    text = "•",
                    style = MaterialTheme.typography.bodyLarge,
                    color = RadarColors.Ink2,
                    modifier = Modifier.width(18.dp),
                )
                Text(
                    text = item,
                    style = MaterialTheme.typography.bodyLarge,
                    color = RadarColors.Ink2,
                    modifier = Modifier.weight(1f),
                )
            }
        }
    }
}
