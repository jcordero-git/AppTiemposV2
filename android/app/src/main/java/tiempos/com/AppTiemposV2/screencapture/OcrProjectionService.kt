package tiempos.com.apptiemposv2.screencapture

import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.PixelFormat
import android.hardware.display.DisplayManager
import android.hardware.display.VirtualDisplay
import android.media.ImageReader
import android.media.projection.MediaProjection
import android.media.projection.MediaProjectionManager
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.util.DisplayMetrics
import android.util.Log
import android.view.WindowManager
import android.widget.Toast
import androidx.core.app.NotificationCompat
import tiempos.com.apptiemposv2.R
import java.io.File
import java.io.FileOutputStream

/**
 * Servicio temporal compatible con Android 14+ (foregroundServiceType="mediaProjection")
 * que captura un único frame de la pantalla, libera inmediatamente MediaProjection
 * y abre OcrCropActivity para que el usuario recorte el mensaje o procese toda la pantalla.
 */
class OcrProjectionService : Service() {

    companion object {
        private const val TAG = "OcrProjectionService"
        private const val CHANNEL_ID = "tiempos_ocr_capture_channel"
        private const val NOTIF_ID = 4203

        const val EXTRA_RESULT_CODE = "extra_result_code"
        const val EXTRA_RESULT_DATA = "extra_result_data"
    }

    private val mainHandler = Handler(Looper.getMainLooper())
    private var mediaProjection: MediaProjection? = null
    private var virtualDisplay: VirtualDisplay? = null
    private var imageReader: ImageReader? = null
    private var frameCaptured = false
    private var launchedCropScreen = false

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        createChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        // Obligatorio en Android 14+: iniciar Foreground Service ANTES de getMediaProjection()
        startAsForeground()

