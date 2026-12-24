package com.example.data.auth

import android.content.Context
import android.util.Log
import com.example.R
import com.example.data.model.UserProfileEntity
import com.google.firebase.Firebase
import com.google.firebase.Timestamp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.auth
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.IgnoreExtraProperties
import com.google.firebase.firestore.ServerTimestamp
import androidx.annotation.Keep
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.tasks.await
import org.json.JSONArray
import org.json.JSONObject

enum class OperationType(val value: String) {
    CREATE("create"),
    UPDATE("update"),
    DELETE("delete"),
    LIST("list"),
    GET("get"),
    WRITE("write"),
}

fun handleFirestoreError(
    exception: Throwable,
    operationType: OperationType,
    path: String?,
): String {
    val causes = generateSequence(exception) { it.cause }
    val rootError = causes.firstOrNull { it is FirebaseFirestoreException }
        ?: causes.firstOrNull { it !is CancellationException }
        ?: exception

    val currentUser = try {
        FirebaseAuth.getInstance().currentUser
    } catch (_: Throwable) {
        null
    }

    val providerInfoList = currentUser?.providerData?.map { provider ->
        JSONObject().apply {
            put("providerId", provider.providerId)
            put("email", provider.email)
        }
    } ?: emptyList()

    val authInfoJson = JSONObject().apply {
        put("userId", currentUser?.uid)
        put("email", currentUser?.email)
        put("emailVerified", currentUser?.isEmailVerified)
        put("tenantId", currentUser?.tenantId)
        put("providerInfo", JSONArray(providerInfoList))
    }

    val errorInfoJson = JSONObject().apply {
        put("error", rootError.message ?: rootError.toString())
        put("operationType", operationType.value)
        put("path", path)
        put("authInfo", authInfoJson)
    }

    val jsonString = errorInfoJson.toString()
    Log.e("FirestoreError", "Firestore Error: $jsonString")
    return jsonString
}

/**
 * Private Firestore profile document mapped 1:1 to `/users/{userId}` and `firestore.rules`.
 * No `is`-prefixed boolean properties and no `@DocumentId` field stored in document body.
 */
@Keep
@IgnoreExtraProperties
data class RemoteUserProfile(
    val userId: String = "",
    val email: String = "",
    val displayName: String = "",
    val college: String = "",
    val hosteller: Boolean = true,
    val userType: String = "Student",
    val monthlyPocketMoney: Double = 5000.0,
    val targetMonthlySavings: Double = 1000.0,
    val preferredLanguage: String = "Hinglish",
    val avatarUrl: String = "",
    val authProvider: String = "google",
    val onboarded: Boolean = false,
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null,
)

class FirestoreUserProfileRepository(
    private val dbProvider: () -> FirebaseFirestore?,
    private val authProvider: () -> FirebaseAuth?,
) {
    constructor(context: Context) : this(
        dbProvider = {
            try {
                val appContext = context.applicationContext
                val databaseId = appContext.getString(R.string.firestore_database_id)
                FirebaseFirestore.getInstance(databaseId)
            } catch (e: Exception) {
                Log.w(TAG, "Firestore instance unavailable: ${e.message}")
                null
            }
        },
        authProvider = {
            try {
                Firebase.auth
            } catch (e: Exception) {
                Log.w(TAG, "FirebaseAuth instance unavailable: ${e.message}")
                null
            }
        }
    )

    private fun requireUserId(): String {
        return authProvider()?.currentUser?.uid
            ?: throw IllegalStateException("User must be signed in with Google before accessing Firestore.")
    }

    suspend fun getProfile(): Result<RemoteUserProfile?> {
        var docPath = "users/unauthenticated"
        return try {
            val uid = requireUserId()
            val db = dbProvider() ?: return Result.failure(IllegalStateException("Cloud database unavailable."))
            val docRef = db.collection("users").document(uid)
            docPath = docRef.path
            val snapshot = docRef.get().await()
            if (!snapshot.exists()) {
                Result.success(null)
            } else {
                val profile = snapshot.toObject(
                    RemoteUserProfile::class.java,
                    DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
                )
                Result.success(profile)
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.GET, docPath)
            Result.failure(e)
        }
    }

    suspend fun upsertProfile(entity: UserProfileEntity): Result<Unit> {
        var docPath = "users/unauthenticated"
        return try {
            val uid = requireUserId()
            val db = dbProvider() ?: return Result.failure(IllegalStateException("Cloud database unavailable."))
            val docRef = db.collection("users").document(uid)
            docPath = docRef.path

            val safePocketMoney = entity.monthlyPocketMoney.coerceIn(0.0, 100_000_000.0)
            val safeSavingsTarget = entity.targetMonthlySavings.coerceIn(0.0, safePocketMoney)
            val safeUserType = if (entity.userType == "Professional") "Professional" else "Student"
            val safeLanguage = when (entity.preferredLanguage) {
                "Hindi", "English", "Hinglish" -> entity.preferredLanguage
                else -> "Hinglish"
            }
            val safeDisplayName = entity.name.trim().ifBlank { "Student" }.take(120)
            val safeCollege = entity.college.trim().take(160)
            val safeEmail = entity.authEmail.trim().take(254)
            val safeAvatarUrl = entity.avatarUrl.trim().take(1000)

            val existing = docRef.get().await()
            if (!existing.exists()) {
                val createPayload = mutableMapOf<String, Any?>(
                    "userId" to uid,
                    "email" to safeEmail,
                    "displayName" to safeDisplayName,
                    "college" to safeCollege,
                    "hosteller" to entity.isHosteller,
                    "userType" to safeUserType,
                    "monthlyPocketMoney" to safePocketMoney,
                    "targetMonthlySavings" to safeSavingsTarget,
                    "preferredLanguage" to safeLanguage,
                    "authProvider" to "google",
                    "onboarded" to entity.isOnboarded,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp(),
                )
                if (safeAvatarUrl.isNotBlank()) {
                    createPayload["avatarUrl"] = safeAvatarUrl
                }
                @Suppress("UNCHECKED_CAST")
                docRef.set(createPayload.filterValues { it != null } as Map<String, Any>).await()
            } else {
                val updatePayload = mutableMapOf<String, Any?>(
                    "email" to safeEmail,
                    "displayName" to safeDisplayName,
                    "college" to safeCollege,
                    "hosteller" to entity.isHosteller,
                    "userType" to safeUserType,
                    "monthlyPocketMoney" to safePocketMoney,
                    "targetMonthlySavings" to safeSavingsTarget,
                    "preferredLanguage" to safeLanguage,
                    "onboarded" to entity.isOnboarded,
                    "updatedAt" to FieldValue.serverTimestamp(),
                )
                if (safeAvatarUrl.isNotBlank()) {
                    updatePayload["avatarUrl"] = safeAvatarUrl
                }
                @Suppress("UNCHECKED_CAST")
                docRef.update(updatePayload.filterValues { it != null } as Map<String, Any>).await()
            }
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, docPath)
            Result.failure(e)
        }
    }

    suspend fun deleteProfile(): Result<Unit> {
        var docPath = "users/unauthenticated"
        return try {
            val uid = requireUserId()
            val db = dbProvider() ?: return Result.failure(IllegalStateException("Cloud database unavailable."))
            val docRef = db.collection("users").document(uid)
            docPath = docRef.path
            docRef.delete().await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, docPath)
            Result.failure(e)
        }
    }

    private companion object {
        const val TAG = "UserProfileRepo"
    }
}
