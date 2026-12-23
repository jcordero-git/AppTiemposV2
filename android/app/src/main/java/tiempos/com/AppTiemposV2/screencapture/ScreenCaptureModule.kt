package tiempos.com.apptiemposv2.screencapture

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.util.Log
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableMap
import com.facebook.react.bridge.WritableMap
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.facebook.react.modules.core.PermissionAwareActivity
import java.lang.ref.WeakReference

class ScreenCaptureModule(
    private val reactContext: ReactApplicationContext
) : ReactContextBaseJavaModule(reactContext),
    ScreenCaptureStore.StateListener,
    ScreenCaptureStore.CaptureReadyListener {

    companion object {
        private const val TAG = "ScreenCaptureModule"
        private const val EVENT_CAPTURE_READY = "ScreenCapture:onCaptureReady"
        private const val EVENT_STATE_CHANGED = "ScreenCapture:onServiceStateChanged"
        private const val REQ_POST_NOTIFICATIONS = 4210

        @Volatile
        private var activeModuleRef: WeakReference<ScreenCaptureModule>? = null

        fun notifyPendingCaptureIfReady() {
            val mod = activeModuleRef?.get() ?: return
            val pending = ScreenCaptureStore.peekPendingCapture(mod.reactContext) ?: return
            mod.emitCapturePayload(pending)
        }
    }

    init {
        activeModuleRef = WeakReference(this)
        ScreenCaptureStore.addStateListener(this)
        ScreenCaptureStore.addCaptureReadyListener(this)
    }

    override fun getName(): String = "ScreenCaptureBubble"

    override fun invalidate() {
        ScreenCaptureStore.removeStateListener(this)
        ScreenCaptureStore.removeCaptureReadyListener(this)
        if (activeModuleRef?.get() === this) {
            activeModuleRef = null
        }
        super.invalidate()
    }

    @ReactMethod
    fun addListener(@Suppress("UNUSED_PARAMETER") eventName: String) {
        // Requerido por NativeEventEmitter en React Native
    }

    @ReactMethod
    fun removeListeners(@Suppress("UNUSED_PARAMETER") count: Int) {
        // Requerido por NativeEventEmitter en React Native
    }

    @ReactMethod
    fun getStatus(promise: Promise) {
        try {
            promise.resolve(buildStatusMap())
        } catch (e: Exception) {
            promise.reject("STATUS_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun requestOverlayPermission() {
        try {
            val intent = Intent(
                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:${reactContext.packageName}")
            ).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            reactContext.startActivity(intent)
        } catch (e: Exception) {
            Log.e(TAG, "Error abriendo permisos de superposición: ${e.message}")
        }
    }

    @ReactMethod
    fun requestNotificationPermission(promise: Promise) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            promise.resolve(true)
            return
        }
        val alreadyGranted = ContextCompat.checkSelfPermission(
            reactContext,
            Manifest.permission.POST_NOTIFICATIONS
        ) == PackageManager.PERMISSION_GRANTED
        if (alreadyGranted) {
            promise.resolve(true)
            return
        }

        val activity = currentActivity
        if (activity is PermissionAwareActivity) {
            try {
                activity.requestPermissions(
                    arrayOf(Manifest.permission.POST_NOTIFICATIONS),
                    REQ_POST_NOTIFICATIONS
                ) { requestCode, _, grantResults ->
                    if (requestCode == REQ_POST_NOTIFICATIONS) {
                        val granted = grantResults.isNotEmpty() && grantResults[0] == PackageManager.PERMISSION_GRANTED
                        promise.resolve(granted)
                        true
                    } else {
                        false
                    }
                }
                return
            } catch (e: Exception) {
                Log.w(TAG, "Fallback a ajustes de notificación: ${e.message}")
            }
        }

        try {
            val intent = Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
                putExtra(Settings.EXTRA_APP_PACKAGE, reactContext.packageName)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            reactContext.startActivity(intent)
            promise.resolve(false)
        } catch (e: Exception) {
            promise.reject("NOTIF_PERM_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun startBubble(options: ReadableMap?, promise: Promise) {
        try {
            if (!Settings.canDrawOverlays(reactContext)) {
                promise.reject("OVERLAY_REQUIRED", "Se requiere permiso para mostrar sobre otras aplicaciones.")
                return
            }

            if (options != null) {
                applyOptions(options)
            }
            ScreenCaptureStore.setPaused(reactContext, false)

            val intent = Intent(reactContext, FloatingBubbleService::class.java).apply {
                action = FloatingBubbleService.ACTION_START
            }
            ContextCompat.startForegroundService(reactContext, intent)
            promise.resolve(true)
        } catch (e: Exception) {
            Log.e(TAG, "Error iniciando burbuja flotante: ${e.message}")
            promise.reject("START_BUBBLE_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun stopBubble(promise: Promise) {
        try {
            val intent = Intent(reactContext, FloatingBubbleService::class.java)
            reactContext.stopService(intent)
            ScreenCaptureStore.setBubbleServiceRunning(false)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("STOP_BUBBLE_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun updatePreferences(options: ReadableMap?) {
        if (options == null) return
        applyOptions(options)
        if (ScreenCaptureStore.isBubbleServiceRunning) {
            try {
                val intent = Intent(reactContext, FloatingBubbleService::class.java).apply {
                    action = FloatingBubbleService.ACTION_REFRESH_UI
                }
                reactContext.startService(intent)
            } catch (_e: Exception) {
            }
        }
    }

    @ReactMethod
    fun triggerOcrCapture() {
        try {
            val intent = Intent(reactContext, OcrConsentActivity::class.java).apply {
                addFlags(
                    Intent.FLAG_ACTIVITY_NEW_TASK or
                        Intent.FLAG_ACTIVITY_MULTIPLE_TASK or
                        Intent.FLAG_ACTIVITY_NO_ANIMATION or
                        Intent.FLAG_ACTIVITY_EXCLUDE_FROM_RECENTS
                )
            }
            reactContext.startActivity(intent)
        } catch (e: Exception) {
            Log.e(TAG, "Error lanzando captura OCR: ${e.message}")
        }
    }

    @ReactMethod
    fun consumePendingCapture(promise: Promise) {
        try {
            val payload = ScreenCaptureStore.consumePendingCapture(reactContext)
            if (payload == null) {
                promise.resolve(null)
            } else {
                promise.resolve(payloadToWritableMap(payload))
            }
        } catch (e: Exception) {
            promise.reject("CONSUME_CAPTURE_ERROR", e.message, e)
        }
    }

    private fun applyOptions(options: ReadableMap) {
        if (options.hasKey("autoHideInApp")) {
            ScreenCaptureStore.setAutoHideInApp(reactContext, options.getBoolean("autoHideInApp"))
        }
        if (options.hasKey("primaryColor") && !options.isNull("primaryColor")) {
            val hex = options.getString("primaryColor")
            if (!hex.isNullOrBlank()) {
                ScreenCaptureStore.setPrimaryColorHex(reactContext, hex)
            }
        }
        if (options.hasKey("isDarkMode")) {
            ScreenCaptureStore.setDarkMode(reactContext, options.getBoolean("isDarkMode"))
        }
        if (options.hasKey("paused")) {
            ScreenCaptureStore.setPaused(reactContext, options.getBoolean("paused"))
        }
        if (options.hasKey("appInForeground")) {
            ScreenCaptureStore.setAppInForeground(options.getBoolean("appInForeground"))
        }
    }

    override fun onServiceStateChanged() {
        if (!reactContext.hasActiveReactInstance()) return
        try {
            reactContext
                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit(EVENT_STATE_CHANGED, buildStatusMap())
        } catch (_e: Exception) {
        }
    }

    override fun onCaptureStored(payload: CapturePayload) {
        emitCapturePayload(payload)
    }

    private fun emitCapturePayload(payload: CapturePayload) {
        if (!reactContext.hasActiveReactInstance()) return
        try {
            reactContext
                .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
                .emit(EVENT_CAPTURE_READY, payloadToWritableMap(payload))
        } catch (e: Exception) {
            Log.w(TAG, "No se pudo emitir evento de captura a JS: ${e.message}")
        }
    }

    private fun buildStatusMap(): WritableMap {
        val map = Arguments.createMap()
        map.putBoolean("overlayGranted", Settings.canDrawOverlays(reactContext))
        map.putBoolean("notificationsGranted", isNotificationGranted(reactContext))
        map.putBoolean("bubbleRunning", ScreenCaptureStore.isBubbleServiceRunning)
        map.putBoolean("paused", ScreenCaptureStore.isPaused(reactContext))
        map.putBoolean("autoHideInApp", ScreenCaptureStore.isAutoHideInApp(reactContext))
        map.putBoolean("ocrProcessing", ScreenCaptureStore.isOcrProcessing)
        return map
    }

    private fun payloadToWritableMap(payload: CapturePayload): WritableMap {
        val map = Arguments.createMap()
        map.putString("id", payload.id)
        map.putString("source", payload.source)
        map.putString("sourcePackage", payload.sourcePackage)
        if (payload.contactHint != null) {
            map.putString("contactHint", payload.contactHint)
        } else {
            map.putNull("contactHint")
        }
        map.putString("rawText", payload.rawText)
        val arr = Arguments.createArray()
        payload.blocks.forEach { arr.pushString(it) }
        map.putArray("blocks", arr)
        map.putDouble("timestamp", payload.timestamp.toDouble())
        return map
    }

    private fun isNotificationGranted(context: Context): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return true
        return ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.POST_NOTIFICATIONS
        ) == PackageManager.PERMISSION_GRANTED
    }
}
