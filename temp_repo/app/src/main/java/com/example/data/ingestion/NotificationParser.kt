package com.example.data.ingestion

import java.util.regex.Pattern

data class ParsedPaymentNotification(
    val amount: Double,
    val direction: String, // "DEBIT", "CREDIT"
    val merchantOrSender: String,
    val externalReference: String,
    val maskedAccount: String,
    val timestampMillis: Long = System.currentTimeMillis(),
    val rawText: String,
    val currency: String = "INR",
    val paymentApp: String = "UPI App",
    val sourcePackage: String = "",
    val paymentStatus: String = STATUS_COMPLETED, // COMPLETED, PENDING, FAILED, REFUNDED, REVERSED
    val isUncertain: Boolean = false,
    val uncertaintyReason: String = "",
    val confidenceScore: Float = 0.90f,
    val sanitizedSummary: String = ""
) {
    companion object {
        const val STATUS_COMPLETED = "COMPLETED"
        const val STATUS_PENDING = "PENDING"
        const val STATUS_FAILED = "FAILED"
        const val STATUS_REFUNDED = "REFUNDED"
        const val STATUS_REVERSED = "REVERSED"
    }
}

/**
 * Provider-specific, version-tolerant, privacy-first UPI notification parser.
 *
 * Security & privacy guarantees:
 * - Immediately rejects OTPs, UPI PIN prompts, CVVs, banking passwords, 2FA codes, and spam.
 * - Extracts only structured fields and a minimized sanitized summary (no verbose raw text storage).
 * - Explicitly distinguishes COMPLETED, PENDING, FAILED, REFUNDED, and REVERSED payments.
 * - Flags uncertain/incomplete detections rather than inventing missing fields.
 */
object NotificationParser {

    // Sensitive credential / OTP / 2FA patterns — always discarded immediately
    private val SENSITIVE_CREDENTIAL_PATTERNS = listOf(
        Pattern.compile("\\b(OTP|one[- ]time password|verification code|secret code|passcode|2FA)\\b", Pattern.CASE_INSENSITIVE),
        Pattern.compile("\\b(UPI PIN|MPIN|CVV|ATM PIN|login password|netbanking password)\\b", Pattern.CASE_INSENSITIVE),
        Pattern.compile("\\b(do not share|never share|valid for \\d+\\s*min)\\b", Pattern.CASE_INSENSITIVE)
    )

    // Promotional / marketing / pure balance alerts
    private val PROMO_PATTERNS = listOf(
        Pattern.compile("\\b(congratulations|pre-approved|apply for|apply today|apply now|credit limit|loan offer|use code|coupon|voucher|discount|scratch card|reward unlocked)\\b", Pattern.CASE_INSENSITIVE),
        Pattern.compile("\\b(balance in your a/c|available balance is|clear balance|check balance)\\b", Pattern.CASE_INSENSITIVE)
    )

    // Status detection patterns
    private val FAILED_PATTERNS = listOf(
        Pattern.compile("\\b(failed|declined|unsuccessful|could not be processed|was rejected|timed out|not completed)\\b", Pattern.CASE_INSENSITIVE)
    )
    private val REVERSED_PATTERNS = listOf(
        Pattern.compile("\\b(reversed|reversal|auto[- ]reversed|chargeback)\\b", Pattern.CASE_INSENSITIVE)
    )
    private val REFUNDED_PATTERNS = listOf(
        Pattern.compile("\\b(refunded|refund received|refund of|refund initiated|refund credited)\\b", Pattern.CASE_INSENSITIVE)
    )
    private val PENDING_PATTERNS = listOf(
        Pattern.compile("\\b(pending|processing|awaiting confirmation|in progress|initiated|under process)\\b", Pattern.CASE_INSENSITIVE)
    )

