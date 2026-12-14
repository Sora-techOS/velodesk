# VeloDesk

**VeloDesk v2.0.0 — Rust Edition** is a lightweight desktop study planner built with **Tauri v2** and **Rust**. It brings your UIT class schedule, subjects, and study tasks together in one focused workspace.

## Highlights

- **Import UIT schedules:** Load a `.ics` timetable and organize class events in VeloDesk.
- **Subject Locker (Tủ Môn Học):** Keep course details, notes, and study links together; subjects can also be added from an imported timetable.
- **Mini-Mode:** Switch to a compact floating study view with your current subject and next task.
- **Media controls:** Use media playback controls from the app while you study.
- **Lightweight:** The Windows x64 installer is approximately **2.44 MiB**; typical memory use is around **38 MB**.

## Download

Download the Windows x64 installer from the [VeloDesk v2.0.0 release](https://github.com/Sora-techOS/velodesk/releases/tag/v2.0.0):

**`VeloDesk_2.0.0_x64-setup.exe`**

## Build from source

You will need Node.js/npm, Rust, and the platform prerequisites for [Tauri v2](https://v2.tauri.app/start/prerequisites/).

```powershell
npm install
npm run tauri build
```

## Technology

- Desktop application: Tauri v2
- Native backend: Rust
- Interface: HTML, CSS, and JavaScript

## License

No license has been specified for this project yet.
