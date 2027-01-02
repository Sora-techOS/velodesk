-keepclassmembers class com.velodesk.ayaka.AyakaJsBridge {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class com.velodesk.ayaka.AyakaScheduleWidget { *; }
-keep class com.velodesk.ayaka.AyakaQuickTileService { *; }
-keepattributes JavascriptInterface
-dontwarn android.webkit.**
