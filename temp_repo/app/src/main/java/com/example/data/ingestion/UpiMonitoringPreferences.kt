package com.example.data.ingestion

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.provider.Settings
import androidx.core.app.NotificationManagerCompat

/**
 * Represents a supported UPI app that the user can explicitly opt in to monitor.
 */
data class SupportedUpiApp(
    val packageName: String,
    val displayName: String,
    val defaultEnabled: Boolean = true,
    val testedFormatSupport: Boolean = true
)

/**
 * User-controlled preferences, consent state, and app allowlist for on-device
 * UPI notification tracking.
 *
 * Privacy defaults:
 * - Explicit consent (`hasUserConsent`) is FALSE until the user accepts the disclosure.
 * - Sending notification text to AI (`allowAiNotificationAnalysis`) is FALSE by default.
 * - Monitoring can be paused or revoked at any time.
 */
object UpiMonitoringPreferences {
    private const val PREFS_NAME = "bindora_upi_monitoring_prefs"
    private const val KEY_HAS_CONSENT = "has_user_consent"
    private const val KEY_CONSENT_TIMESTAMP = "consent_timestamp_ms"
    private const val KEY_MONITORING_ENABLED = "monitoring_enabled"
    private const val KEY_SELECTED_PACKAGES = "selected_upi_packages"
    private const val KEY_ALLOW_AI_ANALYSIS = "allow_ai_notification_analysis"
    private const val KEY_LAST_CAPTURED_MS = "last_captured_timestamp_ms"
    private const val KEY_LISTENER_CONNECTED = "listener_connected"
    private const val KEY_STORE_MINIMAL_METADATA = "store_minimal_metadata_only"

    val SUPPORTED_UPI_APPS: List<SupportedUpiApp> = listOf(
        SupportedUpiApp("com.google.android.apps.nbu.paisa.user", "Google Pay", defaultEnabled = true, testedFormatSupport = true),
        SupportedUpiApp("com.phonepe.app", "PhonePe", defaultEnabled = true, testedFormatSupport = true),
        SupportedUpiApp("net.one97.paytm", "Paytm", defaultEnabled = true, testedFormatSupport = true),
        SupportedUpiApp("in.org.npci.upiapp", "BHIM UPI", defaultEnabled = true, testedFormatSupport = true),
        SupportedUpiApp("com.dreamplug.androidapp", "CRED UPI", defaultEnabled = true, testedFormatSupport = false),
        SupportedUpiApp("in.amazon.mShop.android.shopping", "Amazon Pay", defaultEnabled = true, testedFormatSupport = false),
        SupportedUpiApp("com.whatsapp", "WhatsApp Pay", defaultEnabled = false, testedFormatSupport = false),
        SupportedUpiApp("com.naviapp", "Navi UPI", defaultEnabled = false, testedFormatSupport = false)
    )

    val DEFAULT_SELECTED_PACKAGES: Set<String> = SUPPORTED_UPI_APPS
        .filter { it.defaultEnabled }
        .map { it.packageName }
        .toSet()

    fun getAppDisplayName(packageName: String): String =
        SUPPORTED_UPI_APPS.firstOrNull { it.packageName == packageName }?.displayName ?: "UPI App"

    private fun prefs(context: Context) =
        context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun hasUserConsent(context: Context): Boolean =
        prefs(context).getBoolean(KEY_HAS_CONSENT, false)

    fun recordUserConsent(context: Context, granted: Boolean) {
        prefs(context).edit()
            .putBoolean(KEY_HAS_CONSENT, granted)
            .putLong(KEY_CONSENT_TIMESTAMP, if (granted) System.currentTimeMillis() else 0L)
            .putBoolean(KEY_MONITORING_ENABLED, granted)
            .apply()
    }

    fun isMonitoringEnabled(context: Context): Boolean =
        hasUserConsent(context) && prefs(context).getBoolean(KEY_MONITORING_ENABLED, false)

    fun setMonitoringEnabled(context: Context, enabled: Boolean) {
        prefs(context).edit().putBoolean(KEY_MONITORING_ENABLED, enabled).apply()
    }

    fun getSelectedPackages(context: Context): Set<String> {
        val stored = prefs(context).getStringSet(KEY_SELECTED_PACKAGES, null)
        return stored?.toSet() ?: DEFAULT_SELECTED_PACKAGES
    }

    fun setPackageEnabled(context: Context, packageName: String, enabled: Boolean) {
        val current = getSelectedPackages(context).toMutableSet()
        if (enabled) current.add(packageName) else current.remove(packageName)
        prefs(context).edit().putStringSet(KEY_SELECTED_PACKAGES, current).apply()
    }

    fun isAiNotificationAnalysisAllowed(context: Context): Boolean =
        prefs(context).getBoolean(KEY_ALLOW_AI_ANALYSIS, false)

    fun setAiNotificationAnalysisAllowed(context: Context, allowed: Boolean) {
        prefs(context).edit().putBoolean(KEY_ALLOW_AI_ANALYSIS, allowed).apply()
    }

    fun isMinimalMetadataOnly(context: Context): Boolean =
        prefs(context).getBoolean(KEY_STORE_MINIMAL_METADATA, true)

    fun setMinimalMetadataOnly(context: Context, minimalOnly: Boolean) {
        prefs(context).edit().putBoolean(KEY_STORE_MINIMAL_METADATA, minimalOnly).apply()
    }

    fun recordLastCaptured(context: Context, timestampMillis: Long = System.currentTimeMillis()) {
        prefs(context).edit().putLong(KEY_LAST_CAPTURED_MS, timestampMillis).apply()
    }

    fun getLastCapturedMillis(context: Context): Long =
        prefs(context).getLong(KEY_LAST_CAPTURED_MS, 0L)

    fun setListenerConnected(context: Context, connected: Boolean) {
        prefs(context).edit().putBoolean(KEY_LISTENER_CONNECTED, connected).apply()
    }

    fun isListenerConnected(context: Context): Boolean =
        prefs(context).getBoolean(KEY_LISTENER_CONNECTED, false)

    fun isNotificationAccessGranted(context: Context): Boolean =
        NotificationManagerCompat.getEnabledListenerPackages(context)
            .contains(context.packageName)

    fun buildNotificationAccessSettingsIntent(context: Context): Intent {
        val cn = ComponentName(context, PaymentNotificationListenerService::class.java)
        return Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            putExtra("android.provider.extra.APP_PACKAGE", context.packageName)
            putExtra(":settings:fragment_args_key", cn.flattenToString())
        }
    }

    fun clearAllPreferences(context: Context) {
        prefs(context).edit().clear().apply()
    }
}
