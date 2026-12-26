package site.recallradar.app.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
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
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.ColorFilter
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import java.util.Locale
import site.recallradar.app.R
import site.recallradar.app.data.CommunityEntry
import site.recallradar.app.ui.theme.RadarColors

private val CommunityCategoryChips = listOf(
    null to "All",
    "Medicine" to "Medicine",
    "Cosmetic" to "Cosmetics",
    "Food" to "Food",
    "Medical Devices" to "Devices",
)

private fun countryLabel(code: String): String = when (code) {
    "MY" -> "Malaysia"
    "PH" -> "Philippines"
    else -> "Singapore"
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun CommunityScreen(
    vm: CheckViewModel,
    onScanProduct: () -> Unit,
    onCheckProduct: (String) -> Unit,
    onHelp: () -> Unit,
) {
    LaunchedEffect(Unit) {
        if (!vm.communityHasLoaded) {
            vm.loadCommunity()
        }
    }

    val query = vm.communitySearch.trim().lowercase(Locale.US)
    val filtered = vm.communityEntries.filter { item ->
        query.isEmpty() ||
            item.productName.lowercase(Locale.US).contains(query) ||
            item.agency.lowercase(Locale.US).contains(query)
    }
    val ranked = rankCommunityEntries(filtered, vm.saved, vm.communitySort)
    val isAlerts = vm.communitySort == "alerts"
    val total = vm.communityEntries.sumOf { if (isAlerts) it.alerts else it.count }
    val countryName = countryLabel(vm.country)

    Box(
        modifier = Modifier.fillMaxSize(),
        contentAlignment = Alignment.TopCenter,
    ) {
        Image(
            painter = androidx.compose.ui.res.painterResource(R.drawable.web_sk_people),
            contentDescription = null,
            modifier = Modifier
                .align(Alignment.TopEnd)
                .offset(x = 60.dp, y = 40.dp)
                .size(190.dp)
                .alpha(0.10f),
            colorFilter = ColorFilter.tint(RadarColors.Green700),
        )
        Column(
            modifier = Modifier
                .widthIn(max = 560.dp)
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(start = 16.dp, end = 16.dp, top = 24.dp, bottom = 40.dp),
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.Bottom,
            ) {
                WebScreenTitle(text = "Community")
                val interaction = remember { MutableInteractionSource() }
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(8.dp))
                        .clickable(
                            interactionSource = interaction,
                            indication = null,
                            onClick = onHelp,
                        )
                        .padding(horizontal = 8.dp, vertical = 12.dp),
                ) {
                    Text(
                        text = "Help",
                        style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                        color = RadarColors.Ink2,
                    )
                }
            }
            Spacer(Modifier.size(8.dp))
            Text(
                text = "What people near you are checking. Anonymous counts, shared only if you allow it.",
                style = MaterialTheme.typography.bodyLarge,
                color = RadarColors.Ink2,
            )
            Spacer(Modifier.size(12.dp))
            val metaText = when {
                vm.communityLoading && vm.communityEntries.isEmpty() -> "Loading community scans…"
                vm.communityEntries.isEmpty() -> if (isAlerts) {
                    "No alerts shared yet in $countryName"
                } else {
                    "No scans yet in $countryName"
                }
                isAlerts -> {
                    val word = if (total == 1L) "alert" else "alerts"
                    val products = if (vm.communityEntries.size == 1) "product" else "products"
                    "$total $word shared across ${vm.communityEntries.size} $products in $countryName"
                }
                else -> {
                    val word = if (total == 1L) "scan" else "scans"
                    val products = if (vm.communityEntries.size == 1) "product" else "products"
                    "$total $word across ${vm.communityEntries.size} $products in $countryName"
                }
            }
            Text(
                text = metaText,
                style = MaterialTheme.typography.bodyMedium,
                color = RadarColors.Ink3,
            )

            Spacer(Modifier.size(12.dp))
            WebSegmented(
                options = listOf(
                    "foryou" to "For you",
                    "all" to "All",
                    "alerts" to "Most alerted",
                ),
                selected = vm.communitySort,
                onSelect = vm::updateCommunitySort,
                modifier = Modifier.fillMaxWidth(),
            )
            Spacer(Modifier.size(8.dp))
            val hint = when {
                !vm.communityCounts ->
                    "Anonymous counts are off. Turn them on in Settings to join community trends."
                isAlerts -> "Counted when someone shares an alert."
                vm.communitySort == "foryou" && vm.saved.isEmpty() ->
                    "Scan a product to personalise this list."
                vm.communitySort == "foryou" -> {
                    val n = vm.saved.size
                    "Personalised from your $n check${if (n == 1) "" else "s"}."
                }
                else -> ""
            }
            if (hint.isNotBlank()) {
                Text(
                    text = hint,
                    style = MaterialTheme.typography.bodySmall,
                    color = RadarColors.Ink3,
                )
            }

            Spacer(Modifier.size(16.dp))
            WebSearchField(
                value = vm.communitySearch,
                onValueChange = vm::updateCommunitySearch,
                modifier = Modifier.fillMaxWidth(),
                placeholder = "Search products or agencies",
                contentDescription = "Search community",
            )

            Spacer(Modifier.size(8.dp))
            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                CommunityCategoryChips.forEach { (code, label) ->
                    WebChip(
                        text = label,
                        selected = vm.selectedCategory == code,
                        onClick = { vm.setCommunityCategory(code) },
                    )
                }
            }

            Spacer(Modifier.size(12.dp))
            when {
                vm.communityLoading && vm.communityEntries.isEmpty() -> Text(
                    text = "Loading community scans…",
                    style = MaterialTheme.typography.bodyMedium,
                    color = RadarColors.Ink2,
                )
                vm.communityError != null && vm.communityEntries.isEmpty() -> WebErrorCard(
                    message = vm.communityError.orEmpty(),
                    onRetry = { vm.loadCommunity() },
                )
                ranked.isNotEmpty() -> Surface(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(18.dp),
                    color = RadarColors.Surface,
                ) {
                    Column(modifier = Modifier.padding(horizontal = 20.dp, vertical = 2.dp)) {
                        ranked.forEachIndexed { index, rankedEntry ->
                            if (index > 0) WebDivider()
                            CommunityRow(
                                rank = index + 1,
                                entry = rankedEntry.entry,
                                reason = rankedEntry.reason,
                                isAlerts = isAlerts,
                                onCheckProduct = onCheckProduct,
                            )
                        }
                    }
                }
                query.isNotEmpty() -> Text(
                    text = "Nothing matches that search.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = RadarColors.Ink2,
                )
                else -> CommunityEmptyCard(onScanProduct = onScanProduct)
            }
        }
    }
}

