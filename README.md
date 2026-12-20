
# VeloDesk

**VeloDesk v3.0.0 — Rust Edition (Sora 3D Dormitory Edition)** is a desktop study companion built with Tauri v2, Rust, and offline Three.js r187, opening directly into the **🏠 Sora 3D Dormitory** (Honkai Impact 3rd Dorm-inspired 8.0 × 6.6m interactive 3D room) featuring a manga-faithful 5.4-head 3D Sora Honda model in her iconic sky-blue cardigan school uniform, real-time 4-phase 360° sky & lighting cycle, LoL-style right-click A* floor movement, 7 interactive 3D hotspots, manga-style speech bubbles with Honda Sora ↔ Sakurai Ayaka dialogue, direct Hybrid AI chat, plus full **📅 Calendar** (`Sora Night` & `Sora Day`) and **📐 3-Tier Offline KaTeX Exercise Bank**.

## Features

- **🏠 Sora 3D Dormitory (Offline Three.js r187)**: Spacious 8.0 × 6.6m cutaway 3D dorm room floating inside a seamless 360° real-time Sky Dome (`Morning` / `Day` / `Sunset` / `Night` with clouds, twinkling Tanabata stars, sun/moon discs, volumetric sunbeams, bokeh dust motes, fairy lights, and interactive desk lamp), featuring a manga-faithful 5.4-head articulated 3D Sora Honda (`idle`, `blink`, `smile`, `flustered` 1024px manga face decals, smooth champagne-blonde bob hair, sky-blue knit cardigan with white sleeve stripes, pleated skirt, white ankle socks, and loafers), OrbitControls 3/4 camera, LoL-style right-click A* floor movement, 5s autonomous schedule-aware desk studying, 7 diegetic 3D hotspots (Wall Calendar, Study Desk & Chair, Laptop/Phone AI Chat, 3-Tier Bookshelf, Alarm Clock Mini-Mode, Desk Lamp, plus 2-zone head-pat & cheek-poke reactions), compact white manga speech bubbles with 5–9s auto-dismiss & smart summary chips, and zero-GPU auto-pause when hidden or in Mini-Mode.
- **💬 Direct Sora Chat & Hybrid Workers AI (7-Day Encrypted Memory)**: Chat directly from the Lobby or Telegram — deterministic schedule/task/exam/note/all-day commands execute instantly, while free-form banter uses Cloudflare Workers AI (`env.AI`) with Kuudere Sora Honda personality and a rolling 7-day AES-GCM encrypted memory window (24 turns max, automatic offline fallback).
- **☀️ Full All-Day Events & Subject Locker Shortcuts**: Dedicated All-Day strip in Week/Day views, `Cả ngày` Event Modal toggle, smart `DD/MM` year rollover, exclusion from timed conflicts/workload/30m pings, and 1-click `📐 Bài tập (N)` shortcuts on every Subject Locker card.
- Import class schedules from`.ics` files.
- View events in day, week, and month calendars.
- Organize courses, notes, and study links in the Subject Locker.
- Manage a **3-Tier Offline KaTeX Exercise Bank** (`Subject → Chapter → Exercise`) with live split-pane LaTeX preview, quick LaTeX snippet toolbar, collapsible solutions, mastery status (`Chưa làm` / `Đang ôn` / `Đã nắm`), difficulty stars, search/filter, 1-click saving from Quick Notes, and JSON backup/restore.
- Get Windows reminders before class and at the configured study-time limit.
- Use Mini-Mode, ambient sounds, and media controls while studying.
- Suggest available study slots based on your calendar.
- Back up and restore app data as JSON.
- Capture quick notes from the left sidebar or Telegram.
- Turn quick notes into tasks or calendar events, optionally link them to a course, and mark notes as processed.
- Connect a private Telegram bot to check today/tomorrow/weekly schedules, ask for next class, free study slots, subject links, exam countdowns, add calendar events with conflict warnings, manage tasks, and receive 24/7 pre-class reminders.
- Send a screenshot or photo of an exam timetable, homework/lab exercise, or lecture slide directly to Sora on Telegram so Cloudflare Workers AI automatically extracts exams/events onto your calendar & **Exam Countdown Radar**, homework into **Tasks** (with due dates, subject match, and difficulty), and slide notes into a 1-way encrypted relay inbox that drops straight into Desktop **Notes** and deletes itself from Cloud on pickup (images are processed in memory and never stored).
- In-app 1-click **Restart to update** auto-updater powered by signed GitHub Releases (`tauri-plugin-updater`).
- Receive an automatic midnight recap + next-day schedule preview at 00:00, a morning tasks & smart course-resources briefing (with 7-day exam alerts) at 05:30, and 30-minute pre-class/pre-exam Telegram reminders 24/7 while the desktop is closed.
- Optionally run the Telegram bot 24/7 on a private Cloudflare Worker, even while the desktop is closed.

