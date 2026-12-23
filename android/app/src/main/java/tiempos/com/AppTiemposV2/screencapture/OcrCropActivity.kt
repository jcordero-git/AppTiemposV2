package tiempos.com.apptiemposv2.screencapture

import android.app.Activity
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.util.Log
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import java.io.File
import kotlin.math.min

/**
 * Paso intermedio tras la captura de pantalla: permite al usuario recortar la región exacta
 * (ej. un único mensaje de WhatsApp) o usar la pantalla completa antes de ejecutar ML Kit OCR.
 */
class OcrCropActivity : Activity() {

    companion object {
        private const val TAG = "OcrCropActivity"
        const val EXTRA_IMAGE_PATH = "extra_ocr_image_path"
    }

    private var imagePath: String? = null
    private var sourceBitmap: Bitmap? = null
    private var displayedImageBounds = RectF()
    private var displayedScale = 1f

    private lateinit var imageView: ImageView
    private lateinit var cropOverlay: CropOverlayView
    private lateinit var loadingOverlay: FrameLayout
    private var isProcessing = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        FloatingBubbleService.setTemporarilyHidden(true)

        imagePath = intent?.getStringExtra(EXTRA_IMAGE_PATH)
        val path = imagePath
        if (path.isNullOrBlank()) {
            finish()
            return
        }

        val bitmap = try {
            BitmapFactory.decodeFile(path)
        } catch (e: Exception) {
            Log.e(TAG, "Error leyendo captura temporal: ${e.message}")
            null
        }

        if (bitmap == null) {
            Toast.makeText(this, "No se pudo cargar la captura de pantalla.", Toast.LENGTH_SHORT).show()
            cleanupTempFile()
            finish()
            return
        }
        sourceBitmap = bitmap

        val primaryColor = try {
            Color.parseColor(ScreenCaptureStore.getPrimaryColorHex(this))
        } catch (_e: Exception) {
            Color.parseColor("#1B8755")
        }

