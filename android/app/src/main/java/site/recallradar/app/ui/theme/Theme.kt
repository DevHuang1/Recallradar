package site.recallradar.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import site.recallradar.app.data.VerdictLevel
import site.recallradar.app.ui.tone

/** Exact RecallRadar design tokens from frontend/css/tokens.css (light only, like the web app). */
object RadarColors {
    val Paper = Color(0xFFF3F5F0)
    val Surface = Color(0xFFFFFFFF)
    val SurfaceTint = Color(0xFFECEEE8)
    val Ink = Color(0xFF1C1C1E)
    val Ink2 = Color(0xFF48484D)
    val Ink3 = Color(0xFF5C5C60)
    val Line = Color(0x243C3C43) // rgba(60, 60, 67, 0.14)
    val LineStrong = Color(0x383C3C43) // rgba(60, 60, 67, 0.22)
    val DividerOnGreen = Color(0x1A122A1D)

    val Green700 = Color(0xFF14663A)
    val Green600 = Color(0xFF1E7F49)
    val Green500 = Color(0xFF2FA35E)
    val Green300 = Color(0xFF8FD3A6)
    val Green200 = Color(0xFFCDEBCF)
    val Green100 = Color(0xFFE8F6E8)
    val Green50 = Color(0xFFF2FAF2)
    val GreenBorder = Color(0x2E14663A) // rgba(20, 102, 58, 0.18)

    val Danger = Color(0xFFB42318)
    val DangerLabel = Color(0xFF7D1A12)
    val DangerSoft = Color(0xFFFEE4E2)
    val DangerLine = Color(0xFFF5C2BE)
    val Warn = Color(0xFF8A5A00)
    val WarnLabel = Color(0xFF6B4600)
    val WarnSoft = Color(0xFFFFF3D6)
    val WarnLine = Color(0xFFEBD6A6)
    val Neutral = Color(0xFF5B6B62)
    val NeutralSoft = Color(0xFFEEF1E9)

    val SecondaryBackground = Color(0xFFE9E9EB)
    val SecondaryPressed = Color(0xFFDFDFE4)
    val AssistantBot = Color(0xFFF2F2F7)
    val Scrim = Color(0x47122A1D) // rgba(18, 42, 29, 0.28)
}

data class VerdictPalette(
    val container: Color,
    val content: Color,
    val border: Color,
    val label: Color,
)

fun verdictPalette(level: VerdictLevel): VerdictPalette = when (level.tone()) {
    site.recallradar.app.ui.VerdictTone.DANGER -> VerdictPalette(
        container = RadarColors.DangerSoft,
        content = RadarColors.Danger,
        border = RadarColors.DangerLine,
        label = RadarColors.DangerLabel,
    )
    site.recallradar.app.ui.VerdictTone.WARN -> VerdictPalette(
        container = RadarColors.WarnSoft,
        content = RadarColors.Warn,
        border = RadarColors.WarnLine,
        label = RadarColors.WarnLabel,
    )
    site.recallradar.app.ui.VerdictTone.NEUTRAL -> VerdictPalette(
        container = RadarColors.Surface,
        content = RadarColors.Neutral,
        border = RadarColors.Line,
        label = RadarColors.Ink3,
    )
}

private val LightColors = lightColorScheme(
    primary = RadarColors.Green600,
    onPrimary = Color.White,
    primaryContainer = RadarColors.Green100,
    onPrimaryContainer = RadarColors.Green700,
    secondary = RadarColors.Green700,
    onSecondary = Color.White,
    secondaryContainer = RadarColors.Green50,
    onSecondaryContainer = RadarColors.Green700,
    background = RadarColors.Paper,
    onBackground = RadarColors.Ink,
    surface = RadarColors.Surface,
    onSurface = RadarColors.Ink,
    surfaceVariant = RadarColors.SurfaceTint,
    onSurfaceVariant = RadarColors.Ink2,
    outline = Color(0xFF8E918A),
    outlineVariant = RadarColors.Line,
    error = RadarColors.Danger,
    onError = Color.White,
)

private val Sans = FontFamily.SansSerif

private val RadarTypography = Typography(
    displaySmall = TextStyle(
        fontFamily = Sans,
        fontWeight = FontWeight.Bold,
        fontSize = 31.sp,
        lineHeight = 36.sp,
        letterSpacing = (-0.68).sp,
    ),
    headlineSmall = TextStyle(
        fontFamily = Sans,
        fontWeight = FontWeight.SemiBold,
        fontSize = 25.sp,
        lineHeight = 29.sp,
        letterSpacing = (-0.55).sp,
    ),
    titleLarge = TextStyle(
        fontFamily = Sans,
        fontWeight = FontWeight.SemiBold,
        fontSize = 22.sp,
        lineHeight = 26.sp,
        letterSpacing = (-0.44).sp,
    ),
    titleMedium = TextStyle(
        fontFamily = Sans,
        fontWeight = FontWeight.SemiBold,
        fontSize = 16.sp,
        lineHeight = 21.sp,
    ),
    bodyLarge = TextStyle(
        fontFamily = Sans,
        fontWeight = FontWeight.Normal,
        fontSize = 16.sp,
        lineHeight = 25.sp,
    ),
    bodyMedium = TextStyle(
        fontFamily = Sans,
        fontWeight = FontWeight.Normal,
        fontSize = 14.sp,
        lineHeight = 21.sp,
    ),
    bodySmall = TextStyle(
        fontFamily = Sans,
        fontWeight = FontWeight.Normal,
        fontSize = 12.sp,
        lineHeight = 17.sp,
    ),
    labelLarge = TextStyle(
        fontFamily = Sans,
        fontWeight = FontWeight.SemiBold,
        fontSize = 16.sp,
        lineHeight = 20.sp,
    ),
    labelMedium = TextStyle(
        fontFamily = Sans,
        fontWeight = FontWeight.Medium,
        fontSize = 14.sp,
        lineHeight = 18.sp,
    ),
    labelSmall = TextStyle(
        fontFamily = Sans,
        fontWeight = FontWeight.Medium,
        fontSize = 12.sp,
        lineHeight = 16.sp,
    ),
)

@Composable
fun RecallRadarTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = LightColors,
        typography = RadarTypography,
        content = content,
    )
}
