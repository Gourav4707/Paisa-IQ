package com.example.data.dao

import androidx.room.Dao
import androidx.room.Delete
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Update
import com.example.data.model.DailyChallengeProgressEntity
import com.example.data.model.EducationFeeEntity
import com.example.data.model.HealthScoreSnapshotEntity
import com.example.data.model.NetWorthAccountEntity
import com.example.data.model.NetWorthSnapshotEntity
import com.example.data.model.RecurringSubscriptionEntity
import com.example.data.model.ScholarshipTrackEntity
import com.example.data.model.SplitExpenseEntity
import com.example.data.model.SplitGroupEntity
import kotlinx.coroutines.flow.Flow

@Dao
interface RoadmapDao {

    // 3. Subscription Manager
    @Query("SELECT * FROM recurring_subscriptions ORDER BY isActive DESC, nextDueDateMillis ASC")
    fun getAllSubscriptionsFlow(): Flow<List<RecurringSubscriptionEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertSubscription(sub: RecurringSubscriptionEntity): Long

    @Update
    suspend fun updateSubscription(sub: RecurringSubscriptionEntity)

    @Delete
    suspend fun deleteSubscription(sub: RecurringSubscriptionEntity)

    // 4. Net Worth Tracker
    @Query("SELECT * FROM net_worth_accounts ORDER BY isLiability ASC, updatedAtMillis DESC")
    fun getAllNetWorthAccountsFlow(): Flow<List<NetWorthAccountEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertNetWorthAccount(account: NetWorthAccountEntity): Long

    @Update
    suspend fun updateNetWorthAccount(account: NetWorthAccountEntity)

    @Delete
    suspend fun deleteNetWorthAccount(account: NetWorthAccountEntity)

    @Query("SELECT * FROM net_worth_snapshots ORDER BY monthKey ASC")
    fun getAllNetWorthSnapshotsFlow(): Flow<List<NetWorthSnapshotEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertNetWorthSnapshot(snapshot: NetWorthSnapshotEntity)

    // 8. Financial Health Score History
    @Query("SELECT * FROM health_score_snapshots ORDER BY weekKey ASC")
    fun getAllHealthScoreSnapshotsFlow(): Flow<List<HealthScoreSnapshotEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertHealthScoreSnapshot(snapshot: HealthScoreSnapshotEntity)

    // 10. Split Expenses
    @Query("SELECT * FROM split_groups ORDER BY createdAtMillis DESC")
    fun getAllSplitGroupsFlow(): Flow<List<SplitGroupEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertSplitGroup(group: SplitGroupEntity): Long

    @Delete
    suspend fun deleteSplitGroup(group: SplitGroupEntity)

    @Query("SELECT * FROM split_expenses ORDER BY dateMillis DESC")
    fun getAllSplitExpensesFlow(): Flow<List<SplitExpenseEntity>>

    @Query("SELECT * FROM split_expenses WHERE groupId = :groupId ORDER BY dateMillis DESC")
    fun getSplitExpensesForGroupFlow(groupId: Long): Flow<List<SplitExpenseEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertSplitExpense(expense: SplitExpenseEntity): Long

    @Update
    suspend fun updateSplitExpense(expense: SplitExpenseEntity)

    @Delete
    suspend fun deleteSplitExpense(expense: SplitExpenseEntity)

    @Query("DELETE FROM split_expenses WHERE groupId = :groupId")
    suspend fun deleteExpensesForGroup(groupId: Long)

    // 11. Education Finance
    @Query("SELECT * FROM education_fees ORDER BY isPaid ASC, dueDateMillis ASC")
    fun getAllEducationFeesFlow(): Flow<List<EducationFeeEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertEducationFee(fee: EducationFeeEntity): Long

    @Update
    suspend fun updateEducationFee(fee: EducationFeeEntity)

    @Delete
    suspend fun deleteEducationFee(fee: EducationFeeEntity)

    @Query("SELECT * FROM scholarship_tracker")
    fun getScholarshipTracksFlow(): Flow<List<ScholarshipTrackEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertScholarshipTrack(track: ScholarshipTrackEntity)

    // 12. Daily Challenges
    @Query("SELECT * FROM daily_challenges ORDER BY dayKey DESC")
    fun getAllDailyChallengesFlow(): Flow<List<DailyChallengeProgressEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertDailyChallenge(progress: DailyChallengeProgressEntity)
}
