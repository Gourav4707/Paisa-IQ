package com.example.data.ai

import android.util.Log
import com.example.data.model.ChatMessageEntity
import com.google.firebase.Firebase
import com.google.firebase.ai.GenerativeModel
import com.google.firebase.ai.ai
import com.google.firebase.ai.type.Content
import com.google.firebase.ai.type.QuotaExceededException
import com.google.firebase.ai.type.RequestTimeoutException
import com.google.firebase.ai.type.ServerException
import com.google.firebase.ai.type.ThinkingLevel
import com.google.firebase.ai.type.content
import com.google.firebase.ai.type.generationConfig
import com.google.firebase.ai.type.thinkingConfig
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withTimeout
import java.text.DecimalFormat

private const val TAG = "GeminiCoachService"
private const val PRIMARY_MODEL = "gemini-4-hydrogen"
private const val FALLBACK_MODEL = "gemini-3.5-flash-lite"
private const val PRIMARY_TIMEOUT_MS = 25_000L
private const val FALLBACK_TIMEOUT_MS = 35_000L
private const val MAX_HISTORY_MESSAGES = 12

private val TRANSIENT_HTTP_STATUS_REGEX = Regex("\\b(?:429|503|504)\\b")
private val NON_TRANSIENT_HTTP_STATUS_REGEX = Regex("\\b(?:400|401|403)\\b")
private val TRANSIENT_SERVER_ERROR_PHRASES = listOf(
    "unavailable",
    "overloaded",
    "high demand",
    "resource exhausted",
    "resource_exhausted",
    "quota",
    "rate limit",
    "too many requests",
    "deadline exceeded",
)

sealed interface AiChatUiState {
    data object Idle : AiChatUiState
    data object Loading : AiChatUiState
    data class Streaming(val text: String) : AiChatUiState
    data class Error(val message: String, val failedPrompt: String) : AiChatUiState
}

data class StudentFinancialContext(
    val name: String,
    val college: String,
    val isHosteller: Boolean,
    val userType: String,
    val preferredLanguage: String,
    val monthlyBudget: Double,
    val totalIncomeThisMonth: Double,
    val totalExpensesThisMonth: Double,
    val remainingBudget: Double,
    val categoryBreakdown: Map<String, Double>,
    val topExpenseCategory: String?,
    val topCategoryAmount: Double,
    val goalsSummary: List<String>,
    val daysRemainingInMonth: Int,
    val shareExtendedContext: Boolean = true,
    val needsVsWantsSummary: String = "",
    val activeSubscriptionsSummary: String = "",
    val netWorthSummary: String = "",
    val healthScoreSummary: String = "",
    val upcomingFeesSummary: String = "",
)

data class ChatTurn(
    val role: String, // "user" or "model"
    val text: String,
)

/**
 * Pure Kotlin helper for building Gemini system instructions, grounded student budget snapshots,
 * and valid alternating multi-turn chat histories.
 */
object FinancialCoachPromptBuilder {

    private val rupeeFormat = DecimalFormat("#,##0")

    const val BASE_SYSTEM_INSTRUCTION: String = """
You are PaisaIQ AI Coach — a trustworthy, practical, and friendly financial literacy mentor built for Indian college students and young adults (ages 16–23).
Tagline: Intelligent Finance. Limitless Growth.

Core guidelines:
- Answer student budgeting, expense tracking, savings goals, UPI habits, emergency funds, SIP/compounding basics, CIBIL/credit score safety, education loans/moratorium, Section 80E concepts, and avoiding predatory loan apps.
- Ground personalized saving tips in the provided live student budget snapshot (monthly budget, spent, remaining, days left, top spending category, and active savings goals). Never invent transactions, balances, or accounts not shown in the snapshot.
- Match the language of the student's question naturally (English, Hindi, or Hinglish), defaulting to their preferred language setting when ambiguous.
- Keep responses concise, structured, and easy to scan on a phone screen: short paragraphs, crisp numbered steps or bullet points, and Indian rupee (₹) formatting.
- Avoid generic filler. Give specific, actionable student-friendly examples (e.g., mess vs canteen, hostel snacks, metro passes, textbooks, 50/30/20 rule, 24-hour impulse rule).
- When mentioning investing, tax deductions (like Section 80E), or education loans, include one brief line clarifying it is educational guidance only — not SEBI-registered investment or tax advice.
- Safety: Never ask for or encourage sharing OTPs, UPI PINs, banking passwords, CVVs, or card numbers.
"""

