package site.recallradar.app.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import site.recallradar.app.data.AssistantBlock
import site.recallradar.app.ui.theme.RadarColors

@Composable
fun AssistantSheet(vm: CheckViewModel, onClose: () -> Unit, onHelp: () -> Unit = {}) {
    var input by rememberSaveable { mutableStateOf("") }
    val messages = vm.assistantMessages
    val sending = vm.assistantSending
    val listState = rememberLazyListState()
    val inputInteraction = remember { MutableInteractionSource() }

    LaunchedEffect(messages.size, sending) {
        if (messages.isNotEmpty()) {
            val target = messages.lastIndex + if (sending) 1 else 0
            listState.animateScrollToItem(target)
        }
    }

    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .fillMaxHeight(0.92f)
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
                    text = "Ask RecallRadar",
                    style = MaterialTheme.typography.titleLarge.copy(fontSize = 20.sp),
                    color = RadarColors.Ink,
                    modifier = Modifier.weight(1f),
                )
                WebButton(
                    text = "Help",
                    onClick = onHelp,
                    style = WebButtonStyle.QUIET,
                )
                WebIconButton(
                    onClick = onClose,
                    icon = WebIcon.X,
                    contentDescription = "Close assistant",
                    iconSize = 22.dp,
                )
            }

            Text(
                text = "RecallRadar only. No personal questions.",
                style = MaterialTheme.typography.bodySmall,
                color = RadarColors.Ink3,
                modifier = Modifier.padding(bottom = 8.dp),
            )

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                assistantSuggestionPrompts(vm.assistantShareContext && vm.saved.isNotEmpty()).forEach { prompt ->
                    WebChip(
                        text = prompt,
                        selected = false,
                        onClick = { vm.sendAssistant(prompt) },
                        enabled = !sending,
                    )
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth().padding(top = 8.dp, bottom = 4.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    text = "Include up to 8 recent saved checks as context",
                    style = MaterialTheme.typography.bodySmall,
                    color = RadarColors.Ink3,
                    modifier = Modifier.weight(1f),
                )
                WebSwitch(
                    checked = vm.assistantShareContext,
                    onCheckedChange = vm::updateAssistantShareContext,
                    enabled = !sending,
                )
            }

            Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
                if (messages.isEmpty() && !sending) {
                    Text(
                        text = "Ask about a product, a category, or what a result means. Answers come from the RecallRadar API with its scope and safety guardrails.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = RadarColors.Ink2,
                        modifier = Modifier.padding(top = 12.dp, end = 24.dp),
                    )
                } else {
                    LazyColumn(
                        modifier = Modifier.fillMaxSize(),
                        state = listState,
                        contentPadding = PaddingValues(vertical = 4.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        items(messages, key = { it.id }) { message ->
                            AssistantMessageBubble(message)
                        }
                        if (sending) {
                            item(key = "thinking") { ThinkingRow() }
                        }
                    }
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .height(46.dp)
                        .clip(CircleShape)
                        .background(RadarColors.Surface)
                        .border(1.dp, RadarColors.LineStrong, CircleShape)
                        .padding(horizontal = 16.dp),
                    contentAlignment = Alignment.CenterStart,
                ) {
                    if (input.isEmpty()) {
                        Text(
                            text = "Ask RecallRadar",
                            style = MaterialTheme.typography.bodyLarge.copy(fontSize = 16.sp),
                            color = RadarColors.Ink3,
                            maxLines = 1,
                        )
                    }
                    BasicTextField(
                        value = input,
                        onValueChange = { input = clampAssistantInput(it) },
                        singleLine = true,
                        enabled = !sending,
                        textStyle = TextStyle(
                            fontFamily = FontFamily.SansSerif,
                            fontSize = 16.sp,
                            color = RadarColors.Ink,
                        ),
                        cursorBrush = SolidColor(RadarColors.Green600),
                        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send),
                        keyboardActions = KeyboardActions(
                            onSend = {
                                val text = input.trim()
                                if (text.isNotEmpty() && !sending) {
                                    input = ""
                                    vm.sendAssistant(text)
                                }
                            },
                        ),
                        interactionSource = inputInteraction,
                        modifier = Modifier.fillMaxWidth(),
                    )
                }
                Spacer(Modifier.width(8.dp))
                WebIconButton(
                    onClick = {
                        val text = input.trim()
                        if (text.isNotEmpty() && !sending) {
                            input = ""
                            vm.sendAssistant(text)
                        }
                    },
                    icon = WebIcon.ChevronRight,
                    contentDescription = "Send message",
                    tint = Color.White,
                    background = RadarColors.Green600,
                    size = 46.dp,
                    iconSize = 20.dp,
                    enabled = !sending && input.isNotBlank(),
                )
            }
        }
    }
}

