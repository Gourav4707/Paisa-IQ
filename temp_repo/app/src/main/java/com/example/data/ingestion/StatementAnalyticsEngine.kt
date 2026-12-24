package com.example.data.ingestion

import com.example.data.model.ImportedTransactionEntity
import java.text.DecimalFormat
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

data class StatementCategoryStat(
    val category: String,
    val amount: Double,
    val percent: Float,
    val count: Int,
)

data class FrequentMerchantStat(
    val merchant: String,
    val category: String,
    val transactionCount: Int,
    val totalSpent: Double,
    val isUpi: Boolean,
)

data class MonthlyUpiReport(
    val monthKey: String,        // e.g. "2026-10"
    val displayLabel: String,    // e.g. "Oct 2026"
    val totalIncoming: Double,
    val totalOutgoing: Double,
    val netFlow: Double,
    val upiCount: Int,
    val topMerchant: String?,
    val topCategory: String?,
    val categories: List<StatementCategoryStat>,
    val frequentMerchants: List<FrequentMerchantStat>,
)

data class StatementAnalyticsSummary(
    val selectedMonthKey: String?, // null = All imported months
    val totalIncoming: Double,
    val totalOutgoing: Double,
    val netFlow: Double,
    val totalCount: Int,
    val upiIncoming: Double,
    val upiOutgoing: Double,
    val upiCount: Int,
    val nonUpiCount: Int,
    val categoryBreakdown: List<StatementCategoryStat>,
    val frequentMerchants: List<FrequentMerchantStat>,
    val monthlyUpiReports: List<MonthlyUpiReport>,
    val availableMonths: List<String>,
)

/**
 * Pure Kotlin analytics engine computing spending breakdowns, incoming/outgoing flows,
 * frequent merchants, and monthly UPI reports from imported bank & UPI statements.
 */
object StatementAnalyticsEngine {

    private val UPI_KEYWORDS = listOf(
        "UPI", "GPAY", "GOOGLE PAY", "PHONEPE", "PAYTM", "BHIM", "CRED", "AMAZON PAY",
        "@OK", "@YBL", "@IBL", "@AXL", "@PAYTM", "@UPI", "@APL"
    )

    fun isUpiTransaction(tx: ImportedTransactionEntity): Boolean {
        val hay = buildString {
            append(tx.rawDescription).append(' ')
            append(tx.sourceProviderName).append(' ')
            append(tx.sourceAccountMasked).append(' ')
            append(tx.externalReference)
        }.uppercase(Locale.ROOT)
        return UPI_KEYWORDS.any { hay.contains(it) }
    }

    fun monthKey(timeMillis: Long): String =
        SimpleDateFormat("yyyy-MM", Locale.ENGLISH).format(Date(timeMillis))

    fun monthLabel(monthKey: String): String {
        return try {
            val parsed = SimpleDateFormat("yyyy-MM", Locale.ENGLISH).parse(monthKey) ?: return monthKey
            SimpleDateFormat("MMM yyyy", Locale.ENGLISH).format(parsed)
        } catch (_: Exception) {
            monthKey
        }
    }

