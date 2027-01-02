package com.velodesk.ayaka

import android.Manifest
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.TimeUnit

object ReminderScheduler {
    const val CHANNEL_ID = "ayaka_schedule"
    internal const val PREFS_NAME = "ayaka_reminders"
    internal const val KEY_EVENTS_JSON = "events_json"
    internal const val KEY_TASKS_JSON = "tasks_json"
    private const val KEY_ENABLED = "enabled"
    internal const val KEY_SYNC_KEY = "sync_key"
    private const val KEY_BASE_URL = "base_url"
    private const val KEY_LAST_UPDATED_AT = "last_updated_at"
    private const val KEY_ALARM_IDS = "alarm_ids"
    private const val KEY_DISMISSED_IDS = "dismissed_ids"
    const val ACTION_DISMISS_COUNTDOWN = "com.velodesk.ayaka.ACTION_DISMISS_COUNTDOWN"
    private const val WORK_NAME = "ayaka_schedule_sync"
    private val VN_TZ: TimeZone = TimeZone.getTimeZone("Asia/Ho_Chi_Minh")

    internal fun formatRoomBadge(rawLoc: String): String {
        val cleaned = rawLoc.trim()
            .replace(Regex("^(?:phòng|p\\.|room)\\s*", RegexOption.IGNORE_CASE), "")
            .trim()
        return if (cleaned.isNotBlank()) "[$cleaned]" else ""
    }

