package com.brightwhitemobile

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import java.util.concurrent.atomic.AtomicInteger

class SystemNotificationModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "SystemNotification"

    companion object {
        const val CHANNEL_ID = "bright_white_notifications"
        private val notificationIdCounter = AtomicInteger(1000)
        private var instance: SystemNotificationModule? = null

        fun handleIntent(intent: Intent?) {
            instance?.sendNotificationTapEvent(intent)
        }
    }

    init {
        instance = this
    }

    private fun sendNotificationTapEvent(intent: Intent?) {
        if (intent == null) return
        val extras: Bundle? = intent.extras
        if (extras == null) return
        val map = Arguments.createMap()
        for (key in extras.keySet()) {
            val value = extras.get(key)
            if (value is String) {
                map.putString(key, value)
            } else if (value != null) {
                map.putString(key, value.toString())
            }
        }
        if (map.hasKey("orderId") || map.hasKey("assignmentId") || map.hasKey("notificationType") || map.hasKey("eventType")) {
            try {
                reactContext
                    .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                    ?.emit("onSystemNotificationTap", map)
            } catch (_: Exception) {}
        }
    }

    @ReactMethod
    fun displayNotification(title: String, body: String, data: ReadableMap?, promise: Promise) {
        try {
            val notificationManager =
                reactContext.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
            if (notificationManager == null) {
                promise.reject("UNAVAILABLE", "NotificationManager is not available")
                return
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val existingChannel = notificationManager.getNotificationChannel(CHANNEL_ID)
                if (existingChannel == null) {
                    val channel = NotificationChannel(
                        CHANNEL_ID,
                        "Bright & White Notifications",
                        NotificationManager.IMPORTANCE_HIGH
                    ).apply {
                        description = "Order updates, delivery tracking, and account alerts"
                        enableLights(true)
                        enableVibration(true)
                    }
                    notificationManager.createNotificationChannel(channel)
                }
            }

            val intent = Intent(reactContext, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
                action = Intent.ACTION_VIEW
                if (data != null) {
                    val map = data.toHashMap()
                    for ((key, value) in map) {
                        if (value is String) {
                            putExtra(key, value)
                        } else if (value != null) {
                            putExtra(key, value.toString())
                        }
                    }
                }
            }

            val notificationId = notificationIdCounter.incrementAndGet()
            val pendingIntent = PendingIntent.getActivity(
                reactContext,
                notificationId,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            val builder = NotificationCompat.Builder(reactContext, CHANNEL_ID)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(NotificationCompat.BigTextStyle().bigText(body))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setDefaults(NotificationCompat.DEFAULT_ALL)
                .setAutoCancel(true)
                .setContentIntent(pendingIntent)

            NotificationManagerCompat.from(reactContext).notify(notificationId, builder.build())
            promise.resolve(notificationId)
        } catch (e: Exception) {
            promise.reject("DISPLAY_FAILED", e.message, e)
        }
    }

    @ReactMethod
    fun getInitialNotification(promise: Promise) {
        try {
            val activity = reactContext.currentActivity
            val intent = activity?.intent
            val extras: Bundle? = intent?.extras
            if (extras != null && (extras.containsKey("orderId") || extras.containsKey("assignmentId") || extras.containsKey("notificationType") || extras.containsKey("eventType"))) {
                val map = Arguments.createMap()
                for (key in extras.keySet()) {
                    val value = extras.get(key)
                    if (value is String) {
                        map.putString(key, value)
                    } else if (value != null) {
                        map.putString(key, value.toString())
                    }
                }
                // Clear extras so it does not re-trigger on subsequent calls
                intent.removeExtra("orderId")
                intent.removeExtra("assignmentId")
                intent.removeExtra("notificationType")
                intent.removeExtra("eventType")
                promise.resolve(map)
                return
            }
            promise.resolve(null)
        } catch (_: Exception) {
            promise.resolve(null)
        }
    }

    @ReactMethod
    fun areNotificationsEnabled(promise: Promise) {
        try {
            val enabled = NotificationManagerCompat.from(reactContext).areNotificationsEnabled()
            promise.resolve(enabled)
        } catch (_: Exception) {
            promise.resolve(false)
        }
    }
}
