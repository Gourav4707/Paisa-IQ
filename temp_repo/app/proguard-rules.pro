# PaisaIQ ProGuard / R8 Rules
-keepattributes SourceFile,LineNumberTable,*Annotation*,Signature,EnclosingMethod,InnerClasses

# Room Database keep rules
-keep class androidx.room.** { *; }
-keep class * extends androidx.room.RoomDatabase
-dontwarn androidx.room.paging.**

# Keep Room Entities, DAOs, and Auth/Subscription models
-keep class com.example.data.model.** { *; }
-keep class com.example.data.dao.** { *; }
-keep class com.example.data.auth.SupabaseSession { *; }
-keep class com.example.data.auth.SupabaseUser { *; }
-keep class com.example.data.auth.AuthStatus { *; }
-keep class com.example.data.auth.AuthResult** { *; }

# Keep NotificationListenerService component
-keep public class com.example.data.ingestion.PaymentNotificationListenerService {
    public <init>();
    public void onNotificationPosted(...);
    public void onDestroy();
}

# Keep ViewModels
-keepclassmembers class * extends androidx.lifecycle.ViewModel {
    <init>(...);
}

# OkHttp & Okio
-dontwarn okhttp3.**
-dontwarn okio.**
-dontwarn javax.annotation.**
-dontwarn org.conscrypt.**
-dontwarn org.openjsse.**
-dontwarn org.bouncycastle.**

# org.json
-keep class org.json.** { *; }