@Composable
private fun AssistantMessageBubble(message: AssistantMessage) {
    if (message.isUser) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.End,
        ) {
            Surface(
                modifier = Modifier.widthIn(max = 300.dp),
                shape = RoundedCornerShape(16.dp, 16.dp, 5.dp, 16.dp),
                color = RadarColors.Green700,
            ) {
                Text(
                    text = message.blocks.firstOrNull()?.text.orEmpty(),
                    style = MaterialTheme.typography.bodyMedium.copy(lineHeight = 20.sp),
                    color = Color.White,
                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                )
            }
        }
        return
    }

    Column(
        modifier = Modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        message.error?.let { error ->
            Surface(
                shape = RoundedCornerShape(16.dp, 16.dp, 16.dp, 5.dp),
                color = RadarColors.DangerSoft,
                border = BorderStroke(1.dp, RadarColors.DangerLine),
            ) {
                Text(
                    text = error,
                    style = MaterialTheme.typography.bodyMedium.copy(lineHeight = 20.sp),
                    color = RadarColors.Danger,
                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                )
            }
        }

        message.blocks.forEach { block ->
            when (block.type) {
                "text" -> if (!block.text.isNullOrBlank()) {
                    Row(modifier = Modifier.fillMaxWidth()) {
                        Surface(
                            modifier = Modifier.widthIn(max = 310.dp),
                            shape = RoundedCornerShape(16.dp, 16.dp, 16.dp, 5.dp),
                            color = RadarColors.AssistantBot,
                        ) {
                            Text(
                                text = block.text,
                                style = MaterialTheme.typography.bodyMedium.copy(lineHeight = 20.sp),
                                color = RadarColors.Ink,
                                modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                            )
                        }
                    }
                }

                "card" -> AssistantCard(block)
            }
        }

        if (message.error == null && !message.source.isNullOrBlank()) {
            Text(
                text = "Source: ${assistantSourceLabel(message.source)}",
                style = MaterialTheme.typography.bodySmall,
                color = RadarColors.Ink3,
                modifier = Modifier.padding(start = 4.dp),
            )
        }
    }
}

@Composable
private fun AssistantCard(block: AssistantBlock) {
    val (background, border) = when (block.tone) {
        "danger" -> RadarColors.DangerSoft to RadarColors.DangerLine
        "warn" -> RadarColors.WarnSoft to RadarColors.WarnLine
        else -> RadarColors.Surface to RadarColors.Line
    }
    Surface(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(14.dp),
        color = background,
        border = BorderStroke(1.dp, border),
    ) {
        Column(modifier = Modifier.padding(16.dp)) {
            if (!block.title.isNullOrBlank()) {
                Text(
                    text = block.title,
                    style = MaterialTheme.typography.bodyLarge.copy(
                        fontSize = 16.sp,
                        fontWeight = FontWeight.SemiBold,
                    ),
                    color = RadarColors.Ink,
                )
                Spacer(Modifier.size(4.dp))
            }
            if (!block.body.isNullOrBlank()) {
                Text(
                    text = block.body,
                    style = MaterialTheme.typography.bodyMedium,
                    color = RadarColors.Ink2,
                )
            }
        }
    }
}

@Composable
private fun ThinkingRow() {
    Row(
        modifier = Modifier.fillMaxWidth().padding(start = 4.dp, top = 2.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        CircularProgressIndicator(
            modifier = Modifier.size(18.dp),
            strokeWidth = 2.dp,
            color = RadarColors.Green700,
        )
        Spacer(Modifier.width(8.dp))
        Text(
            text = "Thinking…",
            style = MaterialTheme.typography.bodyMedium,
            color = RadarColors.Ink2,
        )
    }
}
