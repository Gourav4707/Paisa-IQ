package com.example.data.model

import androidx.compose.ui.graphics.Color
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import kotlin.math.abs

data class BudgetCategoryRow(
    val category: String,
    val shortLabel: String,
    val limit: Double,
    val spent: Double,
    val remaining: Double,
    val percentUsed: Int,
    val transactionCount: Int,
    val color: Color,
    val isUnbudgeted: Boolean = false,
) {
    val isOverBudget: Boolean get() = if (limit > 0.0) spent > limit else spent > 0.0
    val isNearLimit: Boolean get() = limit > 0.0 && percentUsed in 80..99
}

data class MonthlyTrendPoint(
    val monthKey: String,
    val shortLabel: String,
    val displayLabel: String,
    val totalBudget: Double,
    val totalSpent: Double,
    val totalIncome: Double,
    val isSelectedMonth: Boolean,
)

data class MonthlyBudgetOverview(
    val monthKey: String,
    val displayLabel: String,
    val isCurrentMonth: Boolean,
    val totalBudget: Double,
    val allocatedLimitSum: Double,
    val totalSpent: Double,
    val totalIncome: Double,
    val netCashFlow: Double,
    val remaining: Double,
    val utilizationPercent: Int,
    val daysElapsed: Int,
    val totalDaysInMonth: Int,
    val daysRemaining: Int,
    val safeDailySpend: Double,
    val projectedMonthEndSpend: Double,
    val isOverBudget: Boolean,
    val isPaceWarning: Boolean,
    val overBudgetCount: Int,
    val nearLimitCount: Int,
    val expenseCount: Int,
    val categoryRows: List<BudgetCategoryRow>,
    val donutSlices: List<CategoryBreakdownSlice>,
    val needsVsWants: NeedsWantsBreakdown,
    val sixMonthTrend: List<MonthlyTrendPoint>,
)

/**
 * Pure Kotlin analytics engine computing monthly budget vs. actual breakdowns, pacing alerts,
 * category allocations, and 6-month spending trends for the Monthly Budget Overview screen.
 */
object MonthlyBudgetAnalytics {

    fun currentMonthKey(nowMillis: Long = System.currentTimeMillis()): String {
        return SimpleDateFormat("yyyy-MM", Locale.ENGLISH).format(Date(nowMillis))
    }

    fun formatMonthLabel(monthKey: String, pattern: String = "MMMM yyyy"): String {
        return try {
            val parsed = SimpleDateFormat("yyyy-MM", Locale.ENGLISH).parse(monthKey) ?: return monthKey
            SimpleDateFormat(pattern, Locale.ENGLISH).format(parsed)
        } catch (_: Exception) {
            monthKey
        }
    }

    fun shiftMonthKey(monthKey: String, deltaMonths: Int): String {
        return try {
            val parser = SimpleDateFormat("yyyy-MM", Locale.ENGLISH)
            val parsed = parser.parse(monthKey) ?: return monthKey
            val cal = Calendar.getInstance().apply {
                time = parsed
                set(Calendar.DAY_OF_MONTH, 1)
                add(Calendar.MONTH, deltaMonths)
            }
            parser.format(cal.time)
        } catch (_: Exception) {
            monthKey
        }
    }

    private fun shortCategoryLabel(category: String): String = when (category) {
        "Food & Canteen" -> "Food"
        "Groceries" -> "Grocery"
        "Travel & Metro" -> "Travel"
        "Books & Stationery" -> "Books"
        "Entertainment & OTT" -> "Fun"
        "Mobile & Internet" -> "Mobile"
        "Shopping & Clothes" -> "Shop"
        "Hostel & Rent" -> "Rent"
        "Health & Medical" -> "Health"
        "Other Expense" -> "Other"
        else -> category.split(" ").firstOrNull()?.take(7) ?: category.take(7)
    }

    private fun configuredLimits(budget: BudgetEntity?): List<Pair<String, Double>> {
        return listOf(
            "Food & Canteen" to (budget?.canteenLimit ?: 1600.0),
            "Groceries" to (budget?.groceriesLimit ?: 800.0),
            "Travel & Metro" to (budget?.travelLimit ?: 600.0),
            "Books & Stationery" to (budget?.booksLimit ?: 500.0),
            "Entertainment & OTT" to (budget?.entertainmentLimit ?: 600.0),
            "Mobile & Internet" to (budget?.rechargeLimit ?: 300.0),
            "Shopping & Clothes" to (budget?.shoppingLimit ?: 400.0),
            "Other Expense" to (budget?.otherLimit ?: 200.0),
        )
    }

