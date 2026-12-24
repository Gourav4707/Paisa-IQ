package com.example.data.ingestion

import java.text.SimpleDateFormat
import java.util.Locale

data class ParsedStatementRow(
    val dateMillis: Long,
    val description: String,
    val reference: String,
    val amount: Double,
    val direction: String, // "DEBIT", "CREDIT"
    val balance: Double? = null,
    val paymentChannel: String = "BANK", // "UPI", "BANK", "CARD"
)

data class StatementParseResult(
    val success: Boolean,
    val totalRowsParsed: Int,
    val rows: List<ParsedStatementRow>,
    val detectedFormat: String,
    val errorMessages: List<String> = emptyList()
)

object BankStatementParser {

    private val DATE_FORMATS = listOf(
        "yyyy-MM-dd",
        "dd/MM/yyyy",
        "dd-MM-yyyy",
        "dd/MM/yy",
        "dd-MM-yy",
        "dd MMM yyyy",
        "dd-MMM-yyyy",
        "dd MMM yy",
        "MMM dd yyyy",
        "MM/dd/yyyy",
        "dd/MM/yyyy HH:mm:ss",
        "yyyy-MM-dd HH:mm:ss",
    )

    fun looksLikeUpi(description: String, reference: String = "", sourceName: String = ""): Boolean {
        val hay = "$description $reference $sourceName".uppercase(Locale.ROOT)
        return listOf("UPI", "GPAY", "GOOGLE PAY", "PHONEPE", "PAYTM", "BHIM", "CRED", "@OK", "@YBL", "@IBL", "@AXL")
            .any { hay.contains(it) }
    }