@Composable
private fun CommunityRow(
    rank: Int,
    entry: CommunityEntry,
    reason: String,
    isAlerts: Boolean,
    onCheckProduct: (String) -> Unit,
) {
    Row(
        modifier = Modifier.fillMaxWidth().padding(vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(
            modifier = Modifier
                .size(28.dp)
                .clip(CircleShape)
                .background(RadarColors.Green100),
            contentAlignment = Alignment.Center,
        ) {
            Text(
                text = rank.toString(),
                style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.SemiBold),
                color = RadarColors.Green700,
            )
        }
        Spacer(Modifier.width(12.dp))
        Column(modifier = Modifier.weight(1f)) {
            val interaction = remember { MutableInteractionSource() }
            Text(
                text = entry.productName,
                style = MaterialTheme.typography.bodyLarge.copy(
                    fontSize = 16.sp,
                    lineHeight = 21.sp,
                    fontWeight = FontWeight.SemiBold,
                    textDecoration = TextDecoration.Underline,
                ),
                color = RadarColors.Ink,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.clickable(
                    interactionSource = interaction,
                    indication = null,
                    onClick = { onCheckProduct(entry.productName) },
                ),
            )
            val detail = listOfNotNull(
                entry.agency.takeIf { it.isNotBlank() },
                entry.category.takeIf { it.isNotBlank() }?.let { categoryLabel(it) },
            ).joinToString(" · ")
            if (detail.isNotBlank()) {
                Spacer(Modifier.size(2.dp))
                Text(
                    text = detail,
                    style = MaterialTheme.typography.bodyMedium,
                    color = RadarColors.Ink3,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            if (reason.isNotBlank()) {
                Spacer(Modifier.size(2.dp))
                Text(
                    text = reason,
                    style = MaterialTheme.typography.bodySmall.copy(
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Medium,
                    ),
                    color = RadarColors.Green700,
                )
            }
        }
        Spacer(Modifier.width(8.dp))
        val number = if (isAlerts) entry.alerts else entry.count
        val word = if (isAlerts) {
            if (number == 1L) "alert" else "alerts"
        } else {
            if (number == 1L) "scan" else "scans"
        }
        Text(
            text = "$number $word",
            style = MaterialTheme.typography.bodySmall,
            color = RadarColors.Ink3,
        )
    }
}

@Composable
private fun CommunityEmptyCard(onScanProduct: () -> Unit) {
    Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(20.dp),
        color = RadarColors.Surface,
        border = androidx.compose.foundation.BorderStroke(1.dp, RadarColors.Line),
    ) {
        Column(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 32.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Image(
                painter = androidx.compose.ui.res.painterResource(R.drawable.web_sk_people),
                contentDescription = null,
                modifier = Modifier.size(120.dp).alpha(0.28f),
                colorFilter = ColorFilter.tint(RadarColors.Green700),
            )
            Text(
                text = "No scans yet",
                style = MaterialTheme.typography.headlineSmall,
                color = RadarColors.Ink,
            )
            Text(
                text = "Community trends appear as people scan. Counts are anonymous and optional — no account, no device ID.",
                style = MaterialTheme.typography.bodyMedium,
                color = RadarColors.Ink2,
                textAlign = TextAlign.Center,
            )
            WebButton(
                text = "Scan a product",
                onClick = onScanProduct,
                style = WebButtonStyle.SECONDARY,
            )
        }
    }
}
