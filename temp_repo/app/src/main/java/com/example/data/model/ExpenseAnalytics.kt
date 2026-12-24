package com.example.data.model

import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale

enum class AnalyticsPeriod(val label: String) {
    THIS_WEEK("7 Days"),
    THIS_MONTH("This Month"),
    ALL_TIME("All Time")
}

data class CategoryBreakdownSlice(
    val category: String,
    val amount: Double,
    val sharePercent: Float,
    val transactionCount: Int,
)

data class DailySpendPoint(
    val dayKey: String,
    val shortLabel: String,
    val fullLabel: String,
    val amount: Double,
    val transactionCount: Int,
    val isToday: Boolean,
)

data class DailyTransactionGroup(
    val dayKey: String,
    val displayLabel: String,
    val totalExpense: Double,
    val totalIncome: Double,
    val transactions: List<TransactionEntity>,
)

data class PocketMoneySnapshot(
    val period: AnalyticsPeriod,
    val plannedAllowance: Double,
    val pocketMoneyReceived: Double,
    val totalSpent: Double,
    val effectivePool: Double,
    val remaining: Double,
    val todaySpent: Double,
    val averageDailySpend: Double,
    val dailySafeSpendLimit: Double,
    val isOverDailyPace: Boolean,
    val utilizationPercent: Int,
    val daysRemainingInMonth: Int,
    val categorySlices: List<CategoryBreakdownSlice>,
    val dailyPoints: List<DailySpendPoint>,
)

/**
 * Pure Kotlin analytics helper powering pocket money summaries, category breakdown donut charts,
 * 7-day daily spending bars, and date-grouped transaction timelines.
 */
object ExpenseAnalytics {

    private const val DAY_MS = 24L * 60L * 60L * 1000L

