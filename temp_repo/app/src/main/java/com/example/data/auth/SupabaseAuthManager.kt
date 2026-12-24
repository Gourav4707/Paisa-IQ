package com.example.data.auth

import android.content.Context
import android.net.Uri
import android.util.Base64
import android.util.Log
import com.example.BuildConfig
import com.example.data.model.UserProfileEntity
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.net.URLEncoder
import java.security.SecureRandom
import java.util.concurrent.TimeUnit
import java.util.regex.Pattern

/**
 * Supabase Authentication Manager for PaisaIQ.
 *
 * Security safeguards:
 * - Session tokens are persisted via Android Keystore AES-256-GCM encryption ([SecureTokenStorage]).
 * - Demo mode is strictly restricted to debug builds ([BuildConfig.DEBUG]) when Supabase is unconfigured.
 * - Release builds fail closed if Supabase credentials are missing or placeholder values.
 * - Google OAuth uses verified HTTPS App Links (`https://paisaiq.app/auth/callback`) with CSRF `state` validation.
 * - Logging never outputs tokens, emails, response bodies, or exception stack traces.
 */
class SupabaseAuthManager(
    context: Context,
    private val tokenStorage: TokenStorage = SecureTokenStorage(context.applicationContext),
    private val okHttpClient: OkHttpClient = defaultOkHttpClient(),
    private val allowDemoMode: Boolean = BuildConfig.DEBUG,
    private val supabaseUrlProvider: () -> String = { BuildConfig.SUPABASE_URL.trim() },
    private val supabaseAnonKeyProvider: () -> String = { BuildConfig.SUPABASE_ANON_KEY.trim() }
) {

    companion object {
        private const val TAG = "SupabaseAuthManager"
        const val OAUTH_REDIRECT_URL = "https://paisaiq.app/auth/callback"
        private const val KEY_ACCESS_TOKEN = "access_token"
        private const val KEY_REFRESH_TOKEN = "refresh_token"
        private const val KEY_EXPIRES_AT = "expires_at_millis"
        private const val KEY_USER_ID = "user_id"
        private const val KEY_USER_EMAIL = "user_email"
        private const val KEY_USER_NAME = "user_name"
        private const val KEY_USER_AVATAR = "user_avatar"
        private const val KEY_AUTH_PROVIDER = "auth_provider"
        private const val KEY_ONBOARDING_COMPLETED = "onboarding_completed"
        private const val KEY_OAUTH_STATE = "oauth_csrf_state"
        private const val DEBUG_DEMO_OTP = "123456"

        val EMAIL_PATTERN: Pattern = Pattern.compile(
            "^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,64}$"
        )

        private fun defaultOkHttpClient(): OkHttpClient = OkHttpClient.Builder()
            .connectTimeout(15, TimeUnit.SECONDS)
            .readTimeout(15, TimeUnit.SECONDS)
            .writeTimeout(15, TimeUnit.SECONDS)
            .build()

        internal fun generateSecureState(): String {
            val bytes = ByteArray(24)
            SecureRandom().nextBytes(bytes)
            return Base64.encodeToString(bytes, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
        }

        internal fun constantTimeEquals(expected: String, actual: String): Boolean {
            val a = expected.toByteArray(Charsets.UTF_8)
            val b = actual.toByteArray(Charsets.UTF_8)
            if (a.size != b.size) return false
            var diff = 0
            for (i in a.indices) {
                diff = diff or (a[i].toInt() xor b[i].toInt())
            }
            return diff == 0
        }
    }

    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()

    private val _authStatus = MutableStateFlow(AuthStatus.INITIALIZING)
    val authStatus: StateFlow<AuthStatus> = _authStatus.asStateFlow()

    private val _currentSession = MutableStateFlow<SupabaseSession?>(null)
    val currentSession: StateFlow<SupabaseSession?> = _currentSession.asStateFlow()

    private val _pendingEmail = MutableStateFlow<String?>(null)
    val pendingEmail: StateFlow<String?> = _pendingEmail.asStateFlow()

    private val _lastErrorMessage = MutableStateFlow<String?>(null)
    val lastErrorMessage: StateFlow<String?> = _lastErrorMessage.asStateFlow()

    init {
        restoreSession()
    }

    val supabaseUrl: String
        get() {
            val url = supabaseUrlProvider().trim()
            return if (url.endsWith("/")) url.removeSuffix("/") else url
        }

    val supabaseAnonKey: String
        get() = supabaseAnonKeyProvider().trim()

    val isConfigured: Boolean
        get() = supabaseUrl.startsWith("https://") &&
                !supabaseUrl.contains("placeholder.supabase.co") &&
                supabaseAnonKey.isNotBlank() &&
                supabaseAnonKey != "placeholder-anon-key"

    /**
     * Returns true only in debug builds when Supabase credentials are not configured.
     */
    val isDebugDemoMode: Boolean
        get() = allowDemoMode && !isConfigured

    /**
     * Restores persisted session from encrypted token storage on application startup.
     */
    fun restoreSession(): SupabaseSession? {
        val accessToken = tokenStorage.getString(KEY_ACCESS_TOKEN, null)
        val refreshToken = tokenStorage.getString(KEY_REFRESH_TOKEN, null)
        val userId = tokenStorage.getString(KEY_USER_ID, null)
        val email = tokenStorage.getString(KEY_USER_EMAIL, null)
        val expiresAt = tokenStorage.getLong(KEY_EXPIRES_AT, 0L)
        val isOnboardingCompleted = tokenStorage.getBoolean(KEY_ONBOARDING_COMPLETED, false)

        if (!accessToken.isNullOrBlank() && !userId.isNullOrBlank() && !email.isNullOrBlank()) {
            val session = SupabaseSession(
                accessToken = accessToken,
                refreshToken = refreshToken ?: "",
                expiresInSeconds = ((expiresAt - System.currentTimeMillis()) / 1000).coerceAtLeast(0),
                expiresAtMillis = expiresAt,
                user = SupabaseUser(
                    id = userId,
                    email = email,
                    fullName = tokenStorage.getString(KEY_USER_NAME, "") ?: "",
                    avatarUrl = tokenStorage.getString(KEY_USER_AVATAR, "") ?: "",
                    provider = tokenStorage.getString(KEY_AUTH_PROVIDER, "email_otp") ?: "email_otp"
                )
            )
            _currentSession.value = session
            _authStatus.value = if (isOnboardingCompleted) {
                AuthStatus.AUTHENTICATED
            } else {
                AuthStatus.ONBOARDING_REQUIRED
            }
            return session
        } else {
            _currentSession.value = null
            _authStatus.value = AuthStatus.SIGNED_OUT
            return null
        }
    }

    /**
     * Sends passwordless 6-digit OTP code to user's email via Supabase Auth.
     */
    suspend fun signInWithOtp(email: String): AuthResult = withContext(Dispatchers.IO) {
        val cleanEmail = email.trim()
        if (!EMAIL_PATTERN.matcher(cleanEmail).matches()) {
            val msg = "Please enter a valid email address (e.g. student@college.edu)"
            _lastErrorMessage.value = msg
            return@withContext AuthResult.Error(msg)
        }

        _authStatus.value = AuthStatus.AUTHENTICATING
        _lastErrorMessage.value = null

        if (!isConfigured) {
            return@withContext if (isDebugDemoMode) {
                _pendingEmail.value = cleanEmail
                _authStatus.value = AuthStatus.OTP_SENT
                AuthResult.OtpSent(
                    email = cleanEmail,
                    message = "Verification code sent to $cleanEmail (Debug demo code: $DEBUG_DEMO_OTP)"
                )
            } else {
                val msg = "Authentication service is not configured."
                _authStatus.value = AuthStatus.ERROR
                _lastErrorMessage.value = msg
                AuthResult.Error(msg, "UNCONFIGURED")
            }
        }

        try {
            val endpoint = "$supabaseUrl/auth/v1/otp"
            val payload = JSONObject().apply {
                put("email", cleanEmail)
                put("create_user", true)
            }

            val request = Request.Builder()
                .url(endpoint)
                .addHeader("apikey", supabaseAnonKey)
                .addHeader("Content-Type", "application/json")
                .post(payload.toString().toRequestBody(jsonMediaType))
                .build()

            okHttpClient.newCall(request).execute().use { response ->
                val responseBody = response.body?.string() ?: ""
                if (response.isSuccessful) {
                    _pendingEmail.value = cleanEmail
                    _authStatus.value = AuthStatus.OTP_SENT
                    AuthResult.OtpSent(
                        email = cleanEmail,
                        message = "A 6-digit verification code has been sent to $cleanEmail."
                    )
                } else {
                    logDebugStatus("OTP send failed", response.code)
                    _authStatus.value = AuthStatus.ERROR
                    val errorMsg = parseErrorMessage(responseBody, response.code)
                    _lastErrorMessage.value = errorMsg
                    AuthResult.Error(errorMsg, response.code.toString())
                }
            }
        } catch (_: Exception) {
            logDebugMessage("OTP send network error")
            _authStatus.value = AuthStatus.ERROR
            val msg = "Unable to connect to authentication server. Please check your internet connection."
            _lastErrorMessage.value = msg
            AuthResult.Error(msg)
        }
    }

    /**
     * Verifies the 6-digit email OTP with Supabase Auth.
     * In debug demo mode (only when BuildConfig.DEBUG and unconfigured), only exact "123456" is accepted.
     * In release builds without configuration, all attempts fail closed.
     */
    suspend fun verifyOtp(email: String, token: String): AuthResult = withContext(Dispatchers.IO) {
        val cleanEmail = email.trim()
        val cleanToken = token.trim()
        if (!EMAIL_PATTERN.matcher(cleanEmail).matches()) {
            val msg = "Missing or invalid email address. Please go back and re-enter your email."
            _authStatus.value = AuthStatus.SIGNED_OUT
            _lastErrorMessage.value = msg
            return@withContext AuthResult.Error(msg, "INVALID_EMAIL")
        }
        if (cleanToken.length != 6 || !cleanToken.all { it.isDigit() }) {
            val msg = "Please enter the complete 6-digit verification code."
            _lastErrorMessage.value = msg
            return@withContext AuthResult.Error(msg)
        }

        _authStatus.value = AuthStatus.AUTHENTICATING
        _lastErrorMessage.value = null

        if (!isConfigured) {
            if (!isDebugDemoMode) {
                val msg = "Authentication service is not configured."
                _authStatus.value = AuthStatus.ERROR
                _lastErrorMessage.value = msg
                return@withContext AuthResult.Error(msg, "UNCONFIGURED")
            }

            return@withContext if (constantTimeEquals(DEBUG_DEMO_OTP, cleanToken)) {
                val demoSession = SupabaseSession(
                    accessToken = "demo_access_token_${System.currentTimeMillis()}",
                    refreshToken = "demo_refresh_token",
                    expiresInSeconds = 3600,
                    user = SupabaseUser(
                        id = "usr_${kotlin.math.abs(cleanEmail.hashCode())}",
                        email = cleanEmail,
                        fullName = cleanEmail.substringBefore("@").replace(".", " ").capitalizeWords(),
                        provider = "email_otp"
                    )
                )
                saveSession(demoSession, isOnboardingCompleted = false)
                _pendingEmail.value = null
                _authStatus.value = AuthStatus.ONBOARDING_REQUIRED
                AuthResult.Success(demoSession, isOnboardingRequired = true)
            } else {
                _authStatus.value = AuthStatus.OTP_SENT
                val msg = "Invalid verification code. Please try again."
                _lastErrorMessage.value = msg
                AuthResult.Error(msg, "INVALID_OTP")
            }
        }

        try {
            val endpoint = "$supabaseUrl/auth/v1/verify"
            val payload = JSONObject().apply {
                put("type", "email")
                put("email", cleanEmail)
                put("token", cleanToken)
            }

            val request = Request.Builder()
                .url(endpoint)
                .addHeader("apikey", supabaseAnonKey)
                .addHeader("Content-Type", "application/json")
                .post(payload.toString().toRequestBody(jsonMediaType))
                .build()

            okHttpClient.newCall(request).execute().use { response ->
                val responseBody = response.body?.string() ?: ""
                if (response.isSuccessful) {
                    val json = JSONObject(responseBody)
                    val accessToken = json.getString("access_token")
                    val refreshToken = json.optString("refresh_token", "")
                    val expiresIn = json.optLong("expires_in", 3600L)
                    val userObj = json.getJSONObject("user")
                    val userId = userObj.getString("id")
                    val userEmail = userObj.optString("email", cleanEmail)

                    val userMeta = userObj.optJSONObject("user_metadata")
                    val fullName = userMeta?.optString("full_name")
                        ?.takeIf { it.isNotBlank() }
                        ?: userMeta?.optString("name")?.takeIf { it.isNotBlank() }
                        ?: userEmail.substringBefore("@")
                    val avatarUrl = userMeta?.optString("avatar_url") ?: ""

                    val session = SupabaseSession(
                        accessToken = accessToken,
                        refreshToken = refreshToken,
                        expiresInSeconds = expiresIn,
                        user = SupabaseUser(
                            id = userId,
                            email = userEmail,
                            fullName = fullName,
                            avatarUrl = avatarUrl,
                            provider = "email_otp"
                        )
                    )

                    val isOnboardingCompleted = checkProfileOnboardingStatus(userId, accessToken)
                    saveSession(session, isOnboardingCompleted = isOnboardingCompleted)

                    _pendingEmail.value = null
                    _authStatus.value = if (isOnboardingCompleted) {
                        AuthStatus.AUTHENTICATED
                    } else {
                        AuthStatus.ONBOARDING_REQUIRED
                    }

                    AuthResult.Success(session, isOnboardingRequired = !isOnboardingCompleted)
                } else {
                    logDebugStatus("OTP verify failed", response.code)
                    _authStatus.value = AuthStatus.OTP_SENT
                    val errorMsg = parseErrorMessage(responseBody, response.code)
                    _lastErrorMessage.value = errorMsg
                    AuthResult.Error(errorMsg, response.code.toString())
                }
            }
        } catch (_: Exception) {
            logDebugMessage("OTP verify error")
            _authStatus.value = AuthStatus.OTP_SENT
            val msg = "Verification request failed. Please check your internet connection and try again."
            _lastErrorMessage.value = msg
            AuthResult.Error(msg)
        }
    }

    /**
     * Generates the Google OAuth authorization URL with a fresh CSRF `state` token
     * stored in encrypted preferences and verified on callback.
     */
    fun getGoogleOAuthUrl(): String {
        val state = generateSecureState()
        tokenStorage.edit { putString(KEY_OAUTH_STATE, state) }
        val encodedRedirect = URLEncoder.encode(OAUTH_REDIRECT_URL, "UTF-8")
        val encodedState = URLEncoder.encode(state, "UTF-8")
        return "$supabaseUrl/auth/v1/authorize?provider=google&redirect_to=$encodedRedirect&state=$encodedState"
    }

    /**
     * Validates an incoming OAuth callback CSRF `state` against the stored state and clears it.
     */
    internal fun consumeAndVerifyOAuthState(receivedState: String?): Boolean {
        val expectedState = tokenStorage.getString(KEY_OAUTH_STATE, null)
        tokenStorage.edit { remove(KEY_OAUTH_STATE) }
        if (expectedState.isNullOrBlank() || receivedState.isNullOrBlank()) {
            return false
        }
        return constantTimeEquals(expectedState, receivedState)
    }

    /**
     * Handles the verified HTTPS App Link OAuth redirect callback (`https://paisaiq.app/auth/callback`).
     */
    suspend fun handleOAuthCallback(uri: Uri): AuthResult = withContext(Dispatchers.IO) {
        try {
            val fragmentParams = uri.fragment?.let { parseUrlFragment(it) }.orEmpty()
            val queryParams = uri.query?.let { parseUrlFragment(it) }.orEmpty()
            val params = queryParams + fragmentParams

            val receivedState = params["state"]
            if (!consumeAndVerifyOAuthState(receivedState)) {
                val msg = "Security check failed for Google sign-in. Please try again."
                _authStatus.value = AuthStatus.ERROR
                _lastErrorMessage.value = msg
                return@withContext AuthResult.Error(msg, "INVALID_OAUTH_STATE")
            }

            val accessToken = params["access_token"]
            val refreshToken = params["refresh_token"]
            val expiresIn = params["expires_in"]?.toLongOrNull() ?: 3600L

            if (!accessToken.isNullOrBlank()) {
                val user = fetchUserWithToken(accessToken)
                if (user == null) {
                    val msg = "Could not verify your Google account with the server. Please try again."
                    _authStatus.value = AuthStatus.ERROR
                    _lastErrorMessage.value = msg
                    return@withContext AuthResult.Error(msg, "USER_FETCH_FAILED")
                }

                val session = SupabaseSession(
                    accessToken = accessToken,
                    refreshToken = refreshToken ?: "",
                    expiresInSeconds = expiresIn,
                    user = user
                )

                val isOnboardingCompleted = checkProfileOnboardingStatus(user.id, accessToken)
                saveSession(session, isOnboardingCompleted)

                _authStatus.value = if (isOnboardingCompleted) {
                    AuthStatus.AUTHENTICATED
                } else {
                    AuthStatus.ONBOARDING_REQUIRED
                }

                AuthResult.Success(session, !isOnboardingCompleted)
            } else {
                val errorDesc = params["error_description"] ?: "Google authentication was cancelled or failed."
                _authStatus.value = AuthStatus.ERROR
                _lastErrorMessage.value = errorDesc
                AuthResult.Error(errorDesc)
            }
        } catch (_: Exception) {
            logDebugMessage("OAuth callback processing failed")
            val msg = "Failed to process Google sign-in response."
            _authStatus.value = AuthStatus.ERROR
            _lastErrorMessage.value = msg
            AuthResult.Error(msg)
        }
    }

    /**
     * Demo Google OAuth helper — strictly blocked outside debug builds or when Supabase is configured.
     */
    fun simulateGoogleAuth(): AuthResult {
        if (!isDebugDemoMode) {
            val msg = "Authentication service is not configured."
            _authStatus.value = AuthStatus.ERROR
            _lastErrorMessage.value = msg
            return AuthResult.Error(msg, "DEMO_DISABLED")
        }

        val demoSession = SupabaseSession(
            accessToken = "google_demo_access_token_${System.currentTimeMillis()}",
            refreshToken = "google_demo_refresh_token",
            expiresInSeconds = 3600,
            user = SupabaseUser(
                id = "usr_google_student",
                email = "student.scholar@college.edu",
                fullName = "College Scholar",
                avatarUrl = "",
                provider = "google"
            )
        )
        saveSession(demoSession, isOnboardingCompleted = false)
        _authStatus.value = AuthStatus.ONBOARDING_REQUIRED
        return AuthResult.Success(demoSession, isOnboardingRequired = true)
    }

    /**
     * Synchronizes updated profile to Supabase `public.profiles` table using Row Level Security.
     */
    suspend fun syncProfileToSupabase(profile: UserProfileEntity): Boolean = withContext(Dispatchers.IO) {
        val session = _currentSession.value ?: return@withContext false
        if (!isConfigured) {
            if (isDebugDemoMode) {
                markOnboardingCompleted()
                return@withContext true
            }
            return@withContext false
        }

        try {
            val endpoint = "$supabaseUrl/rest/v1/profiles"
            val body = JSONObject().apply {
                put("id", session.user.id)
                put("email", session.user.email)
                put("full_name", profile.name)
                put("institution_name", profile.college)
                put("is_hosteller", profile.isHosteller)
                put("monthly_pocket_money", profile.monthlyPocketMoney)
                put("target_monthly_savings", profile.targetMonthlySavings)
                put("preferred_language", profile.preferredLanguage)
                put("user_type", profile.userType)
                put("onboarding_completed", true)
            }

            val request = Request.Builder()
                .url(endpoint)
                .addHeader("apikey", supabaseAnonKey)
                .addHeader("Authorization", "Bearer ${session.accessToken}")
                .addHeader("Prefer", "resolution=merge-duplicates")
                .addHeader("Content-Type", "application/json")
                .post(body.toString().toRequestBody(jsonMediaType))
                .build()

            okHttpClient.newCall(request).execute().use { response ->
                if (response.isSuccessful) {
                    markOnboardingCompleted()
                    true
                } else {
                    logDebugStatus("Profile sync non-2xx", response.code)
                    false
                }
            }
        } catch (_: Exception) {
            logDebugMessage("Profile sync network failure")
            false
        }
    }

    fun markOnboardingCompleted() {
        tokenStorage.edit { putBoolean(KEY_ONBOARDING_COMPLETED, true) }
        _authStatus.value = AuthStatus.AUTHENTICATED
    }

    fun clearError() {
        _lastErrorMessage.value = null
        if (_authStatus.value == AuthStatus.ERROR) {
            _authStatus.value = if (_pendingEmail.value != null) AuthStatus.OTP_SENT else AuthStatus.SIGNED_OUT
        }
    }

    fun cancelOtpFlow() {
        _pendingEmail.value = null
        _authStatus.value = AuthStatus.SIGNED_OUT
        _lastErrorMessage.value = null
    }

    fun setAuthError(message: String) {
        _lastErrorMessage.value = message
        _authStatus.value = AuthStatus.ERROR
    }

    /**
     * Signs out the user, wipes encrypted session tokens, and returns to Welcome screen.
     */
    fun signOut() {
        tokenStorage.clear()
        _currentSession.value = null
        _pendingEmail.value = null
        _lastErrorMessage.value = null
        _authStatus.value = AuthStatus.SIGNED_OUT
    }

    // --------------------------------------------------------------------------
    // Private Helpers
    // --------------------------------------------------------------------------

    private fun saveSession(session: SupabaseSession, isOnboardingCompleted: Boolean) {
        tokenStorage.edit {
            putString(KEY_ACCESS_TOKEN, session.accessToken)
            putString(KEY_REFRESH_TOKEN, session.refreshToken)
            putLong(KEY_EXPIRES_AT, session.expiresAtMillis)
            putString(KEY_USER_ID, session.user.id)
            putString(KEY_USER_EMAIL, session.user.email)
            putString(KEY_USER_NAME, session.user.fullName)
            putString(KEY_USER_AVATAR, session.user.avatarUrl)
            putString(KEY_AUTH_PROVIDER, session.user.provider)
            putBoolean(KEY_ONBOARDING_COMPLETED, isOnboardingCompleted)
        }
        _currentSession.value = session
    }

    private fun checkProfileOnboardingStatus(userId: String, accessToken: String): Boolean {
        if (!isConfigured) return false
        return try {
            val encodedUserId = URLEncoder.encode(userId, "UTF-8")
            val endpoint = "$supabaseUrl/rest/v1/profiles?id=eq.$encodedUserId&select=onboarding_completed"
            val request = Request.Builder()
                .url(endpoint)
                .addHeader("apikey", supabaseAnonKey)
                .addHeader("Authorization", "Bearer $accessToken")
                .get()
                .build()

            okHttpClient.newCall(request).execute().use { response ->
                if (response.isSuccessful) {
                    val array = JSONArray(response.body?.string() ?: "[]")
                    if (array.length() > 0) {
                        val obj = array.getJSONObject(0)
                        return@use obj.optBoolean("onboarding_completed", false)
                    }
                }
                false
            }
        } catch (_: Exception) {
            logDebugMessage("Onboarding status lookup failed")
            false
        }
    }

    private fun fetchUserWithToken(accessToken: String): SupabaseUser? {
        return try {
            val endpoint = "$supabaseUrl/auth/v1/user"
            val request = Request.Builder()
                .url(endpoint)
                .addHeader("apikey", supabaseAnonKey)
                .addHeader("Authorization", "Bearer $accessToken")
                .get()
                .build()

            okHttpClient.newCall(request).execute().use { response ->
                if (response.isSuccessful) {
                    val json = JSONObject(response.body?.string() ?: "{}")
                    val id = json.getString("id")
                    val email = json.optString("email", "")
                    val meta = json.optJSONObject("user_metadata")
                    val name = meta?.optString("full_name")?.takeIf { it.isNotBlank() }
                        ?: meta?.optString("name") ?: ""
                    val avatar = meta?.optString("avatar_url") ?: ""
                    SupabaseUser(
                        id = id,
                        email = email,
                        fullName = name,
                        avatarUrl = avatar,
                        provider = "google"
                    )
                } else {
                    logDebugStatus("User fetch failed", response.code)
                    null
                }
            }
        } catch (_: Exception) {
            logDebugMessage("User fetch error")
            null
        }
    }

    private fun parseUrlFragment(fragment: String): Map<String, String> {
        val map = mutableMapOf<String, String>()
        fragment.split("&").forEach { pair ->
            val parts = pair.split("=", limit = 2)
            if (parts.size == 2) {
                map[parts[0]] = Uri.decode(parts[1])
            }
        }
        return map
    }

    private fun parseErrorMessage(responseBody: String, statusCode: Int): String {
        return try {
            val json = JSONObject(responseBody)
            val msg = json.optString("error_description", json.optString("msg", json.optString("message", "")))
            when {
                msg.contains("rate limit", ignoreCase = true) || statusCode == 429 ->
                    "Too many requests. Please wait 60 seconds before requesting another code."
                msg.contains("signup", ignoreCase = true) && msg.contains("not allowed", ignoreCase = true) ->
                    "New account sign-ups are currently disabled in Supabase Auth settings. Please enable email sign-ups or try Google sign-in."
                msg.contains("invalid email", ignoreCase = true) || msg.contains("unable to validate email", ignoreCase = true) ->
                    "Please enter a valid email address and try again."
                msg.contains("token has expired", ignoreCase = true) || msg.contains("expired", ignoreCase = true) ->
                    "Your verification code has expired. Please tap 'Resend' to receive a fresh code."
                msg.contains("token is invalid", ignoreCase = true) || msg.contains("otp", ignoreCase = true) && msg.contains("invalid", ignoreCase = true) ->
                    "Incorrect verification code. Please check your email and enter the 6-digit code."
                statusCode in 500..599 -> "Authentication service is temporarily unavailable. Please try again shortly."
                else -> "Authentication failed (Error code $statusCode). Please verify your details."
            }
        } catch (_: Exception) {
            when (statusCode) {
                429 -> "Rate limit reached. Please wait a minute before requesting another code."
                401, 403 -> "Invalid or expired verification code."
                in 500..599 -> "Authentication server error. Please try again later."
                else -> "Authentication failed. Please check your inputs and network connection."
            }
        }
    }

    private fun logDebugStatus(label: String, statusCode: Int) {
        if (BuildConfig.DEBUG) {
            Log.w(TAG, "$label (HTTP $statusCode)")
        }
    }

    private fun logDebugMessage(label: String) {
        if (BuildConfig.DEBUG) {
            Log.w(TAG, label)
        }
    }

    private fun String.capitalizeWords(): String =
        split(" ").joinToString(" ") { it.replaceFirstChar { c -> c.uppercase() } }
}
