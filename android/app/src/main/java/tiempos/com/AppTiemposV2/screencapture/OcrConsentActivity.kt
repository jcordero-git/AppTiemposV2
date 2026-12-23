package tiempos.com.apptiemposv2.screencapture

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.media.projection.MediaProjectionManager
import android.os.Bundle
import android.util.Log
import android.widget.Toast
import androidx.core.content.ContextCompat

/**
 * Actividad transparente para solicitar consentimiento de MediaProjection
 * incluso cuando la captura OCR se dispara desde la burbuja flotante sobre otra app.
 */
class OcrConsentActivity : Activity() {

    companion object {
        private const val TAG = "OcrConsentActivity"
        private const val REQ_MEDIA_PROJECTION = 4202
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        try {
            val mpm = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
            val captureIntent = mpm.createScreenCaptureIntent()
            @Suppress("DEPRECATION")
            startActivityForResult(captureIntent, REQ_MEDIA_PROJECTION)
        } catch (e: Exception) {
            Log.e(TAG, "Error solicitando permiso MediaProjection: ${e.message}")
            Toast.makeText(this, "No se pudo solicitar permiso de captura de pantalla.", Toast.LENGTH_SHORT).show()
            finishCleanly()
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        @Suppress("DEPRECATION")
        super.onActivityResult(requestCode, resultCode, data)

        if (requestCode == REQ_MEDIA_PROJECTION) {
            if (resultCode == RESULT_OK && data != null) {
                val serviceIntent = Intent(this, OcrProjectionService::class.java).apply {
                    putExtra(OcrProjectionService.EXTRA_RESULT_CODE, resultCode)
                    putExtra(OcrProjectionService.EXTRA_RESULT_DATA, data)
                }
                try {
                    ContextCompat.startForegroundService(this, serviceIntent)
                } catch (e: Exception) {
                    Log.e(TAG, "Error iniciando OcrProjectionService: ${e.message}")
                    Toast.makeText(this, "Error iniciando el servicio OCR.", Toast.LENGTH_SHORT).show()
                }
            } else {
                FloatingBubbleService.setTemporarilyHidden(false)
                Toast.makeText(this, "Captura OCR cancelada.", Toast.LENGTH_SHORT).show()
            }
        }
        finishCleanly()
    }

    private fun finishCleanly() {
        try {
            finishAndRemoveTask()
        } catch (_e: Exception) {
            finish()
        }
        @Suppress("DEPRECATION")
        overridePendingTransition(0, 0)
    }
}
