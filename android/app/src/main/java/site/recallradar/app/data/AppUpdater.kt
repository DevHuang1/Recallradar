package site.recallradar.app.data

import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import java.io.File
import java.security.MessageDigest

/**
 * Handles the local side of in-app updates: storing the downloaded APK,
 * verifying it before installation, and opening Android's package installer.
 *
 * The installer still shows Android's confirmation dialog; sideloaded apps
 * cannot install silently without device-owner or Play Store management.
 */
class AppUpdater(context: Context) {
    private val appContext: Context = context.applicationContext

    fun updateFile(): File {
        val dir = File(appContext.cacheDir, UPDATE_DIR)
        if (!dir.exists()) dir.mkdirs()
        return File(dir, APK_NAME)
    }

    fun clearDownload() {
        runCatching {
            val dir = File(appContext.cacheDir, UPDATE_DIR)
            File(dir, "$APK_NAME.part").delete()
            File(dir, APK_NAME).delete()
        }
    }

    fun canRequestPackageInstalls(): Boolean =
        appContext.packageManager.canRequestPackageInstalls()

    fun openInstallPermissionSettings(): Boolean {
        val intent = Intent(
            Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
            Uri.parse("package:${appContext.packageName}"),
        ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        return runCatching { appContext.startActivity(intent) }.isSuccess
    }

    /**
     * Verify the downloaded archive before handing it to the installer:
     * - optional SHA-256 from the update metadata (when the server served the
     *   current APK at least once),
     * - same package name as this app,
     * - versionCode strictly greater than the installed build and equal to the
     *   advertised update versionCode,
     * - not debuggable when the installed app is a non-debuggable build,
     * - identical signing certificate set as the installed app.
     *
     * The system installer enforces the same-signing-key rule again at install
     * time; this check avoids prompting the user for an install that cannot
     * succeed and blocks tampered downloads before the installer sees them.
     */
    fun verifyDownloadedApk(
        file: File,
        expectedVersionCode: Int,
        expectedSha256: String?,
    ): Boolean {
        if (!file.isFile || file.length() <= 0L) return false
        if (expectedSha256 != null) {
            if (!isValidSha256Hex(expectedSha256)) return false
            val actual = fileSha256Hex(file) ?: return false
            if (!actual.equals(expectedSha256, ignoreCase = true)) return false
        }
        val pm = appContext.packageManager
        @Suppress("DEPRECATION")
        val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            PackageManager.GET_SIGNING_CERTIFICATES
        } else {
            PackageManager.GET_SIGNATURES
        }
        val archive = pm.getPackageArchiveInfo(file.absolutePath, flags) ?: return false
        if (archive.packageName != appContext.packageName) return false
        val archiveCode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            archive.longVersionCode
        } else {
            @Suppress("DEPRECATION")
            archive.versionCode.toLong()
        }
        if (archiveCode != expectedVersionCode.toLong()) return false
        val installed = runCatching {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                pm.getPackageInfo(
                    appContext.packageName,
                    PackageManager.PackageInfoFlags.of(flags.toLong()),
                )
            } else {
                pm.getPackageInfo(appContext.packageName, flags)
            }
        }.getOrNull() ?: return false
        val installedCode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            installed.longVersionCode
        } else {
            @Suppress("DEPRECATION")
            installed.versionCode.toLong()
        }
        if (archiveCode <= installedCode) return false
        val archiveAppInfo = archive.applicationInfo
        val archiveDebuggable =
            archiveAppInfo != null &&
                (archiveAppInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0
        val installedDebuggable =
            (appContext.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0
        if (archiveDebuggable && !installedDebuggable) return false
        val installedDigests = signatureDigests(installed)
        val archiveDigests = signatureDigests(archive)
        return installedDigests.isNotEmpty() && installedDigests == archiveDigests
    }

    fun launchInstaller(file: File): Boolean {
        val uri = runCatching {
            FileProvider.getUriForFile(
                appContext,
                "${appContext.packageName}.fileprovider",
                file,
            )
        }.getOrNull() ?: return false
        val intent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(uri, APK_MIME_TYPE)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        val pm = appContext.packageManager
        val resolved = runCatching {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                pm.resolveActivity(
                    intent,
                    PackageManager.ResolveInfoFlags.of(PackageManager.MATCH_DEFAULT_ONLY.toLong()),
                )
            } else {
                pm.resolveActivity(intent, PackageManager.MATCH_DEFAULT_ONLY)
            }
        }.getOrNull() ?: return false
        val activityInfo = resolved.activityInfo ?: return false
        val targetPackage = activityInfo.packageName ?: return false
        val flags = activityInfo.applicationInfo?.flags ?: 0
        // Only hand the APK URI to a system-installed package installer activity.
        if (flags and ApplicationInfo.FLAG_SYSTEM == 0) return false
        intent.setPackage(targetPackage)
        return try {
            appContext.grantUriPermission(targetPackage, uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
            appContext.startActivity(intent)
            true
        } catch (e: ActivityNotFoundException) {
            false
        } catch (e: SecurityException) {
            false
        }
    }

    private fun signatureDigests(info: PackageInfo): Set<String> {
        @Suppress("DEPRECATION")
        val signatures = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            info.signingInfo?.apkContentsSigners?.takeIf { it.isNotEmpty() }
                ?: info.signatures
        } else {
            info.signatures
        } ?: return emptySet()
        if (signatures.isEmpty()) return emptySet()
        return signatures.map { signature ->
            MessageDigest.getInstance("SHA-256")
                .digest(signature.toByteArray())
                .joinToString("") { byte -> "%02x".format(byte) }
        }.toSet()
    }

    companion object {
        private const val UPDATE_DIR = "updates"
        private const val APK_NAME = "recallradar-update.apk"
        private const val APK_MIME_TYPE = "application/vnd.android.package-archive"
    }
}
