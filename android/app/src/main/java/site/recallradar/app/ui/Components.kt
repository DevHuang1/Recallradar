package site.recallradar.app.ui

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsFocusedAsState
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import site.recallradar.app.R
import site.recallradar.app.ui.theme.RadarColors

/** Drawables derived from the web app's original assets (frontend/assets). */
enum class WebIcon(val res: Int) {
    Scan(R.drawable.web_ic_scan),
    Camera(R.drawable.web_ic_camera),
    Image(R.drawable.web_ic_image),
    Search(R.drawable.web_ic_search),
    X(R.drawable.web_ic_x),
    Sparkle(R.drawable.web_ic_sparkle),
    Info(R.drawable.web_ic_info),
    Settings(R.drawable.web_ic_settings),
    Sliders(R.drawable.web_ic_sliders),
    Globe(R.drawable.web_ic_globe),
    User(R.drawable.web_ic_user),
    Users(R.drawable.web_ic_users),
    Bell(R.drawable.web_ic_bell),
    Alert(R.drawable.web_ic_alert),
    External(R.drawable.web_ic_external),
    Share(R.drawable.web_ic_share),
    Speaker(R.drawable.web_ic_speaker),
    ChevronRight(R.drawable.web_ic_chevron_right),
    Unverified(R.drawable.web_ic_unverified),
    Check(R.drawable.web_ic_check),
    Trash(R.drawable.web_ic_trash),
    Clock(R.drawable.web_ic_clock),
    Bookmark(R.drawable.web_ic_bookmark),
    Mic(R.drawable.web_ic_mic),
    Plus(R.drawable.web_ic_plus),
}

@Composable
fun WebIcon(
    icon: WebIcon,
    contentDescription: String?,
    modifier: Modifier = Modifier,
    tint: Color = RadarColors.Ink2,
    size: Dp = 24.dp,
    alpha: Float = 1f,
) {
    Icon(
        painter = painterResource(icon.res),
        contentDescription = contentDescription,
        tint = tint,
        modifier = modifier.size(size).alpha(alpha),
    )
}

enum class WebButtonStyle { PRIMARY, SECONDARY, QUIET, DANGER }

@Composable
fun WebButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    style: WebButtonStyle = WebButtonStyle.PRIMARY,
    enabled: Boolean = true,
    loading: Boolean = false,
    icon: WebIcon? = null,
    fillWidth: Boolean = false,
) {
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val scale by animateFloatAsState(
        targetValue = if (pressed && enabled && !loading) 0.985f else 1f,
        label = "webButtonScale",
    )
    val background = when (style) {
        WebButtonStyle.PRIMARY -> RadarColors.Green600
        WebButtonStyle.SECONDARY -> RadarColors.SecondaryBackground
        WebButtonStyle.QUIET -> Color.Transparent
        WebButtonStyle.DANGER -> RadarColors.Danger
    }
    val foreground = when (style) {
        WebButtonStyle.PRIMARY, WebButtonStyle.DANGER -> Color.White
        WebButtonStyle.SECONDARY -> RadarColors.Ink
        WebButtonStyle.QUIET -> RadarColors.Green700
    }
    val minHeight = if (style == WebButtonStyle.QUIET) 44.dp else 52.dp
    val horizontalPadding = if (style == WebButtonStyle.QUIET) 12.dp else 24.dp
    val contentAlpha = when {
        !enabled -> 0.45f
        loading -> 0.82f
        else -> 1f
    }

    Row(
        modifier = modifier
            .then(if (fillWidth) Modifier.fillMaxWidth() else Modifier)
            .heightIn(min = minHeight)
            .graphicsLayer {
                scaleX = scale
                scaleY = scale
                alpha = contentAlpha
            }
            .clip(CircleShape)
            .background(background)
            .clickable(
                interactionSource = interaction,
                indication = null,
                enabled = enabled && !loading,
                onClick = onClick,
            )
            .padding(horizontal = horizontalPadding),
        horizontalArrangement = Arrangement.Center,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (loading) {
            CircularProgressIndicator(
                modifier = Modifier.size(18.dp),
                strokeWidth = 2.dp,
                color = if (style == WebButtonStyle.PRIMARY || style == WebButtonStyle.DANGER) {
                    Color.White
                } else {
                    RadarColors.Green700
                },
            )
            Spacer(Modifier.width(8.dp))
        } else if (icon != null) {
            WebIcon(icon = icon, contentDescription = null, tint = foreground, size = 20.dp)
            Spacer(Modifier.width(8.dp))
        }
        Text(
            text = text,
            style = MaterialTheme.typography.labelLarge,
            color = foreground,
        )
    }
}

