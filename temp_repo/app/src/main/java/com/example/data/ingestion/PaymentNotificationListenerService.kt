package com.example.data.ingestion

import android.app.Notification
import android.content.ComponentName
import android.os.Build
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import com.example.data.database.AppDatabase
import com.example.data.repository.FinanceRepository
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

/**
 * Real opt-in on-device Android NotificationListenerService for Bindora / PaisaIQ.
 *
 * Security, Privacy & Reliability:
 * - Processes notifications ONLY when explicit user consent is granted AND monitoring is active.
 * - Filters strictly to user-selected UPI app package names (GPay, PhonePe, Paytm, BHIM, etc.).
 * - Never requests READ_SMS, RECEIVE_SMS, or CALL_LOG permissions.
 * - Handles InboxStyle multi-line notifications & BigTextStyle alerts cleanly.
 * - Writes offline-first directly to local Room storage so offline payments are never lost.
 * - Auto-rebinds on unexpected disconnect and via [NotificationListenerRestartReceiver] on boot.
 * - Never logs raw notification text, titles, or financial amounts.
 */
class PaymentNotificationListenerService : NotificationListenerService() {

    companion object {
        val ALLOWED_UPI_PACKAGES: Set<String> = UpiMonitoringPreferences.SUPPORTED_UPI_APPS
            .map { it.packageName }
            .toSet()
    }

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onListenerConnected() {
        super.onListenerConnected()
        UpiMonitoringPreferences.setListenerConnected(applicationContext, true)
    }

    override fun onListenerDisconnected() {
        super.onListenerDisconnected()
        UpiMonitoringPreferences.setListenerConnected(applicationContext, false)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N &&
            UpiMonitoringPreferences.isMonitoringEnabled(applicationContext)
        ) {
            try {
                requestRebind(ComponentName(this, PaymentNotificationListenerService::class.java))
            } catch (_: Throwable) {
                // Ignore if system revokes access concurrently.
            }
        }
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        sbn ?: return
        val pkg = sbn.packageName ?: return

        // Enforce explicit user consent, monitoring pause toggle, and selected app allowlist
        if (!UpiMonitoringPreferences.isMonitoringEnabled(applicationContext)) return
        val selectedPackages = UpiMonitoringPreferences.getSelectedPackages(applicationContext)
        if (pkg !in selectedPackages) return

        val notification = sbn.notification ?: return
        // Skip ongoing summary/group header notifications to prevent duplicate detections
        if ((notification.flags and Notification.FLAG_GROUP_SUMMARY) != 0) return

        val extras = notification.extras ?: return
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty()
        val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()
        val regularText = extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()
        val inboxLines = extras.getCharSequenceArray(Notification.EXTRA_TEXT_LINES)
            ?.joinToString(" ") { it?.toString().orEmpty() }
            .orEmpty()
        val text = listOfNotNull(bigText, regularText, inboxLines.takeIf { it.isNotBlank() })
            .firstOrNull { it.isNotBlank() }
            ?: return

        val eventTimeMillis = if (sbn.postTime > 0L) sbn.postTime else System.currentTimeMillis()

        // Fast-path privacy & OTP scrub before launching database coroutine
        if (NotificationParser.parseNotification(title, text, pkg, eventTimeMillis) == null) return

        val db = AppDatabase.getDatabase(applicationContext)
        val repository = FinanceRepository(db.financeDao())
        serviceScope.launch {
            try {
                val captured = repository.processIncomingNotification(
                    title = title,
                    text = text,
                    sourcePackage = pkg,
                    eventTimeMillis = eventTimeMillis
                )
                if (captured != null) {
                    UpiMonitoringPreferences.recordLastCaptured(applicationContext, eventTimeMillis)
                }
            } catch (_: Exception) {
                // Fail safely without logging sensitive notification contents.
            }
        }
    }

    override fun onDestroy() {
        UpiMonitoringPreferences.setListenerConnected(applicationContext, false)
        super.onDestroy()
        serviceScope.cancel()
    }
}