        val resultCode = intent?.getIntExtra(EXTRA_RESULT_CODE, Activity.RESULT_CANCELED) ?: Activity.RESULT_CANCELED
        val resultData: Intent? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            intent?.getParcelableExtra(EXTRA_RESULT_DATA, Intent::class.java)
        } else {
            @Suppress("DEPRECATION")
            intent?.getParcelableExtra(EXTRA_RESULT_DATA)
        }

        if (resultCode != Activity.RESULT_OK || resultData == null) {
            cleanupAndStop()
            return START_NOT_STICKY
        }

        launchedCropScreen = false
        ScreenCaptureStore.setOcrProcessing(true)
        FloatingBubbleService.setTemporarilyHidden(true)

        // Esperar brevemente a que el diálogo del sistema y la burbuja desaparezcan
        mainHandler.postDelayed({
            captureSingleFrame(resultCode, resultData)
        }, 280L)

        return START_NOT_STICKY
    }

    private fun startAsForeground() {
        val notif = buildNotification()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIF_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PROJECTION)
        } else {
            startForeground(NOTIF_ID, notif)
        }
    }

    private fun createChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "Escaneo OCR de Pantalla",
                NotificationManager.IMPORTANCE_LOW
            )
            val nm = getSystemService(NotificationManager::class.java)
            nm?.createNotificationChannel(channel)
        }
    }

    private fun buildNotification(): Notification {
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle("TIEMPOS • Capturando pantalla")
            .setContentText("Preparando imagen para recorte...")
            .setOngoing(true)
            .setSilent(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .build()
    }

    private fun captureSingleFrame(resultCode: Int, resultData: Intent) {
        try {
            val mpm = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
            val projection = mpm.getMediaProjection(resultCode, resultData)
            if (projection == null) {
                failAndStop("No se pudo iniciar la captura de pantalla.")
                return
            }
            mediaProjection = projection

            // Obligatorio en Android 14 (API 34+): registrar Callback antes de createVirtualDisplay
            projection.registerCallback(object : MediaProjection.Callback() {
                override fun onStop() {
                    mainHandler.post { releaseProjectionResources() }
                }
            }, mainHandler)

            val wm = getSystemService(WINDOW_SERVICE) as WindowManager
            val width: Int
            val height: Int
            val density: Int

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                val bounds = wm.currentWindowMetrics.bounds
                width = bounds.width()
                height = bounds.height()
                density = resources.displayMetrics.densityDpi
            } else {
                @Suppress("DEPRECATION")
                val dm = DisplayMetrics()
                @Suppress("DEPRECATION")
                wm.defaultDisplay.getRealMetrics(dm)
                width = dm.widthPixels
                height = dm.heightPixels
                density = dm.densityDpi
            }

            if (width <= 0 || height <= 0) {
                failAndStop("Dimensiones de pantalla inválidas.")
                return
            }

            frameCaptured = false
            val reader = ImageReader.newInstance(width, height, PixelFormat.RGBA_8888, 2)
            imageReader = reader

            reader.setOnImageAvailableListener({ r ->
                if (frameCaptured) return@setOnImageAvailableListener
                val image = try {
                    r.acquireLatestImage()
                } catch (_e: Exception) {
                    null
                } ?: return@setOnImageAvailableListener

                frameCaptured = true
                var bitmap: Bitmap? = null
                try {
                    val planes = image.planes
                    val buffer = planes[0].buffer
                    val pixelStride = planes[0].pixelStride
                    val rowStride = planes[0].rowStride
                    val rowPadding = rowStride - pixelStride * width

                    val padded = Bitmap.createBitmap(
                        width + rowPadding / pixelStride,
                        height,
                        Bitmap.Config.ARGB_8888
                    )
                    padded.copyPixelsFromBuffer(buffer)
                    bitmap = Bitmap.createBitmap(padded, 0, 0, width, height)
                    if (padded !== bitmap) padded.recycle()
                } catch (e: Exception) {
                    Log.e(TAG, "Error convirtiendo frame a Bitmap: ${e.message}")
                } finally {
                    image.close()
                }

                // Liberar proyección de inmediato para quitar el ícono de screen-cast
                releaseProjectionResources()

                if (bitmap != null) {
                    openCropActivity(bitmap)
                } else {
                    failAndStop("No se pudo procesar la imagen capturada.")
                }
            }, mainHandler)

            virtualDisplay = projection.createVirtualDisplay(
                "TiemposOcrCapture",
                width,
                height,
                density,
                DisplayManager.VIRTUAL_DISPLAY_FLAG_AUTO_MIRROR,
                reader.surface,
                null,
                mainHandler
            )

            // Timeout de seguridad (4s) por si no llega frame
            mainHandler.postDelayed({
                if (!frameCaptured) {
                    failAndStop("Tiempo agotado al capturar la pantalla.")
                }
            }, 4000L)
        } catch (e: Exception) {
            Log.e(TAG, "Fallo en captureSingleFrame: ${e.message}")
            failAndStop("Error al capturar pantalla: ${e.message}")
        }
    }

    private fun openCropActivity(bitmap: Bitmap) {
        try {
            // Limpiar archivos temporales antiguos si existieran
            cacheDir.listFiles { f -> f.name.startsWith("tiempos_ocr_pending_") }
                ?.forEach { it.delete() }

            val outFile = File(cacheDir, "tiempos_ocr_pending_${System.currentTimeMillis()}.jpg")
            FileOutputStream(outFile).use { fos ->
                bitmap.compress(Bitmap.CompressFormat.JPEG, 92, fos)
                fos.flush()
            }
            bitmap.recycle()

            val cropIntent = Intent(this, OcrCropActivity::class.java).apply {
                putExtra(OcrCropActivity.EXTRA_IMAGE_PATH, outFile.absolutePath)
                addFlags(
                    Intent.FLAG_ACTIVITY_NEW_TASK or
                        Intent.FLAG_ACTIVITY_CLEAR_TASK or
                        Intent.FLAG_ACTIVITY_NO_ANIMATION or
                        Intent.FLAG_ACTIVITY_EXCLUDE_FROM_RECENTS
                )
            }
            launchedCropScreen = true
            startActivity(cropIntent)
            cleanupAndStop()
        } catch (e: Exception) {
            Log.e(TAG, "Error abriendo OcrCropActivity: ${e.message}")
            try {
                bitmap.recycle()
            } catch (_e: Exception) {
            }
            failAndStop("No se pudo abrir la pantalla de recorte.")
        }
    }

    private fun failAndStop(message: String) {
        FloatingBubbleService.setTemporarilyHidden(false)
        Toast.makeText(this, message, Toast.LENGTH_SHORT).show()
        cleanupAndStop()
    }

    private fun releaseProjectionResources() {
        try {
            virtualDisplay?.release()
        } catch (_e: Exception) {
        }
        virtualDisplay = null

        try {
            imageReader?.setOnImageAvailableListener(null, null)
            imageReader?.close()
        } catch (_e: Exception) {
        }
        imageReader = null

        try {
            mediaProjection?.stop()
        } catch (_e: Exception) {
        }
        mediaProjection = null
    }

    private fun cleanupAndStop() {
        mainHandler.removeCallbacksAndMessages(null)
        releaseProjectionResources()
        ScreenCaptureStore.setOcrProcessing(false)
        if (!launchedCropScreen) {
            FloatingBubbleService.setTemporarilyHidden(false)
        }
        stopSelf()
    }

    override fun onDestroy() {
        mainHandler.removeCallbacksAndMessages(null)
        releaseProjectionResources()
        ScreenCaptureStore.setOcrProcessing(false)
        super.onDestroy()
    }
}
