package com.example.data.model

import java.math.BigDecimal
import java.math.RoundingMode
import kotlin.math.pow

data class Section80EYearRow(
    val repaymentYear: Int,
    val interestDeductible: Double,
    val estimatedTaxSaved: Double
)

data class LoanCalculationResult(
    val principal: Double,
    val effectivePrincipal: Double,
    val monthlyEmi: Double,
    val moratoriumInterest: Double,
    val totalRepayment: Double,
    val totalInterestPaid: Double,
    val schedule: List<AmortizationYearRow>,
    val voluntaryPaidDuringMoratorium: Double = 0.0,
    val netInterestCapitalized: Double = 0.0,
    val estimatedInterestSavingsFromVoluntary: Double = 0.0,
    val compoundVsSimpleExtraInterest: Double = 0.0,
    val monthlySimpleInterestDuringMoratorium: Double = 0.0,
    val section80EEligibleInterest: Double = 0.0
)

data class AmortizationYearRow(
    val year: Int,
    val openingBalance: Double,
    val principalPaid: Double,
    val interestPaid: Double,
    val closingBalance: Double
)

object LoanCalculatorHelper {

    const val SECTION_80E_MAX_YEARS = 8
    const val HEALTH_EDUCATION_CESS_RATE = 0.04

    fun calculateLoan(
        principal: Double,
        annualRatePercent: Double,
        tenureYears: Int,
        moratoriumMonths: Int,
        isSimpleInterestInMoratorium: Boolean,
        voluntaryMoratoriumMonthlyPayment: Double = 0.0
    ): LoanCalculationResult {
        if (principal <= 0.0) {
            return LoanCalculationResult(0.0, 0.0, 0.0, 0.0, 0.0, 0.0, emptyList())
        }

        val safeRate = annualRatePercent.coerceAtLeast(0.0)
        val safeTenureYears = tenureYears.coerceAtLeast(1)
        val safeMoratoriumMonths = moratoriumMonths.coerceAtLeast(0)
        val safeVoluntaryMonthly = voluntaryMoratoriumMonthlyPayment.coerceAtLeast(0.0)

        val annualRateDecimal = safeRate / 100.0
        val monthlyRate = annualRateDecimal / 12.0
        val tenureMonths = safeTenureYears * 12

        // 1. Moratorium Interest (Simple vs Compound)
        val totalMoratoriumYears = safeMoratoriumMonths / 12.0
        val simpleMoratoriumInterest = if (safeMoratoriumMonths > 0) {
            principal * annualRateDecimal * totalMoratoriumYears
        } else {
            0.0
        }
        val compoundMoratoriumInterest = if (safeMoratoriumMonths > 0 && monthlyRate > 0.0) {
            principal * ((1.0 + monthlyRate).pow(safeMoratoriumMonths)) - principal
        } else {
            simpleMoratoriumInterest
        }
        val grossMoratoriumInterest = if (isSimpleInterestInMoratorium) {
            simpleMoratoriumInterest
        } else {
            compoundMoratoriumInterest
        }

        val monthlySimpleInterest = principal * monthlyRate

        val totalVoluntaryPaid = if (safeMoratoriumMonths > 0) {
            safeVoluntaryMonthly * safeMoratoriumMonths
        } else {
            0.0
        }
        val netInterestCapitalized = (grossMoratoriumInterest - totalVoluntaryPaid).coerceAtLeast(0.0)
        val effectivePrincipal = principal + netInterestCapitalized

        // 2. Calculate EMI on Effective Principal
        val emi = computeEmi(effectivePrincipal, monthlyRate, tenureMonths)
        val totalRepaymentDuringTenure = emi * tenureMonths
        val grandTotalRepayment = totalRepaymentDuringTenure + totalVoluntaryPaid
        val totalInterestPaid = (grandTotalRepayment - principal).coerceAtLeast(0.0)

        // Compare against paying ₹0 during moratorium so students see the compounding savings
        val savingsFromVoluntary = if (totalVoluntaryPaid > 0.0 && safeMoratoriumMonths > 0) {
            val baselineEffectivePrincipal = principal + grossMoratoriumInterest
            val baselineEmi = computeEmi(baselineEffectivePrincipal, monthlyRate, tenureMonths)
            val baselineGrandTotal = baselineEmi * tenureMonths
            (baselineGrandTotal - grandTotalRepayment).coerceAtLeast(0.0)
        } else {
            0.0
        }

        val compoundExtra = (compoundMoratoriumInterest - simpleMoratoriumInterest).coerceAtLeast(0.0)

        // 3. Amortization Schedule by Year
        val schedule = mutableListOf<AmortizationYearRow>()
        var currentBalance = effectivePrincipal

        for (year in 1..safeTenureYears) {
            val yearOpen = currentBalance
            var yearPrincipal = 0.0
            var yearInterest = 0.0

            for (m in 1..12) {
                val interestForMonth = currentBalance * monthlyRate
                val principalForMonth = (emi - interestForMonth).coerceAtLeast(0.0)
                yearInterest += interestForMonth
                yearPrincipal += principalForMonth
                currentBalance = (currentBalance - principalForMonth).coerceAtLeast(0.0)
            }

            schedule.add(
                AmortizationYearRow(
                    year = year,
                    openingBalance = round(yearOpen),
                    principalPaid = round(yearPrincipal),
                    interestPaid = round(yearInterest),
                    closingBalance = round(currentBalance)
                )
            )
        }

        val section80EInterest = schedule
            .take(SECTION_80E_MAX_YEARS)
            .sumOf { it.interestPaid }

        return LoanCalculationResult(
            principal = round(principal),
            effectivePrincipal = round(effectivePrincipal),
            monthlyEmi = round(emi),
            moratoriumInterest = round(grossMoratoriumInterest),
            totalRepayment = round(grandTotalRepayment),
            totalInterestPaid = round(totalInterestPaid),
            schedule = schedule,
            voluntaryPaidDuringMoratorium = round(totalVoluntaryPaid),
            netInterestCapitalized = round(netInterestCapitalized),
            estimatedInterestSavingsFromVoluntary = round(savingsFromVoluntary),
            compoundVsSimpleExtraInterest = round(compoundExtra),
            monthlySimpleInterestDuringMoratorium = round(monthlySimpleInterest),
            section80EEligibleInterest = round(section80EInterest)
        )
    }

