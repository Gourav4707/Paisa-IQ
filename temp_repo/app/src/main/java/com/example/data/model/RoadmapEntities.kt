package com.example.data.model

import androidx.room.Entity
import androidx.room.PrimaryKey

@Entity(tableName = "recurring_subscriptions")
data class RecurringSubscriptionEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val name: String,
    val category: String = "Entertainment & OTT",
    val amount: Double,
    val billingCycle: String = "MONTHLY", // "MONTHLY" or "YEARLY"
    val nextDueDateMillis: Long,
    val isActive: Boolean = true,
    val reminderEnabled: Boolean = true,
    val notes: String = "",
    val createdAtMillis: Long = System.currentTimeMillis(),
)

@Entity(tableName = "net_worth_accounts")
data class NetWorthAccountEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val name: String,
    val accountType: String, // "CASH", "BANK", "SAVINGS", "INVESTMENT", "LOAN", "LIABILITY"
    val balance: Double,
    val isLiability: Boolean = false,
    val notes: String = "",
    val updatedAtMillis: Long = System.currentTimeMillis(),
)

@Entity(tableName = "net_worth_snapshots")
data class NetWorthSnapshotEntity(
    @PrimaryKey val monthKey: String, // "yyyy-MM"
    val totalAssets: Double,
    val totalLiabilities: Double,
    val netWorth: Double,
    val recordedAtMillis: Long = System.currentTimeMillis(),
)

@Entity(tableName = "health_score_snapshots")
data class HealthScoreSnapshotEntity(
    @PrimaryKey val weekKey: String, // e.g. "2026-W52"
    val overallScore: Int,
    val spendingScore: Int,
    val savingsScore: Int,
    val debtScore: Int,
    val emergencyScore: Int,
    val recordedAtMillis: Long = System.currentTimeMillis(),
)

@Entity(tableName = "split_groups")
data class SplitGroupEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val name: String,
    val groupType: String = "HOSTEL", // "HOSTEL", "TRIP", "FRIENDS"
    val membersCsv: String, // comma-separated member names (e.g. "You,Rohan,Ananya")
    val createdAtMillis: Long = System.currentTimeMillis(),
)

@Entity(tableName = "split_expenses")
data class SplitExpenseEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val groupId: Long,
    val title: String,
    val totalAmount: Double,
    val paidBy: String,
    val splitType: String = "EQUAL", // "EQUAL" or "CUSTOM"
    val sharesSerialized: String, // "You:300.0|Rohan:300.0|Ananya:300.0"
    val dateMillis: Long = System.currentTimeMillis(),
    val isSettled: Boolean = false,
    val notes: String = "",
)

@Entity(tableName = "education_fees")
data class EducationFeeEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val title: String,
    val semester: String = "Sem 1",
    val feeType: String = "TUITION", // "TUITION", "EXAM", "HOSTEL", "BOOKS", "OTHER"
    val amount: Double,
    val dueDateMillis: Long,
    val isPaid: Boolean = false,
    val reminderEnabled: Boolean = true,
    val notes: String = "",
)

@Entity(tableName = "daily_challenges")
data class DailyChallengeProgressEntity(
    @PrimaryKey val dayKey: String, // "yyyy-MM-dd"
    val challengeId: String,
    val completed: Boolean = true,
    val completedAtMillis: Long = System.currentTimeMillis(),
)

@Entity(tableName = "scholarship_tracker")
data class ScholarshipTrackEntity(
    @PrimaryKey val scholarshipId: String,
    val status: String = "SAVED", // "SAVED", "APPLIED", "AWARDED"
    val updatedAtMillis: Long = System.currentTimeMillis(),
)
