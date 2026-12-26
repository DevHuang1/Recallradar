package site.recallradar.app.ui

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ValidationTest {

    @Test
    fun clampFieldInputStripsControlCharactersAndCapsLength() {
        val raw = "GlowPure\u0000\nNight\rCream\t50ml"
        assertEquals("GlowPure Night Cream 50ml", clampFieldInput(raw, MAX_PRODUCT_NAME_LENGTH))

        val long = "a".repeat(MAX_PRODUCT_NAME_LENGTH + 50)
        assertEquals(MAX_PRODUCT_NAME_LENGTH, clampFieldInput(long, MAX_PRODUCT_NAME_LENGTH).length)

        assertEquals("ABC", clampFieldInput("A\u0007B\u001fC", 100))
        assertEquals("", clampFieldInput("", 100))
    }

    @Test
    fun clampAssistantInputKeepsLineBreaksButCapsLength() {
        assertEquals("Line one\nLine two\tok", clampAssistantInput("Line one\nLine two\tok\u0000\u0007"))
        val long = "b".repeat(MAX_ASSISTANT_MESSAGE_LENGTH + 25)
        assertEquals(MAX_ASSISTANT_MESSAGE_LENGTH, clampAssistantInput(long).length)
        assertFalse(clampAssistantInput("hello\u0000world").contains('\u0000'))
        assertTrue(clampAssistantInput("keep\nbreak").contains('\n'))
    }

    @Test
    fun clampWarningTextStripsControlCharactersAndCapsAtServerLimit() {
        assertEquals("Line one\nLine two\tok", clampWarningText("Line one\nLine two\tok\u0000\u0007"))
        val long = "W".repeat(MAX_WARNING_MESSAGE_LENGTH + 100)
        assertEquals(MAX_WARNING_MESSAGE_LENGTH, clampWarningText(long).length)
    }

    @Test
    fun limitsAreBounded() {
        assertTrue(MAX_PRODUCT_NAME_LENGTH in 1..500)
        assertTrue(MAX_REGISTRATION_LENGTH in 1..300)
        assertTrue(MAX_BATCH_LENGTH in 1..300)
        assertEquals(1000, MAX_ASSISTANT_MESSAGE_LENGTH)
    }
}
