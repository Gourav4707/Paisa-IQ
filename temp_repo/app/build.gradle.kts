import com.google.gms.googleservices.GoogleServicesPlugin.MissingGoogleServicesStrategy
import java.util.Properties

plugins {
  alias(libs.plugins.android.application)
  alias(libs.plugins.kotlin.compose)
  alias(libs.plugins.google.devtools.ksp)
  alias(libs.plugins.secrets)
  alias(libs.plugins.google.services)
}

android {
  namespace = "com.example"
  compileSdk { version = release(36) { minorApiLevel = 1 } }

  defaultConfig {
    applicationId = "com.aistudio.studentfinance.sfmexp"
    minSdk = 24
    targetSdk = 36
    versionCode = 1
    versionName = "1.0"

    testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"

    val envProps = Properties().apply {
      val envFile = rootProject.file(".env")
      if (envFile.exists()) envFile.inputStream().use { load(it) }
    }
    fun envVal(name: String): String =
      (envProps.getProperty(name) ?: System.getenv(name) ?: "").trim()

    val billingApiUrl = envVal("BILLING_API_BASE_URL").replace("\"", "\\\"")
    val webBillingUrl = envVal("WEB_BILLING_URL").replace("\"", "\\\"")
    val razorpayPublicKey = envVal("RAZORPAY_PUBLIC_KEY_ID").replace("\"", "\\\"")
    val directRzpEnabled = envVal("DIRECT_RAZORPAY_CHECKOUT_ENABLED").equals("true", ignoreCase = true)

    buildConfigField("String", "BILLING_API_BASE_URL", "\"$billingApiUrl\"")
    buildConfigField("String", "WEB_BILLING_URL", "\"$webBillingUrl\"")
    buildConfigField("String", "RAZORPAY_PUBLIC_KEY_ID", "\"$razorpayPublicKey\"")
    buildConfigField("boolean", "DIRECT_RAZORPAY_CHECKOUT_ENABLED", directRzpEnabled.toString())
  }

  // Do not remove or modify these signingConfigs. They are necessary for building, installing,
  // and updating Android apps in AI Studio.
  signingConfigs {
    create("release") {
      val keystorePath = System.getenv("KEYSTORE_PATH") ?: "${rootDir}/my-upload-key.jks"
      storeFile = file(keystorePath)
      storePassword = System.getenv("STORE_PASSWORD")
      keyAlias = "upload"
      keyPassword = System.getenv("KEY_PASSWORD")
    }
    create("debugConfig") {
      storeFile = file("${rootDir}/debug.keystore")
      storePassword = "android"
      keyAlias = "androiddebugkey"
      keyPassword = "android"
    }
  }

  buildTypes {
    release {
      isCrunchPngs = false
      isMinifyEnabled = true
      isShrinkResources = true
      proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
      // Do not remove or modify this signingConfig assignment. It is necessary for Android apps in
      // AI Studio.
      signingConfig = signingConfigs.getByName("release")
    }
    debug {
      // Do not remove or modify this signingConfig assignment. It is necessary for Android apps in
      // AI Studio.
      signingConfig = signingConfigs.getByName("debugConfig")
    }
  }
  compileOptions {
    sourceCompatibility = JavaVersion.VERSION_11
    targetCompatibility = JavaVersion.VERSION_11
  }
  buildFeatures {
    compose = true
    buildConfig = true
  }
  testOptions { unitTests { isIncludeAndroidResources = true } }
  dependenciesInfo {
    includeInApk = false
    includeInBundle = true
  }
}

// Configure the Secrets Gradle Plugin to use .env and .env.example files
// to match the convention used in Web projects.
secrets {
  propertiesFileName = ".env"
  defaultPropertiesFileName = ".env.example"
  ignoreList.add("FIREBASE_APPCHECK_DEBUG_TOKEN")
  ignoreList.add("BILLING_API_BASE_URL")
  ignoreList.add("WEB_BILLING_URL")
  ignoreList.add("RAZORPAY_PUBLIC_KEY_ID")
  ignoreList.add("DIRECT_RAZORPAY_CHECKOUT_ENABLED")
}

