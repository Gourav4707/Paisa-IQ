package com.example.data.auth

import android.content.Context
import android.content.SharedPreferences
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Abstraction for session token persistence so production code uses Android Keystore
 * AES-256-GCM encryption while unit tests can supply an in-memory double.
 */
interface TokenStorage {
    fun getString(key: String, defaultValue: String? = null): String?
    fun getLong(key: String, defaultValue: Long = 0L): Long
    fun getBoolean(key: String, defaultValue: Boolean = false): Boolean
    fun edit(block: TokenEditor.() -> Unit)
    fun clear()
}

interface TokenEditor {
    fun putString(key: String, value: String?): TokenEditor
    fun putLong(key: String, value: Long): TokenEditor
    fun putBoolean(key: String, value: Boolean): TokenEditor
    fun remove(key: String): TokenEditor
    fun clear(): TokenEditor
}

/**
 * Stores Supabase session tokens encrypted with an Android Keystore-backed AES-256-GCM key.
 * Automatically migrates and deletes legacy plaintext preferences on first run.
 */
class SecureTokenStorage(private val context: Context) : TokenStorage {

    companion object {
        private const val KEYSTORE_PROVIDER = "AndroidKeyStore"
        private const val KEY_ALIAS = "paisaiq_auth_session_aes_key"
        private const val TRANSFORMATION = "AES/GCM/NoPadding"
        private const val GCM_TAG_BITS = 128
        private const val ENCRYPTED_PREFS_NAME = "paisaiq_encrypted_auth_prefs"
        private const val LEGACY_PREFS_NAME = "bindora_supabase_secure_prefs"
        private const val CIPHER_PREFIX = "enc_v1:"
        private const val SEPARATOR = ":"

        private val LEGACY_STRING_KEYS = listOf(
            "access_token",
            "refresh_token",
            "user_id",
            "user_email",
            "user_name",
            "user_avatar",
            "auth_provider"
        )
        private val LEGACY_LONG_KEYS = listOf("expires_at_millis")
        private val LEGACY_BOOLEAN_KEYS = listOf("onboarding_completed")
    }

    private val encryptedPrefs: SharedPreferences =
        context.getSharedPreferences(ENCRYPTED_PREFS_NAME, Context.MODE_PRIVATE)

    // Volatile in-memory fallback used ONLY when AndroidKeyStore is unavailable on a device/emulator.
    // Plaintext tokens are NEVER written to SharedPreferences or disk.
    private val volatileFallback = mutableMapOf<String, String>()
    @Volatile
    private var usingVolatileFallback: Boolean = false

    init {
        migrateAndDeleteLegacyPrefs()
    }

    private fun getOrCreateKey(): SecretKey {
        val keyStore = KeyStore.getInstance(KEYSTORE_PROVIDER).apply { load(null) }
        val existing = keyStore.getEntry(KEY_ALIAS, null) as? KeyStore.SecretKeyEntry
        if (existing != null) {
            return existing.secretKey
        }

        val keyGenerator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE_PROVIDER)
        val spec = KeyGenParameterSpec.Builder(
            KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .setRandomizedEncryptionRequired(true)
            .build()
        keyGenerator.init(spec)
        return keyGenerator.generateKey()
    }