        buildUi(bitmap, primaryColor)
    }

    private fun buildUi(bitmap: Bitmap, primaryColor: Int) {
        val root = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#0B0B0D"))
        }

        // Layout vertical: barra superior + área de recorte + barra inferior de acciones
        val mainCol = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
        }

        // 1. Barra superior informativa
        val topBar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setBackgroundColor(Color.parseColor("#141418"))
            setPadding(dp(14), dp(12), dp(14), dp(12))
        }
        val titleText = TextView(this).apply {
            text = "Recorta el mensaje a extraer"
            setTextColor(Color.WHITE)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
            setTypeface(Typeface.DEFAULT_BOLD)
        }
        val subtitleText = TextView(this).apply {
            text = "Arrastra las esquinas o bordes sobre las jugadas"
            setTextColor(Color.parseColor("#A1A1AA"))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
        }
        val titleCol = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            addView(titleText)
            addView(subtitleText)
        }
        topBar.addView(titleCol, LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f))

        mainCol.addView(
            topBar,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        )

        // 2. Lienzo central con imagen + overlay interactivo
        val stage = FrameLayout(this).apply {
            setBackgroundColor(Color.BLACK)
        }

        imageView = ImageView(this).apply {
            scaleType = ImageView.ScaleType.FIT_CENTER
            setImageBitmap(bitmap)
        }
        stage.addView(
            imageView,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        )

        cropOverlay = CropOverlayView(this).apply {
            setAccentColor(primaryColor)
        }
        stage.addView(
            cropOverlay,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        )

        stage.addOnLayoutChangeListener { _, _, _, _, _, _, _, _, _ ->
            computeDisplayedImageBounds(stage.width, stage.height, bitmap.width, bitmap.height)
        }

        mainCol.addView(
            stage,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                0,
                1f
            )
        )

        // 3. Barra inferior de acciones
        val bottomBar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setBackgroundColor(Color.parseColor("#141418"))
            setPadding(dp(12), dp(10), dp(12), dp(12))
        }

        val cancelBtn = buildPillButton(
            label = "Cancelar",
            bgColor = Color.parseColor("#27272F"),
            textColor = Color.parseColor("#E4E4E7")
        ) {
            if (!isProcessing) closeCropTask()
        }

        val fullBtn = buildPillButton(
            label = "Todo",
            bgColor = Color.parseColor("#27272F"),
            textColor = Color.parseColor("#93C5FD")
        ) {
            if (!isProcessing) {
                cropOverlay.selectFullImage()
                extractAndContinue(useFullBitmap = true)
            }
        }

        val extractBtn = buildPillButton(
            label = "Extraer selección",
            bgColor = primaryColor,
            textColor = Color.WHITE
        ) {
            if (!isProcessing) {
                extractAndContinue(useFullBitmap = false)
            }
        }

        bottomBar.addView(cancelBtn, LinearLayout.LayoutParams(0, dp(44), 1f).apply { marginEnd = dp(8) })
        bottomBar.addView(fullBtn, LinearLayout.LayoutParams(0, dp(44), 0.9f).apply { marginEnd = dp(8) })
        bottomBar.addView(extractBtn, LinearLayout.LayoutParams(0, dp(44), 1.6f))

        mainCol.addView(
            bottomBar,
            LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        )

        root.addView(
            mainCol,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        )

        // 4. Overlay de carga mientras corre ML Kit OCR
        loadingOverlay = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#B3000000"))
            visibility = View.GONE
            isClickable = true
            isFocusable = true
        }
        val loadingCard = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(dp(24), dp(18), dp(24), dp(18))
            background = GradientDrawable().apply {
                shape = GradientDrawable.RECTANGLE
                cornerRadius = dp(14).toFloat()
                setColor(Color.parseColor("#18181D"))
            }
            addView(ProgressBar(this@OcrCropActivity))
            addView(
                TextView(this@OcrCropActivity).apply {
                    text = "Leyendo texto..."
                    setTextColor(Color.WHITE)
                    setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
                    setTypeface(Typeface.DEFAULT_BOLD)
                    setPadding(0, dp(10), 0, 0)
                }
            )
        }
        loadingOverlay.addView(
            loadingCard,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.WRAP_CONTENT,
                FrameLayout.LayoutParams.WRAP_CONTENT,
                Gravity.CENTER
            )
        )
        root.addView(
            loadingOverlay,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        )

        // Respetar barra de estado y barra de navegación del sistema (Samsung / Pixel / Android 14-15)
        ViewCompat.setOnApplyWindowInsetsListener(root) { _, insets ->
            val sysBars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            topBar.setPadding(dp(14), dp(12) + sysBars.top, dp(14), dp(10))
            bottomBar.setPadding(dp(12), dp(10), dp(12), dp(12) + sysBars.bottom)
            insets
        }

        setContentView(root)
    }

    private fun buildPillButton(
        label: String,
        bgColor: Int,
        textColor: Int,
        onClick: () -> Unit
    ): TextView {
        return TextView(this).apply {
            text = label
            gravity = Gravity.CENTER
            setTextColor(textColor)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 13.5f)
            setTypeface(Typeface.DEFAULT_BOLD)
            background = GradientDrawable().apply {
                shape = GradientDrawable.RECTANGLE
                cornerRadius = dp(10).toFloat()
                setColor(bgColor)
            }
            setOnClickListener { onClick() }
        }
    }

    private fun computeDisplayedImageBounds(viewW: Int, viewH: Int, bmpW: Int, bmpH: Int) {
        if (viewW <= 0 || viewH <= 0 || bmpW <= 0 || bmpH <= 0) return
        val scale = min(viewW.toFloat() / bmpW.toFloat(), viewH.toFloat() / bmpH.toFloat())
        val dispW = bmpW * scale
        val dispH = bmpH * scale
        val offsetX = (viewW - dispW) / 2f
        val offsetY = (viewH - dispH) / 2f
        displayedScale = scale
        displayedImageBounds = RectF(offsetX, offsetY, offsetX + dispW, offsetY + dispH)
        cropOverlay.setImageBounds(displayedImageBounds)
    }

    private fun extractAndContinue(useFullBitmap: Boolean) {
        val fullBmp = sourceBitmap ?: return
        isProcessing = true
        loadingOverlay.visibility = View.VISIBLE
        ScreenCaptureStore.setOcrProcessing(true)

        val targetBmp: Bitmap = if (useFullBitmap || displayedImageBounds.isEmpty || displayedScale <= 0f) {
            fullBmp
        } else {
            val viewCrop = cropOverlay.getCropRectInView()
            val left = ((viewCrop.left - displayedImageBounds.left) / displayedScale)
                .toInt()
                .coerceIn(0, fullBmp.width - 1)
            val top = ((viewCrop.top - displayedImageBounds.top) / displayedScale)
                .toInt()
                .coerceIn(0, fullBmp.height - 1)
            val right = ((viewCrop.right - displayedImageBounds.left) / displayedScale)
                .toInt()
                .coerceIn(left + 1, fullBmp.width)
            val bottom = ((viewCrop.bottom - displayedImageBounds.top) / displayedScale)
                .toInt()
                .coerceIn(top + 1, fullBmp.height)
            try {
                Bitmap.createBitmap(fullBmp, left, top, right - left, bottom - top)
            } catch (e: Exception) {
                Log.w(TAG, "Fallback a bitmap completo: ${e.message}")
                fullBmp
            }
        }

        MlKitOcrProcessor.processBitmap(
            bitmap = targetBmp,
            onSuccess = { result ->
                if (targetBmp !== fullBmp) {
                    targetBmp.recycle()
                }
                ScreenCaptureStore.setOcrProcessing(false)
                if (result.rawText.isBlank()) {
                    isProcessing = false
                    loadingOverlay.visibility = View.GONE
                    Toast.makeText(
                        this,
                        "No se detectó texto en el área seleccionada. Ajusta el recorte e intenta de nuevo.",
                        Toast.LENGTH_SHORT
                    ).show()
                } else {
                    val payload = CapturePayload(
                        source = "ocr",
                        sourcePackage = "ocr_screen",
                        contactHint = null,
                        rawText = result.rawText,
                        blocks = result.lines
                    )
                    ScreenCaptureStore.savePendingCapture(this, payload)
                    FloatingBubbleService.launchMainActivityWithCapture(this, payload.id)
                    closeCropTask()
                }
            },
            onError = { e ->
                Log.e(TAG, "Error ejecutando ML Kit OCR sobre recorte: ${e.message}")
                if (targetBmp !== fullBmp) {
                    targetBmp.recycle()
                }
                ScreenCaptureStore.setOcrProcessing(false)
                isProcessing = false
                loadingOverlay.visibility = View.GONE
                Toast.makeText(this, "Error leyendo el texto del recorte.", Toast.LENGTH_SHORT).show()
            }
        )
    }

    private fun closeCropTask() {
        try {
            finishAndRemoveTask()
        } catch (_e: Exception) {
            finish()
        }
        @Suppress("DEPRECATION")
        overridePendingTransition(0, 0)
    }

    private fun cleanupTempFile() {
        val path = imagePath ?: return
        try {
            val file = File(path)
            if (file.exists()) file.delete()
        } catch (_e: Exception) {
        }
    }

    override fun onDestroy() {
        ScreenCaptureStore.setOcrProcessing(false)
        FloatingBubbleService.setTemporarilyHidden(false)
        cleanupTempFile()
        try {
            sourceBitmap?.recycle()
        } catch (_e: Exception) {
        }
        sourceBitmap = null
        super.onDestroy()
    }

    private fun dp(value: Int): Int {
        return TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            value.toFloat(),
            resources.displayMetrics
        ).toInt()
    }
}
