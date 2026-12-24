package com.example.data.model

import java.text.DecimalFormat
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.roundToInt

// -----------------------------------------------------------------------------
// 1. Smart Expense Intelligence: Needs vs Wants & Unusual Spend Alerts
// -----------------------------------------------------------------------------

data class NeedsWantsBreakdown(
    val needsAmount: Double,
    val wantsAmount: Double,
    val totalExpense: Double,
    val needsPercent: Float,
    val wantsPercent: Float,
)

data class UnusualSpendAlert(
    val transactionId: Long,
    val title: String,
    val category: String,
    val amount: Double,
    val reason: String,
)

object SmartExpenseIntelligence {
    private val NEED_CATEGORIES = setOf(
        "Food & Canteen",
        "Groceries",
        "Travel & Metro",
        "Books & Stationery",
        "Hostel & Rent",
        "Mobile & Internet",
        "Health & Medical",
    )

    fun isNeedCategory(category: String): Boolean = NEED_CATEGORIES.any { it.equals(category, ignoreCase = true) }

    fun computeNeedsWants(expenses: List<TransactionEntity>): NeedsWantsBreakdown {
        val pureExpenses = expenses.filter { !it.isIncome }
        val needs = pureExpenses.filter { isNeedCategory(it.category) }.sumOf { it.amount }
        val wants = pureExpenses.filter { !isNeedCategory(it.category) }.sumOf { it.amount }
        val total = needs + wants
        return NeedsWantsBreakdown(
            needsAmount = needs,
            wantsAmount = wants,
            totalExpense = total,
            needsPercent = if (total > 0.0) ((needs / total) * 100.0).toFloat() else 0f,
            wantsPercent = if (total > 0.0) ((wants / total) * 100.0).toFloat() else 0f,
        )
    }

    fun detectUnusualSpends(
        transactions: List<TransactionEntity>,
        monthlyBudget: Double,
    ): List<UnusualSpendAlert> {
        val expenses = transactions.filter { !it.isIncome }
        if (expenses.isEmpty()) return emptyList()

        val catAverages = expenses.groupBy { it.category }.mapValues { (_, list) ->
            if (list.size >= 2) list.sumOf { it.amount } / list.size else 0.0
        }

        val alerts = mutableListOf<UnusualSpendAlert>()
        val budgetSpikeThreshold = max(monthlyBudget * 0.25, 500.0)
        for (tx in expenses) {
            val avg = catAverages[tx.category] ?: 0.0
            when {
                avg > 0.0 && tx.amount >= avg * 2.0 && tx.amount >= 200.0 -> {
                    alerts.add(
                        UnusualSpendAlert(
                            transactionId = tx.id,
                            title = tx.title,
                            category = tx.category,
                            amount = tx.amount,
                            reason = "More than 2x your average ${tx.category} spend (avg ₹${avg.roundToInt()})."
                        )
                    )
                }
                tx.amount >= budgetSpikeThreshold -> {
                    val pct = if (monthlyBudget > 0) ((tx.amount / monthlyBudget) * 100.0).roundToInt() else 0
                    alerts.add(
                        UnusualSpendAlert(
                            transactionId = tx.id,
                            title = tx.title,
                            category = tx.category,
                            amount = tx.amount,
                            reason = "Single expense is $pct% of your monthly allowance."
                        )
                    )
                }
            }
        }
        return alerts.sortedByDescending { it.amount }.take(4)
    }

    fun buildExpenseReportText(
        snapshot: PocketMoneySnapshot,
        needsWants: NeedsWantsBreakdown,
    ): String {
        val df = DecimalFormat("#,##0")
        return buildString {
            appendLine("PaisaIQ Expense Report (${snapshot.period.label})")
            appendLine("Allowance / Pool: ₹${df.format(snapshot.effectivePool)}")
            appendLine("Total Spent: ₹${df.format(snapshot.totalSpent)} (${snapshot.utilizationPercent}%)")
            appendLine("Remaining: ₹${df.format(snapshot.remaining)}")
            appendLine("Needs: ₹${df.format(needsWants.needsAmount)} (${needsWants.needsPercent.roundToInt()}%) | Wants: ₹${df.format(needsWants.wantsAmount)} (${needsWants.wantsPercent.roundToInt()}%)")
            appendLine("Daily Avg: ₹${df.format(snapshot.averageDailySpend)} | Safe Daily Pace: ₹${df.format(snapshot.dailySafeSpendLimit)}")
            if (snapshot.categorySlices.isNotEmpty()) {
                appendLine("\nCategory Breakdown:")
                snapshot.categorySlices.forEach {
                    appendLine("• ${it.category}: ₹${df.format(it.amount)} (${it.sharePercent.roundToInt()}%)")
                }
            }
        }
    }
}

