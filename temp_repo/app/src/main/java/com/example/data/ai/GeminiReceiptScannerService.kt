package com.example.data.ai

import android.content.Context
import android.graphics.Bitmap
import android.util.Log
import com.example.data.model.FinanceConstants
import com.google.firebase.Firebase
import com.google.firebase.ai.GenerativeModel
import com.google.firebase.ai.ai
import com.google.firebase.ai.type.Schema
import com.google.firebase.ai.type.ThinkingLevel
import com.google.firebase.ai.type.content
import com.google.firebase.ai.type.generationConfig
import com.google.firebase.ai.type.thinkingConfig
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withTimeout
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream

private const val TAG = "ReceiptScannerAI"
private const val PRIMARY_MODEL = "gemini-4-hydrogen"
private const val FALLBACK_MODEL = "gemini-3.5-flash-lite"
private const val PRIMARY_TIMEOUT_MS = 25_000L
private const val FALLBACK_TIMEOUT_MS = 35_000L

data class ExtractedReceipt(
    val merchant: String,
    val totalAmount: Double,
    val dateText: String,
    val suggestedCategory: String,
    val paymentMode: String,
    val items: List<String>,
    val notes: String,
)

/**
 * Extracts structured expense details from receipt photos using multimodal Gemini via
 * Firebase AI Logic with strict JSON responseSchema and split-timeout failover.
 */
class GeminiReceiptScannerService {

    private val receiptSchema = Schema.obj(
        properties = mapOf(
            "merchant" to Schema.string(description = "Store, canteen, or merchant name on the receipt"),
            "totalAmount" to Schema.double(description = "Grand total payable amount in INR (numeric)"),
            "dateText" to Schema.string(description = "Receipt date in yyyy-MM-dd format if visible, else empty string"),
            "suggestedCategory" to Schema.enumeration(
                values = FinanceConstants.EXPENSE_CATEGORIES.map { it.name },
                description = "Best matching PaisaIQ expense category"
            ),
            "paymentMode" to Schema.enumeration(
                values = listOf("UPI", "Cash", "Card"),
                description = "Detected payment mode, defaulting to UPI if unclear"
            ),
            "items" to Schema.array(
                items = Schema.string(),
                description = "Short list of key line items and prices (up to 10 items)"
            ),
            "notes" to Schema.string(description = "Concise one-line summary of the purchase")
        ),
        optionalProperties = listOf("dateText", "items", "notes")
    )

    private val sharedSystemInstruction by lazy {
        content {
            text(
                "You are PaisaIQ's receipt extraction engine for Indian students. " +
                    "Read only values visibly printed on the receipt image. Never invent amounts or items. " +
                    "If the image is unreadable or not a receipt, set totalAmount to 0 and explain briefly in notes."
            )
        }
    }

    private fun buildConfig(level: ThinkingLevel) = generationConfig {
        responseMimeType = "application/json"
        responseSchema = receiptSchema
        maxOutputTokens = 4096
        thinkingConfig = thinkingConfig {
            thinkingLevel = level
        }
    }

    private val primaryModel: GenerativeModel by lazy {
        Firebase.ai.generativeModel(
            modelName = PRIMARY_MODEL,
            generationConfig = buildConfig(ThinkingLevel.LOW),
            systemInstruction = sharedSystemInstruction
        )
    }

    private val fallbackModel: GenerativeModel by lazy {
        Firebase.ai.generativeModel(
            modelName = FALLBACK_MODEL,
            generationConfig = buildConfig(ThinkingLevel.MINIMAL),
            systemInstruction = sharedSystemInstruction
        )
    }

    private suspend fun <T> runWithFallback(block: suspend (GenerativeModel) -> T): T {
        try {
            return withTimeout(PRIMARY_TIMEOUT_MS) { block(primaryModel) }
        } catch (e: TimeoutCancellationException) {
            currentCoroutineContext().ensureActive()
            Log.w(TAG, "Primary receipt model timed out; falling back", e)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            if (!AiErrorClassifier.isTransientAiFailure(e)) {
                throw e
            }
            Log.w(TAG, "Primary receipt model transient failure; falling back", e)
        }
        return withTimeout(FALLBACK_TIMEOUT_MS) { block(fallbackModel) }
    }

    /**
     * Scales large camera/gallery bitmaps so inline payloads stay well below the 20MB limit.
     */
    fun downscaleForInference(bitmap: Bitmap, maxDimension: Int = 1400): Bitmap {
        val width = bitmap.width
        val height = bitmap.height
        val largest = maxOf(width, height)
        if (largest <= maxDimension) return bitmap
        val scale = maxDimension.toFloat() / largest.toFloat()
        return Bitmap.createScaledBitmap(
            bitmap,
            (width * scale).toInt().coerceAtLeast(1),
            (height * scale).toInt().coerceAtLeast(1),
            true
        )
    }

    suspend fun extractReceipt(bitmap: Bitmap): ExtractedReceipt {
        val scaled = downscaleForInference(bitmap)
        val prompt = content {
            image(scaled)
            text("Extract merchant, grand total amount in INR, date, category, payment mode, key items, and concise notes from this receipt.")
        }

        val jsonText = runWithFallback { model ->
            val buffer = StringBuilder()
            model.generateContentStream(prompt).collect { chunk ->
                buffer.append(chunk.text.orEmpty())
            }
            buffer.toString()
        }

        if (jsonText.isBlank()) {
            throw IllegalStateException("Receipt scanner returned an empty response. Please retry with a clearer photo.")
        }

        val json = JSONObject(jsonText)
        val itemsList = mutableListOf<String>()
        val itemsArr = json.optJSONArray("items")
        if (itemsArr != null) {
            for (i in 0 until itemsArr.length()) {
                val item = itemsArr.optString(i).trim()
                if (item.isNotEmpty()) itemsList.add(item)
            }
        }

        return ExtractedReceipt(
            merchant = json.optString("merchant", "Receipt Purchase").ifBlank { "Receipt Purchase" },
            totalAmount = json.optDouble("totalAmount", 0.0).coerceAtLeast(0.0),
            dateText = json.optString("dateText", ""),
            suggestedCategory = json.optString("suggestedCategory", "Other Expense")
                .ifBlank { "Other Expense" },
            paymentMode = json.optString("paymentMode", "UPI").ifBlank { "UPI" },
            items = itemsList,
            notes = json.optString("notes", "")
        )
    }

    fun saveReceiptImage(context: Context, bitmap: Bitmap): String {
        return try {
            val dir = File(context.filesDir, "receipts").apply { mkdirs() }
            val file = File(dir, "receipt_${System.currentTimeMillis()}.jpg")
            FileOutputStream(file).use { out ->
                downscaleForInference(bitmap, maxDimension = 1280)
                    .compress(Bitmap.CompressFormat.JPEG, 82, out)
            }
            file.absolutePath
        } catch (e: Exception) {
            Log.e(TAG, "Failed to persist receipt image", e)
            ""
        }
    }
}