@Composable
fun WebIconButton(
    onClick: () -> Unit,
    icon: WebIcon,
    contentDescription: String,
    modifier: Modifier = Modifier,
    tint: Color = RadarColors.Ink2,
    background: Color = Color.Transparent,
    size: Dp = 44.dp,
    iconSize: Dp = 24.dp,
    enabled: Boolean = true,
) {
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val isTransparent = background == Color.Transparent
    val currentBackground = when {
        pressed && isTransparent -> RadarColors.Green100
        else -> background
    }
    val currentTint = when {
        pressed && isTransparent -> RadarColors.Green700
        else -> tint
    }
    Box(
        modifier = modifier
            .size(size)
            .alpha(if (enabled) 1f else 0.45f)
            .clip(CircleShape)
            .background(currentBackground)
            .clickable(
                interactionSource = interaction,
                indication = null,
                enabled = enabled,
                onClick = onClick,
            )
            .semantics { this.contentDescription = contentDescription },
        contentAlignment = Alignment.Center,
    ) {
        WebIcon(icon = icon, contentDescription = null, tint = currentTint, size = iconSize)
    }
}

@Composable
fun WebFilterButton(
    onClick: () -> Unit,
    contentDescription: String,
    modifier: Modifier = Modifier,
    icon: WebIcon = WebIcon.Sliders,
) {
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    Box(
        modifier = modifier
            .size(52.dp)
            .clip(RoundedCornerShape(12.dp))
            .background(if (pressed) RadarColors.Green700 else RadarColors.Green600)
            .clickable(
                interactionSource = interaction,
                indication = null,
                onClick = onClick,
            )
            .semantics { this.contentDescription = contentDescription },
        contentAlignment = Alignment.Center,
    ) {
        WebIcon(icon = icon, contentDescription = null, tint = Color.White, size = 22.dp)
    }
}

