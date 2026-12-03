package com.brightwhitemobile

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.os.Handler
import android.os.Looper
import androidx.core.content.ContextCompat
import androidx.core.location.LocationManagerCompat
import androidx.core.os.CancellationSignal
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableMap
import com.google.android.gms.common.ConnectionResult
import com.google.android.gms.common.GoogleApiAvailability
import com.google.android.gms.location.CurrentLocationRequest
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.android.gms.tasks.CancellationTokenSource
import java.util.concurrent.atomic.AtomicBoolean

class FusedLocationModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "BrightWhiteLocation"

    @SuppressLint("MissingPermission")
    @ReactMethod
    fun getCurrentLocation(options: ReadableMap?, promise: Promise) {
        val fineGranted = ContextCompat.checkSelfPermission(
            reactContext,
            Manifest.permission.ACCESS_FINE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        val coarseGranted = ContextCompat.checkSelfPermission(
            reactContext,
            Manifest.permission.ACCESS_COARSE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED

        if (!fineGranted && !coarseGranted) {
            promise.reject("PERMISSION_DENIED", "Location permission was not granted")
            return
        }

        val locationManager =
            reactContext.getSystemService(Context.LOCATION_SERVICE) as? LocationManager
        if (locationManager == null || !LocationManagerCompat.isLocationEnabled(locationManager)) {
            promise.reject(
                "LOCATION_DISABLED",
                "Device location services are disabled. Please turn on Location in Settings."
            )
            return
        }

        val enableHighAccuracy =
            if (options != null && options.hasKey("enableHighAccuracy")) {
                options.getBoolean("enableHighAccuracy")
            } else {
                true
            }
        val timeoutMs =
            if (options != null && options.hasKey("timeout")) {
                options.getDouble("timeout").toLong().coerceIn(3000L, 30000L)
            } else {
                15000L
            }
        val maxAgeMs =
            if (options != null && options.hasKey("maximumAge")) {
                options.getDouble("maximumAge").toLong().coerceAtLeast(0L)
            } else {
                0L
            }

        val gmsAvailable = GoogleApiAvailability.getInstance()
            .isGooglePlayServicesAvailable(reactContext) == ConnectionResult.SUCCESS

        if (gmsAvailable) {
            requestViaFusedProvider(
                locationManager = locationManager,
                fineGranted = fineGranted,
                enableHighAccuracy = enableHighAccuracy,
                timeoutMs = timeoutMs,
                maxAgeMs = maxAgeMs,
                promise = promise
            )
        } else {
            requestViaLocationManager(
                locationManager = locationManager,
                fineGranted = fineGranted,
                enableHighAccuracy = enableHighAccuracy,
                timeoutMs = timeoutMs,
                promise = promise
            )
        }
    }

    @SuppressLint("MissingPermission")
    private fun requestViaFusedProvider(
        locationManager: LocationManager,
        fineGranted: Boolean,
        enableHighAccuracy: Boolean,
        timeoutMs: Long,
        maxAgeMs: Long,
        promise: Promise
    ) {
        val settled = AtomicBoolean(false)
        val cts = CancellationTokenSource()
        val handler = Handler(Looper.getMainLooper())

        val timeoutRunnable = Runnable {
            if (settled.compareAndSet(false, true)) {
                cts.cancel()
                promise.reject("TIMEOUT", "Location request timed out")
            }
        }
        handler.postDelayed(timeoutRunnable, timeoutMs + 1000L)

        val priority = if (enableHighAccuracy && fineGranted) {
            Priority.PRIORITY_HIGH_ACCURACY
        } else {
            Priority.PRIORITY_BALANCED_POWER_ACCURACY
        }

        val request = CurrentLocationRequest.Builder()
            .setPriority(priority)
            .setDurationMillis(timeoutMs)
            .setMaxUpdateAgeMillis(maxAgeMs)
            .build()

        val client = LocationServices.getFusedLocationProviderClient(reactContext)
        client.getCurrentLocation(request, cts.token)
            .addOnSuccessListener { location: Location? ->
                if (location != null) {
                    if (settled.compareAndSet(false, true)) {
                        handler.removeCallbacks(timeoutRunnable)
                        promise.resolve(locationToMap(location, "fused"))
                    }
                } else {
                    if (settled.compareAndSet(false, true)) {
                        handler.removeCallbacks(timeoutRunnable)
                        requestViaLocationManager(
                            locationManager = locationManager,
                            fineGranted = fineGranted,
                            enableHighAccuracy = enableHighAccuracy,
                            timeoutMs = timeoutMs.coerceAtMost(10000L),
                            promise = promise
                        )
                    }
                }
            }
            .addOnFailureListener { error ->
                if (settled.compareAndSet(false, true)) {
                    handler.removeCallbacks(timeoutRunnable)
                    requestViaLocationManager(
                        locationManager = locationManager,
                        fineGranted = fineGranted,
                        enableHighAccuracy = enableHighAccuracy,
                        timeoutMs = timeoutMs.coerceAtMost(10000L),
                        promise = promise
                    )
                }
            }
    }

    @SuppressLint("MissingPermission")
    private fun requestViaLocationManager(
        locationManager: LocationManager,
        fineGranted: Boolean,
        enableHighAccuracy: Boolean,
        timeoutMs: Long,
        promise: Promise
    ) {
        val provider = when {
            enableHighAccuracy && fineGranted &&
                locationManager.isProviderEnabled(LocationManager.GPS_PROVIDER) ->
                LocationManager.GPS_PROVIDER
            locationManager.isProviderEnabled(LocationManager.NETWORK_PROVIDER) ->
                LocationManager.NETWORK_PROVIDER
            fineGranted && locationManager.isProviderEnabled(LocationManager.GPS_PROVIDER) ->
                LocationManager.GPS_PROVIDER
            else -> null
        }

        if (provider == null) {
            promise.reject("POSITION_UNAVAILABLE", "No location provider available")
            return
        }

        val settled = AtomicBoolean(false)
        val cancellationSignal = CancellationSignal()
        val handler = Handler(Looper.getMainLooper())

        val timeoutRunnable = Runnable {
            if (settled.compareAndSet(false, true)) {
                cancellationSignal.cancel()
                promise.reject("TIMEOUT", "Location request timed out")
            }
        }
        handler.postDelayed(timeoutRunnable, timeoutMs)

        LocationManagerCompat.getCurrentLocation(
            locationManager,
            provider,
            cancellationSignal,
            ContextCompat.getMainExecutor(reactContext)
        ) { location ->
            if (settled.compareAndSet(false, true)) {
                handler.removeCallbacks(timeoutRunnable)
                if (location != null) {
                    promise.resolve(locationToMap(location, provider))
                } else {
                    promise.reject("POSITION_UNAVAILABLE", "Unable to determine current location")
                }
            }
        }
    }

    private fun locationToMap(location: Location, provider: String) = Arguments.createMap().apply {
        putDouble("latitude", location.latitude)
        putDouble("longitude", location.longitude)
        putDouble("accuracy", location.accuracy.toDouble())
        putDouble("timestamp", location.time.toDouble())
        putString("provider", provider)
    }
}
