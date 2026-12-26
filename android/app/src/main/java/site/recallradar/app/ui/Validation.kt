package site.recallradar.app.ui

const val MAX_PRODUCT_NAME_LENGTH = 200
const val MAX_REGISTRATION_LENGTH = 100
const val MAX_BATCH_LENGTH = 100
const val MAX_ASSISTANT_MESSAGE_LENGTH = 1000
const val MAX_WARNING_MESSAGE_LENGTH = 8000

/**
 * Clamp single-line form fields: strip control characters, normalize whitespace
 * controls to spaces, and cap length before values are stored or sent.
 */
fun clampFieldInput(value: String, maxLength: Int): String {
    val filtered = buildString(value.length) {
        for (ch in value) {
            when {
                ch == '\n' || ch == '\r' || ch == '\t' -> append(' ')
                ch.isISOControl() -> Unit
                else -> append(ch)
            }
        }
    }
    return filtered.take(maxLength)
}

/** Clamp assistant input: keep line breaks and tabs, strip other control characters, cap length. */
fun clampAssistantInput(value: String): String {
    val filtered = buildString(value.length) {
        for (ch in value) {
            when {
                ch == '\n' || ch == '\t' -> append(ch)
                ch.isISOControl() -> Unit
                else -> append(ch)
            }
        }
    }
    return filtered.take(MAX_ASSISTANT_MESSAGE_LENGTH)
}

/** Clamp forwarded-warning text: keep line breaks/tabs, strip other control characters, cap at server limit. */
fun clampWarningText(value: String): String {
    val filtered = buildString(value.length) {
        for (ch in value) {
            when {
                ch == '\n' || ch == '\t' -> append(ch)
                ch.isISOControl() -> Unit
                else -> append(ch)
            }
        }
    }
    return filtered.take(MAX_WARNING_MESSAGE_LENGTH)
}
