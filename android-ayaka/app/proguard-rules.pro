-keepclassmembers class com.velodesk.ayaka.AyakaJsBridge {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class com.velodesk.ayaka.AyakaScheduleWidget { *; }
-keepattributes JavascriptInterface
-dontwarn android.webkit.**