    // Monetary amount patterns (supports ₹, Rs., INR, commas, decimals)
    private val AMOUNT_PATTERN = Pattern.compile(
        "(?:(?:Rs\\.?|INR|₹)\\s*)([0-9]{1,3}(?:,[0-9]{3})*(?:\\.[0-9]{1,2})?|[0-9]+(?:\\.[0-9]{1,2})?)",
        Pattern.CASE_INSENSITIVE
    )
    private val ALT_AMOUNT_PATTERN = Pattern.compile(
        "(?:debited by|credited with|paid|sent|received|refund of)\\s+(?:(?:Rs\\.?|INR|₹)?\\s*)([0-9]{1,3}(?:,[0-9]{3})*(?:\\.[0-9]{1,2})?|[0-9]+(?:\\.[0-9]{1,2})?)",
        Pattern.CASE_INSENSITIVE
    )

    // UPI Reference / UTR patterns
    private val REF_PATTERNS = listOf(
        Pattern.compile("(?:UPI Ref(?:\\s*no\\.?)?|Ref(?:erence)?\\s*(?:No|ID)?|Txn\\s*ID|Transaction\\s*ID|UTR(?:\\s*No\\.?)?)\\s*[:#\\-]?\\s*([a-zA-Z0-9]{6,24})", Pattern.CASE_INSENSITIVE),
        Pattern.compile("(?:UPI/)([0-9]{9,16})", Pattern.CASE_INSENSITIVE),
        Pattern.compile("\\b(T[0-9]{12,24})\\b", Pattern.CASE_INSENSITIVE) // PhonePe transaction ID format
    )

    // Masked account pattern
    private val ACCOUNT_PATTERN = Pattern.compile(
        "(?:A/c|Account|Bank|A/C|acct)\\s*(?:no\\.?)?\\s*[*Xx.•\\s]+([0-9]{3,4})",
        Pattern.CASE_INSENSITIVE
    )