    fun analyze(
        allImported: List<ImportedTransactionEntity>,
        selectedMonthKey: String? = null,
    ): StatementAnalyticsSummary {
        // Ignore excluded / duplicate-discarded entries
        val active = allImported.filter { it.status != "EXCLUDED" }
        val availableMonths = active.map { monthKey(it.transactionTimestamp) }.distinct().sortedDescending()

        val scoped = if (selectedMonthKey != null) {
            active.filter { monthKey(it.transactionTimestamp) == selectedMonthKey }
        } else {
            active
        }

        val incomingTxs = scoped.filter { it.direction.equals("CREDIT", true) || it.direction.equals("REFUND", true) }
        val outgoingTxs = scoped.filter { it.direction.equals("DEBIT", true) }

        val totalIncoming = incomingTxs.sumOf { it.rawAmount }
        val totalOutgoing = outgoingTxs.sumOf { it.rawAmount }

        val upiScoped = scoped.filter { isUpiTransaction(it) }
        val upiIncoming = upiScoped.filter { it.direction.equals("CREDIT", true) || it.direction.equals("REFUND", true) }.sumOf { it.rawAmount }
        val upiOutgoing = upiScoped.filter { it.direction.equals("DEBIT", true) }.sumOf { it.rawAmount }

        val categoryBreakdown = computeCategoryStats(outgoingTxs)
        val frequentMerchants = computeFrequentMerchants(outgoingTxs)

        // Monthly UPI Reports grouped across all active imported UPI rows
        val upiByMonth = active.filter { isUpiTransaction(it) }
            .groupBy { monthKey(it.transactionTimestamp) }
            .entries
            .sortedByDescending { it.key }
            .map { (mk, rows) ->
                val mIn = rows.filter { it.direction.equals("CREDIT", true) || it.direction.equals("REFUND", true) }.sumOf { it.rawAmount }
                val mOutTxs = rows.filter { it.direction.equals("DEBIT", true) }
                val mOut = mOutTxs.sumOf { it.rawAmount }
                val mCats = computeCategoryStats(mOutTxs)
                val mMerchants = computeFrequentMerchants(mOutTxs)
                MonthlyUpiReport(
                    monthKey = mk,
                    displayLabel = monthLabel(mk),
                    totalIncoming = mIn,
                    totalOutgoing = mOut,
                    netFlow = mIn - mOut,
                    upiCount = rows.size,
                    topMerchant = mMerchants.firstOrNull()?.merchant,
                    topCategory = mCats.firstOrNull()?.category,
                    categories = mCats,
                    frequentMerchants = mMerchants.take(5)
                )
            }

        return StatementAnalyticsSummary(
            selectedMonthKey = selectedMonthKey,
            totalIncoming = totalIncoming,
            totalOutgoing = totalOutgoing,
            netFlow = totalIncoming - totalOutgoing,
            totalCount = scoped.size,
            upiIncoming = upiIncoming,
            upiOutgoing = upiOutgoing,
            upiCount = upiScoped.size,
            nonUpiCount = scoped.size - upiScoped.size,
            categoryBreakdown = categoryBreakdown,
            frequentMerchants = frequentMerchants.take(8),
            monthlyUpiReports = upiByMonth,
            availableMonths = availableMonths,
        )
    }

    private fun computeCategoryStats(outgoingTxs: List<ImportedTransactionEntity>): List<StatementCategoryStat> {
        val total = outgoingTxs.sumOf { it.rawAmount }
        if (total <= 0.0) return emptyList()
        return outgoingTxs.groupBy { it.userCategory ?: it.suggestedCategory }
            .map { (cat, list) ->
                val amt = list.sumOf { it.rawAmount }
                StatementCategoryStat(
                    category = cat,
                    amount = amt,
                    percent = ((amt / total) * 100.0).toFloat(),
                    count = list.size
                )
            }
            .sortedByDescending { it.amount }
    }

    private fun computeFrequentMerchants(outgoingTxs: List<ImportedTransactionEntity>): List<FrequentMerchantStat> {
        return outgoingTxs.groupBy { it.cleanMerchant.trim().lowercase(Locale.ROOT) }
            .values
            .map { list ->
                val sample = list.first()
                FrequentMerchantStat(
                    merchant = sample.cleanMerchant,
                    category = sample.userCategory ?: sample.suggestedCategory,
                    transactionCount = list.size,
                    totalSpent = list.sumOf { it.rawAmount },
                    isUpi = list.any { isUpiTransaction(it) }
                )
            }
            .sortedWith(compareByDescending<FrequentMerchantStat> { it.transactionCount }.thenByDescending { it.totalSpent })
    }

    fun formatMonthlyUpiReport(report: MonthlyUpiReport): String {
        val df = DecimalFormat("#,##0")
        return buildString {
            appendLine("PaisaIQ Monthly UPI Spending Report — ${report.displayLabel}")
            appendLine("UPI Transactions: ${report.upiCount}")
            appendLine("Incoming (Credits): ₹${df.format(report.totalIncoming)}")
            appendLine("Outgoing (Debits): ₹${df.format(report.totalOutgoing)}")
            appendLine("Net Flow: ${if (report.netFlow >= 0) "+" else "-"}₹${df.format(kotlin.math.abs(report.netFlow))}")
            if (report.topMerchant != null) appendLine("Top Merchant: ${report.topMerchant}")
            if (report.topCategory != null) appendLine("Top Category: ${report.topCategory}")
            if (report.categories.isNotEmpty()) {
                appendLine("\nCategory Breakdown:")
                report.categories.take(6).forEach {
                    appendLine("• ${it.category}: ₹${df.format(it.amount)} (${it.percent.toInt()}%, ${it.count} tx)")
                }
            }
            if (report.frequentMerchants.isNotEmpty()) {
                appendLine("\nFrequent Merchants:")
                report.frequentMerchants.forEach {
                    appendLine("• ${it.merchant}: ${it.transactionCount}x • ₹${df.format(it.totalSpent)}")
                }
            }
        }
    }
}
