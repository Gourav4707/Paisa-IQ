package com.example.data.ingestion

import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.service.notification.NotificationListenerService

/**
 * Rebinds [PaymentNotificationListenerService] automatically after device reboot
 * or app update if the user has granted Notification Access and enabled monitoring.
 */
class NotificationListenerRestartReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent?) {
        val action = intent?.action ?: return
        if (action != Intent.ACTION_BOOT_COMPLETED && action != Intent.ACTION_MY_PACKAGE_REPLACED) {
            return
        }
        if (
            UpiMonitoringPreferences.isNotificationAccessGranted(context) &&
            UpiMonitoringPreferences.isMonitoringEnabled(context)
        ) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                try {
                    NotificationListenerService.requestRebind(
                        ComponentName(context, PaymentNotificationListenerService::class.java)
                    )
                } catch (_: Throwable) {
                    // Fail safely if OEM restricts early rebind before user unlock.
                }
            }
        }
    }
}
