package com.brightwhitemobile

import android.app.Service
import android.content.Intent
import android.os.IBinder

/**
 * Stub service: Foreground service capability was removed to comply with
 * Google Play Console policies and remove the foreground service declaration requirement.
 */
class DriverTripLocationService : Service() {
  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    stopSelf()
    return START_NOT_STICKY
  }
}
