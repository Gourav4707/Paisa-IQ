package com.example.data.ingestion

import com.example.data.model.ImportedTransactionEntity
import com.example.data.model.TransactionEntity

/**
 * RBI Account Aggregator (AA) consent handle metadata.
 * Designed for licensed FIP/FIU partners (e.g., Sahamati / Setu / Finvu)
 * using explicit digital consent — never asks for banking passwords or UPI PINs.
 */
data class AccountAggregatorConsent(
    val consentHandleId: String,
    val aggregatorPartner: String,
    val maskedAccounts: List<String>,
    val status: String, // "PENDING", "ACTIVE", "PAUSED", "REVOKED", "EXPIRED"
    val validUntilMillis: Long
)

data class BankReconciliationResult(
    val matchedExistingCount: Int,
    val newMissingTransactions: List<ParsedStatementRow>,
    val skippedDuplicatesCount: Int
)

interface AccountAggregatorGateway {
    val isConfigured: Boolean
    val partnerName: String

    suspend fun requestConsent(mobileOrHandle: String, purpose: String): Result<AccountAggregatorConsent>
    suspend fun fetchBankTransactions(
        consentHandleId: String,
        fromMillis: Long,
        toMillis: Long
    ): Result<List<ParsedStatementRow>>
    suspend fun revokeConsent(consentHandleId: String): Result<Boolean>
}

/**
 * Default honest fail-closed gateway used until a licensed RBI Account Aggregator
 * partner backend (FIU credentials + server-side consent webhook) is configured.
 */
class UnconfiguredAccountAggregatorGateway(
    override val partnerName: String = "RBI Account Aggregator (Not Connected)"
) : AccountAggregatorGateway {
    override val isConfigured: Boolean = false

    override suspend fun requestConsent(
        mobileOrHandle: String,
        purpose: String
    ): Result<AccountAggregatorConsent> = Result.failure(
        IllegalStateException(
            "RBI Account Aggregator integration requires an active FIU partner contract (e.g., Setu, Finvu, or Sahamati) configured on your backend. Until then, automatic on-device UPI notification tracking and PDF/CSV bank statement imports remain available."
        )
    )

    override suspend fun fetchBankTransactions(
        consentHandleId: String,
        fromMillis: Long,
        toMillis: Long
    ): Result<List<ParsedStatementRow>> = Result.failure(
        IllegalStateException("Account Aggregator backend is not configured.")
    )

    override suspend fun revokeConsent(consentHandleId: String): Result<Boolean> =
        Result.success(false)
}

/**
 * Reconciles bank-sourced transactions (from RBI Account Aggregator or official statements)
 * against notification-detected and manually entered transactions without creating duplicates.
 */
object AccountAggregatorReconciler {
    fun reconcile(
        bankRows: List<ParsedStatementRow>,
        existingImported: List<ImportedTransactionEntity>,
        existingManual: List<TransactionEntity>
    ): BankReconciliationResult {
        var matchedExisting = 0
        var skippedDuplicates = 0
        val missingRows = mutableListOf<ParsedStatementRow>()

        for (row in bankRows) {
            val dedupe = DeduplicationEngine.evaluate(
                candidateAmount = row.amount,
                candidateDirection = row.direction,
                candidateTimestamp = row.dateMillis,
                candidateRef = row.reference,
                candidateMerchant = CategoryClassifier.cleanMerchantName(row.description),
                existingImported = existingImported,
                existingManual = existingManual
            )
            when {
                dedupe.isExactMatch -> matchedExisting++
                dedupe.isDuplicate -> skippedDuplicates++
                else -> missingRows.add(row)
            }
        }

        return BankReconciliationResult(
            matchedExistingCount = matchedExisting,
            newMissingTransactions = missingRows,
            skippedDuplicatesCount = skippedDuplicates
        )
    }
}