    /**
     * Parses a payment notification using provider-specific extraction rules when `sourcePackage`
     * matches Google Pay, PhonePe, Paytm, BHIM, or another supported UPI app.
     */
    fun parseNotification(
        title: String,
        text: String,
        sourcePackage: String = "",
        eventTimeMillis: Long = System.currentTimeMillis()
    ): ParsedPaymentNotification? {
        val combined = "$title $text".replace(Regex("\\s+"), " ").trim()
        if (combined.isBlank()) return null

        // 1. Strict Privacy Gate: discard OTPs, UPI PIN prompts, passwords, and 2FA codes
        if (SENSITIVE_CREDENTIAL_PATTERNS.any { it.matcher(combined).find() }) {
            return null
        }

        // 2. Identify payment status BEFORE discarding failed/pending notifications
        val status = detectPaymentStatus(combined)

        // 3. Determine transaction direction cues (exclude non-transactional phrases like "credit limit" / "credit card")
        val hasDebitCue = Regex(
            "\\b(debit(?!\\s+card)|debited|sent|paid|spent|withdrawn|payment to|payment of|money sent)\\b",
            RegexOption.IGNORE_CASE
        ).containsMatchIn(combined)
        val hasCreditCue = Regex(
            "\\b(credit(?!\\s+(?:limit|card|score|line|bureau))|credited|deposited|received|refund|cashback credited|sent you)\\b",
            RegexOption.IGNORE_CASE
        ).containsMatchIn(combined)

        // Filter out non-transactional promo or balance messages unless backed by a real settlement cue
        if (PROMO_PATTERNS.any { it.matcher(combined).find() }) {
            val hasStrongTxnConfirm = Regex("\\b(debited|credited|upi ref|utr|txn id|transaction id)\\b", RegexOption.IGNORE_CASE)
                .containsMatchIn(combined)
            if (!hasStrongTxnConfirm) return null
        }
        if (!hasDebitCue && !hasCreditCue && status == ParsedPaymentNotification.STATUS_COMPLETED) {
            return null
        }

        // 4. Extract Amount & Currency
        val amount = extractAmount(combined)
        if (amount <= 0.0) return null

        val currency = when {
            combined.contains("USD", ignoreCase = true) || combined.contains("$") -> "USD"
            else -> "INR"
        }

        // 5. Resolve Direction accurately (Refunds & Reversals are CREDIT inflows)
        val direction = when {
            status == ParsedPaymentNotification.STATUS_REFUNDED || status == ParsedPaymentNotification.STATUS_REVERSED -> "CREDIT"
            hasCreditCue && !hasDebitCue -> "CREDIT"
            hasDebitCue && !hasCreditCue -> "DEBIT"
            combined.contains("sent you", ignoreCase = true) -> "CREDIT"
            combined.contains("you paid", ignoreCase = true) -> "DEBIT"
            else -> "DEBIT"
        }
        val directionAmbiguous = hasDebitCue && hasCreditCue &&
            status == ParsedPaymentNotification.STATUS_COMPLETED &&
            !combined.contains("sent you", ignoreCase = true) &&
            !combined.contains("you paid", ignoreCase = true)

        // 6. Provider-specific parsing metadata
        val paymentApp = resolvePaymentAppName(sourcePackage, title)
        val ref = extractReference(combined)
        val maskedAccount = extractMaskedAccount(combined)
        val merchant = extractProviderAwareMerchant(sourcePackage, title, text, direction)

        // 7. Uncertainty & confidence scoring (flag incomplete/ambiguous items for review)
        val uncertaintyReasons = mutableListOf<String>()
        var confidence = 0.94f

        val isGenericMerchant = merchant == "UPI Merchant" || merchant == "Allowance / Transfer" || merchant == "Unknown Counterparty"
        if (isGenericMerchant) {
            uncertaintyReasons.add("Merchant/counterparty name unclear")
            confidence -= 0.25f
        }
        if (ref.isBlank()) {
            uncertaintyReasons.add("UPI reference/UTR not included in alert")
            confidence -= 0.12f
        }
        if (directionAmbiguous) {
            uncertaintyReasons.add("Verify debit vs credit direction")
            confidence -= 0.20f
        }
        if (status == ParsedPaymentNotification.STATUS_PENDING) {
            uncertaintyReasons.add("Payment is still pending confirmation")
            confidence -= 0.15f
        }
        if (status == ParsedPaymentNotification.STATUS_FAILED) {
            uncertaintyReasons.add("Payment failed — excluded from expenses")
        }
        if (status == ParsedPaymentNotification.STATUS_REVERSED) {
            uncertaintyReasons.add("Payment reversed — check against original debit")
        }

        val isUncertain = isGenericMerchant || directionAmbiguous || status == ParsedPaymentNotification.STATUS_PENDING
        val sanitizedSummary = buildSanitizedSummary(paymentApp, status, direction, currency, amount, merchant, maskedAccount, ref)

        return ParsedPaymentNotification(
            amount = amount,
            direction = direction,
            merchantOrSender = merchant,
            externalReference = ref,
            maskedAccount = maskedAccount,
            timestampMillis = eventTimeMillis,
            rawText = sanitizedSummary, // Privacy-minimized summary stored instead of verbose raw notification
            currency = currency,
            paymentApp = paymentApp,
            sourcePackage = sourcePackage,
            paymentStatus = status,
            isUncertain = isUncertain,
            uncertaintyReason = uncertaintyReasons.joinToString(" • "),
            confidenceScore = confidence.coerceIn(0.35f, 0.98f),
            sanitizedSummary = sanitizedSummary
        )
    }

    private fun detectPaymentStatus(text: String): String = when {
        REVERSED_PATTERNS.any { it.matcher(text).find() } -> ParsedPaymentNotification.STATUS_REVERSED
        REFUNDED_PATTERNS.any { it.matcher(text).find() } -> ParsedPaymentNotification.STATUS_REFUNDED
        FAILED_PATTERNS.any { it.matcher(text).find() } -> ParsedPaymentNotification.STATUS_FAILED
        PENDING_PATTERNS.any { it.matcher(text).find() } -> ParsedPaymentNotification.STATUS_PENDING
        else -> ParsedPaymentNotification.STATUS_COMPLETED
    }

    private fun resolvePaymentAppName(pkg: String, title: String): String = when {
        pkg == "com.google.android.apps.nbu.paisa.user" || title.contains("Google Pay", true) || title.contains("GPay", true) -> "Google Pay"
        pkg == "com.phonepe.app" || title.contains("PhonePe", true) -> "PhonePe"
        pkg == "net.one97.paytm" || title.contains("Paytm", true) -> "Paytm"
        pkg == "in.org.npci.upiapp" || title.contains("BHIM", true) -> "BHIM UPI"
        pkg == "com.dreamplug.androidapp" || title.contains("CRED", true) -> "CRED UPI"
        pkg == "in.amazon.mShop.android.shopping" || title.contains("Amazon Pay", true) -> "Amazon Pay"
        pkg == "com.whatsapp" -> "WhatsApp Pay"
        pkg == "com.naviapp" -> "Navi UPI"
        pkg.isNotBlank() -> UpiMonitoringPreferences.getAppDisplayName(pkg)
        else -> "UPI App"
    }

