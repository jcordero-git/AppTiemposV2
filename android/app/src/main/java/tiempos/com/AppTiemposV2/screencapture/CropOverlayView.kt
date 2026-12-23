package tiempos.com.apptiemposv2.screencapture

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.util.TypedValue
import android.view.MotionEvent
import android.view.View
import kotlin.math.abs
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min

/**
 * Vista interactiva de recorte (60fps) sobre la captura de pantalla.
 * Soporta arrastrar las 4 esquinas, arrastrar cualquiera de los 4 bordes,
 * mover el cuadro completo y dibujar una nueva selección tocando fuera del marco.
 */
class CropOverlayView(context: Context) : View(context) {

    private enum class DragMode {
        NONE,
        MOVE,
        TOP_LEFT,
        TOP_RIGHT,
        BOTTOM_LEFT,
        BOTTOM_RIGHT,
        LEFT,
        RIGHT,
        TOP,
        BOTTOM,
        NEW_BOX
    }

    private var imageBounds = RectF()
    private val cropRect = RectF()
    private var hasInitializedCrop = false

    private var dragMode = DragMode.NONE
    private var lastTouchX = 0f
    private var lastTouchY = 0f
    private var anchorX = 0f
    private var anchorY = 0f

    private var accentColor = Color.parseColor("#1B8755")