    fun buildSnapshotMessage(
        userQuery: String,
        context: StudentFinancialContext,
    ): String {
        val percentUsed = if (context.monthlyBudget > 0.0) {
            ((context.totalExpensesThisMonth / context.monthlyBudget) * 100.0).toInt()
        } else {
            0
        }
        val safeDailyLimit = if (context.daysRemainingInMonth > 0) {
            context.remainingBudget / context.daysRemainingInMonth
        } else {
            context.remainingBudget
        }
        val livingMode = if (context.isHosteller) "Hosteller" else "Day scholar"
        val categoriesText = if (context.categoryBreakdown.isEmpty()) {
            "No expenses recorded this month yet."
        } else {
            context.categoryBreakdown.entries
                .sortedByDescending { it.value }
                .take(5)
                .joinToString("; ") { (cat, amt) -> "$cat: ₹${rupeeFormat.format(amt)}" }
        }
        val goalsText = if (context.goalsSummary.isEmpty()) {
            "No active savings goals yet."
        } else {
            context.goalsSummary.joinToString("; ")
        }
        val topCategoryLine = if (context.topExpenseCategory != null && context.topCategoryAmount > 0.0) {
            "${context.topExpenseCategory} (₹${rupeeFormat.format(context.topCategoryAmount)})"
        } else {
            "None yet"
        }

        return buildString {
            if (context.shareExtendedContext) {
                appendLine("[Current PaisaIQ Student Financial Snapshot — use for grounded, verifiable answers]")
                appendLine("- Student: ${context.name} (${context.userType}, $livingMode, ${context.college})")
                appendLine("- Preferred language: ${context.preferredLanguage}")
                appendLine("- Monthly budget: ₹${rupeeFormat.format(context.monthlyBudget)}")
                appendLine("- Income this month: ₹${rupeeFormat.format(context.totalIncomeThisMonth)}")
                appendLine("- Spent this month: ₹${rupeeFormat.format(context.totalExpensesThisMonth)} ($percentUsed% used)")
                appendLine("- Remaining budget: ₹${rupeeFormat.format(context.remainingBudget)} (${context.daysRemainingInMonth} days left; ~₹${rupeeFormat.format(safeDailyLimit)}/day)")
                appendLine("- Top spending category: $topCategoryLine")
                appendLine("- Category breakdown: $categoriesText")
                appendLine("- Active savings goals: $goalsText")
                if (context.needsVsWantsSummary.isNotBlank()) appendLine("- Needs vs Wants: ${context.needsVsWantsSummary}")
                if (context.activeSubscriptionsSummary.isNotBlank()) appendLine("- Active subscriptions: ${context.activeSubscriptionsSummary}")
                if (context.netWorthSummary.isNotBlank()) appendLine("- Net worth: ${context.netWorthSummary}")
                if (context.healthScoreSummary.isNotBlank()) appendLine("- Financial health score: ${context.healthScoreSummary}")
                if (context.upcomingFeesSummary.isNotBlank()) appendLine("- Upcoming education fees: ${context.upcomingFeesSummary}")
                appendLine("[End Snapshot]")
                appendLine()
            } else {
                appendLine("[Privacy mode: user disabled sharing live financial snapshot. Answer generally without assuming personal balances.]")
                appendLine()
            }
            append(userQuery.trim())
        }
    }

    /**
     * Converts persisted Room chat messages into a clean, alternating user/model sequence
     * suitable for Gemini startChat(history):
     * - Drops blank entries
     * - Maps "coach" -> "model" and everything else -> "user"
     * - Drops leading "model" turns (e.g. seeded welcome greeting)
     * - Merges consecutive turns of the same role
     * - Ends with a "model" turn so the next sendMessageStream("user") strictly alternates
     */
    fun buildValidHistoryTurns(
        messages: List<ChatMessageEntity>,
        maxMessages: Int = MAX_HISTORY_MESSAGES,
    ): List<ChatTurn> {
        val recent = messages
            .filter { it.text.isNotBlank() }
            .takeLast(maxMessages)

        val alternating = mutableListOf<ChatTurn>()
        for (msg in recent) {
            val role = if (msg.sender == "coach" || msg.sender == "model") "model" else "user"
            val text = msg.text.trim()
            if (alternating.isEmpty()) {
                // Gemini multi-turn chat history must begin with a user turn.
                if (role == "user") {
                    alternating.add(ChatTurn(role, text))
                }
            } else if (alternating.last().role == role) {
                val merged = alternating.last().text + "\n\n" + text
                alternating[alternating.lastIndex] = ChatTurn(role, merged)
            } else {
                alternating.add(ChatTurn(role, text))
            }
        }

        // Next call is sendMessageStream(userText), so history must end on a "model" turn.
        while (alternating.isNotEmpty() && alternating.last().role != "model") {
            alternating.removeAt(alternating.lastIndex)
        }
        return alternating
    }
}

/**
 * Classifies Firebase AI Logic errors so automatic failover runs strictly on transient
 * availability failures (timeouts, HTTP 429/503/504) and never masks 400/403/App Check errors.
 */
object AiErrorClassifier {

    fun isTransientAiFailure(e: Exception): Boolean {
        if (e is RequestTimeoutException || e is QuotaExceededException) {
            return true
        }
        if (e is ServerException) {
            return isTransientServerMessage(e.message)
        }
        return false
    }