// -----------------------------------------------------------------------------
// 2. Savings Goals: Daily/Weekly Targets & Emergency Fund Calculator
// -----------------------------------------------------------------------------

data class GoalTargetPace(
    val daysLeft: Int,
    val dailyTarget: Double,
    val weeklyTarget: Double,
    val remaining: Double,
    val isCompleted: Boolean,
)

object SavingsGoalMath {
    private const val DAY_MS = 24L * 60L * 60L * 1000L

    fun computeGoalPace(goal: SavingsGoalEntity, nowMillis: Long = System.currentTimeMillis()): GoalTargetPace {
        val remaining = (goal.targetAmount - goal.savedAmount).coerceAtLeast(0.0)
        val isCompleted = remaining <= 0.0
        val daysLeft = ((goal.targetDateMillis - nowMillis) / DAY_MS).toInt().coerceAtLeast(1)
        val weeksLeft = max(daysLeft / 7.0, 1.0)
        return GoalTargetPace(
            daysLeft = daysLeft,
            dailyTarget = if (isCompleted) 0.0 else remaining / daysLeft,
            weeklyTarget = if (isCompleted) 0.0 else remaining / weeksLeft,
            remaining = remaining,
            isCompleted = isCompleted,
        )
    }

    fun calculateEmergencyFundTarget(monthlyEssentials: Double, months: Int): Double {
        return monthlyEssentials.coerceAtLeast(0.0) * months.coerceIn(1, 12)
    }
}

// -----------------------------------------------------------------------------
// 3. Subscription Manager Analytics
// -----------------------------------------------------------------------------

data class SubscriptionSummary(
    val activeCount: Int,
    val cancelledCount: Int,
    val monthlyTotal: Double,
    val yearlyTotal: Double,
    val dueWithin7Days: List<RecurringSubscriptionEntity>,
    val categoryTotals: Map<String, Double>,
)

object SubscriptionAnalytics {
    private const val DAY_MS = 24L * 60L * 60L * 1000L

    fun monthlyEquivalent(sub: RecurringSubscriptionEntity): Double {
        return if (sub.billingCycle.equals("YEARLY", ignoreCase = true)) sub.amount / 12.0 else sub.amount
    }

    fun yearlyEquivalent(sub: RecurringSubscriptionEntity): Double {
        return if (sub.billingCycle.equals("YEARLY", ignoreCase = true)) sub.amount else sub.amount * 12.0
    }

    fun summarize(
        subscriptions: List<RecurringSubscriptionEntity>,
        nowMillis: Long = System.currentTimeMillis(),
    ): SubscriptionSummary {
        val active = subscriptions.filter { it.isActive }
        val monthly = active.sumOf { monthlyEquivalent(it) }
        val yearly = active.sumOf { yearlyEquivalent(it) }
        val dueSoon = active.filter {
            it.nextDueDateMillis >= nowMillis - DAY_MS && it.nextDueDateMillis <= nowMillis + 7L * DAY_MS
        }.sortedBy { it.nextDueDateMillis }
        val categories = active.groupBy { it.category }
            .mapValues { (_, list) -> list.sumOf { monthlyEquivalent(it) } }

        return SubscriptionSummary(
            activeCount = active.size,
            cancelledCount = subscriptions.size - active.size,
            monthlyTotal = monthly,
            yearlyTotal = yearly,
            dueWithin7Days = dueSoon,
            categoryTotals = categories,
        )
    }
}

// -----------------------------------------------------------------------------
// 4. Net Worth Calculator
// -----------------------------------------------------------------------------

data class NetWorthSummary(
    val totalAssets: Double,
    val totalLiabilities: Double,
    val netWorth: Double,
    val liquidAssets: Double,
    val debtToAssetRatio: Double,
)