googleServices { missingGoogleServicesStrategy = MissingGoogleServicesStrategy.WARN }

// Fail release builds if Supabase credentials are missing or still placeholders.
val verifyReleaseSupabaseConfig = tasks.register("verifyReleaseSupabaseConfig") {
  doLast {
    val envFile = rootProject.file(".env")
    val props = Properties()
    if (envFile.exists()) {
      envFile.inputStream().use { stream -> props.load(stream) }
    }
    val supabaseUrl = (props.getProperty("SUPABASE_URL") ?: System.getenv("SUPABASE_URL") ?: "").trim()
    val supabaseAnonKey = (props.getProperty("SUPABASE_ANON_KEY") ?: System.getenv("SUPABASE_ANON_KEY") ?: "").trim()
    if (supabaseUrl.isBlank() ||
      supabaseUrl.contains("placeholder.supabase.co") ||
      !supabaseUrl.startsWith("https://") ||
      supabaseAnonKey.isBlank() ||
      supabaseAnonKey == "placeholder-anon-key"
    ) {
      throw GradleException(
        "Release build blocked: SUPABASE_URL and SUPABASE_ANON_KEY must be set to real HTTPS production values in .env or environment variables."
      )
    }
  }
}

tasks.matching {
  it.name.contains("assembleRelease", ignoreCase = true) ||
    it.name.contains("bundleRelease", ignoreCase = true)
}.configureEach {
  dependsOn(verifyReleaseSupabaseConfig)
}

dependencies {
  implementation(platform(libs.androidx.compose.bom))
  implementation(libs.androidx.activity.compose)
  implementation(libs.androidx.compose.material.icons.core)
  implementation(libs.androidx.compose.material.icons.extended)
  implementation(libs.androidx.compose.material3)
  implementation(libs.androidx.compose.ui)
  implementation(libs.androidx.compose.ui.graphics)
  implementation(libs.androidx.compose.ui.tooling.preview)
  implementation(libs.androidx.core.ktx)
  implementation(libs.androidx.lifecycle.runtime.compose)
  implementation(libs.androidx.lifecycle.runtime.ktx)
  implementation(libs.androidx.lifecycle.viewmodel.compose)
  implementation(libs.androidx.room.ktx)
  implementation(libs.androidx.room.runtime)
  implementation(libs.kotlinx.coroutines.android)
  implementation(libs.kotlinx.coroutines.core)
  implementation(libs.okhttp)
  implementation(platform(libs.firebase.bom))
  implementation(libs.firebase.ai)
  implementation(libs.firebase.appcheck.recaptcha)
  implementation(libs.firebase.appcheck.debug)
  implementation(libs.firebase.auth)
  implementation(libs.firebase.firestore)
  implementation(libs.androidx.credentials)
  implementation(libs.androidx.credentials.play.services)
  implementation(libs.googleid)
  testImplementation(libs.androidx.compose.ui.test.junit4)
  testImplementation(libs.androidx.core)
  testImplementation(libs.androidx.junit)
  testImplementation(libs.junit)
  testImplementation(libs.kotlinx.coroutines.test)
  testImplementation(libs.robolectric)
  androidTestImplementation(platform(libs.androidx.compose.bom))
  androidTestImplementation(libs.androidx.compose.ui.test.junit4)
  androidTestImplementation(libs.androidx.espresso.core)
  androidTestImplementation(libs.androidx.junit)
  androidTestImplementation(libs.androidx.runner)
  debugImplementation(libs.androidx.compose.ui.test.manifest)
  debugImplementation(libs.androidx.compose.ui.tooling)
  "ksp"(libs.androidx.room.compiler)
}
