package com.example.data.database

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase
import com.example.data.dao.FinanceDao
import com.example.data.dao.RoadmapDao
import com.example.data.model.BudgetEntity
import com.example.data.model.ChatMessageEntity
import com.example.data.model.ConnectedAccountEntity
import com.example.data.model.DailyChallengeProgressEntity
import com.example.data.model.EducationFeeEntity
import com.example.data.model.GoalContributionEntity
import com.example.data.model.HealthScoreSnapshotEntity
import com.example.data.model.ImportedTransactionEntity
import com.example.data.model.LessonProgressEntity
import com.example.data.model.LoanScenarioEntity
import com.example.data.model.MerchantCategoryMappingEntity
import com.example.data.model.NetWorthAccountEntity
import com.example.data.model.NetWorthSnapshotEntity
import com.example.data.model.PaperAccountEntity
import com.example.data.model.PaperHoldingEntity
import com.example.data.model.PaperOrderEntity
import com.example.data.model.PaymentOrderEntity
import com.example.data.model.RecurringSubscriptionEntity
import com.example.data.model.SavingsGoalEntity
import com.example.data.model.ScholarshipTrackEntity
import com.example.data.model.SplitExpenseEntity
import com.example.data.model.SplitGroupEntity
import com.example.data.model.SyncAuditLogEntity
import com.example.data.model.TransactionEntity
import com.example.data.model.UserProfileEntity
import com.example.data.model.UserSubscriptionEntity

@Database(
    entities = [
        UserProfileEntity::class,
        TransactionEntity::class,
        BudgetEntity::class,
        SavingsGoalEntity::class,
        GoalContributionEntity::class,
        LoanScenarioEntity::class,
        PaperAccountEntity::class,
        PaperHoldingEntity::class,
        PaperOrderEntity::class,
        LessonProgressEntity::class,
        ChatMessageEntity::class,
        ConnectedAccountEntity::class,
        ImportedTransactionEntity::class,
        MerchantCategoryMappingEntity::class,
        SyncAuditLogEntity::class,
        PaymentOrderEntity::class,
        UserSubscriptionEntity::class,
        RecurringSubscriptionEntity::class,
        NetWorthAccountEntity::class,
        NetWorthSnapshotEntity::class,
        HealthScoreSnapshotEntity::class,
        SplitGroupEntity::class,
        SplitExpenseEntity::class,
        EducationFeeEntity::class,
        DailyChallengeProgressEntity::class,
        ScholarshipTrackEntity::class,
    ],
    version = 5,
    exportSchema = false
)
abstract class AppDatabase : RoomDatabase() {
    abstract fun financeDao(): FinanceDao
    abstract fun roadmapDao(): RoadmapDao

    companion object {
        @Volatile
        private var INSTANCE: AppDatabase? = null

        val MIGRATION_4_5 = object : Migration(4, 5) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("ALTER TABLE transactions ADD COLUMN receiptPath TEXT NOT NULL DEFAULT ''")
                db.execSQL(
                    """CREATE TABLE IF NOT EXISTS recurring_subscriptions (
                        id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
                        name TEXT NOT NULL,
                        category TEXT NOT NULL,
                        amount REAL NOT NULL,
                        billingCycle TEXT NOT NULL,
                        nextDueDateMillis INTEGER NOT NULL,
                        isActive INTEGER NOT NULL,
                        reminderEnabled INTEGER NOT NULL,
                        notes TEXT NOT NULL,
                        createdAtMillis INTEGER NOT NULL
                    )"""
                )
                db.execSQL(
                    """CREATE TABLE IF NOT EXISTS net_worth_accounts (
                        id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
                        name TEXT NOT NULL,
                        accountType TEXT NOT NULL,
                        balance REAL NOT NULL,
                        isLiability INTEGER NOT NULL,
                        notes TEXT NOT NULL,
                        updatedAtMillis INTEGER NOT NULL
                    )"""
                )
                db.execSQL(
                    """CREATE TABLE IF NOT EXISTS net_worth_snapshots (
                        monthKey TEXT NOT NULL PRIMARY KEY,
                        totalAssets REAL NOT NULL,
                        totalLiabilities REAL NOT NULL,
                        netWorth REAL NOT NULL,
                        recordedAtMillis INTEGER NOT NULL
                    )"""
                )
                db.execSQL(
                    """CREATE TABLE IF NOT EXISTS health_score_snapshots (
                        weekKey TEXT NOT NULL PRIMARY KEY,
                        overallScore INTEGER NOT NULL,
                        spendingScore INTEGER NOT NULL,
                        savingsScore INTEGER NOT NULL,
                        debtScore INTEGER NOT NULL,
                        emergencyScore INTEGER NOT NULL,
                        recordedAtMillis INTEGER NOT NULL
                    )"""
                )
                db.execSQL(
                    """CREATE TABLE IF NOT EXISTS split_groups (
                        id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
                        name TEXT NOT NULL,
                        groupType TEXT NOT NULL,
                        membersCsv TEXT NOT NULL,
                        createdAtMillis INTEGER NOT NULL
                    )"""
                )
                db.execSQL(
                    """CREATE TABLE IF NOT EXISTS split_expenses (
                        id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
                        groupId INTEGER NOT NULL,
                        title TEXT NOT NULL,
                        totalAmount REAL NOT NULL,
                        paidBy TEXT NOT NULL,
                        splitType TEXT NOT NULL,
                        sharesSerialized TEXT NOT NULL,
                        dateMillis INTEGER NOT NULL,
                        isSettled INTEGER NOT NULL,
                        notes TEXT NOT NULL
                    )"""
                )
                db.execSQL(
                    """CREATE TABLE IF NOT EXISTS education_fees (
                        id INTEGER PRIMARY KEY AUTOINCREMENT NOT NULL,
                        title TEXT NOT NULL,
                        semester TEXT NOT NULL,
                        feeType TEXT NOT NULL,
                        amount REAL NOT NULL,
                        dueDateMillis INTEGER NOT NULL,
                        isPaid INTEGER NOT NULL,
                        reminderEnabled INTEGER NOT NULL,
                        notes TEXT NOT NULL
                    )"""
                )
                db.execSQL(
                    """CREATE TABLE IF NOT EXISTS daily_challenges (
                        dayKey TEXT NOT NULL PRIMARY KEY,
                        challengeId TEXT NOT NULL,
                        completed INTEGER NOT NULL,
                        completedAtMillis INTEGER NOT NULL
                    )"""
                )
                db.execSQL(
                    """CREATE TABLE IF NOT EXISTS scholarship_tracker (
                        scholarshipId TEXT NOT NULL PRIMARY KEY,
                        status TEXT NOT NULL,
                        updatedAtMillis INTEGER NOT NULL
                    )"""
                )
            }
        }

        fun getDatabase(context: Context): AppDatabase {
            return INSTANCE ?: synchronized(this) {
                val instance = Room.databaseBuilder(
                    context.applicationContext,
                    AppDatabase::class.java,
                    "student_finance_db"
                )
                    .addMigrations(MIGRATION_4_5)
                    .fallbackToDestructiveMigration(dropAllTables = true)
                    .build()
                INSTANCE = instance
                instance
            }
        }
    }
}