object NetWorthCalculator {
    fun summarize(accounts: List<NetWorthAccountEntity>): NetWorthSummary {
        val assets = accounts.filter { !it.isLiability }.sumOf { it.balance.coerceAtLeast(0.0) }
        val liabilities = accounts.filter { it.isLiability }.sumOf { it.balance.coerceAtLeast(0.0) }
        val liquid = accounts.filter {
            !it.isLiability && (it.accountType.equals("CASH", true) ||
                it.accountType.equals("BANK", true) ||
                it.accountType.equals("SAVINGS", true))
        }.sumOf { it.balance.coerceAtLeast(0.0) }
        val ratio = if (assets > 0.0) (liabilities / assets).coerceAtMost(9.99) else if (liabilities > 0.0) 1.0 else 0.0
        return NetWorthSummary(
            totalAssets = assets,
            totalLiabilities = liabilities,
            netWorth = assets - liabilities,
            liquidAssets = liquid,
            debtToAssetRatio = ratio,
        )
    }
}

// -----------------------------------------------------------------------------
// 6. Predictive Spending & Runway Forecasting Engine
// -----------------------------------------------------------------------------

data class RecurringPattern(
    val merchantTitle: String,
    val occurrences: Int,
    val averageAmount: Double,
)

data class SpendingForecast(
    val effectivePool: Double,
    val spentSoFar: Double,
    val projectedRemainingSpend: Double,
    val upcomingSubscriptionsCost: Double,
    val projectedMonthEndSpend: Double,
    val estimatedMonthEndBalance: Double,
    val estimatedFutureSavings3M: Double,
    val estimatedFutureSavings6M: Double,
    val potentialShortage: Boolean,
    val runwayDaysLeft: Int?,
    val confidenceLabel: String, // "Low", "Medium", "High"
    val confidencePercent: Int,
    val explanation: String,
    val recurringPatterns: List<RecurringPattern>,
)

object PredictiveSpendingEngine {
    private const val DAY_MS = 24L * 60L * 60L * 1000L

    fun forecast(
        transactions: List<TransactionEntity>,
        plannedMonthlyBudget: Double,
        subscriptions: List<RecurringSubscriptionEntity>,
        nowMillis: Long = System.currentTimeMillis(),
    ): SpendingForecast {
        val monthTxs = ExpenseAnalytics.filterByPeriod(transactions, AnalyticsPeriod.THIS_MONTH, nowMillis)
        val monthExpenses = monthTxs.filter { !it.isIncome }
        val monthIncome = monthTxs.filter { it.isIncome }.sumOf { it.amount }
        val spentSoFar = monthExpenses.sumOf { it.amount }
        val effectivePool = maxOf(plannedMonthlyBudget.coerceAtLeast(0.0), monthIncome)

        val cal = Calendar.getInstance().apply { timeInMillis = nowMillis }
        val dayOfMonth = cal.get(Calendar.DAY_OF_MONTH).coerceAtLeast(1)
        val maxDays = cal.getActualMaximum(Calendar.DAY_OF_MONTH).coerceAtLeast(1)
        val remainingDays = (maxDays - dayOfMonth).coerceAtLeast(0)

        val dailyRunRate = spentSoFar / dayOfMonth

        // Active subscriptions due before month end
        val endOfMonthCal = Calendar.getInstance().apply {
            timeInMillis = nowMillis
            set(Calendar.DAY_OF_MONTH, maxDays)
            set(Calendar.HOUR_OF_DAY, 23)
            set(Calendar.MINUTE, 59)
        }
        val upcomingSubs = subscriptions.filter {
            it.isActive && it.nextDueDateMillis >= nowMillis && it.nextDueDateMillis <= endOfMonthCal.timeInMillis
        }.sumOf { it.amount }

        val projectedRemainingSpend = (dailyRunRate * remainingDays) + upcomingSubs
        val projectedMonthEndSpend = spentSoFar + projectedRemainingSpend
        val estimatedEndBalance = effectivePool - projectedMonthEndSpend
        val potentialShortage = estimatedEndBalance < 0.0

        val remainingNow = (effectivePool - spentSoFar).coerceAtLeast(0.0)
        val runwayDays = if (dailyRunRate > 0.0) (remainingNow / dailyRunRate).toInt() else null

        val monthlySavingsEst = estimatedEndBalance.coerceAtLeast(0.0)

        // Detect recurring expense titles across full transaction history
        val patterns = transactions
            .filter { !it.isIncome }
            .groupBy { it.title.trim().lowercase() }
            .filter { it.value.size >= 2 }
            .map { (_, list) ->
                RecurringPattern(
                    merchantTitle = list.first().title,
                    occurrences = list.size,
                    averageAmount = list.sumOf { it.amount } / list.size,
                )
            }
            .sortedByDescending { it.occurrences }
            .take(5)

        val distinctDays = monthExpenses.map { ExpenseAnalytics.dayKey(it.dateMillis) }.distinct().size
        val (confidenceLabel, confidencePct) = when {
            monthExpenses.size >= 10 && distinctDays >= 5 -> "High" to 85
            monthExpenses.size >= 4 && distinctDays >= 2 -> "Medium" to 62
            else -> "Low" to 35
        }

        val explanation = when {
            monthExpenses.isEmpty() ->
                "Log a few days of expenses to sharpen your forecast. Right now only active subscriptions (₹${upcomingSubs.roundToInt()}) are projected."
            potentialShortage ->
                "At your current ₹${dailyRunRate.roundToInt()}/day pace plus ₹${upcomingSubs.roundToInt()} in upcoming subscriptions, spending may exceed your pool by ₹${abs(estimatedEndBalance).roundToInt()} before month-end."
            else ->
                "Based on ₹${dailyRunRate.roundToInt()}/day across $dayOfMonth day(s) and ₹${upcomingSubs.roundToInt()} in upcoming subscriptions, you are projected to finish with ₹${estimatedEndBalance.roundToInt()} remaining."
        }

        return SpendingForecast(
            effectivePool = effectivePool,
            spentSoFar = spentSoFar,
            projectedRemainingSpend = projectedRemainingSpend,
            upcomingSubscriptionsCost = upcomingSubs,
            projectedMonthEndSpend = projectedMonthEndSpend,
            estimatedMonthEndBalance = estimatedEndBalance,
            estimatedFutureSavings3M = monthlySavingsEst * 3.0,
            estimatedFutureSavings6M = monthlySavingsEst * 6.0,
            potentialShortage = potentialShortage,
            runwayDaysLeft = runwayDays,
            confidenceLabel = confidenceLabel,
            confidencePercent = confidencePct,
            explanation = explanation,
            recurringPatterns = patterns,
        )
    }

