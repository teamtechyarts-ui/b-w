package com.brightwhitemobile

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.uimanager.ViewManager

class DriverTripLocationPackage : ReactPackage {
  override fun createNativeModules(context: ReactApplicationContext): List<NativeModule> =
    listOf(DriverTripLocationModule(context))

  override fun createViewManagers(context: ReactApplicationContext): List<ViewManager<*, *>> = emptyList()
}

class DriverTripLocationModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  override fun getName(): String = "DriverTripLocation"

  @ReactMethod
  fun start(assignmentId: String, token: String, apiBaseUrl: String, promise: Promise) {
    // Graceful resolution without starting foreground service, satisfying Play Console policy
    promise.resolve(true)
  }

  @ReactMethod
  fun stop(promise: Promise) {
    promise.resolve(true)
  }
}
