package site.recallradar.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import java.util.Locale
import site.recallradar.app.data.UpdateInfo
import site.recallradar.app.ui.theme.RadarColors

sealed interface UpdateUiState {
    data object Idle : UpdateUiState
    data class Available(val info: UpdateInfo) : UpdateUiState
    data class Downloading(val info: UpdateInfo, val percent: Int) : UpdateUiState
    data class NeedsPermission(val info: UpdateInfo, val downloaded: Boolean) : UpdateUiState
    data class ReadyToInstall(val info: UpdateInfo) : UpdateUiState
    data class Error(val info: UpdateInfo, val message: String) : UpdateUiState
    data class UpToDate(val version: String) : UpdateUiState
    data class CheckFailed(val message: String) : UpdateUiState
}

private fun formatUpdateSize(bytes: Long): String {
    if (bytes <= 0L) return ""
    return String.format(Locale.US, "%.1f MB", bytes / (1024.0 * 1024.0))
}

@Composable
fun UpdateSheet(vm: CheckViewModel) {
    val state = vm.updateState
    if (state is UpdateUiState.Idle) return
    val dismissible = state !is UpdateUiState.Downloading
    Dialog(onDismissRequest = { if (dismissible) vm.dismissUpdate() }) {
        Surface(
            shape = RoundedCornerShape(24.dp),
            color = RadarColors.Surface,
            shadowElevation = 24.dp,
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(
                modifier = Modifier.fillMaxWidth().padding(24.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                when (state) {
                    is UpdateUiState.Idle -> Unit
                    is UpdateUiState.Available -> {
                        UpdateTitle("Update available")
                        UpdateBody(
                            "RecallRadar v${state.info.version} is ready to install. " +
                                "Your saved checks and settings stay on this device.",
                        )
                        val size = formatUpdateSize(state.info.sizeBytes)
                        if (size.isNotEmpty()) {
                            UpdateNote("Download size: $size")
                        }
                        UpdateActions {
                            WebButton(
                                text = "Later",
                                onClick = vm::dismissUpdate,
                                style = WebButtonStyle.QUIET,
                            )
                            WebButton(
                                text = "Update now",
                                onClick = vm::startUpdate,
                                style = WebButtonStyle.PRIMARY,
                            )
                        }
                    }
                    is UpdateUiState.Downloading -> {
                        UpdateTitle("Downloading update")
                        UpdateBody(
                            "Downloading RecallRadar v${state.info.version}… ${state.percent}%",
                        )
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(8.dp)
                                .clip(CircleShape)
                                .background(RadarColors.Green100),
                        ) {
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth((state.percent.coerceIn(0, 100)) / 100f)
                                    .height(8.dp)
                                    .clip(CircleShape)
                                    .background(RadarColors.Green600),
                            )
                        }
                        UpdateNote("Keep RecallRadar open until the download finishes.")
                        UpdateActions {
                            WebButton(
                                text = "Cancel",
                                onClick = vm::dismissUpdate,
                                style = WebButtonStyle.QUIET,
                            )
                        }
                    }
                    is UpdateUiState.NeedsPermission -> {
                        UpdateTitle("Allow app installs")
                        UpdateBody(
                            "Android needs your permission to install the RecallRadar update. " +
                                "In the settings screen, allow installs from RecallRadar, then come back.",
                        )
                        UpdateActions {
                            WebButton(
                                text = "Later",
                                onClick = vm::dismissUpdate,
                                style = WebButtonStyle.QUIET,
                            )
                            WebButton(
                                text = "Open settings",
                                onClick = vm::openUpdatePermissionSettings,
                                style = WebButtonStyle.PRIMARY,
                            )
                        }
                    }
                    is UpdateUiState.ReadyToInstall -> {
                        UpdateTitle("Update ready")
                        UpdateBody(
                            "RecallRadar v${state.info.version} is downloaded and verified. " +
                                "Tap Install now to finish. Android will ask you to confirm.",
                        )
                        UpdateActions {
                            WebButton(
                                text = "Later",
                                onClick = vm::dismissUpdate,
                                style = WebButtonStyle.QUIET,
                            )
                            WebButton(
                                text = "Install now",
                                onClick = vm::installDownloadedUpdate,
                                style = WebButtonStyle.PRIMARY,
                            )
                        }
                    }
                    is UpdateUiState.Error -> {
                        UpdateTitle("Update failed")
                        UpdateBody(state.message)
                        UpdateActions {
                            WebButton(
                                text = "Later",
                                onClick = vm::dismissUpdate,
                                style = WebButtonStyle.QUIET,
                            )
                            WebButton(
                                text = "Try again",
                                onClick = vm::startUpdate,
                                style = WebButtonStyle.PRIMARY,
                            )
                        }
                    }
                    is UpdateUiState.UpToDate -> {
                        UpdateTitle("You're up to date")
                        UpdateBody("You have the latest RecallRadar version (v${state.version}).")
                        UpdateActions {
                            WebButton(
                                text = "Close",
                                onClick = vm::dismissUpdate,
                                style = WebButtonStyle.PRIMARY,
                            )
                        }
                    }
                    is UpdateUiState.CheckFailed -> {
                        UpdateTitle("Could not check for updates")
                        UpdateBody(state.message)
                        UpdateActions {
                            WebButton(
                                text = "Close",
                                onClick = vm::dismissUpdate,
                                style = WebButtonStyle.QUIET,
                            )
                            WebButton(
                                text = "Try again",
                                onClick = {
                                    vm.checkForUpdate(force = true, notifyIfCurrent = true)
                                },
                                style = WebButtonStyle.PRIMARY,
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun UpdateTitle(text: String) {
    Text(
        text = text,
        style = MaterialTheme.typography.titleLarge,
        color = RadarColors.Ink,
    )
}

@Composable
private fun UpdateBody(text: String) {
    Text(
        text = text,
        style = MaterialTheme.typography.bodyMedium,
        color = RadarColors.Ink2,
    )
}

@Composable
private fun UpdateNote(text: String) {
    Text(
        text = text,
        style = MaterialTheme.typography.bodySmall,
        color = RadarColors.Ink3,
    )
}

@Composable
private fun UpdateActions(content: @Composable () -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth().padding(top = 4.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp, androidx.compose.ui.Alignment.End),
    ) {
        content()
    }
}