    fun currentWeekKey(nowMillis: Long = System.currentTimeMillis()): String {
        val cal = Calendar.getInstance().apply { timeInMillis = nowMillis }
        val year = cal.get(Calendar.YEAR)
        val week = cal.get(Calendar.WEEK_OF_YEAR)
        return "$year-W${week.toString().padStart(2, '0')}"
    }
}

// -----------------------------------------------------------------------------
// 8. Financial Health Score Engine (0–100 deterministic)
// -----------------------------------------------------------------------------

data class HealthScoreReport(
    val overallScore: Int,
    val gradeLabel: String,
    val spendingScore: Int, // 0..25
    val savingsScore: Int,  // 0..25
    val debtScore: Int,     // 0..25
    val emergencyScore: Int,// 0..25
    val suggestions: List<String>,
)

object FinancialHealthEngine {
    fun evaluate(
        monthSnapshot: PocketMoneySnapshot,
        needsWants: NeedsWantsBreakdown,
        goals: List<SavingsGoalEntity>,
        netWorthSummary: NetWorthSummary,
    ): HealthScoreReport {
        // 1. Spending discipline (0..25)
        val spendingUtilScore = when {
            monthSnapshot.effectivePool <= 0.0 -> 12
            monthSnapshot.utilizationPercent <= 70 -> 15
            monthSnapshot.utilizationPercent <= 90 -> 11
            monthSnapshot.utilizationPercent <= 100 -> 7
            else -> 2
        }
        val needsScore = when {
            needsWants.totalExpense <= 0.0 -> 8
            needsWants.wantsPercent <= 30f -> 10
            needsWants.wantsPercent <= 45f -> 7
            else -> 4
        }
        val spendingTotal = (spendingUtilScore + needsScore).coerceIn(0, 25)

        // 2. Savings consistency (0..25)
        val savingsRate = if (monthSnapshot.effectivePool > 0.0) {
            monthSnapshot.remaining / monthSnapshot.effectivePool
        } else 0.0
        val ratePts = when {
            savingsRate >= 0.25 -> 16
            savingsRate >= 0.15 -> 12
            savingsRate >= 0.05 -> 8
            else -> 3
        }
        val goalPts = when {
            goals.any { it.savedAmount >= it.targetAmount && it.targetAmount > 0 } -> 9
            goals.any { it.savedAmount > 0 } -> 7
            goals.isNotEmpty() -> 4
            else -> 0
        }
        val savingsTotal = (ratePts + goalPts).coerceIn(0, 25)

        // 3. Debt management (0..25)
        val debtTotal = when {
            netWorthSummary.totalLiabilities <= 0.0 -> 25
            netWorthSummary.debtToAssetRatio <= 0.25 -> 20
            netWorthSummary.debtToAssetRatio <= 0.50 -> 14
            netWorthSummary.debtToAssetRatio <= 0.80 -> 9
            else -> 4
        }

        // 4. Emergency fund readiness (0..25)
        val monthlyBase = max(monthSnapshot.plannedAllowance, 3000.0)
        val emergencyPool = netWorthSummary.liquidAssets + goals.filter {
            it.category.equals("Emergency", true) || it.title.contains("emergency", true)
        }.sumOf { it.savedAmount }
        val monthsCovered = emergencyPool / monthlyBase
        val emergencyTotal = when {
            monthsCovered >= 3.0 -> 25
            monthsCovered >= 2.0 -> 19
            monthsCovered >= 1.0 -> 13
            monthsCovered >= 0.5 -> 8
            else -> 3
        }

        val overall = (spendingTotal + savingsTotal + debtTotal + emergencyTotal).coerceIn(0, 100)
        val grade = when {
            overall >= 80 -> "Excellent"
            overall >= 65 -> "Strong"
            overall >= 50 -> "Building"
            else -> "Needs Focus"
        }

        val suggestions = mutableListOf<String>()
        if (needsWants.wantsPercent > 35f) {
            suggestions.add("Trim discretionary wants below 30% to unlock extra monthly savings.")
        }
        if (goals.isEmpty()) {
            suggestions.add("Create at least one savings goal to build consistent monthly saving habits.")
        }
        if (monthsCovered < 1.0) {
            suggestions.add("Build a starter emergency buffer of at least 1 month's allowance (₹${monthlyBase.roundToInt()}).")
        }
        if (netWorthSummary.debtToAssetRatio > 0.5) {
            suggestions.add("Prioritize lowering liabilities or building liquid savings to improve your debt ratio.")
        }
        if (monthSnapshot.isOverDailyPace) {
            suggestions.add("Slow down today's spend to stay within your ₹${monthSnapshot.dailySafeSpendLimit.roundToInt()}/day cap.")
        }
        if (suggestions.isEmpty()) {
            suggestions.add("Great discipline! Keep logging daily expenses and steadily growing your emergency buffer.")
        }

        return HealthScoreReport(
            overallScore = overall,
            gradeLabel = grade,
            spendingScore = spendingTotal,
            savingsScore = savingsTotal,
            debtScore = debtTotal,
            emergencyScore = emergencyTotal,
            suggestions = suggestions,
        )
    }
}

