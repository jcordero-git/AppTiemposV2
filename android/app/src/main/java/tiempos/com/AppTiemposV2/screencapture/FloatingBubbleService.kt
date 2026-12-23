package tiempos.com.apptiemposv2.screencapture

import android.animation.ValueAnimator
import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.graphics.Outline
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.provider.Settings
import android.util.DisplayMetrics
import android.util.Log
import android.util.TypedValue
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.ViewOutlineProvider
import android.view.WindowManager
import android.view.animation.DecelerateInterpolator
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.core.app.NotificationCompat
import tiempos.com.apptiemposv2.MainActivity
import tiempos.com.apptiemposv2.R
import java.lang.ref.WeakReference
import kotlin.math.hypot

class FloatingBubbleService : Service(), ScreenCaptureStore.StateListener {

    companion object {
        private const val TAG = "FloatingBubbleService"
        private const val CHANNEL_ID = "tiempos_screen_capture_bubble"
        private const val NOTIF_ID = 4201

        const val ACTION_START = "tiempos.com.apptiemposv2.screencapture.ACTION_START"
        const val ACTION_STOP = "tiempos.com.apptiemposv2.screencapture.ACTION_STOP"
        const val ACTION_TOGGLE_PAUSE = "tiempos.com.apptiemposv2.screencapture.ACTION_TOGGLE_PAUSE"
        const val ACTION_REFRESH_UI = "tiempos.com.apptiemposv2.screencapture.ACTION_REFRESH_UI"
        const val ACTION_SCREEN_CAPTURE_RESULT = "tiempos.com.apptiemposv2.screencapture.ACTION_CAPTURE_RESULT"

        @Volatile
        private var instanceRef: WeakReference<FloatingBubbleService>? = null

        fun setTemporarilyHidden(hidden: Boolean) {
            instanceRef?.get()?.applyTemporaryHidden(hidden)
        }

        fun launchMainActivityWithCapture(context: Context, captureId: String) {
            val intent = Intent(context, MainActivity::class.java).apply {
                action = ACTION_SCREEN_CAPTURE_RESULT
                putExtra("captureId", captureId)
                addFlags(
                    Intent.FLAG_ACTIVITY_NEW_TASK or
                        Intent.FLAG_ACTIVITY_SINGLE_TOP or
                        Intent.FLAG_ACTIVITY_CLEAR_TOP
                )
            }
            try {
                context.startActivity(intent)
            } catch (e: Exception) {
                Log.e(TAG, "No se pudo abrir MainActivity: ${e.message}")
            }
        }
    }

    private lateinit var windowManager: WindowManager
    private val mainHandler = Handler(Looper.getMainLooper())

    private var bubbleRoot: FrameLayout? = null
    private var bubbleCircleContainer: FrameLayout? = null
    private var bubbleLogoView: ImageView? = null
    private var bubbleStatusOverlay: TextView? = null
    private var bubbleParams: WindowManager.LayoutParams? = null

    private var trashRoot: FrameLayout? = null
    private var trashCircle: TextView? = null

    private var menuRoot: LinearLayout? = null

    private var isTemporarilyHidden: Boolean = false

