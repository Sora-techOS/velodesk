
# VeloDesk

**VeloDesk v2.3.2 — Rust Edition** is a lightweight desktop planner built with Tauri v2 and Rust. It brings your timetable, study tasks, quick notes, and focus tools together in one app.

## Features

- Import class schedules from`.ics` files.
- View events in day, week, and month calendars.
- Organize courses, notes, and study links in the Subject Locker.
- Get Windows reminders before class and at the configured study-time limit.
- Use Mini-Mode, ambient sounds, and media controls while studying.
- Suggest available study slots based on your calendar.
- Back up and restore app data as JSON.
- Capture quick notes from the left sidebar or Telegram.
- Turn quick notes into tasks or calendar events, optionally link them to a course, and mark notes as processed.
- Connect a private Telegram bot to check today’s schedule, add calendar events, manage tasks, and receive reminders.
- Receive a useful-only Telegram recap at 23:00 and a two-part schedule/resources briefing at 05:30.

## Smart Inbox & Daily Briefings

Each quick note can be converted into a task or event while keeping the original note. Tasks can have a due date and course; events can include a date, time, location, and course. Event conversion accepts `DD/MM` or `DD/MM/YYYY` dates and times such as `22g30`, `22h30`, or `22:30`.

When Telegram is connected, Sora sends a friendly `/help` introduction, a morning schedule at 05:30, and a warm recap at 23:00 for events that took place and tasks completed that day. The morning report includes locations and time-until details, then a separate message listing recognized courses and their links from the Subject Locker. Personal events are not listed as courses. Tasks due today or overdue are included in the schedule message. `/today` returns the same schedule and course-resource messages on demand. Empty reports are skipped. These briefings use the computer’s local time and require VeloDesk to be running.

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

The bot only handles messages from the configured private Chat ID. The token is stored locally in the app’s WebView storage and is not included in VeloDesk JSON backups. Keep it private and revoke it with BotFather if it is exposed.

Telegram polling and reminders require VeloDesk to be running with an internet connection. The installed app starts automatically when you sign in to Windows. Closing the main window hides VeloDesk in the system tray; quitting the app or turning off the computer stops the bot and scheduled briefings.

## Build from source

You will need Node.js/npm, Rust, and the platform prerequisites for [Tauri v2](https://v2.tauri.app/start/prerequisites/).

```powershell
npm install
npm run build
```

The Windows x64 NSIS installer is generated under `src-tauri/target/release/bundle/nsis/`.