// -----------------------------------------------------------------------------
// 10. Split Expenses Engine
// -----------------------------------------------------------------------------

data class SettlementTransfer(
    val from: String,
    val to: String,
    val amount: Double,
)

data class SplitGroupSummary(
    val groupId: Long,
    val totalSpend: Double,
    val unsettledSpend: Double,
    val memberNetBalances: Map<String, Double>,
    val suggestedSettlements: List<SettlementTransfer>,
)

object SplitExpenseEngine {
    fun serializeShares(shares: Map<String, Double>): String =
        shares.entries.joinToString("|") { (member, amount) -> "$member:${"%.2f".format(Locale.US, amount)}" }

    fun parseShares(serialized: String): Map<String, Double> {
        if (serialized.isBlank()) return emptyMap()
        return serialized.split("|")
            .mapNotNull { part ->
                val idx = part.lastIndexOf(':')
                if (idx <= 0) return@mapNotNull null
                val name = part.substring(0, idx).trim()
                val amt = part.substring(idx + 1).trim().toDoubleOrNull() ?: return@mapNotNull null
                name to amt
            }.toMap()
    }

    fun equalShares(members: List<String>, totalAmount: Double): Map<String, Double> {
        val clean = members.map { it.trim() }.filter { it.isNotEmpty() }.distinct()
        if (clean.isEmpty() || totalAmount <= 0.0) return emptyMap()
        val each = totalAmount / clean.size
        return clean.associateWith { each }
    }