@Composable
fun WebSearchField(
    value: String,
    onValueChange: (String) -> Unit,
    modifier: Modifier = Modifier,
    placeholder: String = "Search",
    onSearch: () -> Unit = {},
    onMic: (() -> Unit)? = null,
    enabled: Boolean = true,
    contentDescription: String = "Search recalls",
) {
    val interaction = remember { MutableInteractionSource() }
    val focused by interaction.collectIsFocusedAsState()
    Row(
        modifier = modifier
            .height(52.dp)
            .clip(RoundedCornerShape(12.dp))
            .background(RadarColors.SecondaryBackground)
            .then(
                if (focused) {
                    Modifier.border(2.dp, RadarColors.Green600, RoundedCornerShape(12.dp))
                } else {
                    Modifier.border(1.dp, RadarColors.Line, RoundedCornerShape(12.dp))
                },
            )
            .padding(start = 12.dp, end = 2.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        WebIcon(WebIcon.Search, contentDescription = null, tint = RadarColors.Ink3, size = 20.dp)
        Spacer(Modifier.width(8.dp))
        Box(modifier = Modifier.weight(1f), contentAlignment = Alignment.CenterStart) {
            if (value.isEmpty()) {
                Text(
                    text = placeholder,
                    style = MaterialTheme.typography.bodyLarge,
                    color = RadarColors.Ink3,
                    maxLines = 1,
                )
            }
            BasicTextField(
                value = value,
                onValueChange = onValueChange,
                singleLine = true,
                enabled = enabled,
                textStyle = TextStyle(
                    fontFamily = FontFamily.SansSerif,
                    fontSize = 16.sp,
                    color = RadarColors.Ink,
                ),
                cursorBrush = SolidColor(RadarColors.Green600),
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                keyboardActions = KeyboardActions(onSearch = { onSearch() }),
                interactionSource = interaction,
                modifier = Modifier
                    .fillMaxWidth()
                    .semantics { this.contentDescription = contentDescription },
            )
        }
        if (value.isNotEmpty()) {
            WebIconButton(
                onClick = { onValueChange("") },
                icon = WebIcon.X,
                contentDescription = "Clear search",
                tint = RadarColors.Ink3,
                size = 40.dp,
                iconSize = 18.dp,
            )
        } else if (onMic != null) {
            WebIconButton(
                onClick = onMic,
                icon = WebIcon.Mic,
                contentDescription = "Search by voice",
                tint = RadarColors.Ink2,
                size = 44.dp,
                iconSize = 22.dp,
                enabled = enabled,
            )
        }
    }
}

@Composable
fun WebField(
    label: String,
    value: String,
    onValueChange: (String) -> Unit,
    placeholder: String,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    onMic: (() -> Unit)? = null,
    imeAction: ImeAction = ImeAction.Next,
    keyboardActions: KeyboardActions = KeyboardActions.Default,
) {
    val interaction = remember { MutableInteractionSource() }
    val focused by interaction.collectIsFocusedAsState()
    Column(modifier = modifier) {
        Text(
            text = label,
            style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
            color = RadarColors.Ink,
            modifier = Modifier.padding(bottom = 8.dp),
        )
        BasicTextField(
            value = value,
            onValueChange = onValueChange,
            singleLine = true,
            enabled = enabled,
            textStyle = TextStyle(
                fontFamily = FontFamily.SansSerif,
                fontSize = 16.sp,
                lineHeight = 22.sp,
                color = RadarColors.Ink,
            ),
            cursorBrush = SolidColor(RadarColors.Green600),
            keyboardOptions = KeyboardOptions(imeAction = imeAction),
            keyboardActions = keyboardActions,
            interactionSource = interaction,
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(min = 52.dp)
                .clip(RoundedCornerShape(14.dp))
                .background(RadarColors.Surface)
                .border(
                    width = if (focused) 2.dp else 1.dp,
                    color = if (focused) RadarColors.Green600 else RadarColors.LineStrong,
                    shape = RoundedCornerShape(14.dp),
                )
                .alpha(if (enabled) 1f else 0.55f),
            decorationBox = { innerTextField ->
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(
                            start = 16.dp,
                            end = if (onMic != null) 4.dp else 16.dp,
                            top = 4.dp,
                            bottom = 4.dp,
                        ),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .padding(vertical = 10.dp),
                        contentAlignment = Alignment.CenterStart,
                    ) {
                        if (value.isEmpty()) {
                            Text(
                                text = placeholder,
                                style = MaterialTheme.typography.bodyLarge,
                                color = RadarColors.Ink3,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                            )
                        }
                        innerTextField()
                    }
                    if (onMic != null) {
                        WebIconButton(
                            onClick = onMic,
                            icon = WebIcon.Mic,
                            contentDescription = "Speak $label",
                            tint = RadarColors.Ink3,
                            size = 40.dp,
                            iconSize = 18.dp,
                            enabled = enabled,
                        )
                    }
                }
            },
        )
    }
}

@Composable
fun WebChip(
    text: String,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
) {
    val interaction = remember { MutableInteractionSource() }
    Box(
        modifier = modifier
            .heightIn(min = 44.dp)
            .alpha(if (enabled) 1f else 0.5f)
            .clip(CircleShape)
            .background(if (selected) RadarColors.Green700 else RadarColors.SecondaryBackground)
            .clickable(
                interactionSource = interaction,
                indication = null,
                enabled = enabled,
                onClick = onClick,
            )
            .padding(horizontal = 16.dp),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            text = text,
            style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium),
            color = if (selected) Color.White else RadarColors.Ink,
            maxLines = 1,
        )
    }
}

