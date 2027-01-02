package com.velodesk.ayaka

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.SizeF
import android.util.TypedValue
import android.view.View
import android.widget.RemoteViews
import androidx.annotation.RequiresApi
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
            appWidgetManager.updateAppWidget(appWidgetId, createResponsiveRemoteViews(context, options))
        }
    }

    override fun onAppWidgetOptionsChanged(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetId: Int,
        newOptions: Bundle
    ) {
        super.onAppWidgetOptionsChanged(context, appWidgetManager, appWidgetId, newOptions)
        appWidgetManager.updateAppWidget(appWidgetId, createResponsiveRemoteViews(context, newOptions))
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        if (intent.action == ACTION_WIDGET_LIST_CLICK) {
            val kind = intent.getStringExtra(EXTRA_ITEM_KIND) ?: ""
            val itemId = intent.getStringExtra(EXTRA_ITEM_ID) ?: ""
            if (kind == "task" && itemId.isNotBlank()) {
                markTaskDoneLocally(context, itemId)
                updateAll(context)
            } else {
                val target = if (kind == "exam") "exam" else "calendar"
                val launch = Intent(context, MainActivity::class.java).apply {
                    action = ACTION_WIDGET_OPEN
                    data = Uri.parse("ayakadesk://widget/$target")
                    putExtra(EXTRA_WIDGET_TARGET, target)
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
                }
                try { context.startActivity(launch) } catch (_: Exception) {}
            }
        }
    }

    companion object {
        const val ACTION_WIDGET_OPEN = "com.velodesk.ayaka.WIDGET_OPEN"
        const val ACTION_WIDGET_LIST_CLICK = "com.velodesk.ayaka.WIDGET_LIST_CLICK"
        const val EXTRA_WIDGET_TARGET = "widget_target"
        const val EXTRA_ITEM_KIND = "item_kind"
        const val EXTRA_ITEM_ID = "item_id"
        internal const val KEY_COMPLETED_QUEUE = "widget_completed_tasks"

        private val VN_TZ: TimeZone = TimeZone.getTimeZone("Asia/Ho_Chi_Minh")
        private val EXAM_WORD_REGEX = Regex("(?:^|[^a-z0-9])(?:thi|kiem tra|midterm|final|van dap)(?=$|[^a-z0-9])")
        private val UIT_SECTION_REGEX = Regex("\\(([A-Za-z]{2,5}\\d{2,4})\\.[A-Za-z0-9._-]+\\)")
        private val LEADING_EXAM_REGEX = Regex("^(?:thi\\s+(?:cuối\\s+kỳ|giữa\\s+kỳ|cuoi\\s+ky|giua\\s+ky)|kiểm\\s+tra|kiem\\s+tra|thi)\\s+", RegexOption.IGNORE_CASE)
        private val LEADING_ROOM_REGEX = Regex("^(?:phòng|phong|p\\.)\\s*", RegexOption.IGNORE_CASE)

        fun updateAll(context: Context) {
            try {
                val appContext = context.applicationContext
                val mgr = AppWidgetManager.getInstance(appContext)
                val ids = mgr.getAppWidgetIds(ComponentName(appContext, AyakaScheduleWidget::class.java))
                if (ids == null || ids.isEmpty()) return
                for (id in ids) {
                    val options = mgr.getAppWidgetOptions(id)
                    mgr.updateAppWidget(id, createResponsiveRemoteViews(appContext, options))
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

        private fun markTaskDoneLocally(context: Context, taskId: String) {
            val prefs = context.getSharedPreferences(ReminderScheduler.PREFS_NAME, Context.MODE_PRIVATE)
            val rawTasks = prefs.getString(ReminderScheduler.KEY_TASKS_JSON, "[]") ?: "[]"
            val tasks = try { JSONArray(rawTasks) } catch (_: Exception) { return }
            var changed = false
            for (i in 0 until tasks.length()) {
                val t = tasks.optJSONObject(i) ?: continue
                if (t.optString("id") == taskId && !t.optBoolean("done", false)) {
                    t.put("done", true)
                    t.put("updatedAt", System.currentTimeMillis())
                    changed = true
                    break
                }
            }
            if (!changed) return
            val rawQueue = prefs.getString(KEY_COMPLETED_QUEUE, "[]") ?: "[]"
            val queue = try { JSONArray(rawQueue) } catch (_: Exception) { JSONArray() }
            var exists = false
            for (i in 0 until queue.length()) {
                if (queue.optString(i) == taskId) { exists = true; break }
            }
            if (!exists) queue.put(taskId)
            prefs.edit()
                .putString(ReminderScheduler.KEY_TASKS_JSON, tasks.toString())
                .putString(KEY_COMPLETED_QUEUE, queue.toString())
                .apply()
        }

        internal fun consumeCompletedQueue(context: Context): String {
            val prefs = context.getSharedPreferences(ReminderScheduler.PREFS_NAME, Context.MODE_PRIVATE)
            val out = prefs.getString(KEY_COMPLETED_QUEUE, "[]") ?: "[]"
            if (out != "[]") prefs.edit().putString(KEY_COMPLETED_QUEUE, "[]").apply()
            return out
        }

        private fun createResponsiveRemoteViews(context: Context, options: Bundle?): RemoteViews {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val compact = buildViews(context, compact = true)
                val wide = buildViews(context, compact = false)
                val tall = buildTallCollectionViews(context)
                return RemoteViews(
                    mapOf(
                        SizeF(180f, 96f) to compact,
                        SizeF(285f, 96f) to wide,
                        SizeF(260f, 185f) to tall
                    )
                )
            }
            val minW = options?.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 320) ?: 320
            return buildViews(context, compact = minW < 275)
        }

        private data class UpcomingExam(
            val title: String,
            val date: String,
            val start: String,
            val end: String,
            val location: String,
            val daysLeft: Int
        )

        private data class WidgetSnapshotData(
            val syncKey: String,
            val shortToday: String,
            val todayEvents: List<JSONObject>,
            val tomorrowEvents: List<JSONObject>,
            val activeToday: List<JSONObject>,
            val upcomingExams: List<UpcomingExam>,
            val pendingTasks: List<JSONObject>,
            val nowMins: Int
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

        private fun cleanSubjectTitle(raw: String, stripExamPrefix: Boolean): String {
            var out = raw.trim().replace(Regex("\\s+"), " ")
            out = UIT_SECTION_REGEX.replace(out, "($1)")
            if (stripExamPrefix) {
                val stripped = LEADING_EXAM_REGEX.replace(out, "").trim()
                if (stripped.length >= 4) out = stripped
            }
            return out
        }

        private fun extractCompactRoom(rawLoc: String): String {
            val trimmed = rawLoc.trim()
            if (trimmed.isBlank()) return ""
            val clean = LEADING_ROOM_REGEX.replace(trimmed, "").trim()
            return if (clean.isNotBlank()) clean else trimmed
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

        private fun readSnapshot(context: Context): WidgetSnapshotData {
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
            val shortToday = "${vnDowLabel(calNow.get(Calendar.DAY_OF_WEEK))}, ${formatShortDate(todayStr)}"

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
                                    title = cleanSubjectTitle(ev.optString("title", "Kỳ thi"), stripExamPrefix = true),
                                    date = evDate,
                                    start = ev.optString("start", "").trim(),
                                    end = ev.optString("end", "").trim(),
                                    location = extractCompactRoom(ev.optString("location", "")),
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

            val activeToday = todayEvents.filter { ev ->
                if (ev.optBoolean("allDay", false)) return@filter true
                val endMins = parseTimeMins(ev.optString("end", ""))
                endMins == null || endMins >= nowMins
            }

            return WidgetSnapshotData(
                syncKey = syncKey,
                shortToday = shortToday,
                todayEvents = todayEvents,
                tomorrowEvents = tomorrowEvents,
                activeToday = activeToday,
                upcomingExams = upcomingExams,
                pendingTasks = pendingTasks,
                nowMins = nowMins
            )
        }

        @RequiresApi(Build.VERSION_CODES.S)
        private fun buildTallCollectionViews(context: Context): RemoteViews {
            val views = RemoteViews(context.packageName, R.layout.widget_ayaka_schedule_tall)
            val data = readSnapshot(context)

            views.setTextViewText(R.id.widget_date_title, data.shortToday)
            views.setImageViewResource(
                R.id.widget_status_dot,
                if (data.syncKey.isNotBlank()) R.drawable.bg_widget_dot_mint else R.drawable.bg_widget_dot_amber
            )
            if (data.syncKey.isBlank() || data.pendingTasks.isEmpty()) {
                views.setViewVisibility(R.id.widget_tasks_pill, View.GONE)
            } else {
                views.setViewVisibility(R.id.widget_tasks_pill, View.VISIBLE)
                views.setTextViewText(R.id.widget_tasks_pill, "· ${data.pendingTasks.size} việc")
            }

            val exam = data.upcomingExams.firstOrNull()
            if (exam != null) {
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
                views.setInt(R.id.widget_col_exam, "setBackgroundResource", bgRes)
                views.setTextViewText(R.id.widget_exam_badge, badge)
                views.setTextColor(R.id.widget_exam_badge, badgeColor)
                views.setTextViewText(R.id.widget_exam_title, "${exam.title} · ${formatShortDate(exam.date)} ${exam.start}".trim())
                if (exam.location.isNotBlank()) {
                    views.setTextViewText(R.id.widget_exam_room_pill, exam.location)
                    views.setViewVisibility(R.id.widget_exam_room_pill, View.VISIBLE)
                } else {
                    views.setViewVisibility(R.id.widget_exam_room_pill, View.GONE)
                }
            } else {
                views.setInt(R.id.widget_col_exam, "setBackgroundResource", R.drawable.bg_widget_exam_normal)
                views.setTextViewText(R.id.widget_exam_badge, "RADAR KỲ THI")
                views.setTextColor(R.id.widget_exam_badge, Color.parseColor("#9CA3AF"))
                views.setTextViewText(R.id.widget_exam_title, "Chưa có lịch thi sắp tới")
                views.setViewVisibility(R.id.widget_exam_room_pill, View.GONE)
            }

            // Build RemoteCollectionItems combining today's/tomorrow's events + pending tasks (tap to tick done!)
            val builder = RemoteViews.RemoteCollectionItems.Builder()
            var itemId = 1L

            val eventRows = if (data.activeToday.isNotEmpty()) data.activeToday to false else data.tomorrowEvents to true
            for (ev in eventRows.first.take(8)) {
                val row = RemoteViews(context.packageName, R.layout.widget_ayaka_list_item)
                val tag = when {
                    ev.optBoolean("allDay", false) -> if (eventRows.second) "Mai" else "Cả ngày"
                    eventRows.second -> "Mai ${ev.optString("start", "")}".trim()
                    else -> ev.optString("start", "")
                }
                val isExam = isExamEvent(ev)
                row.setTextViewText(R.id.widget_row_tag, tag)
                row.setTextColor(R.id.widget_row_tag, if (isExam) Color.parseColor("#FDA4AF") else Color.parseColor("#34D399"))
                row.setTextViewText(R.id.widget_row_title, cleanSubjectTitle(ev.optString("title", "Lịch học"), stripExamPrefix = false))
                val room = extractCompactRoom(ev.optString("location", ""))
                if (room.isNotBlank()) {
                    row.setTextViewText(R.id.widget_row_meta, room)
                    row.setViewVisibility(R.id.widget_row_meta, View.VISIBLE)
                } else {
                    row.setViewVisibility(R.id.widget_row_meta, View.GONE)
                }
                val fill = Intent().apply {
                    putExtra(EXTRA_ITEM_KIND, if (isExam) "exam" else "event")
                    putExtra(EXTRA_ITEM_ID, ev.optString("id", ""))
                }
                row.setOnClickFillInIntent(R.id.widget_row_root, fill)
                builder.addItem(itemId++, row)
            }

            for (task in data.pendingTasks.take(10)) {
                val row = RemoteViews(context.packageName, R.layout.widget_ayaka_list_item)
                row.setTextViewText(R.id.widget_row_tag, "☐")
                row.setTextColor(R.id.widget_row_tag, Color.parseColor("#F59E0B"))
                row.setTextViewText(R.id.widget_row_title, task.optString("text", "Công việc"))
                val due = task.optString("dueDate", "").trim()
                if (due.length == 10) {
                    row.setTextViewText(R.id.widget_row_meta, formatShortDate(due))
                    row.setViewVisibility(R.id.widget_row_meta, View.VISIBLE)
                } else {
                    row.setViewVisibility(R.id.widget_row_meta, View.GONE)
                }
                val fill = Intent().apply {
                    putExtra(EXTRA_ITEM_KIND, "task")
                    putExtra(EXTRA_ITEM_ID, task.optString("id", ""))
                }
                row.setOnClickFillInIntent(R.id.widget_row_root, fill)
                builder.addItem(itemId++, row)
            }

            val totalCount = (itemId - 1L).toInt()
            if (totalCount == 0) {
                views.setViewVisibility(R.id.widget_tall_list, View.GONE)
                views.setViewVisibility(R.id.widget_tall_empty, View.VISIBLE)
            } else {
                views.setViewVisibility(R.id.widget_tall_empty, View.GONE)
                views.setViewVisibility(R.id.widget_tall_list, View.VISIBLE)
                views.setRemoteAdapter(R.id.widget_tall_list, builder.setHasStableIds(true).build())
                val templateIntent = Intent(context, AyakaScheduleWidget::class.java).apply {
                    action = ACTION_WIDGET_LIST_CLICK
                }
                val templatePi = PendingIntent.getBroadcast(
                    context,
                    410,
                    templateIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_MUTABLE
                )
                views.setPendingIntentTemplate(R.id.widget_tall_list, templatePi)
            }

            views.setOnClickPendingIntent(R.id.widget_header_left, makeActionIntent(context, "calendar", 401))
            views.setOnClickPendingIntent(R.id.widget_col_exam, makeActionIntent(context, "exam", 403))
            views.setOnClickPendingIntent(R.id.btn_widget_note, makeActionIntent(context, "quick_note", 404))
            views.setOnClickPendingIntent(R.id.btn_widget_scan, makeActionIntent(context, "quick_scan", 405))
            return views
        }

        private fun buildViews(context: Context, compact: Boolean): RemoteViews {
            val views = RemoteViews(context.packageName, R.layout.widget_ayaka_schedule)
            val data = readSnapshot(context)

            val titleEvSizeSp = if (compact) 11.5f else 12.5f
            val titleExSizeSp = if (compact) 11.2f else 12f
            views.setTextViewTextSize(R.id.widget_ev1_title, TypedValue.COMPLEX_UNIT_SP, titleEvSizeSp)
            views.setTextViewTextSize(R.id.widget_exam_title, TypedValue.COMPLEX_UNIT_SP, titleExSizeSp)

            views.setTextViewText(R.id.widget_date_title, data.shortToday)
            views.setImageViewResource(
                R.id.widget_status_dot,
                if (data.syncKey.isNotBlank()) R.drawable.bg_widget_dot_mint else R.drawable.bg_widget_dot_amber
            )
            if (compact || data.syncKey.isBlank() || data.pendingTasks.isEmpty()) {
                views.setViewVisibility(R.id.widget_tasks_pill, View.GONE)
            } else {
                views.setViewVisibility(R.id.widget_tasks_pill, View.VISIBLE)
                views.setTextViewText(R.id.widget_tasks_pill, "· ${data.pendingTasks.size} việc")
            }

            if (data.syncKey.isBlank()) {
                views.setTextViewText(R.id.widget_today_kicker, "CHƯA KẾT NỐI")
                views.setTextViewText(R.id.widget_ev1_title, "Mở Ayaka Desk để đồng bộ")
                views.setTextViewText(R.id.widget_ev1_meta, "Nhập khóa đồng bộ một lần")
                views.setTextColor(R.id.widget_ev1_meta, Color.parseColor("#F59E0B"))
                views.setViewVisibility(R.id.widget_ev2_line, View.GONE)

                views.setInt(R.id.widget_col_exam, "setBackgroundResource", R.drawable.bg_widget_exam_normal)
                views.setTextViewText(R.id.widget_exam_badge, "RADAR KỲ THI")
                views.setTextColor(R.id.widget_exam_badge, Color.parseColor("#9CA3AF"))
                views.setViewVisibility(R.id.widget_exam_room_pill, View.GONE)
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

            val firstDisplay: JSONObject?
            val secondDisplay: JSONObject?
            val kicker: String
            val metaColor: Int

            if (data.activeToday.isNotEmpty()) {
                firstDisplay = data.activeToday[0]
                secondDisplay = data.activeToday.getOrNull(1)
                val startMins = parseTimeMins(firstDisplay.optString("start", ""))
                val endMins = parseTimeMins(firstDisplay.optString("end", ""))
                val isOngoing = !firstDisplay.optBoolean("allDay", false) &&
                    startMins != null && endMins != null && data.nowMins in startMins..endMins
                kicker = when {
                    isOngoing -> "ĐANG DIỄN RA"
                    firstDisplay.optBoolean("allDay", false) -> "HÔM NAY · CẢ NGÀY"
                    else -> "HÔM NAY · TIẾP THEO"
                }
                metaColor = if (isOngoing) Color.parseColor("#34D399") else Color.parseColor("#A7F3D0")
            } else if (data.tomorrowEvents.isNotEmpty()) {
                firstDisplay = data.tomorrowEvents[0]
                secondDisplay = data.tomorrowEvents.getOrNull(1)
                kicker = if (data.todayEvents.isEmpty()) "HÔM NAY TRỐNG · NGÀY MAI" else "XONG HÔM NAY · NGÀY MAI"
                metaColor = Color.parseColor("#93C5FD")
            } else {
                firstDisplay = null
                secondDisplay = null
                kicker = if (data.todayEvents.isEmpty()) "LỊCH HÔM NAY" else "ĐÃ XONG HÔM NAY"
                metaColor = Color.parseColor("#9CA3AF")
            }

            views.setTextViewText(R.id.widget_today_kicker, kicker)
            if (firstDisplay != null) {
                views.setTextViewText(R.id.widget_ev1_title, cleanSubjectTitle(firstDisplay.optString("title", "Lịch học"), stripExamPrefix = false))
                val room = extractCompactRoom(firstDisplay.optString("location", ""))
                val span = formatTimeSpan(firstDisplay)
                val meta = if (room.isNotBlank()) "$span · P.$room" else span
                views.setTextViewText(R.id.widget_ev1_meta, meta)
                views.setTextColor(R.id.widget_ev1_meta, metaColor)
            } else {
                views.setTextViewText(R.id.widget_ev1_title, "Hôm nay trống lịch")
                views.setTextViewText(
                    R.id.widget_ev1_meta,
                    if (data.pendingTasks.isNotEmpty()) "Còn ${data.pendingTasks.size} việc đang chờ" else "Nghỉ ngơi hoặc tự ôn bài"
                )
                views.setTextColor(R.id.widget_ev1_meta, metaColor)
            }

            if (secondDisplay != null) {
                val room2 = extractCompactRoom(secondDisplay.optString("location", ""))
                val s2 = if (secondDisplay.optBoolean("allDay", false)) "Cả ngày" else secondDisplay.optString("start", "")
                val line2 = buildString {
                    append("+ ")
                    if (s2.isNotBlank()) append("$s2 ")
                    append(cleanSubjectTitle(secondDisplay.optString("title", ""), stripExamPrefix = false))
                    if (room2.isNotBlank()) append(" · $room2")
                }
                views.setTextViewText(R.id.widget_ev2_line, line2)
                views.setViewVisibility(R.id.widget_ev2_line, View.VISIBLE)
            } else {
                views.setViewVisibility(R.id.widget_ev2_line, View.GONE)
            }

            val exam = data.upcomingExams.firstOrNull()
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
                val timeSpan = when {
                    exam.start.isNotBlank() && exam.end.isNotBlank() && !compact -> "${exam.start}–${exam.end}"
                    exam.start.isNotBlank() -> exam.start
                    else -> ""
                }
                val meta = if (timeSpan.isNotBlank()) "${formatShortDate(exam.date)} · $timeSpan" else formatShortDate(exam.date)
                views.setInt(R.id.widget_col_exam, "setBackgroundResource", bgRes)
                views.setTextViewText(R.id.widget_exam_badge, badge)
                views.setTextColor(R.id.widget_exam_badge, badgeColor)
                if (exam.location.isNotBlank()) {
                    views.setTextViewText(R.id.widget_exam_room_pill, exam.location)
                    views.setViewVisibility(R.id.widget_exam_room_pill, View.VISIBLE)
                } else {
                    views.setViewVisibility(R.id.widget_exam_room_pill, View.GONE)
                }
                views.setTextViewText(R.id.widget_exam_title, exam.title)
                views.setTextViewText(R.id.widget_exam_meta, meta)
                views.setTextColor(R.id.widget_exam_meta, Color.parseColor("#E4E7EC"))
            } else if (data.pendingTasks.isNotEmpty()) {
                examTarget = "tasks"
                val topTask = data.pendingTasks[0]
                val due = topTask.optString("dueDate", "").trim()
                val dueLabel = if (due.length == 10) "Hạn ${formatShortDate(due)}" else "Ưu tiên làm sớm"
                views.setInt(R.id.widget_col_exam, "setBackgroundResource", R.drawable.bg_widget_exam_normal)
                views.setTextViewText(R.id.widget_exam_badge, "VIỆC CẦN LÀM (${data.pendingTasks.size})")
                views.setTextColor(R.id.widget_exam_badge, Color.parseColor("#A1A7B3"))
                views.setViewVisibility(R.id.widget_exam_room_pill, View.GONE)
                views.setTextViewText(R.id.widget_exam_title, topTask.optString("text", "Công việc"))
                views.setTextViewText(R.id.widget_exam_meta, dueLabel)
                views.setTextColor(R.id.widget_exam_meta, Color.parseColor("#9CA3AF"))
            } else {
                examTarget = "exam"
                views.setInt(R.id.widget_col_exam, "setBackgroundResource", R.drawable.bg_widget_exam_normal)
                views.setTextViewText(R.id.widget_exam_badge, "RADAR KỲ THI")
                views.setTextColor(R.id.widget_exam_badge, Color.parseColor("#8E95A5"))
                views.setViewVisibility(R.id.widget_exam_room_pill, View.GONE)
                views.setTextViewText(R.id.widget_exam_title, "Chưa có lịch thi sắp tới")
                views.setTextViewText(R.id.widget_exam_meta, "Chạm Quét để thêm")
                views.setTextColor(R.id.widget_exam_meta, Color.parseColor("#9CA3AF"))
            }

            views.setOnClickPendingIntent(R.id.widget_header_left, makeActionIntent(context, "calendar", 401))
            views.setOnClickPendingIntent(R.id.widget_col_today, makeActionIntent(context, "calendar", 402))
            views.setOnClickPendingIntent(R.id.widget_col_exam, makeActionIntent(context, examTarget, 403))
            views.setOnClickPendingIntent(R.id.btn_widget_note, makeActionIntent(context, "quick_note", 404))
            views.setOnClickPendingIntent(R.id.btn_widget_scan, makeActionIntent(context, "quick_scan", 405))

            return views
        }
    }
}
