package site.recallradar.app.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import site.recallradar.app.data.VerdictLevel
import site.recallradar.app.ui.VerdictTone
import site.recallradar.app.ui.tone

// RecallRadar design tokens (mirrors frontend/css/tokens.css).
object RadarColors {
    val Paper = Color(0xFFF3F5F0)
    val Surface = Color(0xFFFFFFFF)
    val SurfaceTint = Color(0xFFECEEE8)
    val Ink = Color(0xFF1C1C1E)
    val Ink2 = Color(0xFF48484D)
    val Ink3 = Color(0xFF5C5C60)
    val Line = Color(0x243C3C43)
    val LineStrong = Color(0x383C3C43)

    val Green700 = Color(0xFF14663A)
    val Green600 = Color(0xFF1E7F49)
    val Green500 = Color(0xFF2FA35E)
    val Green300 = Color(0xFF8FD3A6)
    val Green200 = Color(0xFFCDEBCF)
    val Green100 = Color(0xFFE8F6E8)
    val Green50 = Color(0xFFF2FAF2)

    val Danger = Color(0xFFB42318)
    val DangerSoft = Color(0xFFFEE4E2)
    val DangerLine = Color(0xFFF5C2BE)
    val Warn = Color(0xFF8A5A00)
    val WarnSoft = Color(0xFFFFF3D6)
    val WarnLine = Color(0xFFEBD6A6)
    val Neutral = Color(0xFF5B6B62)
    val NeutralSoft = Color(0xFFEEF1E9)

    // Dark theme surfaces
    val DarkPaper = Color(0xFF121512)
    val DarkSurface = Color(0xFF1B201C)
    val DarkSurfaceTint = Color(0xFF242B26)
    val DarkInk = Color(0xFFF2F5F1)
    val DarkInk2 = Color(0xFFC5CEC7)
    val DarkInk3 = Color(0xFF9AA69E)
    val DarkLine = Color(0x33FFFFFF)
}

data class VerdictPalette(
    val container: Color,
    val content: Color,
    val border: Color,
)

@Composable
fun verdictPalette(level: VerdictLevel, dark: Boolean = isSystemInDarkTheme()): VerdictPalette =
    when (level.tone()) {
        VerdictTone.DANGER -> VerdictPalette(
            container = if (dark) Color(0xFF3B1512) else RadarColors.DangerSoft,
            content = if (dark) Color(0xFFFFB4AB) else RadarColors.Danger,
            border = if (dark) Color(0xFF7A2E26) else RadarColors.DangerLine,
        )
        VerdictTone.WARN -> VerdictPalette(
            container = if (dark) Color(0xFF3A2C0C) else RadarColors.WarnSoft,
            content = if (dark) Color(0xFFFFD27A) else RadarColors.Warn,
            border = if (dark) Color(0xFF7A5D1E) else RadarColors.WarnLine,
        )
        VerdictTone.NEUTRAL -> VerdictPalette(
            container = if (dark) RadarColors.DarkSurfaceTint else RadarColors.NeutralSoft,
            content = if (dark) RadarColors.DarkInk2 else RadarColors.Neutral,
            border = if (dark) RadarColors.DarkLine else Color(0xFFD9DED5),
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

private val DarkColors = darkColorScheme(
    primary = RadarColors.Green300,
    onPrimary = Color(0xFF06341C),
    primaryContainer = Color(0xFF134A2C),
    onPrimaryContainer = Color(0xFFC4F2D3),
    secondary = RadarColors.Green300,
    onSecondary = Color(0xFF06341C),
    secondaryContainer = Color(0xFF17301F),
    onSecondaryContainer = RadarColors.Green200,
    background = RadarColors.DarkPaper,
    onBackground = RadarColors.DarkInk,
    surface = RadarColors.DarkSurface,
    onSurface = RadarColors.DarkInk,
    surfaceVariant = RadarColors.DarkSurfaceTint,
    onSurfaceVariant = RadarColors.DarkInk2,
    outline = Color(0xFF8A948C),
    outlineVariant = RadarColors.DarkLine,
    error = Color(0xFFFFB4AB),
    onError = Color(0xFF690005),
)

private val RadarTypography = Typography(
    displaySmall = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Bold,
        fontSize = 30.sp,
        lineHeight = 36.sp,
        letterSpacing = (-0.4).sp,
    ),
    headlineSmall = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 22.sp,
        lineHeight = 28.sp,
    ),
    titleLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 20.sp,
        lineHeight = 26.sp,
    ),
    titleMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 16.sp,
        lineHeight = 22.sp,
    ),
    bodyLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 16.sp,
        lineHeight = 24.sp,
    ),
    bodyMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 14.sp,
        lineHeight = 20.sp,
    ),
    bodySmall = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Normal,
        fontSize = 12.sp,
        lineHeight = 16.sp,
    ),
    labelLarge = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.SemiBold,
        fontSize = 15.sp,
        lineHeight = 20.sp,
    ),
    labelMedium = TextStyle(
        fontFamily = FontFamily.SansSerif,
        fontWeight = FontWeight.Medium,
        fontSize = 12.sp,
        lineHeight = 16.sp,
    ),
)

@Composable
fun RecallRadarTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit,
) {
    MaterialTheme(
        colorScheme = if (darkTheme) DarkColors else LightColors,
        typography = RadarTypography,
        content = content,
    )
}