    fun summarizeGroup(
        group: SplitGroupEntity,
        expenses: List<SplitExpenseEntity>,
    ): SplitGroupSummary {
        val groupExpenses = expenses.filter { it.groupId == group.id }
        val total = groupExpenses.sumOf { it.totalAmount }
        val unsettled = groupExpenses.filter { !it.isSettled }

        val members = group.membersCsv.split(",").map { it.trim() }.filter { it.isNotEmpty() }
        val balances = members.associateWith { 0.0 }.toMutableMap()

        for (exp in unsettled) {
            balances[exp.paidBy] = (balances[exp.paidBy] ?: 0.0) + exp.totalAmount
            val shares = parseShares(exp.sharesSerialized)
            for ((member, owed) in shares) {
                balances[member] = (balances[member] ?: 0.0) - owed
            }
        }

        // Greedy minimal settlement transfers
        val debtors = balances.filter { it.value < -0.5 }.map { it.key to -it.value }.toMutableList()
        val creditors = balances.filter { it.value > 0.5 }.map { it.key to it.value }.toMutableList()
        debtors.sortByDescending { it.second }
        creditors.sortByDescending { it.second }

        val transfers = mutableListOf<SettlementTransfer>()
        var dIdx = 0
        var cIdx = 0
        while (dIdx < debtors.size && cIdx < creditors.size) {
            val (debtor, debtAmt) = debtors[dIdx]
            val (creditor, creditAmt) = creditors[cIdx]
            val settleAmt = minOf(debtAmt, creditAmt)
            if (settleAmt > 0.5) {
                transfers.add(SettlementTransfer(from = debtor, to = creditor, amount = settleAmt))
            }
            val newDebt = debtAmt - settleAmt
            val newCredit = creditAmt - settleAmt
            if (newDebt <= 0.5) dIdx++ else debtors[dIdx] = debtor to newDebt
            if (newCredit <= 0.5) cIdx++ else creditors[cIdx] = creditor to newCredit
        }

        return SplitGroupSummary(
            groupId = group.id,
            totalSpend = total,
            unsettledSpend = unsettled.sumOf { it.totalAmount },
            memberNetBalances = balances,
            suggestedSettlements = transfers,
        )
    }

    fun formatShareSummary(group: SplitGroupEntity, summary: SplitGroupSummary): String {
        val df = DecimalFormat("#,##0")
        return buildString {
            appendLine("PaisaIQ Group Summary: ${group.name}")
            appendLine("Total Group Spend: ₹${df.format(summary.totalSpend)}")
            appendLine("Unsettled Amount: ₹${df.format(summary.unsettledSpend)}")
            if (summary.suggestedSettlements.isEmpty()) {
                appendLine("All settled up! 🎉")
            } else {
                appendLine("\nSuggested Settlements:")
                summary.suggestedSettlements.forEach {
                    appendLine("• ${it.from} pays ${it.to} ₹${df.format(it.amount)}")
                }
            }
        }
    }
}

// -----------------------------------------------------------------------------
// 11. Education Finance: Curated Indian Student Scholarships
// -----------------------------------------------------------------------------

data class ScholarshipInfo(
    val id: String,
    val name: String,
    val provider: String,
    val annualAmount: String,
    val eligibility: String,
    val window: String,
)

