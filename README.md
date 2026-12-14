
# VeloDesk

**VeloDesk v2.1.0 — Rust Edition** is a lightweight desktop planner built with Tauri v2 and Rust. It brings your UIT timetable, study tasks, and focus tools together in one app.

## Features

- Import class schedules from UIT `.ics` files.
- View events in day, week, and month calendars.
- Organize courses, notes, and study links in the Subject Locker.
- Get Windows reminders before class and at the configured study-time limit.
- Use Mini-Mode, ambient sounds, and media controls while studying.
- Suggest available study slots based on your calendar.
- Back up and restore app data as JSON.
- Connect a private Telegram bot to check today’s schedule, add tasks, mark tasks complete, and receive reminders.

## Download

Get the Windows x64 installer from the [latest VeloDesk release](https://github.com/Sora-techOS/velodesk/releases/latest).

## Telegram Bot

1. Create a bot with Telegram’s BotFather and start a **private chat** with it.
2. In VeloDesk, open **Telegram Bot**, enter the bot token and your numeric private Chat ID, then save.
3. Send `/start` to see the available commands:
   - `/today` — today’s events and unfinished tasks.
   - `/add <task name>` — add a task to VeloDesk.
   - `/done <number>` — complete an unfinished task by its number in the current task list.

The bot only handles messages from the configured private Chat ID. The token is stored locally in the app’s WebView storage and is not included in VeloDesk JSON backups. Keep it private and revoke it with BotFather if it is exposed.

Telegram polling and reminders require VeloDesk to be running with an internet connection. Closing the main window hides VeloDesk in the system tray; quitting the app or turning off the computer stops the bot.

## Build from source

You will need Node.js/npm, Rust, and the platform prerequisites for [Tauri v2](https://v2.tauri.app/start/prerequisites/).

```powershell
npm install
npm run build
```

The Windows x64 NSIS installer is generated under `src-tauri/target/release/bundle/nsis/`.
