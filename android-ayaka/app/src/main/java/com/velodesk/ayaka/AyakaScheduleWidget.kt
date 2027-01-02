package com.velodesk.ayaka

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews
import org.json.JSONArray
import org.json.JSONObject
import java.text.Normalizer
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.TimeUnit

class AyakaScheduleWidget : AppWidgetProvider() {

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        for (appWidgetId in appWidgetIds) {
            val options = appWidgetManager.getAppWidgetOptions(appWidgetId)
            val views = buildViews(context, options)
            appWidgetManager.updateAppWidget(appWidgetId, views)
        }
    }

    override fun onAppWidgetOptionsChanged(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetId: Int,
        newOptions: Bundle
    ) {
        super.onAppWidgetOptionsChanged(context, appWidgetManager, appWidgetId, newOptions)
        appWidgetManager.updateAppWidget(appWidgetId, buildViews(context, newOptions))
    }

    companion object {
        const val ACTION_WIDGET_OPEN = "com.velodesk.ayaka.WIDGET_OPEN"
        const val EXTRA_WIDGET_TARGET = "widget_target"
        private val VN_TZ: TimeZone = TimeZone.getTimeZone("Asia/Ho_Chi_Minh")
        private val EXAM_WORD_REGEX = Regex("(?:^|[^a-z0-9])(?:thi|kiem tra|midterm|final|van dap)(?=$|[^a-z0-9])")

        fun updateAll(context: Context) {
            try {
                val appContext = context.applicationContext
                val mgr = AppWidgetManager.getInstance(appContext)
                val ids = mgr.getAppWidgetIds(ComponentName(appContext, AyakaScheduleWidget::class.java))
                if (ids == null || ids.isEmpty()) return
                for (id in ids) {
                    val options = mgr.getAppWidgetOptions(id)
                    mgr.updateAppWidget(id, buildViews(appContext, options))
                }
            } catch (_: Exception) {
                // Keep launcher safe if widget host is unavailable during early boot.
            }
        }

        fun getInstalledCount(context: Context): Int {
            return try {
                val mgr = AppWidgetManager.getInstance(context.applicationContext)
                mgr.getAppWidgetIds(ComponentName(context.applicationContext, AyakaScheduleWidget::class.java))?.size ?: 0
            } catch (_: Exception) {
                0
            }
        }

        private data class UpcomingExam(
            val title: String,
            val date: String,
            val start: String,
            val location: String,
            val daysLeft: Int
        )

        private fun foldVi(raw: String): String {
            val lower = raw.lowercase(Locale.US).replace('đ', 'd')
            val norm = Normalizer.normalize(lower, Normalizer.Form.NFD)
            return norm.replace(Regex("\\p{M}+"), "")
        }

        private fun isExamEvent(ev: JSONObject): Boolean {
            if (ev.optString("category", "") == "exam") return true
            val title = foldVi(ev.optString("title", ""))
            return EXAM_WORD_REGEX.containsMatchIn(title)
        }

        private fun parseTimeMins(hhmm: String): Int? {
            val parts = hhmm.trim().split(":")
            if (parts.size != 2) return null
            val h = parts[0].toIntOrNull() ?: return null
            val m = parts[1].toIntOrNull() ?: return null
            if (h !in 0..23 || m !in 0..59) return null
            return h * 60 + m
        }

        private fun daysBetween(fromDate: String, toDate: String): Int {
            val fmt = SimpleDateFormat("yyyy-MM-dd", Locale.US).apply { timeZone = VN_TZ }
            val a = try { fmt.parse(fromDate)?.time } catch (_: Exception) { null } ?: return -1
            val b = try { fmt.parse(toDate)?.time } catch (_: Exception) { null } ?: return -1
            return TimeUnit.MILLISECONDS.toDays(b - a).toInt()
        }

        private fun formatShortDate(yyyyMmDd: String): String {
            val parts = yyyyMmDd.split("-")
            return if (parts.size == 3) "${parts[2]}/${parts[1]}" else yyyyMmDd
        }

        private fun vnDowLabel(dayOfWeek: Int): String = when (dayOfWeek) {
            Calendar.MONDAY -> "T2"
            Calendar.TUESDAY -> "T3"
            Calendar.WEDNESDAY -> "T4"
            Calendar.THURSDAY -> "T5"
            Calendar.FRIDAY -> "T6"
            Calendar.SATURDAY -> "T7"
            else -> "CN"
        }

        private fun sortEvents(list: MutableList<JSONObject>) {
            list.sortWith { a, b ->
                val adA = a.optBoolean("allDay", false)
                val adB = b.optBoolean("allDay", false)
                when {
                    adA && !adB -> -1
                    !adA && adB -> 1
                    else -> a.optString("start", "").compareTo(b.optString("start", ""))
                }
            }
        }

        private fun formatTimeSpan(ev: JSONObject): String {
            if (ev.optBoolean("allDay", false)) return "Cả ngày"
            val s = ev.optString("start", "").trim()
            val e = ev.optString("end", "").trim()
            return if (s.isNotBlank() && e.isNotBlank()) "$s–$e" else s
        }

        private fun makeActionIntent(context: Context, target: String, requestCode: Int): PendingIntent {
            val intent = Intent(context, MainActivity::class.java).apply {
                action = ACTION_WIDGET_OPEN
                data = Uri.parse("ayakadesk://widget/$target")
                putExtra(EXTRA_WIDGET_TARGET, target)
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            return PendingIntent.getActivity(
                context,
                requestCode,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
        }

        private fun buildViews(context: Context, options: Bundle?): RemoteViews {
            val views = RemoteViews(context.packageName, R.layout.widget_ayaka_schedule)
            val prefs = context.getSharedPreferences(ReminderScheduler.PREFS_NAME, Context.MODE_PRIVATE)
            val syncKey = prefs.getString(ReminderScheduler.KEY_SYNC_KEY, "") ?: ""
            val rawEvents = prefs.getString(ReminderScheduler.KEY_EVENTS_JSON, "[]") ?: "[]"
            val rawTasks = prefs.getString(ReminderScheduler.KEY_TASKS_JSON, "[]") ?: "[]"

            val events = try { JSONArray(rawEvents) } catch (_: Exception) { JSONArray() }
            val tasks = try { JSONArray(rawTasks) } catch (_: Exception) { JSONArray() }

            val calNow = Calendar.getInstance(VN_TZ)
            val dateFmt = SimpleDateFormat("yyyy-MM-dd", Locale.US).apply { timeZone = VN_TZ }
            val todayStr = dateFmt.format(calNow.time)
            val calTomorrow = (calNow.clone() as Calendar).apply { add(Calendar.DAY_OF_YEAR, 1) }
            val tomorrowStr = dateFmt.format(calTomorrow.time)
            val nowMins = calNow.get(Calendar.HOUR_OF_DAY) * 60 + calNow.get(Calendar.MINUTE)
            val minWidthDp = options?.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 280) ?: 280

            val pendingTasks = mutableListOf<JSONObject>()
            for (i in 0 until tasks.length()) {
                val t = tasks.optJSONObject(i) ?: continue
                if (!t.optBoolean("done", false)) pendingTasks.add(t)
            }
            pendingTasks.sortWith { a, b ->
                val da = a.optString("dueDate", "9999-12-31").ifBlank { "9999-12-31" }
                val db = b.optString("dueDate", "9999-12-31").ifBlank { "9999-12-31" }
                val c = da.compareTo(db)
                if (c != 0) c else b.optInt("diff", 0).compareTo(a.optInt("diff", 0))
            }

            // Header bar
            val shortToday = "${vnDowLabel(calNow.get(Calendar.DAY_OF_WEEK))}, ${formatShortDate(todayStr)}"
            views.setTextViewText(R.id.widget_date_title, shortToday)
            views.setImageViewResource(
                R.id.widget_status_dot,
                if (syncKey.isNotBlank()) R.drawable.bg_widget_dot_mint else R.drawable.bg_widget_dot_amber
            )
            if (minWidthDp < 215 || syncKey.isBlank()) {
                views.setViewVisibility(R.id.widget_tasks_pill, View.GONE)
            } else {
                views.setViewVisibility(R.id.widget_tasks_pill, View.VISIBLE)
                val taskLabel = if (pendingTasks.isEmpty()) "· Trống việc" else "· ${pendingTasks.size} việc"
                views.setTextViewText(R.id.widget_tasks_pill, taskLabel)
            }

            if (syncKey.isBlank()) {
                // Unlinked state
                views.setTextViewText(R.id.widget_today_kicker, "CHƯA KẾT NỐI")
                views.setTextViewText(R.id.widget_ev1_title, "Mở Ayaka Desk để đồng bộ")
                views.setTextViewText(R.id.widget_ev1_meta, "Nhập khóa đồng bộ một lần")
                views.setTextColor(R.id.widget_ev1_meta, Color.parseColor("#F59E0B"))
                views.setViewVisibility(R.id.widget_ev2_line, View.GONE)

                views.setInt(R.id.widget_col_exam, "setBackgroundResource", R.drawable.bg_widget_exam_normal)
                views.setTextViewText(R.id.widget_exam_badge, "RADAR KỲ THI")
                views.setTextColor(R.id.widget_exam_badge, Color.parseColor("#9CA3AF"))
                views.setTextViewText(R.id.widget_exam_title, "Tự động hiện sau khi đăng nhập")
                views.setTextViewText(R.id.widget_exam_meta, "Offline · 0% pin nền")
                views.setTextColor(R.id.widget_exam_meta, Color.parseColor("#9CA3AF"))

                views.setOnClickPendingIntent(R.id.widget_header_left, makeActionIntent(context, "calendar", 401))
                views.setOnClickPendingIntent(R.id.widget_col_today, makeActionIntent(context, "calendar", 402))
                views.setOnClickPendingIntent(R.id.widget_col_exam, makeActionIntent(context, "exam", 403))
                views.setOnClickPendingIntent(R.id.btn_widget_note, makeActionIntent(context, "quick_note", 404))
                views.setOnClickPendingIntent(R.id.btn_widget_scan, makeActionIntent(context, "quick_scan", 405))
                return views
            }

            // Collect today & tomorrow events
            val todayEvents = mutableListOf<JSONObject>()
            val tomorrowEvents = mutableListOf<JSONObject>()
            val upcomingExams = mutableListOf<UpcomingExam>()

            for (i in 0 until events.length()) {
                val ev = events.optJSONObject(i) ?: continue
                if (ReminderScheduler.isEventOnDate(ev, todayStr)) todayEvents.add(ev)
                if (ReminderScheduler.isEventOnDate(ev, tomorrowStr)) tomorrowEvents.add(ev)

                if (isExamEvent(ev)) {
                    val evDate = ev.optString("date", "").trim()
                    if (evDate.length == 10 && evDate >= todayStr) {
                        val daysLeft = daysBetween(todayStr, evDate)
                        if (daysLeft in 0..180) {
                            if (daysLeft == 0 && !ev.optBoolean("allDay", false)) {
                                val endMins = parseTimeMins(ev.optString("end", ""))
                                if (endMins != null && endMins < nowMins) continue
                            }
                            upcomingExams.add(
                                UpcomingExam(
                                    title = ev.optString("title", "Kỳ thi").trim(),
                                    date = evDate,
                                    start = ev.optString("start", "").trim(),
                                    location = ev.optString("location", "").trim(),
                                    daysLeft = daysLeft
                                )
                            )
                        }
                    }
                }
            }
            sortEvents(todayEvents)
            sortEvents(tomorrowEvents)
            upcomingExams.sortWith { a, b ->
                val dc = a.date.compareTo(b.date)
                if (dc != 0) dc else a.start.compareTo(b.start)
            }

            // Left column: Active / next today event, or intelligent rollover to tomorrow
            val activeToday = todayEvents.filter { ev ->
                if (ev.optBoolean("allDay", false)) return@filter true
                val endMins = parseTimeMins(ev.optString("end", ""))
                endMins == null || endMins >= nowMins
            }

            val firstDisplay: JSONObject?
            val secondDisplay: JSONObject?
            val kicker: String
            var metaColor = Color.parseColor("#34D399")

            if (activeToday.isNotEmpty()) {
                firstDisplay = activeToday[0]
                secondDisplay = activeToday.getOrNull(1)
                val startMins = parseTimeMins(firstDisplay.optString("start", ""))
                val endMins = parseTimeMins(firstDisplay.optString("end", ""))
                val isOngoing = !firstDisplay.optBoolean("allDay", false) &&
                    startMins != null && endMins != null && nowMins in startMins..endMins
                kicker = when {
                    isOngoing -> "ĐANG DIỄN RA"
                    firstDisplay.optBoolean("allDay", false) -> "HÔM NAY · CẢ NGÀY"
                    else -> "HÔM NAY · TIẾP THEO"
                }
                if (isOngoing) metaColor = Color.parseColor("#34D399")
                else metaColor = Color.parseColor("#A7F3D0")
            } else if (tomorrowEvents.isNotEmpty()) {
                firstDisplay = tomorrowEvents[0]
                secondDisplay = tomorrowEvents.getOrNull(1)
                kicker = if (todayEvents.isEmpty()) "HÔM NAY TRỐNG · NGÀY MAI" else "XONG HÔM NAY · NGÀY MAI"
                metaColor = Color.parseColor("#93C5FD")
            } else {
                firstDisplay = null
                secondDisplay = null
                kicker = if (todayEvents.isEmpty()) "LỊCH HÔM NAY" else "ĐÃ XONG HÔM NAY"
                metaColor = Color.parseColor("#9CA3AF")
            }

            views.setTextViewText(R.id.widget_today_kicker, kicker)
            if (firstDisplay != null) {
                views.setTextViewText(R.id.widget_ev1_title, firstDisplay.optString("title", "Lịch học").trim())
                val loc = firstDisplay.optString("location", "").trim()
                val span = formatTimeSpan(firstDisplay)
                val meta = if (loc.isNotBlank()) "$span · $loc" else span
                views.setTextViewText(R.id.widget_ev1_meta, meta)
                views.setTextColor(R.id.widget_ev1_meta, metaColor)
            } else {
                views.setTextViewText(R.id.widget_ev1_title, "Trống lịch học ✨")
                views.setTextViewText(
                    R.id.widget_ev1_meta,
                    if (pendingTasks.isNotEmpty()) "Còn ${pendingTasks.size} việc đang chờ" else "Nghỉ ngơi hoặc tự ôn bài"
                )
                views.setTextColor(R.id.widget_ev1_meta, metaColor)
            }

            if (secondDisplay != null) {
                val loc2 = secondDisplay.optString("location", "").trim()
                val s2 = if (secondDisplay.optBoolean("allDay", false)) "Cả ngày" else secondDisplay.optString("start", "")
                val line2 = buildString {
                    append("+ ")
                    if (s2.isNotBlank()) append("$s2 ")
                    append(secondDisplay.optString("title", "").trim())
                    if (loc2.isNotBlank()) append(" · $loc2")
                }
                views.setTextViewText(R.id.widget_ev2_line, line2)
                views.setViewVisibility(R.id.widget_ev2_line, View.VISIBLE)
            } else {
                views.setViewVisibility(R.id.widget_ev2_line, View.GONE)
            }

            // Right column: Nearest exam countdown (or fallback to top pending task)
            val exam = upcomingExams.firstOrNull()
            val examTarget: String
            if (exam != null) {
                examTarget = "exam"
                val (bgRes, badgeColor) = when {
                    exam.daysLeft <= 3 -> R.drawable.bg_widget_exam_urgent to Color.parseColor("#FDA4AF")
                    exam.daysLeft <= 7 -> R.drawable.bg_widget_exam_soon to Color.parseColor("#FCD34D")
                    else -> R.drawable.bg_widget_exam_normal to Color.parseColor("#A1A7B3")
                }
                val badge = when (exam.daysLeft) {
                    0 -> "THI · HÔM NAY"
                    1 -> "THI · NGÀY MAI"
                    else -> "THI · CÒN ${exam.daysLeft} NGÀY"
                }
                val meta = buildString {
                    append(formatShortDate(exam.date))
                    if (exam.start.isNotBlank()) append(" · ${exam.start}")
                    if (exam.location.isNotBlank()) append(" · ${exam.location}")
                }
                views.setInt(R.id.widget_col_exam, "setBackgroundResource", bgRes)
                views.setTextViewText(R.id.widget_exam_badge, badge)
                views.setTextColor(R.id.widget_exam_badge, badgeColor)
                views.setTextViewText(R.id.widget_exam_title, exam.title)
                views.setTextViewText(R.id.widget_exam_meta, meta)
                views.setTextColor(R.id.widget_exam_meta, Color.parseColor("#E4E7EC"))
            } else if (pendingTasks.isNotEmpty()) {
                examTarget = "tasks"
                val topTask = pendingTasks[0]
                val due = topTask.optString("dueDate", "").trim()
                val dueLabel = if (due.length == 10) "Hạn ${formatShortDate(due)}" else "Ưu tiên làm sớm"
                views.setInt(R.id.widget_col_exam, "setBackgroundResource", R.drawable.bg_widget_exam_normal)
                views.setTextViewText(R.id.widget_exam_badge, "VIỆC CẦN LÀM (${pendingTasks.size})")
                views.setTextColor(R.id.widget_exam_badge, Color.parseColor("#A1A7B3"))
                views.setTextViewText(R.id.widget_exam_title, topTask.optString("text", "Công việc"))
                views.setTextViewText(R.id.widget_exam_meta, dueLabel)
                views.setTextColor(R.id.widget_exam_meta, Color.parseColor("#9CA3AF"))
            } else {
                examTarget = "exam"
                views.setInt(R.id.widget_col_exam, "setBackgroundResource", R.drawable.bg_widget_exam_normal)
                views.setTextViewText(R.id.widget_exam_badge, "RADAR KỲ THI")
                views.setTextColor(R.id.widget_exam_badge, Color.parseColor("#8E95A5"))
                views.setTextViewText(R.id.widget_exam_title, "Chưa có lịch thi sắp tới")
                views.setTextViewText(R.id.widget_exam_meta, "Chạm Quét để thêm")
                views.setTextColor(R.id.widget_exam_meta, Color.parseColor("#9CA3AF"))
            }

            // Distinct immutable PendingIntents for each interactive zone
            views.setOnClickPendingIntent(R.id.widget_header_left, makeActionIntent(context, "calendar", 401))
            views.setOnClickPendingIntent(R.id.widget_col_today, makeActionIntent(context, "calendar", 402))
            views.setOnClickPendingIntent(R.id.widget_col_exam, makeActionIntent(context, examTarget, 403))
            views.setOnClickPendingIntent(R.id.btn_widget_note, makeActionIntent(context, "quick_note", 404))
            views.setOnClickPendingIntent(R.id.btn_widget_scan, makeActionIntent(context, "quick_scan", 405))

            return views
        }
    }
}
