package com.example.data.auth

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.util.Log
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import com.example.R
import com.example.data.model.UserProfileEntity
import com.google.android.libraries.identity.googleid.GetGoogleIdOption
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential.Companion.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
import com.google.firebase.Firebase
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.auth.GoogleAuthProvider
import com.google.firebase.auth.auth
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext

/**
 * Unwraps ContextWrapper (e.g. Compose AlertDialog / ModalBottomSheet ContextThemeWrapper)
 * to locate the host Activity required by Jetpack Credential Manager.
 */
tailrec fun Context?.findActivity(): Activity? = when (this) {
    is Activity -> this
    is ContextWrapper -> baseContext.findActivity()
    else -> null
}

data class FirebaseAuthSession(
    val uid: String,
    val email: String,
    val displayName: String,
    val photoUrl: String = "",
    val provider: String = "google",
)

/**
 * Firebase Authentication manager backed exclusively by Google Sign-In via Jetpack Credential Manager.
 * Uses a single credential option per GetCredentialRequest to keep the API 36 bottom sheet responsive.
 */
class FirebaseAuthManager(
    context: Context,
    private val authProvider: () -> FirebaseAuth? = {
        try {
            Firebase.auth
        } catch (e: Exception) {
            Log.w(TAG, "FirebaseAuth unavailable: ${e.message}")
            null
        }
    },
    private val profileRepository: FirestoreUserProfileRepository = FirestoreUserProfileRepository(context),
) {
    private val appContext = context.applicationContext
    private val tokenStorage = SecureTokenStorage(appContext)
    private val credentialManager: CredentialManager by lazy {
        CredentialManager.create(appContext)
    }

    private val _authStatus = MutableStateFlow(AuthStatus.SIGNED_OUT)
    val authStatus: StateFlow<AuthStatus> = _authStatus.asStateFlow()

    private val _currentSession = MutableStateFlow<FirebaseAuthSession?>(null)
    val currentSession: StateFlow<FirebaseAuthSession?> = _currentSession.asStateFlow()

    private val _lastErrorMessage = MutableStateFlow<String?>(null)
    val lastErrorMessage: StateFlow<String?> = _lastErrorMessage.asStateFlow()

    private var authStateListener: FirebaseAuth.AuthStateListener? = null

    init {
        val auth = authProvider()
        val initialUser = auth?.currentUser
        if (initialUser != null) {
            applySignedInUser(initialUser)
        }
        val listener = FirebaseAuth.AuthStateListener { firebaseAuth ->
            val user = firebaseAuth.currentUser
            if (user != null) {
                applySignedInUser(user)
            } else {
                _currentSession.value = null
                if (_authStatus.value != AuthStatus.AUTHENTICATING && _authStatus.value != AuthStatus.ERROR) {
                    _authStatus.value = AuthStatus.SIGNED_OUT
                }
            }
        }
        authStateListener = listener
        auth?.addAuthStateListener(listener)
    }

    fun isConfigured(): Boolean {
        return try {
            appContext.getString(R.string.default_web_client_id).isNotBlank() && authProvider() != null
        } catch (_: Exception) {
            false
        }
    }

    private fun onboardingPrefsKey(uid: String): String = "onboarding_completed_$uid"

    fun isOnboardingCompletedFor(uid: String): Boolean {
        return tokenStorage.getBoolean(onboardingPrefsKey(uid), false)
    }

    fun markOnboardingCompleted(uid: String? = _currentSession.value?.uid) {
        if (!uid.isNullOrBlank()) {
            tokenStorage.edit {
                putBoolean(onboardingPrefsKey(uid), true)
            }
        }
        if (_currentSession.value != null) {
            _authStatus.value = AuthStatus.AUTHENTICATED
        }
    }

    private fun applySignedInUser(user: FirebaseUser) {
        val session = FirebaseAuthSession(
            uid = user.uid,
            email = user.email.orEmpty(),
            displayName = user.displayName.orEmpty()
                .ifBlank { user.email?.substringBefore("@")?.replaceFirstChar { it.uppercase() } ?: "Student" },
            photoUrl = user.photoUrl?.toString().orEmpty(),
            provider = "google",
        )
        _currentSession.value = session
        _lastErrorMessage.value = null
        _authStatus.value = if (isOnboardingCompletedFor(user.uid)) {
            AuthStatus.AUTHENTICATED
        } else {
            AuthStatus.ONBOARDING_REQUIRED
        }
    }

    fun clearError() {
        _lastErrorMessage.value = null
        if (_authStatus.value == AuthStatus.ERROR) {
            _authStatus.value = if (_currentSession.value != null) {
                if (isOnboardingCompletedFor(_currentSession.value!!.uid)) {
                    AuthStatus.AUTHENTICATED
                } else {
                    AuthStatus.ONBOARDING_REQUIRED
                }
            } else {
                AuthStatus.SIGNED_OUT
            }
        }
    }

    /**
     * Silent startup auto sign-in using GetGoogleIdOption (single option per request).
     * Never blocks or displays an error if no authorized credential is present.
     */
    fun attemptAutoSignIn(
        context: Context,
        scope: CoroutineScope,
        onResult: (Boolean) -> Unit = {},
    ) {
        val auth = authProvider() ?: run { onResult(false); return }
        if (auth.currentUser != null) {
            applySignedInUser(auth.currentUser!!)
            onResult(true)
            return
        }
        val activity = context.findActivity() ?: run { onResult(false); return }
        val clientId = try {
            appContext.getString(R.string.default_web_client_id)
        } catch (_: Exception) {
            onResult(false)
            return
        }
        val googleIdOption = GetGoogleIdOption.Builder()
            .setFilterByAuthorizedAccounts(true)
            .setServerClientId(clientId)
            .setAutoSelectEnabled(true)
            .build()
        val request = GetCredentialRequest.Builder()
            .addCredentialOption(googleIdOption)
            .build()

        scope.launch {
            try {
                val credential = credentialManager.getCredential(activity, request).credential
                if (credential is CustomCredential && credential.type == TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
                    val idToken = GoogleIdTokenCredential.createFrom(credential.data).idToken
                    val firebaseCred = GoogleAuthProvider.getCredential(idToken, null)
                    val authResult = auth.signInWithCredential(firebaseCred).await()
                    authResult.user?.let { user ->
                        applySignedInUser(user)
                        onResult(true)
                        return@launch
                    }
                }
                onResult(false)
            } catch (e: CancellationException) {
                throw e
            } catch (_: NoCredentialException) {
                onResult(false)
            } catch (_: Exception) {
                onResult(false)
            }
        }
    }

    /**
     * Interactive Google Sign-In using GetSignInWithGoogleOption (single option per request).
     */
    fun signInWithGoogle(
        context: Context,
        scope: CoroutineScope,
        onSuccess: (FirebaseAuthSession, Boolean) -> Unit = { _, _ -> },
        onError: (String) -> Unit = {},
        onCancelled: () -> Unit = {},
    ) {
        clearError()
        val auth = authProvider() ?: run {
            val msg = "Google Sign-In service is not initialized."
            _lastErrorMessage.value = msg
            _authStatus.value = AuthStatus.ERROR
            onError(msg)
            return
        }
        val activity = context.findActivity() ?: run {
            val msg = "Unable to launch Google Sign-In without an Activity screen."
            _lastErrorMessage.value = msg
            _authStatus.value = AuthStatus.ERROR
            onError(msg)
            return
        }
        val clientId = try {
            appContext.getString(R.string.default_web_client_id)
        } catch (_: Exception) {
            val msg = "Google Sign-In configuration missing: default_web_client_id not found."
            _lastErrorMessage.value = msg
            _authStatus.value = AuthStatus.ERROR
            onError(msg)
            return
        }

        _authStatus.value = AuthStatus.AUTHENTICATING
        val signInOption = GetSignInWithGoogleOption.Builder(serverClientId = clientId).build()
        val request = GetCredentialRequest.Builder()
            .addCredentialOption(signInOption)
            .build()

        scope.launch {
            try {
                val credential = credentialManager.getCredential(activity, request).credential
                if (credential is CustomCredential && credential.type == TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
                    val idToken = GoogleIdTokenCredential.createFrom(credential.data).idToken
                    val firebaseCred = GoogleAuthProvider.getCredential(idToken, null)
                    val authResult = auth.signInWithCredential(firebaseCred).await()
                    val user = authResult.user
                    if (user != null) {
                        applySignedInUser(user)
                        val remoteProfile = profileRepository.getProfile().getOrNull()
                        val onboarded = remoteProfile?.onboarded == true || isOnboardingCompletedFor(user.uid)
                        if (onboarded) {
                            markOnboardingCompleted(user.uid)
                        }
                        val session = _currentSession.value!!
                        onSuccess(session, !onboarded)
                    } else {
                        val msg = "Sign-in could not be completed. Please try again."
                        _lastErrorMessage.value = msg
                        _authStatus.value = AuthStatus.ERROR
                        onError(msg)
                    }
                } else {
                    val msg = "Unsupported sign-in credential received."
                    _lastErrorMessage.value = msg
                    _authStatus.value = AuthStatus.ERROR
                    onError(msg)
                }
            } catch (e: GetCredentialCancellationException) {
                Log.w(TAG, "Google Sign-In flow cancelled or dismissed: ${e.message}", e)
                _lastErrorMessage.value = null
                _authStatus.value = AuthStatus.SIGNED_OUT
                onCancelled()
            } catch (e: CancellationException) {
                // Rethrow so LeftCompositionCancellationException on AuthScreen unmount never logs as failure
                throw e
            } catch (e: NoCredentialException) {
                Log.w(TAG, "No Google account available for sign-in: ${e.message}")
                val msg = "No Google account found on this device. Please add a Google account in device settings and try again."
                _lastErrorMessage.value = msg
                _authStatus.value = AuthStatus.ERROR
                onError(msg)
            } catch (e: GetCredentialException) {
                Log.e(TAG, "GetCredentialException: type=${e.type}, message=${e.message}", e)
                val errText = e.message.orEmpty()
                val msg = if (errText.contains("10") || errText.contains("developer", ignoreCase = true) || errText.contains("sign_in_failed", ignoreCase = true)) {
                    "Developer console is not set up properly (Google Sign-In Error 10). Please ensure package name 'com.aistudio.studentfinance.sfmexp' and debug SHA-1 fingerprint are registered in the Firebase / Google Cloud Console for project gen-lang-client-0789008649."
                } else {
                    "Google Sign-In failed: ${e.localizedMessage ?: errText.ifBlank { "Please try again." }}"
                }
                _lastErrorMessage.value = msg
                _authStatus.value = AuthStatus.ERROR
                onError(msg)
            } catch (e: Exception) {
                Log.e(TAG, "Google Sign-In failed: ${e.javaClass.simpleName}")
                val msg = e.localizedMessage?.takeIf { it.isNotBlank() } ?: "Google Sign-In failed. Please try again."
                _lastErrorMessage.value = msg
                _authStatus.value = AuthStatus.ERROR
                onError(msg)
            }
        }
    }

    suspend fun fetchRemoteProfile(): Result<RemoteUserProfile?> = profileRepository.getProfile()

    suspend fun syncProfile(entity: UserProfileEntity): Result<Unit> = profileRepository.upsertProfile(entity)

    suspend fun deleteRemoteProfile(): Result<Unit> = profileRepository.deleteProfile()

    /**
     * Fetches the signed-in user's verified Firebase ID token for server-side
     * subscription, entitlement, and restore API calls. Returns null when signed out.
     */
    suspend fun getIdToken(forceRefresh: Boolean = false): String? {
        val user = try {
            authProvider()?.currentUser
        } catch (_: Exception) {
            null
        } ?: return null

        return kotlinx.coroutines.suspendCancellableCoroutine { cont ->
            user.getIdToken(forceRefresh)
                .addOnSuccessListener { result ->
                    if (cont.isActive) cont.resumeWith(Result.success(result?.token))
                }
                .addOnFailureListener {
                    if (cont.isActive) cont.resumeWith(Result.success(null))
                }
        }
    }

    /**
     * Clears Credential Manager state BEFORE signing out of FirebaseAuth inside NonCancellable
     * so unmount cannot abort teardown.
     */
    suspend fun signOut() {
        withContext(NonCancellable) {
            try {
                credentialManager.clearCredentialState(ClearCredentialStateRequest())
            } catch (e: Exception) {
                Log.w(TAG, "Failed to clear credential state: ${e.message}")
            } finally {
                try {
                    authProvider()?.signOut()
                } catch (e: Exception) {
                    Log.w(TAG, "Firebase signOut error: ${e.message}")
                }
                _currentSession.value = null
                _lastErrorMessage.value = null
                _authStatus.value = AuthStatus.SIGNED_OUT
            }
        }
    }

    fun dispose() {
        authStateListener?.let { listener ->
            try {
                authProvider()?.removeAuthStateListener(listener)
            } catch (_: Exception) {}
        }
        authStateListener = null
    }

    companion object {
        private const val TAG = "Auth"
    }
}
