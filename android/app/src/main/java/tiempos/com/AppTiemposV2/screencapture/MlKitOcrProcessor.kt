package tiempos.com.apptiemposv2.screencapture

import android.graphics.Bitmap
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import kotlin.math.abs

data class OcrExtractionResult(
    val rawText: String,
    val lines: List<String>
)

/**
 * Ejecuta Google ML Kit Text Recognition on-device sobre un Bitmap (completo o recortado)
 * agrupando las líneas por banda vertical (Y) para conservar tablas de columnas (número | monto).
 */
object MlKitOcrProcessor {

    private data class OcrLineBox(
        val text: String,
        val centerY: Int,
        val left: Int,
        val height: Int
    )

    fun processBitmap(
        bitmap: Bitmap,
        onSuccess: (OcrExtractionResult) -> Unit,
        onError: (Exception) -> Unit
    ) {
        val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
        val inputImage = InputImage.fromBitmap(bitmap, 0)

        recognizer.process(inputImage)
            .addOnSuccessListener { visionText ->
                try {
                    val lineBoxes = mutableListOf<OcrLineBox>()
                    for (block in visionText.textBlocks) {
                        for (line in block.lines) {
                            val txt = line.text.trim()
                            val box = line.boundingBox
                            if (txt.isNotEmpty() && box != null) {
                                lineBoxes.add(
                                    OcrLineBox(
                                        text = txt,
                                        centerY = box.centerY(),
                                        left = box.left,
                                        height = box.height().coerceAtLeast(16)
                                    )
                                )
                            }
                        }
                    }

                    val sortedByY = lineBoxes.sortedBy { it.centerY }
                    val mergedRows = mutableListOf<MutableList<OcrLineBox>>()
                    for (item in sortedByY) {
                        val existingRow = mergedRows.lastOrNull { row ->
                            val ref = row.first()
                            val tolerance = (ref.height * 0.65f).toInt().coerceAtLeast(14)
                            abs(item.centerY - ref.centerY) <= tolerance
                        }
                        if (existingRow != null) {
                            existingRow.add(item)
                        } else {
                            mergedRows.add(mutableListOf(item))
                        }
                    }

                    val logicalLines = mergedRows.map { row ->
                        row.sortedBy { it.left }.joinToString(" ") { it.text }
                    }.filter { it.isNotBlank() }

                    onSuccess(
                        OcrExtractionResult(
                            rawText = logicalLines.joinToString("\n"),
                            lines = logicalLines
                        )
                    )
                } catch (e: Exception) {
                    onError(e)
                } finally {
                    recognizer.close()
                }
            }
            .addOnFailureListener { e ->
                recognizer.close()
                onError(e)
            }
    }
}