    private fun encryptOrNull(plainText: String): String? {
        return try {
            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey())
            val iv = cipher.iv
            val cipherBytes = cipher.doFinal(plainText.toByteArray(Charsets.UTF_8))
            val ivB64 = Base64.encodeToString(iv, Base64.NO_WRAP)
            val dataB64 = Base64.encodeToString(cipherBytes, Base64.NO_WRAP)
            "$CIPHER_PREFIX$ivB64$SEPARATOR$dataB64"
        } catch (_: Exception) {
            usingVolatileFallback = true
            null
        }
    }

    private fun decrypt(storedValue: String): String? {
        if (!storedValue.startsWith(CIPHER_PREFIX)) {
            return null
        }
        return try {
            val payload = storedValue.removePrefix(CIPHER_PREFIX)
            val parts = payload.split(SEPARATOR, limit = 2)
            if (parts.size != 2) return null
            val iv = Base64.decode(parts[0], Base64.NO_WRAP)
            val cipherBytes = Base64.decode(parts[1], Base64.NO_WRAP)
            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(Cipher.DECRYPT_MODE, getOrCreateKey(), GCMParameterSpec(GCM_TAG_BITS, iv))
            String(cipher.doFinal(cipherBytes), Charsets.UTF_8)
        } catch (_: Exception) {
            null
        }
    }

    private fun migrateAndDeleteLegacyPrefs() {
        try {
            val legacyPrefs = context.getSharedPreferences(LEGACY_PREFS_NAME, Context.MODE_PRIVATE)
            val allEntries = legacyPrefs.all
            if (allEntries.isNotEmpty()) {
                try {
                    edit {
                        for (key in LEGACY_STRING_KEYS) {
                            val value = legacyPrefs.getString(key, null)
                            if (!value.isNullOrEmpty() && encryptedPrefs.getString(key, null) == null) {
                                putString(key, value)
                            }
                        }
                        for (key in LEGACY_LONG_KEYS) {
                            if (legacyPrefs.contains(key) && !encryptedPrefs.contains(key)) {
                                putLong(key, legacyPrefs.getLong(key, 0L))
                            }
                        }
                        for (key in LEGACY_BOOLEAN_KEYS) {
                            if (legacyPrefs.contains(key) && !encryptedPrefs.contains(key)) {
                                putBoolean(key, legacyPrefs.getBoolean(key, false))
                            }
                        }
                    }
                } catch (_: Exception) {
                    // Fail closed: do not persist plaintext tokens if Keystore encryption is unavailable.
                }
            }
            legacyPrefs.edit().clear().commit()
            context.deleteSharedPreferences(LEGACY_PREFS_NAME)
        } catch (_: Exception) {
            // Safe guard for restricted environments
        }
    }

    private fun readValue(key: String): String? {
        synchronized(volatileFallback) {
            volatileFallback[key]?.let { return it }
        }
        val raw = encryptedPrefs.getString(key, null) ?: return null
        return decrypt(raw)
    }

    override fun getString(key: String, defaultValue: String?): String? {
        return readValue(key) ?: defaultValue
    }

    override fun getLong(key: String, defaultValue: Long): Long {
        return readValue(key)?.toLongOrNull() ?: defaultValue
    }

    override fun getBoolean(key: String, defaultValue: Boolean): Boolean {
        return readValue(key)?.toBooleanStrictOrNull() ?: defaultValue
    }

    override fun edit(block: TokenEditor.() -> Unit) {
        val editor = encryptedPrefs.edit()
        val wrapper = object : TokenEditor {
            override fun putString(key: String, value: String?): TokenEditor {
                if (value == null) {
                    synchronized(volatileFallback) { volatileFallback.remove(key) }
                    editor.remove(key)
                } else {
                    val encrypted = encryptOrNull(value)
                    if (encrypted != null) {
                        synchronized(volatileFallback) { volatileFallback.remove(key) }
                        editor.putString(key, encrypted)
                    } else {
                        synchronized(volatileFallback) { volatileFallback[key] = value }
                        editor.remove(key)
                    }
                }
                return this
            }

            override fun putLong(key: String, value: Long): TokenEditor {
                return putString(key, value.toString())
            }

            override fun putBoolean(key: String, value: Boolean): TokenEditor {
                return putString(key, value.toString())
            }

            override fun remove(key: String): TokenEditor {
                synchronized(volatileFallback) { volatileFallback.remove(key) }
                editor.remove(key)
                return this
            }

            override fun clear(): TokenEditor {
                synchronized(volatileFallback) { volatileFallback.clear() }
                editor.clear()
                return this
            }
        }
        wrapper.block()
        editor.apply()
    }

    override fun clear() {
        synchronized(volatileFallback) { volatileFallback.clear() }
        encryptedPrefs.edit().clear().apply()
    }

    fun isUsingVolatileFallback(): Boolean = usingVolatileFallback
}
