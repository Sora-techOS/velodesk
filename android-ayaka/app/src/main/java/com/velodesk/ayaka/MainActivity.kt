package com.velodesk.ayaka

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlarmManager
import android.app.StatusBarManager
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.Icon
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.PowerManager
import android.provider.MediaStore
import android.provider.OpenableColumns
import android.provider.Settings
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.MimeTypeMap
import android.webkit.ServiceWorkerClient
import android.webkit.ServiceWorkerController
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.FileProvider
import androidx.core.view.WindowCompat
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.File
import java.io.FileInputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

class MainActivity : AppCompatActivity() {

    companion object {
        private const val SITE_HOST = "gkietsosad.pages.dev"
        private const val APP_URL = "https://$SITE_HOST/app"
        private const val NATIVE_SHARED_PREFIX = "/__native_shared__/"
        private const val REQ_POST_NOTIF = 1004
    }

    private lateinit var webView: WebView
    private lateinit var launchOverlay: FrameLayout
    @Volatile private var launchOverlayDismissed = false
    private lateinit var mediaVault: MediaVaultSaver
    private var filePathCallback: ValueCallback<Array<Uri>>? = null
    private var cameraOutputUri: Uri? = null
    private var pendingSharePayload: String? = null
    private var pendingWidgetAction: String? = null
    private var pendingInstallApkFile: File? = null
    @Volatile private var apkDownloadInFlight = false
    private val sharedFilesMap = mutableMapOf<String, Pair<File, String>>()
    private val swrExecutor = Executors.newSingleThreadExecutor()
    private val swrLastRefresh = ConcurrentHashMap<String, Long>()

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val callback = filePathCallback ?: return@registerForActivityResult
        filePathCallback = null
        val uris = mutableListOf<Uri>()
        if (result.resultCode == Activity.RESULT_OK) {
            val data = result.data
            if (data != null) {
                val clip = data.clipData
                if (clip != null && clip.itemCount > 0) {
                    for (i in 0 until clip.itemCount) {
                        clip.getItemAt(i)?.uri?.let { uris.add(it) }
                    }
                } else {
                    data.data?.let { uris.add(it) }
                }
            }
            if (uris.isEmpty()) {
                cameraOutputUri?.let { uris.add(it) }
            }
        }
        cameraOutputUri = null
        callback.onReceiveValue(if (uris.isEmpty()) null else uris.toTypedArray())
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, true)
        @Suppress("DEPRECATION")
        window.statusBarColor = Color.parseColor("#090a0c")
        @Suppress("DEPRECATION")
        window.navigationBarColor = Color.parseColor("#090a0c")

        ReminderScheduler.ensureChannel(this)
        mediaVault = MediaVaultSaver(this)

        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#090a0c"))
            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = true
                allowFileAccess = false
                allowContentAccess = true
                mediaPlaybackRequiresUserGesture = false
                mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                cacheMode = WebSettings.LOAD_DEFAULT
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    offscreenPreRaster = true
                }
                userAgentString = "$userAgentString AyakaDeskNative/3.7.0"
            }
            addJavascriptInterface(
                AyakaJsBridge(
                    activity = this@MainActivity,
                    mediaVault = mediaVault,
                    hasPending = { pendingSharePayload != null },
                    consumePending = {
                        val out = pendingSharePayload
                        pendingSharePayload = null
                        out ?: "null"
                    },
                    consumeWidgetAction = {
                        val out = pendingWidgetAction
                        pendingWidgetAction = null
                        out ?: ""
                    }
                ),
                "AyakaNative"
            )
            webChromeClient = object : WebChromeClient() {
                override fun onShowFileChooser(
                    view: WebView?,
                    callback: ValueCallback<Array<Uri>>?,
                    params: FileChooserParams?
                ): Boolean {
                    filePathCallback?.onReceiveValue(null)
                    filePathCallback = callback

                    val allowMultiple = params?.mode == FileChooserParams.MODE_OPEN_MULTIPLE
                    val acceptTypes = params?.acceptTypes?.filter { it.isNotBlank() } ?: listOf("image/*")
                    val primaryType = if (acceptTypes.any { it.startsWith("image/") }) "image/*" else acceptTypes.first()

                    val pickIntent = Intent(Intent.ACTION_GET_CONTENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = primaryType
                        if (allowMultiple) putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                    }

                    val initialIntents = mutableListOf<Intent>()
                    if (params?.isCaptureEnabled == true || primaryType == "image/*") {
                        try {
                            val camDir = File(cacheDir, "camera").apply { mkdirs() }
                            val camFile = File(camDir, "capture_${System.currentTimeMillis()}.jpg")
                            val uri = FileProvider.getUriForFile(
                                this@MainActivity,
                                "$packageName.fileprovider",
                                camFile
                            )
                            cameraOutputUri = uri
                            initialIntents.add(Intent(MediaStore.ACTION_IMAGE_CAPTURE).apply {
                                putExtra(MediaStore.EXTRA_OUTPUT, uri)
                                addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
                            })
                        } catch (_: Exception) {
                            cameraOutputUri = null
                        }
                    }

                    val chooser = Intent.createChooser(pickIntent, "Chọn ảnh").apply {
                        if (initialIntents.isNotEmpty()) {
                            putExtra(Intent.EXTRA_INITIAL_INTENTS, initialIntents.toTypedArray())
                        }
                    }
                    return try {
                        fileChooserLauncher.launch(chooser)
                        true
                    } catch (_: Exception) {
                        filePathCallback?.onReceiveValue(null)
                        filePathCallback = null
                        false
                    }
                }
            }
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(view: WebView?, request: WebResourceRequest?): WebResourceResponse? {
                    return interceptWebRequest(request)
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    dismissLaunchOverlay()
                }

                override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                    val target = request?.url ?: return false
                    if (target.host == SITE_HOST && (target.path == "/app" || target.path?.startsWith("/app/") == true)) {
                        return false
                    }
                    return try {
                        startActivity(Intent(Intent.ACTION_VIEW, target))
                        true
                    } catch (_: Exception) {
                        false
                    }
                }
            }
        }

        // Prevent WebView ServiceWorker from stalling boot on slow mobile networks
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                ServiceWorkerController.getInstance().setServiceWorkerClient(object : ServiceWorkerClient() {
                    override fun shouldInterceptRequest(request: WebResourceRequest?): WebResourceResponse? {
                        return interceptWebRequest(request)
                    }
                })
            }
        } catch (_: Exception) {}

        val dp = resources.displayMetrics.density
        launchOverlay = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#090a0c"))
            val box = LinearLayout(this@MainActivity).apply {
                orientation = LinearLayout.VERTICAL
                gravity = Gravity.CENTER_HORIZONTAL
                val iconBg = GradientDrawable().apply {
                    shape = GradientDrawable.RECTANGLE
                    cornerRadius = 18f * dp
                    setStroke((1f * dp).toInt().coerceAtLeast(1), Color.parseColor("#24FFFFFF"))
                }
                val icon = ImageView(this@MainActivity).apply {
                    setImageResource(R.drawable.ic_launcher)
                    background = iconBg
                    clipToOutline = true
                    scaleType = ImageView.ScaleType.CENTER_CROP
                }
                addView(icon, LinearLayout.LayoutParams((68f * dp).toInt(), (68f * dp).toInt()))
                val label = TextView(this@MainActivity).apply {
                    text = "Ayaka Desk"
                    setTextColor(Color.parseColor("#A1A7B3"))
                    setTextSize(TypedValue.COMPLEX_UNIT_SP, 12.5f)
                    gravity = Gravity.CENTER
                    setPadding(0, (12f * dp).toInt(), 0, 0)
                }
                addView(label)
            }
            addView(
                box,
                FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.WRAP_CONTENT,
                    ViewGroup.LayoutParams.WRAP_CONTENT,
                    Gravity.CENTER
                )
            )
        }

        val root = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#090a0c"))
            addView(webView, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
            addView(launchOverlay, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        }
        setContentView(root)
        launchOverlay.postDelayed({ dismissLaunchOverlay() }, 1100L)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                webView.evaluateJavascript(
                    "(function(){var o=document.querySelector('.sheet-overlay:not([hidden])');if(o){o.hidden=true;return 'closed';}var d=document.getElementById('chat-drawer');if(d&&!d.hidden){d.hidden=true;return 'closed';}return 'exit';})()"
                ) { res ->
                    if (res == "\"closed\"") return@evaluateJavascript
                    isEnabled = false
                    onBackPressedDispatcher.onBackPressed()
                }
            }
        })

        handleIncomingIntent(intent, notifyJs = false)
        webView.loadUrl(APP_URL)
    }

    private fun interceptWebRequest(req: WebResourceRequest?): WebResourceResponse? {
        if (req == null || req.method != "GET") return null
        val uri = req.url ?: return null
        if (uri.host != SITE_HOST) return null
        val path = uri.path ?: return null

        // 1. Stream native shared files into JS via same-origin synthetic path
        if (path.startsWith(NATIVE_SHARED_PREFIX)) {
            val id = path.removePrefix(NATIVE_SHARED_PREFIX)
            val entry = sharedFilesMap.remove(id) ?: return notFoundResponse()
            val (file, mime) = entry
            if (!file.exists()) return notFoundResponse()
            return WebResourceResponse(
                mime,
                null,
                200,
                "OK",
                mapOf("cache-control" to "no-store"),
                FileInputStream(file)
            )
        }

        // 2. Serve heavy bundled static assets & manifest instantly from APK (0 ms!)
        if (path.startsWith("/images/ayaka-") || path.startsWith("/vendor/katex/") || path == "/manifest.webmanifest") {
            serveBundledAsset(path)?.let { return it }
        }

        // 3. /app shell & /sw.js: 0 ms local SWR cache / bundled APK fallback
        if (path == "/app" || path == "/app/" || path.startsWith("/app/") || path == "/sw.js") {
            return fetchAppWithOfflineFallback(uri.toString(), path)
        }

        return null
    }

    fun dispatchTileResult(code: Int) {
        if (!::webView.isInitialized) return
        webView.post {
            webView.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('ayaka:tile-result',{detail:{code:$code}}));",
                null
            )
        }
    }

    fun dismissLaunchOverlay() {
        if (launchOverlayDismissed) return
        launchOverlayDismissed = true
        runOnUiThread {
            if (!::launchOverlay.isInitialized || launchOverlay.visibility == View.GONE) return@runOnUiThread
            launchOverlay.animate()
                .alpha(0f)
                .setDuration(140L)
                .withEndAction { launchOverlay.visibility = View.GONE }
                .start()
        }
    }

    override fun onPause() {
        AyakaScheduleWidget.updateAll(this)
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        val queued = pendingInstallApkFile
        if (queued != null && queued.exists()) {
            val canInstall = Build.VERSION.SDK_INT < Build.VERSION_CODES.O || packageManager.canRequestPackageInstalls()
            if (canInstall) {
                pendingInstallApkFile = null
                launchApkInstaller(queued)
            }
        }
        ReminderScheduler.rescheduleFromPrefs(this)
        if (::webView.isInitialized) {
            webView.post {
                webView.evaluateJavascript("window.dispatchEvent(new CustomEvent('ayaka:native-resume'));", null)
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIncomingIntent(intent, notifyJs = true)
    }

    private fun handleIncomingIntent(intent: Intent?, notifyJs: Boolean) {
        if (intent == null) return
        val action = intent.action ?: ""
        if (action == AyakaScheduleWidget.ACTION_WIDGET_OPEN || intent.hasExtra(AyakaScheduleWidget.EXTRA_WIDGET_TARGET)) {
            val rawExtra = intent.getStringExtra(AyakaScheduleWidget.EXTRA_WIDGET_TARGET)
            val target = (if (!rawExtra.isNullOrBlank()) rawExtra else intent.data?.lastPathSegment ?: "").take(32)
            if (target.isNotBlank()) {
                pendingWidgetAction = target
                if (notifyJs && ::webView.isInitialized) {
                    webView.post {
                        webView.evaluateJavascript("window.dispatchEvent(new CustomEvent('ayaka:widget-action'));", null)
                    }
                }
            }
            return
        }
        if (action != Intent.ACTION_SEND && action != Intent.ACTION_SEND_MULTIPLE) return

        val sharedDir = File(cacheDir, "shared").apply { mkdirs() }
        pruneOldSharedFiles(sharedDir)

        val uris = mutableListOf<Uri>()
        if (action == Intent.ACTION_SEND) {
            getParcelableUri(intent, Intent.EXTRA_STREAM)?.let { uris.add(it) }
        } else if (action == Intent.ACTION_SEND_MULTIPLE) {
            uris.addAll(getParcelableUriList(intent, Intent.EXTRA_STREAM))
        }

        val filesJson = JSONArray()
        for (uri in uris.take(12)) {
            val copied = copySharedUri(uri, sharedDir) ?: continue
            val (id, file, displayName, mime) = copied
            sharedFilesMap[id] = file to mime
            filesJson.put(
                JSONObject()
                    .put("id", id)
                    .put("name", displayName)
                    .put("mimeType", mime)
            )
        }

        val text = intent.getStringExtra(Intent.EXTRA_TEXT)?.take(1000) ?: ""
        val title = intent.getStringExtra(Intent.EXTRA_SUBJECT)?.take(300) ?: ""
        if (filesJson.length() == 0 && text.isBlank() && title.isBlank()) return

        pendingSharePayload = JSONObject()
            .put("files", filesJson)
            .put("text", text)
            .put("title", title)
            .put("url", "")
            .toString()

        if (notifyJs && ::webView.isInitialized) {
            webView.post {
                webView.evaluateJavascript("window.dispatchEvent(new CustomEvent('ayaka:native-share'));", null)
            }
        }
    }

    private data class CopiedShared(val id: String, val file: File, val name: String, val mime: String)

    private fun copySharedUri(uri: Uri, dir: File): CopiedShared? {
        return try {
            val id = UUID.randomUUID().toString()
            val rawMime = contentResolver.getType(uri) ?: "image/jpeg"
            val displayName = queryDisplayName(uri) ?: "shared_$id.jpg"
            val dest = File(dir, "$id.bin")
            contentResolver.openInputStream(uri)?.use { input ->
                dest.outputStream().use { out -> input.copyTo(out) }
            } ?: return null
            if (dest.length() <= 0L) {
                dest.delete()
                return null
            }
            CopiedShared(id, dest, displayName, rawMime)
        } catch (_: Exception) {
            null
        }
    }

    private fun queryDisplayName(uri: Uri): String? {
        return try {
            contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
                if (c.moveToFirst()) c.getString(0) else null
            }
        } catch (_: Exception) {
            null
        }
    }

    private fun pruneOldSharedFiles(dir: File) {
        val cutoff = System.currentTimeMillis() - 15 * 60 * 1000L
        dir.listFiles()?.forEach { f ->
            if (f.lastModified() < cutoff) f.delete()
        }
    }

    private fun getParcelableUri(intent: Intent, key: String): Uri? {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            intent.getParcelableExtra(key, Uri::class.java)
        } else {
            @Suppress("DEPRECATION")
            intent.getParcelableExtra(key)
        }
    }

    private fun getParcelableUriList(intent: Intent, key: String): List<Uri> {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            intent.getParcelableArrayListExtra(key, Uri::class.java) ?: emptyList()
        } else {
            @Suppress("DEPRECATION")
            intent.getParcelableArrayListExtra(key) ?: emptyList()
        }
    }

    private fun serveBundledAsset(urlPath: String): WebResourceResponse? {
        val cleanPath = when {
            urlPath == "/app" || urlPath == "/app/" -> "public/app/index.html"
            else -> "public/${urlPath.trimStart('/')}"
        }
        return try {
            val stream = assets.open(cleanPath)
            val mime = guessMime(cleanPath)
            WebResourceResponse(mime, if (mime.startsWith("text/") || mime.contains("javascript")) "utf-8" else null, stream)
        } catch (_: Exception) {
            null
        }
    }

    private fun swrRelKey(path: String): String = when {
        path == "/app" || path == "/app/" -> "app/index.html"
        else -> path.trimStart('/')
    }

    private fun refreshSwrInBackground(fullUrl: String, relKey: String) {
        val now = System.currentTimeMillis()
        val prev = swrLastRefresh[relKey] ?: 0L
        if (now - prev < 20_000L) return
        swrLastRefresh[relKey] = now
        swrExecutor.execute {
            try {
                val conn = (URL(fullUrl).openConnection() as HttpURLConnection).apply {
                    connectTimeout = 4000
                    readTimeout = 4000
                    requestMethod = "GET"
                    setRequestProperty("Cache-Control", "no-cache")
                }
                if (conn.responseCode in 200..299) {
                    val bytes = conn.inputStream.use { it.readBytes() }
                    if (bytes.isNotEmpty()) {
                        val cacheDir = File(filesDir, "web_swr_cache")
                        val target = File(cacheDir, relKey)
                        target.parentFile?.mkdirs()
                        val tmp = File(target.parentFile, "${target.name}.tmp")
                        tmp.writeBytes(bytes)
                        tmp.renameTo(target)
                    }
                }
                conn.disconnect()
            } catch (_: Exception) {
                // Keep existing cached/bundled file on flaky mobile networks.
            }
        }
    }

    private fun fetchAppWithOfflineFallback(fullUrl: String, path: String): WebResourceResponse? {
        val relKey = swrRelKey(path)
        val cachedFile = File(File(filesDir, "web_swr_cache"), relKey)
        val mime = guessMime(relKey)
        val encoding = if (mime.startsWith("text/") || mime.contains("javascript")) "utf-8" else null

        if (fullUrl.contains("_swr_reload=1")) {
            try {
                val conn = (URL(fullUrl).openConnection() as HttpURLConnection).apply {
                    connectTimeout = 4000
                    readTimeout = 4000
                    requestMethod = "GET"
                }
                if (conn.responseCode in 200..299) {
                    val bytes = conn.inputStream.use { it.readBytes() }
                    if (bytes.isNotEmpty()) {
                        cachedFile.parentFile?.mkdirs()
                        cachedFile.writeBytes(bytes)
                    }
                    conn.disconnect()
                    return WebResourceResponse(mime, encoding, ByteArrayInputStream(bytes))
                }
                conn.disconnect()
            } catch (_: Exception) {}
        }

        // Stale-While-Revalidate: serve cached or bundled APK shell in 0 ms, refresh silently in background.
        refreshSwrInBackground(fullUrl, relKey)
        if (cachedFile.exists() && cachedFile.length() > 0L) {
            return try {
                WebResourceResponse(mime, encoding, FileInputStream(cachedFile))
            } catch (_: Exception) {
                serveBundledAsset(path)
            }
        }
        serveBundledAsset(path)?.let { return it }

        try {
            val conn = (URL(fullUrl).openConnection() as HttpURLConnection).apply {
                connectTimeout = 3500
                readTimeout = 3500
                requestMethod = "GET"
            }
            if (conn.responseCode in 200..299) {
                val bytes = conn.inputStream.use { it.readBytes() }
                conn.disconnect()
                return WebResourceResponse(mime, encoding, ByteArrayInputStream(bytes))
            }
            conn.disconnect()
        } catch (_: Exception) {}
        return null
    }

    private fun notFoundResponse(): WebResourceResponse =
        WebResourceResponse("text/plain", "utf-8", 404, "Not Found", emptyMap(), ByteArrayInputStream(ByteArray(0)))

    private fun guessMime(path: String): String {
        val ext = path.substringAfterLast('.', "").lowercase()
        return when (ext) {
            "html" -> "text/html"
            "css" -> "text/css"
            "js", "mjs" -> "application/javascript"
            "json", "webmanifest" -> "application/json"
            "png" -> "image/png"
            "jpg", "jpeg" -> "image/jpeg"
            "webp" -> "image/webp"
            "woff2" -> "font/woff2"
            "woff" -> "font/woff"
            "ttf" -> "font/ttf"
            else -> MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext) ?: "application/octet-stream"
        }
    }

    fun requestNotifPermission(): Boolean {
        if (ReminderScheduler.isNotificationPermissionGranted(this)) return true
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.POST_NOTIFICATIONS), REQ_POST_NOTIF)
        }
        return ReminderScheduler.isNotificationPermissionGranted(this)
    }

    private fun emitApkProgress(stage: String, pct: Int = 0, error: String = "") {
        val payload = JSONObject()
            .put("stage", stage)
            .put("percent", pct)
            .put("error", error)
            .toString()
        runOnUiThread {
            if (::webView.isInitialized) {
                webView.evaluateJavascript("window.dispatchEvent(new CustomEvent('ayaka:apk-update',{detail:$payload}));", null)
            }
        }
    }

    private fun launchApkInstaller(apkFile: File) {
        try {
            val uri = FileProvider.getUriForFile(this, "$packageName.fileprovider", apkFile)
            val installIntent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            startActivity(installIntent)
            emitApkProgress("installing", 100)
        } catch (e: Exception) {
            emitApkProgress("error", 0, e.message ?: "Không mở được trình cài đặt Android.")
        }
    }

    fun downloadAndInstallUpdate(rawUrl: String) {
        if (apkDownloadInFlight) return
        val safeUrl = rawUrl.trim()
        if (!safeUrl.startsWith("https://")) {
            emitApkProgress("error", 0, "Địa chỉ tải APK không hợp lệ.")
            return
        }
        apkDownloadInFlight = true
        emitApkProgress("downloading", 1)
        Thread {
            try {
                var currentUrl = safeUrl
                var conn: HttpURLConnection? = null
                for (i in 0..5) {
                    val c = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
                        connectTimeout = 8000
                        readTimeout = 20000
                        instanceFollowRedirects = false
                        requestMethod = "GET"
                        setRequestProperty("User-Agent", "AyakaDeskNative/3.7.0")
                    }
                    val code = c.responseCode
                    if (code in listOf(301, 302, 303, 307, 308)) {
                        val loc = c.getHeaderField("Location")
                        c.disconnect()
                        if (loc.isNullOrBlank()) throw IllegalStateException("Redirect thiếu Location")
                        currentUrl = URL(URL(currentUrl), loc).toString()
                        continue
                    }
                    conn = c
                    break
                }
                val activeConn = conn ?: throw IllegalStateException("Quá nhiều chuyển hướng khi tải APK.")
                if (activeConn.responseCode !in 200..299) {
                    val code = activeConn.responseCode
                    activeConn.disconnect()
                    throw IllegalStateException("Máy chủ trả mã HTTP $code.")
                }

                val totalBytes = activeConn.contentLengthLong
                val updatesDir = File(cacheDir, "updates").apply { mkdirs() }
                val tmpFile = File(updatesDir, "AyakaDesk-update.apk.tmp")
                val outFile = File(updatesDir, "AyakaDesk.apk")
                if (tmpFile.exists()) tmpFile.delete()

                var copied = 0L
                var lastPct = -1
                activeConn.inputStream.use { input ->
                    tmpFile.outputStream().use { output ->
                        val buf = ByteArray(16 * 1024)
                        while (true) {
                            val n = input.read(buf)
                            if (n < 0) break
                            output.write(buf, 0, n)
                            copied += n
                            if (totalBytes > 0L) {
                                val pct = ((copied * 100L) / totalBytes).toInt().coerceIn(1, 99)
                                if (pct != lastPct) {
                                    lastPct = pct
                                    emitApkProgress("downloading", pct)
                                }
                            }
                        }
                    }
                }
                activeConn.disconnect()
                if (copied < 500_000L) {
                    tmpFile.delete()
                    throw IllegalStateException("File APK tải về chưa đầy đủ (${copied} bytes).")
                }
                if (outFile.exists()) outFile.delete()
                if (!tmpFile.renameTo(outFile)) {
                    tmpFile.copyTo(outFile, overwrite = true)
                    tmpFile.delete()
                }

                runOnUiThread {
                    val needsPerm = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !packageManager.canRequestPackageInstalls()
                    if (needsPerm) {
                        pendingInstallApkFile = outFile
                        emitApkProgress("permission", 100)
                        try {
                            val permIntent = Intent(
                                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                Uri.parse("package:$packageName")
                            ).apply { addFlags(Intent.FLAG_ACTIVITY_NEW_TASK) }
                            startActivity(permIntent)
                        } catch (e: Exception) {
                            emitApkProgress("error", 0, e.message ?: "Vui lòng bật quyền cài ứng dụng từ Ayaka Desk.")
                        }
                    } else {
                        launchApkInstaller(outFile)
                    }
                }
            } catch (e: Exception) {
                emitApkProgress("error", 0, e.message ?: "Không tải được bản cập nhật APK.")
            } finally {
                apkDownloadInFlight = false
            }
        }.start()
    }

    override fun onDestroy() {
        webView.destroy()
        super.onDestroy()
    }
}

