package tiempos.com.apptiemposv2.screencapture

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID
import java.util.concurrent.CopyOnWriteArraySet

data class CapturePayload(
    val id: String = UUID.randomUUID().toString(),
    val source: String, // "ocr"
    val sourcePackage: String,
    val contactHint: String?,
    val rawText: String,
    val blocks: List<String>,
    val timestamp: Long = System.currentTimeMillis()
) {
    fun toJson(): JSONObject {
        val obj = JSONObject()
        obj.put("id", id)
        obj.put("source", source)
        obj.put("sourcePackage", sourcePackage)
        obj.put("contactHint", contactHint ?: JSONObject.NULL)
        obj.put("rawText", rawText)
        val arr = JSONArray()
        blocks.forEach { arr.put(it) }
        obj.put("blocks", arr)
        obj.put("timestamp", timestamp)
        return obj
    }

    companion object {
        fun fromJson(raw: String): CapturePayload? {
            return try {
                val obj = JSONObject(raw)
                val blocksArr = obj.optJSONArray("blocks") ?: JSONArray()
                val blocks = mutableListOf<String>()
                for (i in 0 until blocksArr.length()) {
                    val v = blocksArr.optString(i, "")
                    if (v.isNotBlank()) blocks.add(v)
                }
                val contact = if (obj.isNull("contactHint")) {
                    null
                } else {
                    obj.optString("contactHint", "").ifBlank { null }
                }
                CapturePayload(
                    id = obj.optString("id", UUID.randomUUID().toString()),
                    source = obj.optString("source", "ocr"),
                    sourcePackage = obj.optString("sourcePackage", "ocr_screen"),
                    contactHint = contact,
                    rawText = obj.optString("rawText", ""),
                    blocks = blocks,
                    timestamp = obj.optLong("timestamp", System.currentTimeMillis())
                )
            } catch (_e: Exception) {
                null
            }
        }
    }
}

object ScreenCaptureStore {
    private const val PREFS_NAME = "screen_capture_bubble_prefs"
    private const val KEY_PENDING_JSON = "pending_capture_json"
    private const val KEY_PENDING_TS = "pending_capture_ts"
    private const val KEY_AUTO_HIDE_IN_APP = "auto_hide_in_app"
    private const val KEY_PRIMARY_COLOR = "primary_color_hex"
    private const val KEY_DARK_MODE = "is_dark_mode"
    private const val KEY_PAUSED = "is_paused"
    private const val KEY_BUBBLE_X = "bubble_x"
    private const val KEY_BUBBLE_Y = "bubble_y"

    private const val PENDING_TTL_MS = 90_000L

    interface StateListener {
        fun onServiceStateChanged()
    }

    interface CaptureReadyListener {
        fun onCaptureStored(payload: CapturePayload)
    }

    private val stateListeners = CopyOnWriteArraySet<StateListener>()
    private val captureListeners = CopyOnWriteArraySet<CaptureReadyListener>()

    @Volatile
    private var inMemoryPending: CapturePayload? = null

    @Volatile
    var isBubbleServiceRunning: Boolean = false
        private set

    @Volatile
    private var ocrProcessingFlag: Boolean = false

    @Volatile
    private var ocrProcessingStartedAt: Long = 0L

    val isOcrProcessing: Boolean
        get() {
            if (!ocrProcessingFlag) return false
            // Auto-reset de seguridad si pasaron más de 12s sin concluir
            if (System.currentTimeMillis() - ocrProcessingStartedAt > 12_000L) {
                ocrProcessingFlag = false
                return false
            }
            return true
        }

    @Volatile
    var isAppInForeground: Boolean = true
        private set

    private fun prefs(context: Context): SharedPreferences {
        return context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    }

    fun addStateListener(listener: StateListener) {
        stateListeners.add(listener)
    }

    fun removeStateListener(listener: StateListener) {
        stateListeners.remove(listener)
    }

    fun addCaptureReadyListener(listener: CaptureReadyListener) {
        captureListeners.add(listener)
    }

    fun removeCaptureReadyListener(listener: CaptureReadyListener) {
        captureListeners.remove(listener)
    }