    fun ensureChannel(context: Context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            val existing = manager.getNotificationChannel(CHANNEL_ID)
            if (existing == null) {
                val ch = NotificationChannel(
                    CHANNEL_ID,
                    "Nhắc lịch học & thi (Ayaka)",
                    NotificationManager.IMPORTANCE_HIGH
                ).apply {
                    description = "Nhắc trước tiết học và lịch thi 30 phút (hoạt động cả khi offline)."
                }
                manager.createNotificationChannel(ch)
            }
        }
    }

    fun isNotificationPermissionGranted(context: Context): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return NotificationManagerCompat.from(context).areNotificationsEnabled()
        }
        return ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.POST_NOTIFICATIONS
        ) == PackageManager.PERMISSION_GRANTED &&
            NotificationManagerCompat.from(context).areNotificationsEnabled()
    }

    fun showNotification(
        context: Context,
        id: Int,
        title: String,
        body: String,
        startMs: Long = 0L,
        location: String = "",
        isExam: Boolean = false
    ) {
        ensureChannel(context)
        if (!isNotificationPermissionGranted(context)) return
        val tapIntent = Intent(context, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP
        }
        val pi = PendingIntent.getActivity(
            context,
            id,
            tapIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val roomBadge = formatRoomBadge(location)
        val displayTitle = if (roomBadge.isNotBlank() && !title.contains(roomBadge)) {
            "$roomBadge $title"
        } else {
            title
        }
        val nowMs = System.currentTimeMillis()
        val builder = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_launcher)
            .setContentTitle(displayTitle)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setCategory(if (isExam) NotificationCompat.CATEGORY_ALARM else NotificationCompat.CATEGORY_EVENT)
            .setAutoCancel(true)
            .setContentIntent(pi)

        if (startMs > nowMs) {
            val remainingMs = startMs - nowMs
            builder
                .setWhen(startMs)
                .setShowWhen(true)
                .setUsesChronometer(true)
                .setChronometerCountDown(true)
                .setOngoing(isExam)
                .setTimeoutAfter(remainingMs + 60_000L)
            val dismissIntent = Intent(context, ReminderDismissReceiver::class.java).apply {
                action = ACTION_DISMISS_COUNTDOWN
                putExtra("notif_id", id)
            }
            val dismissPi = PendingIntent.getBroadcast(
                context,
                id xor 0x3A55,
                dismissIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            builder.addAction(0, "Đã vào phòng", dismissPi)
        }

        try {
            NotificationManagerCompat.from(context).notify(id, builder.build())
        } catch (_: SecurityException) {
            // Permission revoked between check and notify
        }
    }

    internal fun markDismissed(context: Context, id: Int) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val existing = (prefs.getStringSet(KEY_DISMISSED_IDS, emptySet()) ?: emptySet()).toMutableSet()
        existing.add(id.toString())
        val trimmed = if (existing.size > 60) existing.toList().takeLast(60).toSet() else existing
        prefs.edit().putStringSet(KEY_DISMISSED_IDS, trimmed).apply()
    }

    internal fun isDismissed(context: Context, id: Int): Boolean {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        return (prefs.getStringSet(KEY_DISMISSED_IDS, emptySet()) ?: emptySet()).contains(id.toString())
    }

    fun saveAndSchedule(
        context: Context,
        eventsJson: String,
        enabled: Boolean,
        syncKey: String,
        baseUrl: String,
        tasksJson: String? = null
    ) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit()
            .putString(KEY_EVENTS_JSON, eventsJson)
            .putBoolean(KEY_ENABLED, enabled)
            .apply {
                if (tasksJson != null) putString(KEY_TASKS_JSON, tasksJson)
                if (syncKey.isNotBlank()) putString(KEY_SYNC_KEY, syncKey)
                if (baseUrl.isNotBlank()) putString(KEY_BASE_URL, baseUrl)
            }
            .apply()

        rescheduleFromPrefs(context)
        ensurePeriodicSync(context, enabled && syncKey.isNotBlank())
        AyakaScheduleWidget.updateAll(context)
    }

    fun rescheduleFromPrefs(context: Context) {
        ensureChannel(context)
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as AlarmManager

        // Cancel previously armed alarms
        val oldIds = prefs.getStringSet(KEY_ALARM_IDS, emptySet()) ?: emptySet()
        for (rawId in oldIds) {
            val code = rawId.toIntOrNull() ?: continue
            val cancelIntent = Intent(context, ReminderAlarmReceiver::class.java)
            val pi = PendingIntent.getBroadcast(
                context,
                code,
                cancelIntent,
                PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE
            )
            if (pi != null) alarmManager.cancel(pi)
        }

        val enabled = prefs.getBoolean(KEY_ENABLED, true)
        val rawEvents = prefs.getString(KEY_EVENTS_JSON, "[]") ?: "[]"
        if (!enabled) {
            prefs.edit().putStringSet(KEY_ALARM_IDS, emptySet()).apply()
            return
        }

        val events = try { JSONArray(rawEvents) } catch (_: Exception) { JSONArray() }
        val nowMs = System.currentTimeMillis()
        val maxFutureMs = nowMs + TimeUnit.DAYS.toMillis(7)
        val dateFmt = SimpleDateFormat("yyyy-MM-dd", Locale.US).apply { timeZone = VN_TZ }
        val dateTimeFmt = SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.US).apply { timeZone = VN_TZ }
        val armedIds = mutableSetOf<String>()

        for (dayOffset in 0..7) {
            val cal = Calendar.getInstance(VN_TZ).apply {
                timeInMillis = nowMs
                add(Calendar.DAY_OF_YEAR, dayOffset)
            }
            val dayStr = dateFmt.format(cal.time)

            for (i in 0 until events.length()) {
                val ev = events.optJSONObject(i) ?: continue
                if (ev.optBoolean("allDay", false)) continue
                if (!isEventOnDate(ev, dayStr)) continue
                val startStr = ev.optString("start", "").trim()
                if (!startStr.matches(Regex("\\d{2}:\\d{2}"))) continue

                val title = ev.optString("title", "Lịch học").trim()
                val loc = ev.optString("location", "").trim()
                val isExam = ev.optString("category", "") == "exam"
                val leadMinutes = if (isExam) 45L else 30L
                val startMs = try { dateTimeFmt.parse("$dayStr $startStr")?.time } catch (_: Exception) { null } ?: continue
                val triggerMs = startMs - TimeUnit.MINUTES.toMillis(leadMinutes)
                val code = ("${ev.optString("id")}_$dayStr").hashCode() and 0x7fffffff
                val notifTitle = if (isExam) "Sắp thi: $title" else "Sắp tới lịch: $title"
                val notifBody = buildString {
                    append("Bắt đầu lúc $startStr")
                    if (loc.isNotBlank()) append(" · $loc")
                    append(if (isExam) " · Bấm “Đã vào phòng” khi ổn định chỗ ngồi." else " · Chuẩn bị nha cậu!")
                }

                // Live lock-screen countdown if already inside the window (and not dismissed)
                if (nowMs in triggerMs until startMs) {
                    if (!isDismissed(context, code)) {
                        showNotification(context, code, notifTitle, notifBody, startMs, loc, isExam)
                    }
                    continue
                }
                if (triggerMs <= nowMs || triggerMs > maxFutureMs) continue

                val intent = Intent(context, ReminderAlarmReceiver::class.java).apply {
                    putExtra("notif_id", code)
                    putExtra("title", notifTitle)
                    putExtra("body", notifBody)
                    putExtra("start_ms", startMs)
                    putExtra("location", loc)
                    putExtra("is_exam", isExam)
                }
                val pi = PendingIntent.getBroadcast(
                    context,
                    code,
                    intent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                try {
                    val canExact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarmManager.canScheduleExactAlarms()
                    if (canExact) {
                        alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerMs, pi)
                    } else {
                        alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerMs, pi)
                    }
                    armedIds.add(code.toString())
                } catch (_: SecurityException) {
                    alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerMs, pi)
                    armedIds.add(code.toString())
                }
            }
        }

        prefs.edit().putStringSet(KEY_ALARM_IDS, armedIds).apply()
    }

    internal fun isEventOnDate(ev: JSONObject, targetDate: String): Boolean {
        val evDate = ev.optString("date", "").trim()
        if (evDate.isBlank()) return false
        val until = ev.optString("until", "").trim()
        if (until.isNotBlank() && targetDate > until) return false
        if (evDate == targetDate) return true

        val recur = ev.optString("recur", "none")
        if (recur == "none" || recur.isBlank()) return false

        val fmt = SimpleDateFormat("yyyy-MM-dd", Locale.US).apply { timeZone = VN_TZ }
        val startMs = try { fmt.parse(evDate)?.time } catch (_: Exception) { null } ?: return false
        val targetMs = try { fmt.parse(targetDate)?.time } catch (_: Exception) { null } ?: return false
        if (targetMs < startMs) return false

        val interval = ev.optInt("interval", 1).coerceAtLeast(1)
        val diffDays = TimeUnit.MILLISECONDS.toDays(targetMs - startMs)
        val c1 = Calendar.getInstance(VN_TZ).apply { timeInMillis = startMs }
        val c2 = Calendar.getInstance(VN_TZ).apply { timeInMillis = targetMs }
        return when (recur) {
            "daily" -> diffDays % interval == 0L
            "weekly" -> c1.get(Calendar.DAY_OF_WEEK) == c2.get(Calendar.DAY_OF_WEEK) && (diffDays / 7L) % interval == 0L
            "monthly" -> {
                val mDiff = (c2.get(Calendar.YEAR) - c1.get(Calendar.YEAR)) * 12 +
                    (c2.get(Calendar.MONTH) - c1.get(Calendar.MONTH))
                c1.get(Calendar.DAY_OF_MONTH) == c2.get(Calendar.DAY_OF_MONTH) && mDiff % interval == 0
            }
            "yearly" -> {
                c1.get(Calendar.DAY_OF_MONTH) == c2.get(Calendar.DAY_OF_MONTH) &&
                    c1.get(Calendar.MONTH) == c2.get(Calendar.MONTH)
            }
            else -> false
        }
    }

    private fun ensurePeriodicSync(context: Context, active: Boolean) {
        val wm = WorkManager.getInstance(context)
        if (!active) {
            wm.cancelUniqueWork(WORK_NAME)
            return
        }
        val req = PeriodicWorkRequestBuilder<ScheduleSyncWorker>(30, TimeUnit.MINUTES)
            .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
            .build()
        wm.enqueueUniquePeriodicWork(WORK_NAME, ExistingPeriodicWorkPolicy.KEEP, req)
    }

    internal fun readLastUpdatedAt(context: Context): Long {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        return prefs.getLong(KEY_LAST_UPDATED_AT, 0L)
    }

    internal fun saveLastUpdatedAt(context: Context, updatedAt: Long) {
        if (updatedAt <= 0L) return
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putLong(KEY_LAST_UPDATED_AT, updatedAt)
            .apply()
    }

    internal fun readCredentials(context: Context): Pair<String, String> {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val key = prefs.getString(KEY_SYNC_KEY, "") ?: ""
        val base = prefs.getString(KEY_BASE_URL, "https://gkietsosad.pages.dev") ?: "https://gkietsosad.pages.dev"
        return key to base.trimEnd('/')
    }
}

class ReminderAlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val id = intent.getIntExtra("notif_id", (System.currentTimeMillis() % 100000).toInt())
        if (ReminderScheduler.isDismissed(context, id)) return
        val title = intent.getStringExtra("title") ?: "Ayaka Desk"
        val body = intent.getStringExtra("body") ?: "Sắp tới lịch học rồi cậu ơi!"
        val startMs = intent.getLongExtra("start_ms", 0L)
        val location = intent.getStringExtra("location") ?: ""
        val isExam = intent.getBooleanExtra("is_exam", false)
        ReminderScheduler.showNotification(context, id, title, body, startMs, location, isExam)
        AyakaScheduleWidget.updateAll(context)
    }
}

class ReminderDismissReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val id = intent.getIntExtra("notif_id", -1)
        if (id >= 0) {
            ReminderScheduler.markDismissed(context, id)
            NotificationManagerCompat.from(context).cancel(id)
        }
    }
}

class BootCompletedReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
            Intent.ACTION_BOOT_COMPLETED,
            Intent.ACTION_MY_PACKAGE_REPLACED,
            Intent.ACTION_TIME_CHANGED,
            Intent.ACTION_TIMEZONE_CHANGED,
            Intent.ACTION_DATE_CHANGED -> {
                ReminderScheduler.rescheduleFromPrefs(context)
                AyakaScheduleWidget.updateAll(context)
            }
        }
    }
}

