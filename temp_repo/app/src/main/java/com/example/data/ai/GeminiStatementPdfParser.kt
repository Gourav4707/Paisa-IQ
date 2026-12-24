package com.example.data.ai

import android.util.Log
import com.example.data.ingestion.BankStatementParser
import com.example.data.ingestion.ParsedStatementRow
import com.example.data.ingestion.StatementParseResult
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

private const val TAG = "StatementPdfAI"
private const val PRIMARY_MODEL = "gemini-4-hydrogen"
private const val FALLBACK_MODEL = "gemini-3.5-flash-lite"
private const val PRIMARY_TIMEOUT_MS = 35_000L
private const val FALLBACK_TIMEOUT_MS = 45_000L
private const val MAX_PDF_BYTES = 18 * 1024 * 1024 // Stay safely below 20MB inline limit

/**
 * Extracts structured transaction rows from bank & UPI statement PDFs (HDFC, SBI, ICICI, Axis,
 * PhonePe, Google Pay, Paytm, BHIM) using Gemini via Firebase AI Logic.
 */
class GeminiStatementPdfParser {

    private val statementSchema = Schema.obj(
        properties = mapOf(
            "detectedSource" to Schema.string(
                description = "Detected bank or UPI app name, e.g. 'HDFC Bank Statement', 'PhonePe UPI History'"
            ),
            "transactions" to Schema.array(
                items = Schema.obj(
                    properties = mapOf(
                        "date" to Schema.string(description = "Transaction date in yyyy-MM-dd format"),
                        "description" to Schema.string(description = "Original narration, merchant, or counterparty description"),
                        "reference" to Schema.string(description = "UTR, UPI Ref No, or Transaction ID if printed, else empty string"),
                        "amount" to Schema.double(description = "Positive numeric transaction amount in INR"),
                        "direction" to Schema.enumeration(
                            values = listOf("DEBIT", "CREDIT"),
                            description = "DEBIT for outgoing/paid/withdrawal, CREDIT for incoming/received/deposit/refund"
                        ),
                        "channel" to Schema.enumeration(
                            values = listOf("UPI", "BANK", "CARD"),
                            description = "UPI if UPI/VPA/GPay/PhonePe/Paytm/BHIM, CARD for card/POS, else BANK"
                        )
                    ),
                    optionalProperties = listOf("reference", "channel")
                ),
                description = "Every transaction row extracted from the statement PDF"
            ),
            "notes" to Schema.string(description = "Brief note if PDF was password-protected, truncated, or unclear")
        ),
        optionalProperties = listOf("notes")
    )

    private val sharedSystemInstruction by lazy {
        content {
            text(
                "You are PaisaIQ's bank and UPI statement parser for Indian users. " +
                    "Extract ONLY real transactions visibly printed in the attached PDF document. " +
                    "Never invent or fabricate rows, amounts, or references. " +
                    "Distinguish DEBIT (outgoing/spent/withdrawal) from CREDIT (incoming/received/refund/deposit) accurately. " +
                    "If the PDF is unreadable, encrypted, or has no transactions, return an empty transactions array and explain in notes."
            )
        }
    }

    private fun buildConfig(level: ThinkingLevel) = generationConfig {
        responseMimeType = "application/json"
        responseSchema = statementSchema
        maxOutputTokens = 8192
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
            Log.w(TAG, "Primary PDF model timed out; falling back", e)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            if (!AiErrorClassifier.isTransientAiFailure(e)) {
                throw e
            }
            Log.w(TAG, "Primary PDF model transient failure; falling back", e)
        }
        return withTimeout(FALLBACK_TIMEOUT_MS) { block(fallbackModel) }
    }

    suspend fun parsePdf(pdfBytes: ByteArray, fallbackFileName: String = "PDF Statement"): StatementParseResult {
        if (pdfBytes.isEmpty()) {
            return StatementParseResult(
                success = false,
                totalRowsParsed = 0,
                rows = emptyList(),
                detectedFormat = "Empty PDF",
                errorMessages = listOf("The selected PDF file is empty.")
            )
        }
        if (pdfBytes.size > MAX_PDF_BYTES) {
            return StatementParseResult(
                success = false,
                totalRowsParsed = 0,
                rows = emptyList(),
                detectedFormat = "PDF Too Large",
                errorMessages = listOf("PDF exceeds 18 MB. Export a shorter date range or CSV statement.")
            )
        }

        val prompt = content {
            inlineData(pdfBytes, "application/pdf")
            text(
                "Extract all bank and UPI transactions from this PDF statement ($fallbackFileName). " +
                    "Output date (yyyy-MM-dd), exact description/narration, UTR/ref ID if shown, amount, direction (DEBIT/CREDIT), and channel (UPI/BANK/CARD)."
            )
        }

        val jsonText = runWithFallback { model ->
            val buffer = StringBuilder()
            model.generateContentStream(prompt).collect { chunk ->
                buffer.append(chunk.text.orEmpty())
            }
            buffer.toString()
        }

        if (jsonText.isBlank()) {
            return StatementParseResult(
                success = false,
                totalRowsParsed = 0,
                rows = emptyList(),
                detectedFormat = "Unreadable PDF",
                errorMessages = listOf("No transaction data could be read from this PDF. Try a non-password-protected statement or CSV.")
            )
        }

        val json = JSONObject(jsonText)
        val detectedSource = json.optString("detectedSource", fallbackFileName).ifBlank { fallbackFileName }
        val notes = json.optString("notes", "")
        val txArray = json.optJSONArray("transactions")

        val rows = mutableListOf<ParsedStatementRow>()
        if (txArray != null) {
            for (i in 0 until txArray.length()) {
                val obj = txArray.optJSONObject(i) ?: continue
                val amount = obj.optDouble("amount", 0.0)
                if (amount <= 0.0) continue
                val dateStr = obj.optString("date", "")
                val desc = obj.optString("description", "").trim()
                if (desc.isBlank()) continue
                val ref = obj.optString("reference", "").trim()
                val direction = obj.optString("direction", "DEBIT").uppercase().let {
                    if (it == "CREDIT") "CREDIT" else "DEBIT"
                }
                val channel = obj.optString("channel", "").uppercase().ifBlank {
                    if (BankStatementParser.looksLikeUpi(desc, ref, detectedSource)) "UPI" else "BANK"
                }
                rows.add(
                    ParsedStatementRow(
                        dateMillis = BankStatementParser.parseDateToMillis(dateStr),
                        description = desc,
                        reference = ref,
                        amount = amount,
                        direction = direction,
                        paymentChannel = channel
                    )
                )
            }
        }

        return if (rows.isNotEmpty()) {
            StatementParseResult(
                success = true,
                totalRowsParsed = rows.size,
                rows = rows,
                detectedFormat = detectedSource,
                errorMessages = if (notes.isNotBlank()) listOf(notes) else emptyList()
            )
        } else {
            StatementParseResult(
                success = false,
                totalRowsParsed = 0,
                rows = emptyList(),
                detectedFormat = detectedSource,
                errorMessages = listOf(
                    notes.ifBlank { "No transactions found in this PDF. Ensure it is not password-protected." }
                )
            )
        }
    }
}