    private fun extractAmount(text: String): Double {
        val m = AMOUNT_PATTERN.matcher(text)
        if (m.find()) {
            val value = m.group(1)?.replace(",", "")?.toDoubleOrNull() ?: 0.0
            if (value > 0.0) return value
        }
        val alt = ALT_AMOUNT_PATTERN.matcher(text)
        if (alt.find()) {
            val value = alt.group(1)?.replace(",", "")?.toDoubleOrNull() ?: 0.0
            if (value > 0.0) return value
        }
        return 0.0
    }

    private fun extractReference(text: String): String {
        for (pattern in REF_PATTERNS) {
            val matcher = pattern.matcher(text)
            if (matcher.find()) {
                val candidate = matcher.group(1)?.trim().orEmpty()
                if (candidate.length >= 6 && !candidate.equals("FAILED", true) && !candidate.equals("PENDING", true)) {
                    return candidate
                }
            }
        }
        return ""
    }

    private fun extractMaskedAccount(text: String): String {
        val matcher = ACCOUNT_PATTERN.matcher(text)
        if (matcher.find()) {
            val digits = matcher.group(1).orEmpty()
            if (digits.isNotBlank()) return "••$digits"
        }
        return ""
    }

    private fun extractProviderAwareMerchant(
        sourcePackage: String,
        title: String,
        text: String,
        direction: String
    ): String {
        val combined = "$title $text".replace(Regex("\\s+"), " ").trim()

        // Google Pay specific patterns:
        // "You paid ₹240 to Swiggy" | "Rahul Sharma sent you ₹500"
        if (sourcePackage == "com.google.android.apps.nbu.paisa.user" || title.contains("Google Pay", true) || title.contains("GPay", true)) {
            val sentYou = Pattern.compile("^([A-Za-z0-9 &.'-]{2,40})\\s+sent you\\s+(?:₹|Rs\\.?|INR)", Pattern.CASE_INSENSITIVE).matcher(text.trim())
            if (sentYou.find()) return sentYou.group(1)!!.trim()
            val gpayPaid = Pattern.compile("(?:Paid|Sent)\\s+(?:₹|Rs\\.?|INR)?\\s*[0-9,.]+\\s+to\\s+([A-Za-z0-9 &.'-]{2,40}?)(?:\\s+(?:via|on|using|from|ref|txn|utr|upi)|\\.|,|$)", Pattern.CASE_INSENSITIVE).matcher(combined)
            if (gpayPaid.find()) return gpayPaid.group(1)!!.trim()
        }

        // PhonePe specific patterns:
        // "Money Sent" / "Paid ₹250 to BigBasket" / "Received ₹500 from Mom"
        if (sourcePackage == "com.phonepe.app" || title.contains("PhonePe", true)) {
            val ppPaid = Pattern.compile("(?:Paid|Sent)\\s+(?:₹|Rs\\.?|INR)?\\s*[0-9,.]+\\s+to\\s+([A-Za-z0-9 &.'-]{2,40}?)(?:\\s+(?:via|on|using|from|ref|txn|utr)|\\.|,|$)", Pattern.CASE_INSENSITIVE).matcher(combined)
            if (ppPaid.find()) return ppPaid.group(1)!!.trim()
            val ppRecv = Pattern.compile("(?:Received)\\s+(?:₹|Rs\\.?|INR)?\\s*[0-9,.]+\\s+from\\s+([A-Za-z0-9 &.'-]{2,40}?)(?:\\s+(?:via|on|in|ref|txn|utr)|\\.|,|$)", Pattern.CASE_INSENSITIVE).matcher(combined)
            if (ppRecv.find()) return ppRecv.group(1)!!.trim()
        }

        // Paytm specific patterns:
        // "Paid Rs.120 to Zomato via Paytm UPI" / "Payment of Rs.99 to Netflix failed"
        if (sourcePackage == "net.one97.paytm" || title.contains("Paytm", true)) {
            val paytmTo = Pattern.compile("(?:payment of|paid|sent)\\s+(?:₹|Rs\\.?|INR)?\\s*[0-9,.]+\\s+(?:to|at)\\s+([A-Za-z0-9 &.'-]{2,40}?)(?:\\s+(?:via|on|from|failed|pending|completed|ref|utr|upi)|\\.|,|$)", Pattern.CASE_INSENSITIVE).matcher(combined)
            if (paytmTo.find()) return paytmTo.group(1)!!.trim()
        }

        // BHIM UPI patterns:
        // "Debit of INR 350.00 towards Merchant Name" / "Credit of INR 500 from Sender"
        if (sourcePackage == "in.org.npci.upiapp" || title.contains("BHIM", true)) {
            val bhimTowards = Pattern.compile("(?:towards|to|from)\\s+([A-Za-z0-9 &.'-]{2,40}?)(?:\\s+(?:via|on|ref|upi|utr)|\\.|,|$)", Pattern.CASE_INSENSITIVE).matcher(combined)
            if (bhimTowards.find()) return bhimTowards.group(1)!!.trim()
        }

        return extractGenericMerchant(combined, direction)
    }