    fun setBubbleServiceRunning(running: Boolean) {
        if (isBubbleServiceRunning != running) {
            isBubbleServiceRunning = running
            notifyStateChanged()
        }
    }

    fun setOcrProcessing(processing: Boolean) {
        val changed = ocrProcessingFlag != processing
        ocrProcessingFlag = processing
        ocrProcessingStartedAt = if (processing) System.currentTimeMillis() else 0L
        if (changed) {
            notifyStateChanged()
        }
    }

    fun setAppInForeground(inForeground: Boolean) {
        if (isAppInForeground != inForeground) {
            isAppInForeground = inForeground
            notifyStateChanged()
        }
    }

    fun notifyStateChanged() {
        stateListeners.forEach {
            try {
                it.onServiceStateChanged()
            } catch (_e: Exception) {
            }
        }
    }

    @Synchronized
    fun savePendingCapture(context: Context, payload: CapturePayload) {
        inMemoryPending = payload
        prefs(context).edit()
            .putString(KEY_PENDING_JSON, payload.toJson().toString())
            .putLong(KEY_PENDING_TS, System.currentTimeMillis())
            .apply()

        captureListeners.forEach {
            try {
                it.onCaptureStored(payload)
            } catch (_e: Exception) {
            }
        }
    }

    @Synchronized
    fun peekPendingCapture(context: Context): CapturePayload? {
        val mem = inMemoryPending
        if (mem != null) {
            if (System.currentTimeMillis() - mem.timestamp <= PENDING_TTL_MS) {
                return mem
            }
            inMemoryPending = null
        }
        val p = prefs(context)
        val raw = p.getString(KEY_PENDING_JSON, null) ?: return null
        val savedAt = p.getLong(KEY_PENDING_TS, 0L)
        if (System.currentTimeMillis() - savedAt > PENDING_TTL_MS) {
            p.edit().remove(KEY_PENDING_JSON).remove(KEY_PENDING_TS).apply()
            return null
        }
        return CapturePayload.fromJson(raw)
    }

    @Synchronized
    fun consumePendingCapture(context: Context): CapturePayload? {
        val payload = peekPendingCapture(context)
        inMemoryPending = null
        prefs(context).edit()
            .remove(KEY_PENDING_JSON)
            .remove(KEY_PENDING_TS)
            .apply()
        return payload
    }

    fun isAutoHideInApp(context: Context): Boolean = prefs(context).getBoolean(KEY_AUTO_HIDE_IN_APP, true)

    fun setAutoHideInApp(context: Context, enabled: Boolean) {
        prefs(context).edit().putBoolean(KEY_AUTO_HIDE_IN_APP, enabled).apply()
        notifyStateChanged()
    }

    fun getPrimaryColorHex(context: Context): String =
        prefs(context).getString(KEY_PRIMARY_COLOR, "#1B8755") ?: "#1B8755"

    fun setPrimaryColorHex(context: Context, hex: String) {
        prefs(context).edit().putString(KEY_PRIMARY_COLOR, hex).apply()
    }

    fun isDarkMode(context: Context): Boolean = prefs(context).getBoolean(KEY_DARK_MODE, false)

    fun setDarkMode(context: Context, dark: Boolean) {
        prefs(context).edit().putBoolean(KEY_DARK_MODE, dark).apply()
    }

    fun isPaused(context: Context): Boolean = prefs(context).getBoolean(KEY_PAUSED, false)

    fun setPaused(context: Context, paused: Boolean) {
        prefs(context).edit().putBoolean(KEY_PAUSED, paused).apply()
        notifyStateChanged()
    }

    fun saveBubblePosition(context: Context, x: Int, y: Int) {
        prefs(context).edit()
            .putInt(KEY_BUBBLE_X, x)
            .putInt(KEY_BUBBLE_Y, y)
            .apply()
    }

    fun getBubbleX(context: Context, defaultX: Int): Int = prefs(context).getInt(KEY_BUBBLE_X, defaultX)
    fun getBubbleY(context: Context, defaultY: Int): Int = prefs(context).getInt(KEY_BUBBLE_Y, defaultY)
}