object ScholarshipCatalog {
    val LIST = listOf(
        ScholarshipInfo(
            id = "nsp_central_sector",
            name = "Central Sector Scheme of Scholarships",
            provider = "Govt. of India (NSP)",
            annualAmount = "₹12,000 – ₹20,000 / yr",
            eligibility = "Top 20 percentile in Class 12 boards; family income ≤ ₹4.5L/yr.",
            window = "Jul – Oct annually"
        ),
        ScholarshipInfo(
            id = "aicte_pragati",
            name = "AICTE Pragati Scholarship (Girls)",
            provider = "AICTE / MoE",
            annualAmount = "₹50,000 / yr",
            eligibility = "Female students in 1st-year AICTE-approved degree/diploma; income ≤ ₹8L/yr.",
            window = "Aug – Nov annually"
        ),
        ScholarshipInfo(
            id = "aicte_saksham",
            name = "AICTE Saksham Scholarship",
            provider = "AICTE / MoE",
            annualAmount = "₹50,000 / yr",
            eligibility = "Differently-abled students (≥40%) in technical programs; income ≤ ₹8L/yr.",
            window = "Aug – Nov annually"
        ),
        ScholarshipInfo(
            id = "reliance_ug",
            name = "Reliance Foundation UG Scholarship",
            provider = "Reliance Foundation",
            annualAmount = "Up to ₹2,00,000 total",
            eligibility = "1st-year UG students across India; merit + family income ≤ ₹15L/yr.",
            window = "Aug – Oct annually"
        ),
        ScholarshipInfo(
            id = "hdfc_parivartan",
            name = "HDFC Bank Parivartan ECSS",
            provider = "HDFC Bank",
            annualAmount = "₹30,000 – ₹75,000 / yr",
            eligibility = "Students facing personal/financial crisis; income ≤ ₹2.5L/yr.",
            window = "Jul – Sep annually"
        )
    )
}

// -----------------------------------------------------------------------------
// 12. Finance Learning Hub: Daily Challenges & Dynamic Badges
// -----------------------------------------------------------------------------

data class DailyChallenge(
    val id: String,
    val title: String,
    val description: String,
    val xpReward: Int,
)

data class AchievementBadge(
    val id: String,
    val title: String,
    val description: String,
    val unlocked: Boolean,
)

object LearningHubCatalog {
    val CHALLENGES = listOf(
        DailyChallenge("no_delivery", "Zero Food Delivery Day", "Eat at mess or cook today — skip Swiggy/Zomato to save ₹150+.", 25),
        DailyChallenge("log_every_rupee", "Log Every Rupee", "Record every single UPI and cash expense before midnight.", 20),
        DailyChallenge("audit_subs", "Audit One Subscription", "Review your active recurring subscriptions and spot any unused plan.", 30),
        DailyChallenge("save_fifty", "Save ₹50 Today", "Move ₹50 into any active savings goal right now.", 25),
        DailyChallenge("check_runway", "Check Your Runway", "Open Predictive Spending to inspect your month-end balance forecast.", 20),
        DailyChallenge("need_or_want", "Need vs Want Pause", "Use the 24-hour rule before buying any non-essential item today.", 25),
        DailyChallenge("read_one_lesson", "5-Minute Money Lesson", "Finish one PaisaIQ Academy lesson quiz to sharpen your money IQ.", 35),
    )

    fun todayChallenge(nowMillis: Long = System.currentTimeMillis()): DailyChallenge {
        val cal = Calendar.getInstance().apply { timeInMillis = nowMillis }
        val dayOfYear = cal.get(Calendar.DAY_OF_YEAR)
        return CHALLENGES[dayOfYear % CHALLENGES.size]
    }

    fun computeBadges(
        transactionCount: Int,
        goalCount: Int,
        completedGoalsCount: Int,
        completedLessonsCount: Int,
        paperOrderCount: Int,
        splitExpenseCount: Int,
        healthScore: Int,
        challengeCount: Int,
    ): List<AchievementBadge> = listOf(
        AchievementBadge("first_tx", "Expense Tracker", "Log 5 or more transactions.", transactionCount >= 5),
        AchievementBadge("logger_pro", "Habit Builder", "Log 15+ transactions consistently.", transactionCount >= 15),
        AchievementBadge("goal_setter", "Goal Setter", "Create your first savings goal.", goalCount >= 1),
        AchievementBadge("goal_champ", "Goal Achiever", "Complete a savings goal 100%.", completedGoalsCount >= 1),
        AchievementBadge("quiz_starter", "Money Scholar", "Complete 2 Academy lessons.", completedLessonsCount >= 2),
        AchievementBadge("paper_trader", "Market Explorer", "Place a virtual paper trade.", paperOrderCount >= 1),
        AchievementBadge("split_master", "Fair Splitter", "Record a group split expense.", splitExpenseCount >= 1),
        AchievementBadge("health_70", "Financially Fit", "Reach a Financial Health Score of 70+.", healthScore >= 70),
        AchievementBadge("streak_3", "Challenge Streak", "Complete 3 daily challenges.", challengeCount >= 3),
    )
}