    private fun extractGenericMerchant(text: String, direction: String): String {
        val patterns = listOf(
            Pattern.compile("(?:paid|sent|payment of)\\s+(?:₹|Rs\\.?|INR)?\\s*[0-9,.]+\\s+to\\s+([A-Za-z0-9 &.'-]{2,40}?)(?:\\s+(?:on|via|through|using|ref|for|upi|from|failed|pending|reversed|txn|utr)|\\.|,|$)", Pattern.CASE_INSENSITIVE),
            Pattern.compile("(?:paid to|sent to|transfer to|transferred to|payment to|towards)\\s+([A-Za-z0-9 &.'-]{2,40}?)(?:\\s+(?:on|via|through|using|ref|for|upi|from|failed|pending|reversed|txn|utr)|\\.|,|$)", Pattern.CASE_INSENSITIVE),
            Pattern.compile("(?:received from|deposited by|refund from|credited from|from)\\s+([A-Za-z0-9 &.'-]{2,40}?)(?:\\s+(?:on|via|through|ref|for|upi|in|to|utr)|\\.|,|$)", Pattern.CASE_INSENSITIVE),
            Pattern.compile("(?:at)\\s+([A-Za-z0-9 &.'-]{2,40}?)(?:\\s+(?:on|via|through|using|ref|for|upi)|\\.|,|$)", Pattern.CASE_INSENSITIVE),
            Pattern.compile("(?:VPA|vpa)\\s+([a-zA-Z0-9._-]+)@", Pattern.CASE_INSENSITIVE)
        )
        for (p in patterns) {
            val m = p.matcher(text)
            if (m.find()) {
                val value = m.group(1)?.trim().orEmpty()
                val looksLikeAccount = value.startsWith("A/c", true) || value.startsWith("account", true) || value.startsWith("SBI ", true) && value.contains("••")
                if (value.length in 2..40 && !looksLikeAccount) {
                    return value
                }
            }
        }
        return if (direction == "DEBIT") "UPI Merchant" else "Allowance / Transfer"
    }

    /**
     * Minimized privacy-safe summary avoiding full raw notification text persistence.
     */
    private fun buildSanitizedSummary(
        app: String,
        status: String,
        direction: String,
        currency: String,
        amount: Double,
        merchant: String,
        maskedAccount: String,
        ref: String
    ): String {
        val symbol = if (currency == "USD") "$" else "₹"
        val dirWord = if (direction == "CREDIT") "from" else "to"
        val accPart = if (maskedAccount.isNotBlank()) " ($maskedAccount)" else ""
        val refPart = if (ref.isNotBlank()) " • Ref $ref" else ""
        return "$app [$status]: $symbol${String.format(java.util.Locale.US, "%.2f", amount)} $dirWord $merchant$accPart$refPart"
    }
}