    private val dimPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.parseColor("#A6000000")
        style = Paint.Style.FILL
    }

    private val borderPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.WHITE
        style = Paint.Style.STROKE
        strokeWidth = dp(2f)
    }

    private val handlePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = accentColor
        style = Paint.Style.STROKE
        strokeWidth = dp(4.5f)
        strokeCap = Paint.Cap.ROUND
    }

    private val guidePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = Color.parseColor("#55FFFFFF")
        style = Paint.Style.STROKE
        strokeWidth = dp(1f)
    }

    private val minWidthPx = dp(64f)
    private val minHeightPx = dp(42f)
    private val handleHitRadius = dp(30f)
    private val edgeHitMargin = dp(20f)
    private val cornerBracketLen = dp(22f)

    fun setAccentColor(color: Int) {
        accentColor = color
        handlePaint.color = color
        invalidate()
    }

    fun setImageBounds(bounds: RectF) {
        if (bounds.width() <= 0f || bounds.height() <= 0f) return
        imageBounds = RectF(bounds)
        if (!hasInitializedCrop) {
            // Posición inicial inteligente: franja media-baja donde suele estar el mensaje más reciente de WhatsApp
            val marginX = imageBounds.width() * 0.04f
            val topY = imageBounds.top + imageBounds.height() * 0.35f
            val bottomY = imageBounds.top + imageBounds.height() * 0.86f
            cropRect.set(
                imageBounds.left + marginX,
                topY,
                imageBounds.right - marginX,
                bottomY
            )
            hasInitializedCrop = true
        } else {
            clampCropRect()
        }
        invalidate()
    }

    fun selectFullImage() {
        if (imageBounds.width() <= 0f || imageBounds.height() <= 0f) return
        cropRect.set(imageBounds)
        hasInitializedCrop = true
        invalidate()
    }

    fun getCropRectInView(): RectF = RectF(cropRect)

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        if (imageBounds.isEmpty || cropRect.isEmpty) return

        // Oscurecer las 4 regiones fuera del rectángulo de recorte
        canvas.drawRect(0f, 0f, width.toFloat(), cropRect.top, dimPaint)
        canvas.drawRect(0f, cropRect.bottom, width.toFloat(), height.toFloat(), dimPaint)
        canvas.drawRect(0f, cropRect.top, cropRect.left, cropRect.bottom, dimPaint)
        canvas.drawRect(cropRect.right, cropRect.top, width.toFloat(), cropRect.bottom, dimPaint)

        // Borde principal blanco
        canvas.drawRect(cropRect, borderPaint)

        // Líneas guía sutiles mientras se arrastra
        if (dragMode != DragMode.NONE) {
            val thirdW = cropRect.width() / 3f
            val thirdH = cropRect.height() / 3f
            canvas.drawLine(cropRect.left + thirdW, cropRect.top, cropRect.left + thirdW, cropRect.bottom, guidePaint)
            canvas.drawLine(cropRect.left + 2 * thirdW, cropRect.top, cropRect.left + 2 * thirdW, cropRect.bottom, guidePaint)
            canvas.drawLine(cropRect.left, cropRect.top + thirdH, cropRect.right, cropRect.top + thirdH, guidePaint)
            canvas.drawLine(cropRect.left, cropRect.top + 2 * thirdH, cropRect.right, cropRect.top + 2 * thirdH, guidePaint)
        }

        // Esquinas en L gruesas para agarre visual claro
        val len = min(cornerBracketLen, min(cropRect.width(), cropRect.height()) * 0.35f)
        // Top-Left
        canvas.drawLine(cropRect.left, cropRect.top, cropRect.left + len, cropRect.top, handlePaint)
        canvas.drawLine(cropRect.left, cropRect.top, cropRect.left, cropRect.top + len, handlePaint)
        // Top-Right
        canvas.drawLine(cropRect.right, cropRect.top, cropRect.right - len, cropRect.top, handlePaint)
        canvas.drawLine(cropRect.right, cropRect.top, cropRect.right, cropRect.top + len, handlePaint)
        // Bottom-Left
        canvas.drawLine(cropRect.left, cropRect.bottom, cropRect.left + len, cropRect.bottom, handlePaint)
        canvas.drawLine(cropRect.left, cropRect.bottom, cropRect.left, cropRect.bottom - len, handlePaint)
        // Bottom-Right
        canvas.drawLine(cropRect.right, cropRect.bottom, cropRect.right - len, cropRect.bottom, handlePaint)
        canvas.drawLine(cropRect.right, cropRect.bottom, cropRect.right, cropRect.bottom - len, handlePaint)

        // Pequeñas barras centrales en bordes superior e inferior
        val barHalf = min(dp(16f), cropRect.width() * 0.2f)
        val cx = cropRect.centerX()
        canvas.drawLine(cx - barHalf, cropRect.top, cx + barHalf, cropRect.top, handlePaint)
        canvas.drawLine(cx - barHalf, cropRect.bottom, cx + barHalf, cropRect.bottom, handlePaint)
    }

    @SuppressLint("ClickableViewAccessibility")
    override fun onTouchEvent(event: MotionEvent): Boolean {
        if (imageBounds.isEmpty) return false

        val x = event.x.coerceIn(imageBounds.left, imageBounds.right)
        val y = event.y.coerceIn(imageBounds.top, imageBounds.bottom)

        when (event.actionMasked) {
            MotionEvent.ACTION_DOWN -> {
                dragMode = detectDragMode(event.x, event.y)
                lastTouchX = x
                lastTouchY = y
                if (dragMode == DragMode.NEW_BOX) {
                    anchorX = x
                    anchorY = y
                }
                invalidate()
                return true
            }
            MotionEvent.ACTION_MOVE -> {
                val dx = x - lastTouchX
                val dy = y - lastTouchY
                when (dragMode) {
                    DragMode.MOVE -> {
                        val w = cropRect.width()
                        val h = cropRect.height()
                        val newLeft = (cropRect.left + dx).coerceIn(imageBounds.left, imageBounds.right - w)
                        val newTop = (cropRect.top + dy).coerceIn(imageBounds.top, imageBounds.bottom - h)
                        cropRect.set(newLeft, newTop, newLeft + w, newTop + h)
                    }
                    DragMode.TOP_LEFT -> {
                        cropRect.left = (cropRect.left + dx).coerceIn(imageBounds.left, cropRect.right - minWidthPx)
                        cropRect.top = (cropRect.top + dy).coerceIn(imageBounds.top, cropRect.bottom - minHeightPx)
                    }
                    DragMode.TOP_RIGHT -> {
                        cropRect.right = (cropRect.right + dx).coerceIn(cropRect.left + minWidthPx, imageBounds.right)
                        cropRect.top = (cropRect.top + dy).coerceIn(imageBounds.top, cropRect.bottom - minHeightPx)
                    }
                    DragMode.BOTTOM_LEFT -> {
                        cropRect.left = (cropRect.left + dx).coerceIn(imageBounds.left, cropRect.right - minWidthPx)
                        cropRect.bottom = (cropRect.bottom + dy).coerceIn(cropRect.top + minHeightPx, imageBounds.bottom)
                    }
                    DragMode.BOTTOM_RIGHT -> {
                        cropRect.right = (cropRect.right + dx).coerceIn(cropRect.left + minWidthPx, imageBounds.right)
                        cropRect.bottom = (cropRect.bottom + dy).coerceIn(cropRect.top + minHeightPx, imageBounds.bottom)
                    }
                    DragMode.LEFT -> {
                        cropRect.left = (cropRect.left + dx).coerceIn(imageBounds.left, cropRect.right - minWidthPx)
                    }
                    DragMode.RIGHT -> {
                        cropRect.right = (cropRect.right + dx).coerceIn(cropRect.left + minWidthPx, imageBounds.right)
                    }
                    DragMode.TOP -> {
                        cropRect.top = (cropRect.top + dy).coerceIn(imageBounds.top, cropRect.bottom - minHeightPx)
                    }
                    DragMode.BOTTOM -> {
                        cropRect.bottom = (cropRect.bottom + dy).coerceIn(cropRect.top + minHeightPx, imageBounds.bottom)
                    }
                    DragMode.NEW_BOX -> {
                        if (hypot((x - anchorX).toDouble(), (y - anchorY).toDouble()) > dp(12f)) {
                            val left = min(anchorX, x)
                            val right = max(anchorX, x)
                            val top = min(anchorY, y)
                            val bottom = max(anchorY, y)
                            cropRect.set(
                                left,
                                top,
                                max(right, left + minWidthPx).coerceAtMost(imageBounds.right),
                                max(bottom, top + minHeightPx).coerceAtMost(imageBounds.bottom)
                            )
                        }
                    }
                    DragMode.NONE -> Unit
                }
                lastTouchX = x
                lastTouchY = y
                invalidate()
                return true
            }
            MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
                dragMode = DragMode.NONE
                clampCropRect()
                invalidate()
                return true
            }
        }
        return super.onTouchEvent(event)
    }

    private fun detectDragMode(x: Float, y: Float): DragMode {
        if (hypot((x - cropRect.left).toDouble(), (y - cropRect.top).toDouble()) <= handleHitRadius) {
            return DragMode.TOP_LEFT
        }
        if (hypot((x - cropRect.right).toDouble(), (y - cropRect.top).toDouble()) <= handleHitRadius) {
            return DragMode.TOP_RIGHT
        }
        if (hypot((x - cropRect.left).toDouble(), (y - cropRect.bottom).toDouble()) <= handleHitRadius) {
            return DragMode.BOTTOM_LEFT
        }
        if (hypot((x - cropRect.right).toDouble(), (y - cropRect.bottom).toDouble()) <= handleHitRadius) {
            return DragMode.BOTTOM_RIGHT
        }

        val withinVertical = y >= cropRect.top - edgeHitMargin && y <= cropRect.bottom + edgeHitMargin
        val withinHorizontal = x >= cropRect.left - edgeHitMargin && x <= cropRect.right + edgeHitMargin

        if (withinHorizontal && abs(y - cropRect.top) <= edgeHitMargin) return DragMode.TOP
        if (withinHorizontal && abs(y - cropRect.bottom) <= edgeHitMargin) return DragMode.BOTTOM
        if (withinVertical && abs(x - cropRect.left) <= edgeHitMargin) return DragMode.LEFT
        if (withinVertical && abs(x - cropRect.right) <= edgeHitMargin) return DragMode.RIGHT

        if (cropRect.contains(x, y)) return DragMode.MOVE
        return DragMode.NEW_BOX
    }

    private fun clampCropRect() {
        if (imageBounds.isEmpty) return
        val left = cropRect.left.coerceIn(imageBounds.left, imageBounds.right - minWidthPx)
        val top = cropRect.top.coerceIn(imageBounds.top, imageBounds.bottom - minHeightPx)
        val right = cropRect.right.coerceIn(left + minWidthPx, imageBounds.right)
        val bottom = cropRect.bottom.coerceIn(top + minHeightPx, imageBounds.bottom)
        cropRect.set(left, top, right, bottom)
    }

    private fun dp(value: Float): Float {
        return TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            value,
            resources.displayMetrics
        )
    }
}