## Smart Inbox & Daily Briefings

Each quick note can be converted into a task or event while keeping the original note. Tasks can have a due date and course; events can include a date, time, location, and course. Event conversion accepts `DD/MM` or `DD/MM/YYYY` dates and times such as `22g30`, `22h30`, or `22:30`.

When Telegram is connected, Sora sends a natural greeting, a midnight recap + new-day schedule preview at 00:00, and a morning briefing at 05:30 covering today’s schedule, all unfinished tasks ordered by due date (overdue and due-today first), plus recognized course resource links matched across both events and pending tasks (supporting course codes and Vietnamese abbreviations). `/today` returns the same schedule and course-resource messages on demand. Empty reports are skipped.

## Download

Get the Windows x64 installer from the [latest VeloDesk release](https://github.com/Sora-techOS/velodesk/releases/latest).

## Telegram Bot

1. Create a bot with Telegram’s BotFather and start a **private chat** with it.
2. In VeloDesk, open **Telegram Bot**, enter the bot token and your numeric private Chat ID, then save.
3. Send `/start` to see the available commands:
   - `/today` — today’s schedule, remaining time, locations, tasks, and course-resource links.
   - `/add <note>` — save a quick note in the left sidebar.
   - `/notes [page]` — list unprocessed notes.
   - `/task <task name>` — add a task to VeloDesk.
   - `/taskfromnote <number> [due date] [| course]` — convert a note into a task.
   - `/event <DD/MM[/YYYY]> <start> <end> <title> | <location>` — add a one-time calendar event. If the year is omitted, the current year is used. ISO dates (`YYYY-MM-DD`) also work; times accept `22g30`, `22h30`, or `22:30`.
   - `/eventfromnote <number> <date> <start> <end> <location> [| course]` — convert a note into a calendar event.
   - `/done <number>` — complete an unfinished task by its number in the current task list.

You can also message Sora in natural Vietnamese without a slash command. For example, “Sora ghi chú mua sữa”, “Sora nhắc mình nộp bài thứ Sáu”, “ngày mai học NMLT tại phòng buổi chiều từ 14h00 đến 16h00 nha”, “Sora thêm lời nhắc học NMLT vào 2g chiều đến 3g chiều mỗi ngày từ mai đến Chủ nhật”, “Hôm nay có những việc gì?”, or “Hôm nay đã làm gì?”. Sora asks for missing details instead of guessing; reply within 10 minutes to complete the request, or send “hủy” to cancel. In cloud mode, only an unfinished task or event request is temporarily kept encrypted for follow-up; quick notes and general chat history stay off the Worker.

The bot only handles messages from the configured private Chat ID. The token is stored locally in the app’s WebView storage and is not included in VeloDesk JSON backups. Keep it private and revoke it with BotFather if it is exposed.

Telegram polling and reminders require VeloDesk to be running with an internet connection. The installed app starts automatically when you sign in to Windows. Closing the main window hides VeloDesk in the system tray; quitting the app or turning off the computer stops the bot and scheduled briefings.

### Optional 24/7 Telegram Worker

The desktop bot is local by default. To keep `/today`, `/task`, `/done`, `/event`, and the daily briefings available while the computer is off, deploy the Worker and enable cloud sync in **Telegram Bot** settings. `/add`, `/notes`, and note-to-task/event commands remain unavailable through Telegram in cloud mode so private notes stay on the desktop.
When cloud sync is enabled and VeloDesk is open, it checks for Worker changes about every 10 seconds.

The Worker syncs only calendar events, tasks, course names, and HTTP(S) course links. Quick notes, event notes, and Telegram chat history are not stored or synced. The Worker encrypts its D1 payload with AES-GCM; it decrypts the payload in memory to answer commands. Telegram bot chats are not Secret Chats, so Telegram and the Worker process messages in readable form. Do not use this mode if you do not want that minimum data processed by a cloud service.

The first deployment may require registering an available account-level `workers.dev` subdomain. Confirm the Worker URL responds over HTTPS before entering the BotFather token or enabling the webhook; never send bot credentials over HTTP.

The deployed Worker root URL (`https://velodesk-bot.velodesk-sora.workers.dev/`) serves a multi-section landing & status page with scroll-reveal transitions, Sora Honda artwork, a feature overview, and the latest Windows installer link. `/health` remains a no-store JSON health check for monitoring clients.

1. Install dependencies and sign in to Cloudflare:

   ```powershell
   npm install
   npx wrangler login
   ```

2. Create the private D1 database and put its ID in `cloud/worker/wrangler.toml`:

   ```powershell
   npx wrangler d1 create velodesk-bot
   ```

3. Generate three independent random secrets locally (keep the output private):

   ```powershell
   node -e "const c=require('crypto'); console.log('SYNC_SECRET='+c.randomBytes(32).toString('base64url')); console.log('DATA_ENCRYPTION_KEY='+c.randomBytes(32).toString('base64')); console.log('TELEGRAM_WEBHOOK_SECRET='+c.randomBytes(32).toString('base64url'))"
   ```

4. Apply the database migration and add each secret when prompted:

   ```powershell
   npx wrangler d1 migrations apply velodesk-bot --remote --config cloud/worker/wrangler.toml
   npx wrangler secret put SYNC_SECRET --config cloud/worker/wrangler.toml
   npx wrangler secret put DATA_ENCRYPTION_KEY --config cloud/worker/wrangler.toml
   npx wrangler secret put TELEGRAM_WEBHOOK_SECRET --config cloud/worker/wrangler.toml
   ```

5. Deploy the Worker:

   ```powershell
   npm run cloud:deploy
   ```

6. In VeloDesk’s **Telegram Bot** settings, enter the Worker URL, `SYNC_SECRET`, private Chat ID, and BotFather token; accept the cloud-sync disclosure and save. VeloDesk sends the initial minimal snapshot over HTTPS, configures the Telegram webhook, then removes the bot token from local browser storage. The sync key is kept in the Windows credential vault; the Worker URL and Chat ID are also backed up in the per-user app config so resetting WebView storage does not lose the desktop connection. To reconnect an existing Worker, enter its URL, accept the disclosure, and leave the Bot Token and Chat ID blank; the existing Worker configuration is preserved.

Keep all three secrets out of GitHub, screenshots, and chat messages. The Worker accepts only the configured private Chat ID. Disconnecting cloud mode removes the encrypted D1 record and webhook; deleting the Worker or its database also stops cloud processing.

## Build from source

You will need Node.js/npm, Rust, and the platform prerequisites for [Tauri v2](https://v2.tauri.app/start/prerequisites/).

```powershell
npm install
npm run build
```

The Windows x64 NSIS installer is generated under `src-tauri/target/release/bundle/nsis/`.