    fun computeOverview(
        transactions: List<TransactionEntity>,
        budgetsByMonth: Map<String, BudgetEntity>,
        fallbackMonthlyBudget: Double,
        targetMonthKey: String,
        nowMillis: Long = System.currentTimeMillis(),
    ): MonthlyBudgetOverview {
        val monthFormatter = SimpleDateFormat("yyyy-MM", Locale.ENGLISH)
        val currentKey = currentMonthKey(nowMillis)
        val isCurrentMonth = targetMonthKey == currentKey

        val monthTxs = transactions.filter { monthFormatter.format(Date(it.dateMillis)) == targetMonthKey }
        val monthExpenses = monthTxs.filter { !it.isIncome }
        val monthIncomes = monthTxs.filter { it.isIncome }

        val targetBudgetEntity = budgetsByMonth[targetMonthKey]
        val limits = configuredLimits(targetBudgetEntity)
        val allocatedLimitSum = limits.sumOf { it.second.coerceAtLeast(0.0) }
        val totalBudget = (targetBudgetEntity?.totalLimit?.takeIf { it > 0.0 }
            ?: fallbackMonthlyBudget.takeIf { it > 0.0 }
            ?: allocatedLimitSum.takeIf { it > 0.0 }
            ?: 5000.0)

        val totalSpent = monthExpenses.sumOf { it.amount }
        val totalIncome = monthIncomes.sumOf { it.amount }
        val remaining = totalBudget - totalSpent
        val utilizationPercent = if (totalBudget > 0.0) {
            ((totalSpent / totalBudget) * 100.0).toInt().coerceIn(0, 999)
        } else {
            0
        }

        // Calendar pacing math
        val targetCal = Calendar.getInstance().apply {
            val parsed = try {
                SimpleDateFormat("yyyy-MM", Locale.ENGLISH).parse(targetMonthKey)
            } catch (_: Exception) {
                null
            }
            timeInMillis = parsed?.time ?: nowMillis
            set(Calendar.DAY_OF_MONTH, 1)
        }
        val totalDaysInMonth = targetCal.getActualMaximum(Calendar.DAY_OF_MONTH).coerceAtLeast(1)
        val daysElapsed = when {
            isCurrentMonth -> Calendar.getInstance().apply { timeInMillis = nowMillis }.get(Calendar.DAY_OF_MONTH).coerceIn(1, totalDaysInMonth)
            targetMonthKey < currentKey -> totalDaysInMonth
            else -> 1
        }
        val daysRemaining = if (isCurrentMonth) {
            (totalDaysInMonth - daysElapsed + 1).coerceAtLeast(1)
        } else if (targetMonthKey > currentKey) {
            totalDaysInMonth
        } else {
            0
        }
        val safeDailySpend = if (daysRemaining > 0 && remaining > 0.0) {
            remaining / daysRemaining
        } else {
            0.0
        }
        val projectedMonthEndSpend = if (isCurrentMonth && daysElapsed > 0) {
            (totalSpent / daysElapsed) * totalDaysInMonth
        } else {
            totalSpent
        }
        val isOverBudget = totalSpent > totalBudget
        val isPaceWarning = !isOverBudget && isCurrentMonth && projectedMonthEndSpend > totalBudget * 1.05 && totalSpent > 0.0

        // Group actual spend by category
        val expensesByCategory = monthExpenses.groupBy { it.category }
        val configuredNames = limits.map { it.first }.toSet()

        val configuredRows = limits.map { (name, limit) ->
            val txs = expensesByCategory[name].orEmpty()
            val spent = txs.sumOf { it.amount }
            val pct = if (limit > 0.0) ((spent / limit) * 100.0).toInt().coerceIn(0, 999) else if (spent > 0.0) 100 else 0
            BudgetCategoryRow(
                category = name,
                shortLabel = shortCategoryLabel(name),
                limit = limit,
                spent = spent,
                remaining = limit - spent,
                percentUsed = pct,
                transactionCount = txs.size,
                color = FinanceConstants.getCategoryMeta(name).color,
                isUnbudgeted = false,
            )
        }

        val extraRows = expensesByCategory
            .filterKeys { key -> configuredNames.none { it.equals(key, ignoreCase = true) } }
            .map { (name, txs) ->
                val spent = txs.sumOf { it.amount }
                BudgetCategoryRow(
                    category = name,
                    shortLabel = shortCategoryLabel(name),
                    limit = 0.0,
                    spent = spent,
                    remaining = -spent,
                    percentUsed = 100,
                    transactionCount = txs.size,
                    color = FinanceConstants.getCategoryMeta(name).color,
                    isUnbudgeted = true,
                )
            }
            .filter { it.spent > 0.0 }
            .sortedByDescending { it.spent }

        val categoryRows = (configuredRows + extraRows).sortedWith(
            compareByDescending<BudgetCategoryRow> { it.spent > 0.0 }
                .thenByDescending { it.percentUsed }
                .thenByDescending { it.spent }
        )

        val donutSlices = if (totalSpent > 0.0) {
            expensesByCategory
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

        val needsVsWants = SmartExpenseIntelligence.computeNeedsWants(monthTxs)

        // 6-month trend ending at targetMonthKey
        val txByMonth = transactions.groupBy { monthFormatter.format(Date(it.dateMillis)) }
        val sixMonthTrend = (5 downTo 0).map { monthsBack ->
            val mk = shiftMonthKey(targetMonthKey, -monthsBack)
            val mList = txByMonth[mk].orEmpty()
            val mBudget = budgetsByMonth[mk]?.totalLimit?.takeIf { it > 0.0 }
                ?: fallbackMonthlyBudget.takeIf { it > 0.0 }
                ?: totalBudget
            MonthlyTrendPoint(
                monthKey = mk,
                shortLabel = formatMonthLabel(mk, "MMM"),
                displayLabel = formatMonthLabel(mk, "MMM yyyy"),
                totalBudget = mBudget,
                totalSpent = mList.filter { !it.isIncome }.sumOf { it.amount },
                totalIncome = mList.filter { it.isIncome }.sumOf { it.amount },
                isSelectedMonth = mk == targetMonthKey,
            )
        }

        return MonthlyBudgetOverview(
            monthKey = targetMonthKey,
            displayLabel = formatMonthLabel(targetMonthKey, "MMMM yyyy"),
            isCurrentMonth = isCurrentMonth,
            totalBudget = totalBudget,
            allocatedLimitSum = allocatedLimitSum,
            totalSpent = totalSpent,
            totalIncome = totalIncome,
            netCashFlow = totalIncome - totalSpent,
            remaining = remaining,
            utilizationPercent = utilizationPercent,
            daysElapsed = daysElapsed,
            totalDaysInMonth = totalDaysInMonth,
            daysRemaining = daysRemaining,
            safeDailySpend = safeDailySpend,
            projectedMonthEndSpend = projectedMonthEndSpend,
            isOverBudget = isOverBudget,
            isPaceWarning = isPaceWarning,
            overBudgetCount = categoryRows.count { it.isOverBudget && it.spent > 0.0 },
            nearLimitCount = categoryRows.count { it.isNearLimit },
            expenseCount = monthExpenses.size,
            categoryRows = categoryRows,
            donutSlices = donutSlices,
            needsVsWants = needsVsWants,
            sixMonthTrend = sixMonthTrend,
        )
    }

    fun formatCompactRupee(amount: Double): String {
        val absAmt = abs(amount)
        val sign = if (amount < 0) "-" else ""
        return when {
            absAmt >= 100_000 -> "${sign}₹${String.format(Locale.ENGLISH, "%.1fL", absAmt / 100_000.0)}"
            absAmt >= 1_000 -> {
                val k = absAmt / 1_000.0
                if (k == k.toInt().toDouble()) "${sign}₹${k.toInt()}k"
                else "${sign}₹${String.format(Locale.ENGLISH, "%.1fk", k)}"
            }
            else -> "${sign}₹${absAmt.toInt()}"
        }
    }
}