    /**
     * Parses CSV bank & UPI app statements (SBI, HDFC, ICICI, Axis, PNB, PhonePe, Google Pay, Paytm, BHIM).
     */
    fun parseCsv(csvContent: String, sourceHint: String = ""): StatementParseResult {
        val lines = csvContent.lines().map { it.trim() }.filter { it.isNotBlank() }
        if (lines.isEmpty()) {
            return StatementParseResult(
                success = false,
                totalRowsParsed = 0,
                rows = emptyList(),
                detectedFormat = "Empty File",
                errorMessages = listOf("The provided CSV file contains no content.")
            )
        }

        // Find header line (supports bank statements + UPI app exports)
        var headerIndex = -1
        var headerTokens = emptyList<String>()
        for (i in 0 until minOf(lines.size, 20)) {
            val tokens = splitCsvLine(lines[i]).map { it.lowercase(Locale.ROOT).trim() }
            val hasDate = tokens.any { it.contains("date") || it.contains("time") }
            val hasDesc = tokens.any {
                it.contains("narration") || it.contains("description") || it.contains("particular") ||
                    it.contains("remark") || it.contains("merchant") || it.contains("details") ||
                    it.contains("paid to") || it.contains("counterparty") || it.contains("name")
            }
            if (hasDate && hasDesc) {
                headerIndex = i
                headerTokens = tokens
                break
            }
        }

        if (headerIndex == -1) {
            return StatementParseResult(
                success = false,
                totalRowsParsed = 0,
                rows = emptyList(),
                detectedFormat = "Unknown Format",
                errorMessages = listOf("Could not detect statement headers (e.g. Date, Description/Narration/Details, Debit/Credit/Amount).")
            )
        }

        val dateIdx = headerTokens.indexOfFirst { it.contains("date") || it.contains("time") }
        val descIdx = headerTokens.indexOfFirst {
            it.contains("narration") || it.contains("description") || it.contains("particular") ||
                it.contains("remark") || it.contains("merchant") || it.contains("details") ||
                it.contains("paid to") || it.contains("counterparty") || it.contains("name")
        }
        val refIdx = headerTokens.indexOfFirst {
            it.contains("ref") || it.contains("utr") || it.contains("chq") || it.contains("cheque") ||
                it.contains("transaction id") || it.contains("txn id")
        }
        val debitIdx = headerTokens.indexOfFirst { it.contains("debit") || it.contains("withdrawal") || it == "dr" }
        val creditIdx = headerTokens.indexOfFirst { it.contains("credit") || it.contains("deposit") || it == "cr" }
        val amountIdx = headerTokens.indexOfFirst { it == "amount" || it.contains("txn amount") || it.contains("inr") }
        val typeIdx = headerTokens.indexOfFirst { it.contains("type") || it.contains("dr/cr") || it.contains("status") }
        val balanceIdx = headerTokens.indexOfFirst { it.contains("balance") }

        val parsedRows = mutableListOf<ParsedStatementRow>()

        for (i in (headerIndex + 1) until lines.size) {
            val tokens = splitCsvLine(lines[i])
            if (tokens.isEmpty() || tokens.size <= maxOf(dateIdx, descIdx)) continue

            val dateStr = tokens.getOrNull(dateIdx)?.trim() ?: ""
            val descStr = tokens.getOrNull(descIdx)?.trim() ?: ""
            val refStr = if (refIdx >= 0) tokens.getOrNull(refIdx)?.trim() ?: "" else ""

            if (dateStr.isBlank() && descStr.isBlank()) continue

            val dateMillis = parseDateToMillis(dateStr)
            val balance = if (balanceIdx >= 0) cleanNumber(tokens.getOrNull(balanceIdx)) else null

            var debit = if (debitIdx >= 0) cleanNumber(tokens.getOrNull(debitIdx)) else null
            var credit = if (creditIdx >= 0) cleanNumber(tokens.getOrNull(creditIdx)) else null

            if (debit == null && credit == null && amountIdx >= 0) {
                val amt = cleanNumber(tokens.getOrNull(amountIdx))
                if (amt != null && amt != 0.0) {
                    if (amt < 0) {
                        debit = kotlin.math.abs(amt)
                    } else {
                        val typeVal = if (typeIdx >= 0) tokens.getOrNull(typeIdx)?.lowercase(Locale.ROOT) ?: "" else ""
                        val descLower = descStr.lowercase(Locale.ROOT)
                        val isCredit = typeVal.contains("cr") || typeVal.contains("credit") ||
                            typeVal.contains("received") || typeVal.contains("deposit") || typeVal.contains("refund") ||
                            descLower.startsWith("received from") || descLower.contains("/cr/")
                        val isDebit = typeVal.contains("dr") || typeVal.contains("debit") ||
                            typeVal.contains("paid") || typeVal.contains("sent") || descLower.startsWith("paid to") || descLower.contains("/dr/")
                        if (isCredit && !isDebit) {
                            credit = amt
                        } else {
                            debit = amt
                        }
                    }
                }
            }

            val channel = if (looksLikeUpi(descStr, refStr, sourceHint)) "UPI" else "BANK"

            if (debit != null && debit > 0.0) {
                parsedRows.add(
                    ParsedStatementRow(
                        dateMillis = dateMillis,
                        description = descStr,
                        reference = refStr,
                        amount = debit,
                        direction = "DEBIT",
                        balance = balance,
                        paymentChannel = channel
                    )
                )
            } else if (credit != null && credit > 0.0) {
                parsedRows.add(
                    ParsedStatementRow(
                        dateMillis = dateMillis,
                        description = descStr,
                        reference = refStr,
                        amount = credit,
                        direction = "CREDIT",
                        balance = balance,
                        paymentChannel = channel
                    )
                )
            }
        }

        val upiCount = parsedRows.count { it.paymentChannel == "UPI" }
        val formatDesc = if (upiCount > 0 && upiCount >= parsedRows.size / 2) {
            "UPI Statement CSV ($upiCount UPI row(s))"
        } else {
            "Indian Bank Statement CSV (${parsedRows.size} row(s))"
        }

        return StatementParseResult(
            success = parsedRows.isNotEmpty(),
            totalRowsParsed = parsedRows.size,
            rows = parsedRows,
            detectedFormat = formatDesc,
            errorMessages = if (parsedRows.isEmpty()) listOf("Headers matched, but no valid debit/credit rows were found.") else emptyList()
        )
    }

    fun parseDateToMillis(dateStr: String): Long {
        if (dateStr.isBlank()) return System.currentTimeMillis()
        val cleaned = dateStr.replace(",", " ").replace(Regex("\\s+"), " ").trim()
        for (pattern in DATE_FORMATS) {
            try {
                val sdf = SimpleDateFormat(pattern, Locale.ENGLISH)
                sdf.isLenient = false
                val parsed = sdf.parse(cleaned)
                if (parsed != null) return parsed.time
            } catch (_: Exception) {
                // try next format
            }
        }
        return System.currentTimeMillis()
    }

    private fun cleanNumber(str: String?): Double? {
        if (str.isNullOrBlank()) return null
        val cleaned = str.replace("₹", "")
            .replace("INR", "", ignoreCase = true)
            .replace("Rs.", "", ignoreCase = true)
            .replace("Rs", "", ignoreCase = true)
            .replace(",", "")
            .replace("+", "")
            .trim()
        return cleaned.toDoubleOrNull()
    }

    private fun splitCsvLine(line: String): List<String> {
        val tokens = mutableListOf<String>()
        var inQuotes = false
        val sb = StringBuilder()

        for (char in line) {
            when {
                char == '\"' -> inQuotes = !inQuotes
                char == ',' && !inQuotes -> {
                    tokens.add(sb.toString().trim())
                    sb.clear()
                }
                else -> sb.append(char)
            }
        }
        tokens.add(sb.toString().trim())
        return tokens
    }
}