    /**
     * Computes illustrative Section 80E tax deductions for up to the first 8 repayment years
     * under the Old Tax Regime, including 4% Health & Education Cess.
     */
    fun calculateSection80EBreakdown(
        schedule: List<AmortizationYearRow>,
        slabRatePercent: Double
    ): List<Section80EYearRow> {
        val effectiveTaxRate = (slabRatePercent.coerceIn(0.0, 30.0) / 100.0) * (1.0 + HEALTH_EDUCATION_CESS_RATE)
        return schedule.take(SECTION_80E_MAX_YEARS).map { row ->
            Section80EYearRow(
                repaymentYear = row.year,
                interestDeductible = round(row.interestPaid),
                estimatedTaxSaved = round(row.interestPaid * effectiveTaxRate)
            )
        }
    }

    fun calculateTotalSection80ETaxSavings(
        schedule: List<AmortizationYearRow>,
        slabRatePercent: Double
    ): Double {
        return round(calculateSection80EBreakdown(schedule, slabRatePercent).sumOf { it.estimatedTaxSaved })
    }

    private fun computeEmi(principal: Double, monthlyRate: Double, tenureMonths: Int): Double {
        if (tenureMonths <= 0 || principal <= 0.0) return 0.0
        return if (monthlyRate == 0.0) {
            principal / tenureMonths
        } else {
            val factor = (1.0 + monthlyRate).pow(tenureMonths)
            if (factor - 1.0 == 0.0) {
                principal / tenureMonths
            } else {
                (principal * monthlyRate * factor) / (factor - 1.0)
            }
        }
    }

    private fun round(value: Double): Double {
        return BigDecimal(value).setScale(2, RoundingMode.HALF_UP).toDouble()
    }
}
