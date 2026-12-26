package site.recallradar.app.ui

import site.recallradar.app.data.VerdictLevel

/** Semantic tone for a verdict, independent of Compose so it is unit-testable. */
enum class VerdictTone { DANGER, WARN, NEUTRAL }

fun VerdictLevel.tone(): VerdictTone = when (this) {
    VerdictLevel.RED -> VerdictTone.DANGER
    VerdictLevel.AMBER -> VerdictTone.WARN
    VerdictLevel.SLATE_GRAY -> VerdictTone.NEUTRAL
}