class ScheduleSyncWorker(appContext: Context, params: WorkerParameters) : CoroutineWorker(appContext, params) {
    override suspend fun doWork(): Result {
        val (syncKey, baseUrl) = ReminderScheduler.readCredentials(applicationContext)
        if (syncKey.isBlank()) return Result.success()
        val lastUpdatedAt = ReminderScheduler.readLastUpdatedAt(applicationContext)
        val sinceParam = if (lastUpdatedAt > 0L) "&since=$lastUpdatedAt" else ""
        return try {
            val conn = (URL("$baseUrl/api/state?persona=ayaka$sinceParam").openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 5000
                readTimeout = 8000
                setRequestProperty("Authorization", "Bearer $syncKey")
            }
            if (conn.responseCode in 200..299) {
                val text = conn.inputStream.bufferedReader().use { it.readText() }
                val json = JSONObject(text)
                if (json.optBoolean("unchanged", false)) {
                    conn.disconnect()
                    return Result.success()
                }
                val newUpdatedAt = json.optLong("updatedAt", 0L)
                if (newUpdatedAt > 0L) ReminderScheduler.saveLastUpdatedAt(applicationContext, newUpdatedAt)
                val events = json.optJSONArray("events")?.toString() ?: "[]"
                val tasks = json.optJSONArray("tasks")?.toString()
                val prefs = json.optJSONObject("notificationPrefs")
                val enabled = prefs?.optBoolean("webPushEnabled", true) ?: true
                ReminderScheduler.saveAndSchedule(applicationContext, events, enabled, syncKey, baseUrl, tasks)
            }
            conn.disconnect()
            Result.success()
        } catch (_: Exception) {
            Result.retry()
        }
    }
}
