package site.recallradar.app.ui

import android.app.Activity
import android.content.Intent
import android.speech.RecognizerIntent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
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
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import site.recallradar.app.data.RecallRecord
import site.recallradar.app.ui.theme.RadarColors

private val SearchCategoryChips = listOf(
    null to "All",
    "Medicine" to categoryLabel("Medicine"),
    "Cosmetic" to categoryLabel("Cosmetic"),
    "Food" to categoryLabel("Food"),
    "Medical Devices" to categoryLabel("Medical Devices"),
)

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SearchSheet(
    vm: CheckViewModel,
    onClose: () -> Unit,
    onSelectRecord: (RecallRecord) -> Unit,
) {
    val speechLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.StartActivityForResult(),
    ) { result ->
        if (result.resultCode == Activity.RESULT_OK) {
            val text = result.data
                ?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)
                ?.firstOrNull()
            if (!text.isNullOrBlank()) {
                vm.onSearchQueryChange(text)
                vm.submitSearch()
            }
        }
    }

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
                    text = "Search recalls",
                    style = MaterialTheme.typography.titleLarge.copy(fontSize = 20.sp),
                    color = RadarColors.Ink,
                    modifier = Modifier.weight(1f),
                )
                WebIconButton(
                    onClick = onClose,
                    icon = WebIcon.X,
                    contentDescription = "Close search",
                    iconSize = 22.dp,
                )
            }
            Spacer(Modifier.size(8.dp))
            WebSearchField(
                value = vm.searchQuery,
                onValueChange = vm::onSearchQueryChange,
                modifier = Modifier.fillMaxWidth(),
                placeholder = "Search products or agencies",
                onSearch = vm::submitSearch,
                onMic = {
                    val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                        putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                        putExtra(RecognizerIntent.EXTRA_LANGUAGE, "en-SG")
                        putExtra(RecognizerIntent.EXTRA_PROMPT, "Say a product or agency name")
                    }
                    runCatching { speechLauncher.launch(intent) }
                },
                contentDescription = "Search recalls",
            )
            Spacer(Modifier.size(12.dp))
            FlowRow(
                horizontalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(8.dp),
                verticalArrangement = androidx.compose.foundation.layout.Arrangement.spacedBy(8.dp),
            ) {
                SearchCategoryChips.forEach { (code, label) ->
                    WebChip(
                        text = label,
                        selected = vm.searchCategory == code,
                        onClick = { vm.onSearchCategoryChange(code) },
                    )
                }
            }
            Spacer(Modifier.size(12.dp))

            Box(
                modifier = Modifier
                    .weight(1f)
                    .fillMaxWidth(),
            ) {
                when {
                    vm.searchLoading -> Text(
                        text = "Searching…",
                        style = MaterialTheme.typography.bodyMedium,
                        color = RadarColors.Ink2,
                    )
                    vm.searchError != null -> WebErrorCard(
                        message = vm.searchError.orEmpty(),
                        onRetry = vm::submitSearch,
                    )
                    vm.searchHasSearched && vm.searchResults.isEmpty() -> Text(
                        text = "No recalls match that search.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = RadarColors.Ink2,
                    )
                    vm.searchResults.isNotEmpty() -> Column(
                        modifier = Modifier
                            .fillMaxSize()
                            .verticalScroll(rememberScrollState()),
                    ) {
                        Surface(
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(18.dp),
                            color = RadarColors.Surface,
                        ) {
                            Column(modifier = Modifier.padding(horizontal = 20.dp, vertical = 2.dp)) {
                                vm.searchResults.forEachIndexed { index, record ->
                                    if (index > 0) WebDivider()
                                    RecallListRow(
                                        record = record,
                                        onClick = { onSelectRecord(record) },
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