class AyakaJsBridge(
    private val activity: MainActivity,
    private val mediaVault: MediaVaultSaver,
    private val hasPending: () -> Boolean,
    private val consumePending: () -> String,
    private val consumeWidgetAction: () -> String
) {
    @JavascriptInterface
    fun isNativeApp(): Boolean = true

    @JavascriptInterface
    fun getNativeVersion(): String = "3.8.0"

    @JavascriptInterface
    fun markAppInteractive() {
        activity.dismissLaunchOverlay()
    }

    @JavascriptInterface
    fun consumeWidgetCompletedTasks(): String = AyakaScheduleWidget.consumeCompletedQueue(activity)

    @JavascriptInterface
    fun getAlarmArmorStatus(): String {
        val notifGranted = ReminderScheduler.isNotificationPermissionGranted(activity)
        val exactGranted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            try {
                (activity.getSystemService(Context.ALARM_SERVICE) as AlarmManager).canScheduleExactAlarms()
            } catch (_: Exception) {
                true
            }
        } else {
            true
        }
        val batteryUnrestricted = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            try {
                (activity.getSystemService(Context.POWER_SERVICE) as PowerManager).isIgnoringBatteryOptimizations(activity.packageName)
            } catch (_: Exception) {
                false
            }
        } else {
            true
        }
        return JSONObject()
            .put("notifGranted", notifGranted)
            .put("exactAlarmGranted", exactGranted)
            .put("batteryUnrestricted", batteryUnrestricted)
            .toString()
    }

    @JavascriptInterface
    fun openExactAlarmSettings(): Boolean {
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val i = Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:${activity.packageName}")).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                activity.startActivity(i)
            }
            true
        } catch (_: Exception) {
            false
        }
    }

    @JavascriptInterface
    fun requestBatteryUnrestricted(): Boolean {
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                val i = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:${activity.packageName}")).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                activity.startActivity(i)
                true
            } else {
                true
            }
        } catch (_: Exception) {
            try {
                activity.startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                })
                true
            } catch (_: Exception) {
                false
            }
        }
    }

    @JavascriptInterface
    fun downloadAndInstallApk(apkUrl: String) {
        activity.downloadAndInstallUpdate(apkUrl)
    }

    @JavascriptInterface
    fun consumePendingWidgetAction(): String = consumeWidgetAction()

    @JavascriptInterface
    fun canPinHomeWidget(): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false
        return try {
            AppWidgetManager.getInstance(activity).isRequestPinAppWidgetSupported
        } catch (_: Exception) {
            false
        }
    }

    @JavascriptInterface
    fun requestPinHomeWidget(): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false
        return try {
            val mgr = AppWidgetManager.getInstance(activity)
            if (!mgr.isRequestPinAppWidgetSupported) return false
            val provider = ComponentName(activity, AyakaScheduleWidget::class.java)
            mgr.requestPinAppWidget(provider, null, null)
        } catch (_: Exception) {
            false
        }
    }

    @JavascriptInterface
    fun requestAddQuickTile(): String {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return "unsupported"
        return try {
            val sbm = activity.getSystemService(StatusBarManager::class.java) ?: return "unsupported"
            val component = ComponentName(activity, AyakaQuickTileService::class.java)
            val label = activity.getString(R.string.tile_quick_drop_label)
            val icon = Icon.createWithResource(activity, R.drawable.ic_tile_bolt)
            activity.runOnUiThread {
                sbm.requestAddTileService(
                    component,
                    label,
                    icon,
                    activity.mainExecutor
                ) { code ->
                    activity.runOnUiThread {
                        activity.dispatchTileResult(code)
                    }
                }
            }
            "prompted"
        } catch (_: Exception) {
            "error"
        }
    }

    @JavascriptInterface
    fun getInstalledWidgetCount(): Int = AyakaScheduleWidget.getInstalledCount(activity)

    @JavascriptInterface
    fun hasPendingShares(): Boolean = hasPending()

    @JavascriptInterface
    fun consumePendingShares(): String = consumePending()

    @JavascriptInterface
    fun beginMediaSave(fileName: String, mimeType: String): String = mediaVault.beginSave(fileName, mimeType)

    @JavascriptInterface
    fun appendMediaChunk(saveId: String, base64Chunk: String): Boolean = mediaVault.appendChunk(saveId, base64Chunk)

    @JavascriptInterface
    fun finishMediaSave(saveId: String): String = mediaVault.finishSave(saveId)

    @JavascriptInterface
    fun cancelMediaSave(saveId: String) = mediaVault.cancelSave(saveId)

    @JavascriptInterface
    fun getNotificationStatus(): String {
        val granted = ReminderScheduler.isNotificationPermissionGranted(activity)
        return JSONObject().put("granted", granted).toString()
    }

    @JavascriptInterface
    fun requestNotificationPermission(): Boolean = activity.requestNotifPermission()

    @JavascriptInterface
    fun sendTestNotification(): Boolean {
        if (!ReminderScheduler.isNotificationPermissionGranted(activity)) {
            activity.requestNotifPermission()
            return false
        }
        ReminderScheduler.showNotification(
            activity,
            9001,
            "Ayaka Desk · Thông báo thử",
            "Nhắc lịch gốc Android đã sẵn sàng — kêu đúng giờ cả khi mất mạng nha cậu!"
        )
        return true
    }

    @JavascriptInterface
    fun syncScheduleAlarms(eventsJson: String, enabled: Boolean, syncKey: String, baseUrl: String) {
        ReminderScheduler.saveAndSchedule(activity, eventsJson, enabled, syncKey, baseUrl)
    }

    @JavascriptInterface
    fun syncWidgetSnapshot(eventsJson: String, tasksJson: String, enabled: Boolean, syncKey: String, baseUrl: String) {
        ReminderScheduler.saveAndSchedule(activity, eventsJson, enabled, syncKey, baseUrl, tasksJson)
    }
}