@Composable
fun WebSegmented(
    options: List<Pair<String, String>>,
    selected: String,
    onSelect: (String) -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
) {
    Row(
        modifier = modifier
            .alpha(if (enabled) 1f else 0.5f)
            .clip(RoundedCornerShape(12.dp))
            .background(RadarColors.SecondaryBackground)
            .padding(2.dp),
        horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        options.forEach { (value, label) ->
            val isSelected = value == selected
            val interaction = remember { MutableInteractionSource() }
            Box(
                modifier = Modifier
                    .weight(1f)
                    .heightIn(min = 44.dp)
                    .then(
                        if (isSelected) {
                            Modifier.shadow(1.dp, RoundedCornerShape(9.dp))
                        } else {
                            Modifier
                        },
                    )
                    .clip(RoundedCornerShape(9.dp))
                    .background(if (isSelected) Color.White else Color.Transparent)
                    .clickable(
                        interactionSource = interaction,
                        indication = null,
                        enabled = enabled,
                        onClick = { onSelect(value) },
                    )
                    .padding(horizontal = 12.dp, vertical = 4.dp),
                contentAlignment = Alignment.Center,
            ) {
                Text(
                    text = label,
                    style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                    color = RadarColors.Ink,
                    maxLines = 1,
                )
            }
        }
    }
}

@Composable
fun WebSwitch(
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
) {
    Box(
        modifier = modifier
            .size(width = 46.dp, height = 28.dp)
            .alpha(if (enabled) 1f else 0.45f)
            .clip(CircleShape)
            .background(if (checked) RadarColors.Green600 else Color.Transparent)
            .border(
                width = if (checked) 0.dp else 1.5.dp,
                color = if (checked) Color.Transparent else RadarColors.LineStrong,
                shape = CircleShape,
            )
            .clickable(enabled = enabled, onClick = { onCheckedChange(!checked) })
            .padding(2.dp),
    ) {
        Box(
            modifier = Modifier
                .align(if (checked) Alignment.CenterEnd else Alignment.CenterStart)
                .size(24.dp)
                .clip(CircleShape)
                .background(Color.White)
                .border(1.dp, RadarColors.Line, CircleShape),
        )
    }
}

@Composable
fun WebSectionTitle(text: String, modifier: Modifier = Modifier) {
    Text(
        text = text,
        style = MaterialTheme.typography.titleLarge,
        color = RadarColors.Ink,
        modifier = modifier,
    )
}

@Composable
fun WebScreenTitle(text: String, modifier: Modifier = Modifier) {
    Text(
        text = text,
        style = MaterialTheme.typography.displaySmall,
        color = RadarColors.Ink,
        modifier = modifier,
    )
}

@Composable
fun WebDivider(modifier: Modifier = Modifier, color: Color = RadarColors.Line) {
    HorizontalDivider(modifier = modifier, thickness = 1.dp, color = color)
}

@Composable
fun WebErrorCard(message: String, onRetry: (() -> Unit)? = null, modifier: Modifier = Modifier) {
    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(14.dp),
        color = RadarColors.DangerSoft,
        border = BorderStroke(1.dp, RadarColors.DangerLine),
    ) {
        Column(modifier = Modifier.padding(12.dp)) {
            Text(
                text = message,
                style = MaterialTheme.typography.bodyMedium,
                color = RadarColors.Danger,
            )
            if (onRetry != null) {
                Spacer(Modifier.height(8.dp))
                WebButton(
                    text = "Try again",
                    onClick = onRetry,
                    style = WebButtonStyle.SECONDARY,
                )
            }
        }
    }
}

@Composable
fun WebConfirmDialog(
    title: String,
    body: String,
    confirmLabel: String,
    onConfirm: () -> Unit,
    onDismiss: () -> Unit,
) {
    Dialog(onDismissRequest = onDismiss) {
        Surface(
            shape = RoundedCornerShape(24.dp),
            color = RadarColors.Surface,
            shadowElevation = 24.dp,
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(24.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                Text(
                    text = title,
                    style = MaterialTheme.typography.titleLarge,
                    color = RadarColors.Ink,
                )
                Text(
                    text = body,
                    style = MaterialTheme.typography.bodyMedium,
                    color = RadarColors.Ink2,
                )
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.End,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    WebButton(
                        text = "Cancel",
                        onClick = onDismiss,
                        style = WebButtonStyle.QUIET,
                    )
                    Spacer(Modifier.width(4.dp))
                    WebButton(
                        text = confirmLabel,
                        onClick = onConfirm,
                        style = WebButtonStyle.DANGER,
                    )
                }
            }
        }
    }
}