    private var screenWidth: Int = 1080
    private var screenHeight: Int = 1920

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        instanceRef = WeakReference(this)
        windowManager = getSystemService(WINDOW_SERVICE) as WindowManager
        updateScreenDimensions()
        createNotificationChannel()
        ScreenCaptureStore.addStateListener(this)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                stopSelf()
                return START_NOT_STICKY
            }
            ACTION_TOGGLE_PAUSE -> {
                val next = !ScreenCaptureStore.isPaused(this)
                ScreenCaptureStore.setPaused(this, next)
                refreshBubbleAppearance()
                updateNotification()
                return START_STICKY
            }
            ACTION_REFRESH_UI -> {
                refreshBubbleAppearance()
                updateBubbleVisibility()
                return START_STICKY
            }
        }

        if (!Settings.canDrawOverlays(this)) {
            Log.w(TAG, "Permiso SYSTEM_ALERT_WINDOW no otorgado")
            stopSelf()
            return START_NOT_STICKY
        }

        startAsForeground()
        ScreenCaptureStore.setBubbleServiceRunning(true)

        if (bubbleRoot == null) {
            setupBubbleOverlay()
            setupTrashOverlay()
        } else {
            refreshBubbleAppearance()
        }
        updateBubbleVisibility()

        return START_STICKY
    }

    override fun onDestroy() {
        mainHandler.removeCallbacksAndMessages(null)
        ScreenCaptureStore.removeStateListener(this)
        ScreenCaptureStore.setBubbleServiceRunning(false)
        dismissQuickMenu()
        removeViewSafe(bubbleRoot)
        removeViewSafe(trashRoot)
        bubbleRoot = null
        trashRoot = null
        instanceRef = null
        super.onDestroy()
    }

    private fun startAsForeground() {
        val notif = buildNotification()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(NOTIF_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        } else {
            startForeground(NOTIF_ID, notif)
        }
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Burbuja de Captura Rápida",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Mantiene activa la burbuja flotante para escanear números y montos en pantalla con OCR."
                setShowBadge(false)
            }
            val nm = getSystemService(NotificationManager::class.java)
            nm?.createNotificationChannel(channel)
        }
    }

    private fun buildNotification(): Notification {
        val paused = ScreenCaptureStore.isPaused(this)
        val openAppIntent = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val pauseIntent = PendingIntent.getService(
            this,
            1,
            Intent(this, FloatingBubbleService::class.java).apply { action = ACTION_TOGGLE_PAUSE },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val stopIntent = PendingIntent.getService(
            this,
            2,
            Intent(this, FloatingBubbleService::class.java).apply { action = ACTION_STOP },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val contentText = if (paused) {
            "Burbuja pausada. Toca Reanudar para continuar."
        } else {
            "Toca la burbuja en cualquier pantalla para escanear jugadas."
        }

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle("TIEMPOS • Captura Flotante")
            .setContentText(contentText)
            .setOngoing(true)
            .setSilent(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setContentIntent(openAppIntent)
            .addAction(0, if (paused) "Reanudar" else "Pausar", pauseIntent)
            .addAction(0, "Cerrar", stopIntent)
            .build()
    }

    private fun updateNotification() {
        try {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            nm.notify(NOTIF_ID, buildNotification())
        } catch (_e: Exception) {
        }
    }

    private fun overlayType(): Int {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_PHONE
        }
    }

    @SuppressLint("ClickableViewAccessibility")
    private fun setupBubbleOverlay() {
        val sizePx = dp(62)
        val circlePx = dp(56)

        val root = FrameLayout(this)

        val circleContainer = FrameLayout(this).apply {
            elevation = dp(6).toFloat()
            clipToOutline = true
            outlineProvider = object : ViewOutlineProvider() {
                override fun getOutline(view: View, outline: Outline) {
                    outline.setOval(0, 0, view.width, view.height)
                }
            }
        }

        val logoView = ImageView(this).apply {
            setImageResource(R.mipmap.ic_launcher_foreground)
            scaleType = ImageView.ScaleType.CENTER_CROP
            // Recortar margen transparente del adaptive-icon para que la tómbola llene bien la burbuja
            scaleX = 1.32f
            scaleY = 1.32f
        }
        circleContainer.addView(
            logoView,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        )

        val statusOverlay = TextView(this).apply {
            gravity = Gravity.CENTER
            setTextColor(Color.WHITE)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
            setTypeface(Typeface.DEFAULT_BOLD)
            visibility = View.GONE
        }
        circleContainer.addView(
            statusOverlay,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        )

        val circleLp = FrameLayout.LayoutParams(circlePx, circlePx, Gravity.CENTER)
        root.addView(circleContainer, circleLp)

        val defaultX = screenWidth - sizePx - dp(8)
        val defaultY = (screenHeight * 0.35f).toInt()
        val savedX = ScreenCaptureStore.getBubbleX(this, defaultX).coerceIn(0, (screenWidth - sizePx).coerceAtLeast(0))
        val savedY = ScreenCaptureStore.getBubbleY(this, defaultY).coerceIn(dp(40), (screenHeight - sizePx - dp(60)).coerceAtLeast(dp(40)))

        val lp = WindowManager.LayoutParams(
            sizePx,
            sizePx,
            overlayType(),
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = savedX
            y = savedY
        }

        bubbleRoot = root
        bubbleCircleContainer = circleContainer
        bubbleLogoView = logoView
        bubbleStatusOverlay = statusOverlay
        bubbleParams = lp

        refreshBubbleAppearance()
        attachTouchListener(root, lp, sizePx)

        try {
            windowManager.addView(root, lp)
        } catch (e: Exception) {
            Log.e(TAG, "Error añadiendo burbuja al WindowManager: ${e.message}")
            stopSelf()
        }
    }

    private fun setupTrashOverlay() {
        val container = FrameLayout(this).apply {
            visibility = View.GONE
        }
        val circleSize = dp(60)
        val trash = TextView(this).apply {
            gravity = Gravity.CENTER
            text = "✕"
            setTextColor(Color.WHITE)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 22f)
            setTypeface(Typeface.DEFAULT_BOLD)
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(Color.parseColor("#CC1F2937"))
                setStroke(dp(2), Color.WHITE)
            }
        }
        container.addView(trash, FrameLayout.LayoutParams(circleSize, circleSize, Gravity.CENTER))

        val lp = WindowManager.LayoutParams(
            dp(80),
            dp(80),
            overlayType(),
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
            y = dp(48)
        }

        trashRoot = container
        trashCircle = trash
        try {
            windowManager.addView(container, lp)
        } catch (_e: Exception) {
        }
    }

    @SuppressLint("ClickableViewAccessibility")
    private fun attachTouchListener(view: View, lp: WindowManager.LayoutParams, bubbleSizePx: Int) {
        var initialX = 0
        var initialY = 0
        var touchX = 0f
        var touchY = 0f
        var downTime = 0L
        var isDragging = false
        var longPressTriggered = false

        val longPressRunnable = Runnable {
            if (!isDragging) {
                longPressTriggered = true
                showQuickMenu()
            }
        }

        view.setOnTouchListener { _, event ->
            when (event.action) {
                MotionEvent.ACTION_DOWN -> {
                    dismissQuickMenu()
                    initialX = lp.x
                    initialY = lp.y
                    touchX = event.rawX
                    touchY = event.rawY
                    downTime = System.currentTimeMillis()
                    isDragging = false
                    longPressTriggered = false
                    mainHandler.postDelayed(longPressRunnable, 450L)
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = (event.rawX - touchX).toInt()
                    val dy = (event.rawY - touchY).toInt()
                    if (!isDragging && hypot(dx.toDouble(), dy.toDouble()) > dp(10)) {
                        isDragging = true
                        mainHandler.removeCallbacks(longPressRunnable)
                        trashRoot?.visibility = View.VISIBLE
                    }
                    if (isDragging && !longPressTriggered) {
                        lp.x = initialX + dx
                        lp.y = initialY + dy
                        updateViewLayoutSafe(view, lp)
                        updateTrashHighlight(event.rawX, event.rawY)
                    }
                    true
                }
                MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                    mainHandler.removeCallbacks(longPressRunnable)
                    trashRoot?.visibility = View.GONE

                    if (longPressTriggered) {
                        return@setOnTouchListener true
                    }

                    if (isDragging) {
                        if (isInTrashZone(event.rawX, event.rawY)) {
                            stopSelf()
                        } else {
                            snapToEdge(view, lp, bubbleSizePx)
                        }
                    } else if (System.currentTimeMillis() - downTime < 450L) {
                        handleBubbleTap()
                    }
                    true
                }
                else -> false
            }
        }
    }

    private fun isInTrashZone(rawX: Float, rawY: Float): Boolean {
        val trashCenterX = screenWidth / 2f
        val trashCenterY = screenHeight - dp(88).toFloat()
        return hypot((rawX - trashCenterX).toDouble(), (rawY - trashCenterY).toDouble()) < dp(68)
    }

    private fun updateTrashHighlight(rawX: Float, rawY: Float) {
        val active = isInTrashZone(rawX, rawY)
        val bg = trashCircle?.background as? GradientDrawable ?: return
        bg.setColor(Color.parseColor(if (active) "#EF4444" else "#CC1F2937"))
        trashCircle?.scaleX = if (active) 1.15f else 1.0f
        trashCircle?.scaleY = if (active) 1.15f else 1.0f
    }

    private fun snapToEdge(view: View, lp: WindowManager.LayoutParams, bubbleSizePx: Int) {
        updateScreenDimensions()
        val margin = dp(6)
        val targetX = if (lp.x + bubbleSizePx / 2 < screenWidth / 2) {
            margin
        } else {
            (screenWidth - bubbleSizePx - margin).coerceAtLeast(margin)
        }
        val clampedY = lp.y.coerceIn(dp(40), (screenHeight - bubbleSizePx - dp(56)).coerceAtLeast(dp(40)))
        lp.y = clampedY

        val animator = ValueAnimator.ofInt(lp.x, targetX).apply {
            duration = 200L
            interpolator = DecelerateInterpolator()
            addUpdateListener { anim ->
                lp.x = anim.animatedValue as Int
                updateViewLayoutSafe(view, lp)
            }
        }
        animator.start()
        ScreenCaptureStore.saveBubblePosition(this, targetX, clampedY)
    }

    private fun handleBubbleTap() {
        if (ScreenCaptureStore.isPaused(this)) {
            Toast.makeText(this, "Burbuja pausada. Mantén presionado para reanudar.", Toast.LENGTH_SHORT).show()
            return
        }

        if (ScreenCaptureStore.isOcrProcessing) {
            Toast.makeText(this, "Procesando captura OCR...", Toast.LENGTH_SHORT).show()
            return
        }

        triggerOcrFlow()
    }

    private fun triggerOcrFlow() {
        val intent = Intent(this, OcrConsentActivity::class.java).apply {
            addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK or
                    Intent.FLAG_ACTIVITY_MULTIPLE_TASK or
                    Intent.FLAG_ACTIVITY_NO_ANIMATION or
                    Intent.FLAG_ACTIVITY_EXCLUDE_FROM_RECENTS
            )
        }
        try {
            startActivity(intent)
        } catch (e: Exception) {
            Log.e(TAG, "No se pudo iniciar OcrConsentActivity: ${e.message}")
            Toast.makeText(this, "No se pudo iniciar la captura OCR.", Toast.LENGTH_SHORT).show()
        }
    }

    private fun showQuickMenu() {
        dismissQuickMenu()
        val bLp = bubbleParams ?: return
        val paused = ScreenCaptureStore.isPaused(this)

        val container = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(8), dp(8), dp(8), dp(8))
            background = GradientDrawable().apply {
                shape = GradientDrawable.RECTANGLE
                cornerRadius = dp(14).toFloat()
                setColor(Color.parseColor("#F2111827"))
                setStroke(dp(1), Color.parseColor("#374151"))
            }
            elevation = dp(10).toFloat()
        }

        fun addMenuItem(label: String, accentHex: String, onClick: () -> Unit) {
            val btn = TextView(this).apply {
                text = label
                setTextColor(Color.parseColor(accentHex))
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 13f)
                setTypeface(Typeface.DEFAULT_BOLD)
                setPadding(dp(12), dp(9), dp(12), dp(9))
                setOnClickListener {
                    dismissQuickMenu()
                    onClick()
                }
            }
            container.addView(btn)
        }

        addMenuItem("Escanear pantalla", "#34D399") { triggerOcrFlow() }
        addMenuItem(if (paused) "Reanudar" else "Pausar", "#FBBF24") {
            ScreenCaptureStore.setPaused(this, !paused)
            refreshBubbleAppearance()
            updateNotification()
        }
        addMenuItem("Cerrar burbuja", "#F87171") {
            stopSelf()
        }

        val isOnRightSide = bLp.x > screenWidth / 2
        val menuX = if (isOnRightSide) {
            (bLp.x - dp(164)).coerceAtLeast(dp(8))
        } else {
            (bLp.x + dp(66)).coerceAtMost(screenWidth - dp(172))
        }

        val menuLp = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            overlayType(),
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or WindowManager.LayoutParams.FLAG_WATCH_OUTSIDE_TOUCH,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = menuX
            y = bLp.y.coerceIn(dp(48), (screenHeight - dp(190)).coerceAtLeast(dp(48)))
        }

        container.setOnTouchListener { _, event ->
            if (event.action == MotionEvent.ACTION_OUTSIDE) {
                dismissQuickMenu()
                true
            } else {
                false
            }
        }

        menuRoot = container
        try {
            windowManager.addView(container, menuLp)
        } catch (_e: Exception) {
            menuRoot = null
        }
    }

    private fun dismissQuickMenu() {
        removeViewSafe(menuRoot)
        menuRoot = null
    }

    override fun onServiceStateChanged() {
        mainHandler.post {
            refreshBubbleAppearance()
            updateBubbleVisibility()
            updateNotification()
        }
    }

    private fun applyTemporaryHidden(hidden: Boolean) {
        mainHandler.post {
            isTemporarilyHidden = hidden
            if (hidden) dismissQuickMenu()
            updateBubbleVisibility()
        }
    }

    private fun updateBubbleVisibility() {
        val hideForOwnApp = ScreenCaptureStore.isAppInForeground && ScreenCaptureStore.isAutoHideInApp(this)
        val shouldHide = isTemporarilyHidden || hideForOwnApp
        bubbleRoot?.visibility = if (shouldHide) View.GONE else View.VISIBLE
        if (shouldHide) {
            dismissQuickMenu()
        }
    }

    private fun refreshBubbleAppearance() {
        val container = bubbleCircleContainer ?: return
        val statusView = bubbleStatusOverlay ?: return
        val paused = ScreenCaptureStore.isPaused(this)
        val ocrBusy = ScreenCaptureStore.isOcrProcessing

        val primaryColor = try {
            Color.parseColor(ScreenCaptureStore.getPrimaryColorHex(this))
        } catch (_e: Exception) {
            Color.parseColor("#1B8755")
        }

        val strokeColor = when {
            paused -> Color.parseColor("#6B7280")
            ocrBusy -> Color.parseColor("#2563EB")
            else -> primaryColor
        }

        container.background = GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setColor(Color.WHITE)
            setStroke(dp(3), strokeColor)
        }

        // Borde frontal sobre la imagen para que el anillo de color quede siempre nítido
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            container.foreground = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(Color.TRANSPARENT)
                setStroke(dp(3), strokeColor)
            }
        }

        when {
            ocrBusy -> {
                statusView.text = "OCR"
                statusView.setBackgroundColor(Color.parseColor("#CC1D4ED8"))
                statusView.visibility = View.VISIBLE
            }
            paused -> {
                statusView.text = "II"
                statusView.setBackgroundColor(Color.parseColor("#B31F2937"))
                statusView.visibility = View.VISIBLE
            }
            else -> {
                statusView.visibility = View.GONE
            }
        }

        bubbleRoot?.alpha = if (paused) 0.65f else 0.96f
    }

    private fun updateScreenDimensions() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                val bounds = windowManager.currentWindowMetrics.bounds
                screenWidth = bounds.width()
                screenHeight = bounds.height()
            } else {
                @Suppress("DEPRECATION")
                val dm = DisplayMetrics()
                @Suppress("DEPRECATION")
                windowManager.defaultDisplay.getMetrics(dm)
                screenWidth = dm.widthPixels
                screenHeight = dm.heightPixels
            }
        } catch (_e: Exception) {
        }
    }

    private fun updateViewLayoutSafe(view: View?, lp: WindowManager.LayoutParams) {
        if (view == null) return
        try {
            windowManager.updateViewLayout(view, lp)
        } catch (_e: Exception) {
        }
    }

    private fun removeViewSafe(view: View?) {
        if (view == null) return
        try {
            windowManager.removeView(view)
        } catch (_e: Exception) {
        }
    }

    private fun dp(value: Int): Int {
        return TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            value.toFloat(),
            resources.displayMetrics
        ).toInt()
    }
}