    internal fun isTransientServerMessage(rawMessage: String?): Boolean {
        val message = rawMessage.orEmpty().lowercase()
        if ("app check" in message || NON_TRANSIENT_HTTP_STATUS_REGEX.containsMatchIn(message)) {
            return false
        }
        return TRANSIENT_HTTP_STATUS_REGEX.containsMatchIn(message) ||
            TRANSIENT_SERVER_ERROR_PHRASES.any { phrase -> phrase in message }
    }

    fun formatUserFacingError(e: Exception): String {
        val lower = e.message.orEmpty().lowercase()
        return when {
            e is TimeoutCancellationException || e is RequestTimeoutException ->
                "PaisaIQ AI Coach timed out while responding. Please check your connection and try again."
            "app check" in lower || Regex("\\b403\\b").containsMatchIn(lower) ->
                "App verification (App Check) failed. Please relaunch the app or verify Firebase App Check setup."
            e is QuotaExceededException || Regex("\\b429\\b").containsMatchIn(lower) ->
                "The AI coach is temporarily busy due to rate limits. Please wait a moment and retry."
            Regex("\\b503\\b|\\b504\\b").containsMatchIn(lower) || "unavailable" in lower || "overloaded" in lower ->
                "Gemini is temporarily unavailable. Please try again in a few seconds."
            !e.localizedMessage.isNullOrBlank() -> e.localizedMessage!!
            else -> "Could not reach PaisaIQ AI Coach. Please try again."
        }
    }
}

/**
 * Streams personalized financial literacy coaching responses via Firebase AI Logic (Gemini).
 * Uses lazy initialization, shared systemInstruction, explicit thinkingConfig, and split-timeout
 * failover from gemini-4-hydrogen (LOW) to gemini-3.5-flash-lite (MINIMAL).
 */
class GeminiFinancialCoachService {

    private val sharedSystemInstruction: Content by lazy {
        content { text(FinancialCoachPromptBuilder.BASE_SYSTEM_INSTRUCTION.trim()) }
    }

    private fun createModel(modelName: String, level: ThinkingLevel): GenerativeModel =
        Firebase.ai.generativeModel(
            modelName = modelName,
            generationConfig = generationConfig {
                thinkingConfig = thinkingConfig {
                    thinkingLevel = level
                }
            },
            systemInstruction = sharedSystemInstruction,
        )

    private val primaryModel: GenerativeModel by lazy {
        // gemini-4-hydrogen defaults to HIGH and rejects MINIMAL with HTTP 400.
        createModel(modelName = PRIMARY_MODEL, level = ThinkingLevel.LOW)
    }

    private val fallbackModel: GenerativeModel by lazy {
        createModel(modelName = FALLBACK_MODEL, level = ThinkingLevel.MINIMAL)
    }

    private suspend fun <T> runWithFallback(
        block: suspend (GenerativeModel) -> T,
    ): T {
        try {
            return withTimeout(PRIMARY_TIMEOUT_MS) { block(primaryModel) }
        } catch (e: TimeoutCancellationException) {
            currentCoroutineContext().ensureActive()
            Log.w(TAG, "Primary model ($PRIMARY_MODEL) timed out after ${PRIMARY_TIMEOUT_MS}ms; falling back", e)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            if (!AiErrorClassifier.isTransientAiFailure(e)) {
                throw e
            }
            Log.w(TAG, "Primary model ($PRIMARY_MODEL) hit transient failure; falling back to $FALLBACK_MODEL", e)
        }
        return withTimeout(FALLBACK_TIMEOUT_MS) { block(fallbackModel) }
    }

    /**
     * Streams a multi-turn coaching reply grounded in the student's current Room budget context.
     * Invokes [onChunk] with accumulated text whenever a non-empty chunk arrives.
     * Returns the final non-blank response text, or throws on real errors (no mock fallbacks).
     */
    suspend fun streamCoachingReply(
        userQuery: String,
        historyMessages: List<ChatMessageEntity>,
        financialContext: StudentFinancialContext,
        onChunk: (accumulatedText: String) -> Unit,
    ): String {
        val historyTurns = FinancialCoachPromptBuilder.buildValidHistoryTurns(historyMessages)
        val firebaseHistory = historyTurns.map { turn ->
            content(turn.role) { text(turn.text) }
        }
        val contextualPrompt = FinancialCoachPromptBuilder.buildSnapshotMessage(
            userQuery = userQuery,
            context = financialContext,
        )

        val fullText = runWithFallback { model ->
            val chat = model.startChat(history = firebaseHistory)
            val accumulated = StringBuilder()
            chat.sendMessageStream(contextualPrompt).collect { chunk ->
                val delta = chunk.text
                if (!delta.isNullOrEmpty()) {
                    accumulated.append(delta)
                    onChunk(accumulated.toString())
                }
            }
            accumulated.toString().trim()
        }

        if (fullText.isBlank()) {
            throw IllegalStateException("PaisaIQ AI Coach returned an empty response. Please try again.")
        }
        return fullText
    }
}
