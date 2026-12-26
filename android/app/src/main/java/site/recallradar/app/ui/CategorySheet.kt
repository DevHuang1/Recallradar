package site.recallradar.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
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
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import site.recallradar.app.data.RecallRecord
import site.recallradar.app.ui.theme.RadarColors

@Composable
fun CategorySheet(
    category: String,
    recalls: List<RecallRecord>,
    loading: Boolean,
    error: String?,
    onClose: () -> Unit,
    onRetry: () -> Unit,
    onSeeAll: () -> Unit,
    onShowAllCategories: () -> Unit,
    onSelectRecord: (RecallRecord) -> Unit,
) {
    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .fillMaxHeight(0.8f)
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
                    text = "${categoryLabel(category)} recalls",
                    style = MaterialTheme.typography.titleLarge.copy(fontSize = 20.sp),
                    color = RadarColors.Ink,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f),
                )
                WebIconButton(
                    onClick = onClose,
                    icon = WebIcon.X,
                    contentDescription = "Close category",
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
                    text = "Official recalls in this category. Tap one to check it.",
                    style = MaterialTheme.typography.bodySmall,
                    color = RadarColors.Ink3,
                )
                Spacer(Modifier.size(10.dp))

                when {
                    loading -> Text(
                        text = "Loading recalls…",
                        style = MaterialTheme.typography.bodyMedium,
                        color = RadarColors.Ink2,
                        modifier = Modifier.padding(vertical = 8.dp),
                    )
                    error != null -> WebErrorCard(
                        message = error,
                        onRetry = onRetry,
                    )
                    recalls.isEmpty() -> Text(
                        text = "No official recalls in this category yet.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = RadarColors.Ink2,
                        modifier = Modifier.padding(vertical = 8.dp),
                    )
                    else -> {
                        Text(
                            text = "${recalls.size} official recalls",
                            style = MaterialTheme.typography.bodyMedium,
                            color = RadarColors.Ink2,
                            modifier = Modifier.padding(bottom = 8.dp),
                        )
                        Surface(
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(18.dp),
                            color = RadarColors.Surface,
                        ) {
                            Column(modifier = Modifier.padding(horizontal = 20.dp, vertical = 2.dp)) {
                                recalls.forEachIndexed { index, record ->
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

                Spacer(Modifier.size(16.dp))
                WebButton(
                    text = "See all recalls",
                    onClick = onSeeAll,
                    style = WebButtonStyle.SECONDARY,
                    fillWidth = true,
                )
                Spacer(Modifier.size(8.dp))
                WebButton(
                    text = "Show all categories",
                    onClick = onShowAllCategories,
                    style = WebButtonStyle.QUIET,
                    fillWidth = true,
                )
            }
        }
    }
}