    fun startOfDayMillis(timeMillis: Long): Long {
        val cal = Calendar.getInstance().apply {
            timeInMillis = timeMillis
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        return cal.timeInMillis
    }

    fun dayKey(timeMillis: Long): String {
        return SimpleDateFormat("yyyy-MM-dd", Locale.getDefault()).format(Date(timeMillis))
    }

    fun monthKey(timeMillis: Long): String {
        return SimpleDateFormat("yyyy-MM", Locale.getDefault()).format(Date(timeMillis))
    }

    fun filterByPeriod(
        transactions: List<TransactionEntity>,
        period: AnalyticsPeriod,
        nowMillis: Long = System.currentTimeMillis(),
    ): List<TransactionEntity> {
        return when (period) {
            AnalyticsPeriod.THIS_WEEK -> {
                val cutoff = startOfDayMillis(nowMillis) - (6L * DAY_MS)
                transactions.filter { it.dateMillis >= cutoff && it.dateMillis <= nowMillis + DAY_MS }
            }
            AnalyticsPeriod.THIS_MONTH -> {
                val targetMonth = monthKey(nowMillis)
                transactions.filter { monthKey(it.dateMillis) == targetMonth }
            }
            AnalyticsPeriod.ALL_TIME -> transactions
        }
    }

    fun computeSnapshot(
        transactions: List<TransactionEntity>,
        plannedMonthlyBudget: Double,
        period: AnalyticsPeriod,
        nowMillis: Long = System.currentTimeMillis(),
    ): PocketMoneySnapshot {
        val scoped = filterByPeriod(transactions, period, nowMillis)
        val expenses = scoped.filter { !it.isIncome }
        val incomes = scoped.filter { it.isIncome }

        val totalSpent = expenses.sumOf { it.amount }
        val pocketMoneyReceived = incomes.sumOf { it.amount }

        val safePlanned = plannedMonthlyBudget.coerceAtLeast(0.0)
        val effectivePool = when (period) {
            AnalyticsPeriod.THIS_WEEK -> (safePlanned / 4.0).coerceAtLeast(pocketMoneyReceived)
            AnalyticsPeriod.THIS_MONTH -> maxOf(safePlanned, pocketMoneyReceived)
            AnalyticsPeriod.ALL_TIME -> maxOf(pocketMoneyReceived, safePlanned)
        }
        val remaining = (effectivePool - totalSpent).coerceAtLeast(0.0)
        val utilizationPercent = if (effectivePool > 0.0) {
            ((totalSpent / effectivePool) * 100.0).toInt().coerceIn(0, 999)
        } else {
            0
        }

        val todayKey = dayKey(nowMillis)
        val todaySpent = transactions
            .filter { !it.isIncome && dayKey(it.dateMillis) == todayKey }
            .sumOf { it.amount }

        val cal = Calendar.getInstance().apply { timeInMillis = nowMillis }
        val currentDayOfMonth = cal.get(Calendar.DAY_OF_MONTH).coerceAtLeast(1)
        val maxDaysInMonth = cal.getActualMaximum(Calendar.DAY_OF_MONTH).coerceAtLeast(1)
        val daysRemainingInMonth = (maxDaysInMonth - currentDayOfMonth + 1).coerceAtLeast(1)

        // Daily safe limit always uses remaining monthly allowance spread over remaining days in month.
        val monthTxs = filterByPeriod(transactions, AnalyticsPeriod.THIS_MONTH, nowMillis)
        val monthSpent = monthTxs.filter { !it.isIncome }.sumOf { it.amount }
        val monthReceived = monthTxs.filter { it.isIncome }.sumOf { it.amount }
        val monthPool = maxOf(safePlanned, monthReceived)
        val monthRemaining = (monthPool - monthSpent).coerceAtLeast(0.0)
        val dailySafeSpendLimit = monthRemaining / daysRemainingInMonth

        val periodDaysElapsed = when (period) {
            AnalyticsPeriod.THIS_WEEK -> 7
            AnalyticsPeriod.THIS_MONTH -> currentDayOfMonth
            AnalyticsPeriod.ALL_TIME -> {
                val oldest = expenses.minOfOrNull { it.dateMillis } ?: nowMillis
                val diffDays = ((startOfDayMillis(nowMillis) - startOfDayMillis(oldest)) / DAY_MS).toInt() + 1
                diffDays.coerceAtLeast(1)
            }
        }
        val averageDailySpend = totalSpent / periodDaysElapsed
        val isOverDailyPace = dailySafeSpendLimit > 0.0 && todaySpent > dailySafeSpendLimit

        // Category breakdown slices sorted descending by spend
        val categorySlices = if (totalSpent > 0.0) {
            expenses.groupBy { it.category }
                .map { (cat, list) ->
                    val amount = list.sumOf { it.amount }
                    CategoryBreakdownSlice(
                        category = cat,
                        amount = amount,
                        sharePercent = ((amount / totalSpent) * 100.0).toFloat(),
                        transactionCount = list.size,
                    )
                }
                .sortedByDescending { it.amount }
        } else {
            emptyList()
        }

        // Last 7 consecutive calendar days ending today for daily trend bar chart
        val shortFmt = SimpleDateFormat("EEE", Locale.getDefault())
        val fullFmt = SimpleDateFormat("EEE, dd MMM", Locale.getDefault())
        val expensesByDay = transactions
            .filter { !it.isIncome }
            .groupBy { dayKey(it.dateMillis) }

        val todayStart = startOfDayMillis(nowMillis)
        val dailyPoints = (6 downTo 0).map { daysAgo ->
            val dayMillis = todayStart - (daysAgo * DAY_MS)
            val key = dayKey(dayMillis)
            val list = expensesByDay[key].orEmpty()
            DailySpendPoint(
                dayKey = key,
                shortLabel = if (daysAgo == 0) "Today" else shortFmt.format(Date(dayMillis)).take(3),
                fullLabel = fullFmt.format(Date(dayMillis)),
                amount = list.sumOf { it.amount },
                transactionCount = list.size,
                isToday = daysAgo == 0,
            )
        }

        return PocketMoneySnapshot(
            period = period,
            plannedAllowance = safePlanned,
            pocketMoneyReceived = pocketMoneyReceived,
            totalSpent = totalSpent,
            effectivePool = effectivePool,
            remaining = remaining,
            todaySpent = todaySpent,
            averageDailySpend = averageDailySpend,
            dailySafeSpendLimit = dailySafeSpendLimit,
            isOverDailyPace = isOverDailyPace,
            utilizationPercent = utilizationPercent,
            daysRemainingInMonth = daysRemainingInMonth,
            categorySlices = categorySlices,
            dailyPoints = dailyPoints,
        )
    }

    fun groupTransactionsByDay(
        transactions: List<TransactionEntity>,
        nowMillis: Long = System.currentTimeMillis(),
    ): List<DailyTransactionGroup> {
        val todayKey = dayKey(nowMillis)
        val yesterdayKey = dayKey(startOfDayMillis(nowMillis) - DAY_MS)
        val displayFmt = SimpleDateFormat("dd MMM yyyy", Locale.getDefault())

        return transactions
            .sortedByDescending { it.dateMillis }
            .groupBy { dayKey(it.dateMillis) }
            .entries
            .sortedByDescending { it.key }
            .map { (key, list) ->
                val sampleMillis = list.first().dateMillis
                val label = when (key) {
                    todayKey -> "Today"
                    yesterdayKey -> "Yesterday"
                    else -> displayFmt.format(Date(sampleMillis))
                }
                DailyTransactionGroup(
                    dayKey = key,
                    displayLabel = label,
                    totalExpense = list.filter { !it.isIncome }.sumOf { it.amount },
                    totalIncome = list.filter { it.isIncome }.sumOf { it.amount },
                    transactions = list,
                )
            }
    }
}
