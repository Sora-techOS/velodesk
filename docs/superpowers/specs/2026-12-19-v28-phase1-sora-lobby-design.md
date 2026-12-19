# VeloDesk v2.8 — Phase 1 Design: Sora Sanctuary Lobby, Animated 2D Chibi Sora, & Smart NLU/AI Chat

**Date:** 2026-12-19  
**Target Branch:** `feat/v2.8-sora-lobby` (branched cleanly from `ecbc360` on top of `v2.7.0`)  
**Scope:** Phase 1 of the v2.8 roadmap (Desktop Sora Sanctuary Lobby + Animated 2D Chibi Sora + Cozy Room Backdrop + Calendar Tab Refactor + Complete All-Day Sync/UI + Hybrid Workers AI Chat + Forward-Compatible API for Phase 2 Voice & Phase 3 Android)

---

## 1. Intent & The Why

VeloDesk v2.7.0 works reliably for UIT schedules, exam radar, offline KaTeX exercises, and signed auto-updates (`Restart to update`), but opening the app still feels like opening a spreadsheet/calendar first. The user wants VeloDesk to evolve into a **personal companion sanctuary centered around Sora Honda** (*Can't Defy the Lonely Girl* / *Lonely Girl ni Sakaraenai*):

1. **Calendar becomes a tool, not the whole identity:** The existing 3-column calendar workspace stays 100% intact behind the **`📅 Lịch`** top tab (next to **`📐 Bài tập`**), while **`🏠 Sảnh`** becomes the cozy default landing screen.
2. **Living 2D Chibi Sora in a Cozy Anime Room:** An animated 2D Chibi Sora Honda walks across a dedicated cozy anime study/dorm room backdrop (free of overlapping giant portraits), pauses to breathe and blink naturally, turns toward the user, and softly blushes/smiles with Kuudere dialogue when clicked or chatted with — drawn faithfully from the user's 4 chosen official manga/color reference images.
3. **Finishing all-day support & making Sora conversational:** Build directly on commit `ecbc360` (which added NLU parsing for `cả ngày`, `> 60`-day omitted-year rollover, `tui`, and `oki` acks) by completing cloud sync persistence of `allDay`, Calendar All-Day UI rendering, conflict/reminder exclusions, and adding Hybrid Cloudflare Workers AI (`env.AI`) natural conversation on both Telegram and Desktop Lobby.
4. **De-risking Phase 2 & Phase 3 now:** Design the Desktop Lobby chat API (`POST /api/chat`) and character mood/subtitle hooks so **Phase 2 (Ichinose Kana Japanese voice + Viet subtitle on local RTX 4050)** and **Phase 3 (Android Companion App)** plug in without breaking the user's working `v2.7.0` setup during January 2027 final exams (`04/01`–`13/01/2027`).

---

## 2. Goals, Non-Goals, and Anti-Goals

### Goals
- Add **`🏠 Sảnh`** as the first tab in `.workspace-switcher` and default landing view (`State.mainView = 'lobby'`, persisted in `ls_main_view`), while keeping **`📅 Lịch`** (exact 3-column layout + existing `#sora-art-layer` manga wallpapers) and **`📐 Bài tập`** (3-tier KaTeX bank) 100% intact.
- Generate and integrate:
  1. A **dedicated cozy anime room backdrop** (`ui/images/lobby/sora-room-night.jpg`, styled smoothly for both Night & Daylight themes) displayed in Lobby mode while hiding `#sora-art-layer` so Chibi Sora never clashes with a full-height background portrait.
  2. A **consistent multi-state transparent PNG 2D Chibi Sora sprite set** (`idle`, `blink`, `smile`, `walk1`, `walk2`) faithfully derived from the user's 4 uploaded official references, **visually approved by the user via preview sheet before finalizing**.
- Drive Chibi Sora with a 60fps animation state machine (`walk`, `idle`, `blink`, `smile_blush`, interactive head-pat/click reaction, zero CPU usage when hidden, in Mini-Mode, or off-tab).
- Provide a minimal Lobby HUD (clock + time-of-day line + zen hide-HUD toggle, compact top-right "Sắp tới & Radar thi" card linking to Calendar, and a bottom **Direct Sora Chat Bar** with speech bubble above Chibi Sora).
- Add a direct **`📐 Bài tập (N)`** button to each subject card in **Tủ Môn Học** (`ui/js/subjects.js`) jumping straight into that subject in `ExerciseBank`.
- Complete **All-Day event (`allDay: true`)** support on top of `ecbc360`: preserve `allDay` in `cleanEvents()` and `cloudSnapshot()`, ignore all-day events in `findEventConflicts()`, skip 30-min pre-event pings (relying on the existing **`05:30`** morning briefing), exclude from study-hour workload totals, and render a dedicated **All-Day strip** in Week/Day views + `Cả ngày` pill in Month view + `Cả ngày` checkbox in Event Modal.
- Add **Hybrid Cloudflare Workers AI chat (`env.AI`)** for natural free-form Sora Honda conversation on Telegram and Desktop (`POST /api/chat`), with **short-term rolling chat memory** (capped at 24 turns and auto-pruned after **7 days**, encrypted with AES-GCM inside `bot_state` + mirrored in Desktop `localStorage`).
- **Verification & Release Gate (User Choice 2A):** Deliver a fully tested `feat/v2.8-sora-lobby` branch verified live with the user via `cargo tauri dev` BEFORE executing live Worker deploy, signed NSIS build, merge to `main`, or GitHub Release `v2.8.0`.

### Non-Goals (Explicitly Deferred to Later Phases)
- **Phase 2 (`v2.8.1`):** Local RTX 4050 **Ichinose Kana** Japanese TTS engine (GPT-SoVITS / AivisSpeech), Japanese translation + audio streaming, and PC-offline fallback. *(Phase 1 only reserves the `replyJa` subtitle/mood contract.)*
- **Phase 3 (`v2.8.2`):** Android Companion App (PWA / GitHub Actions APK) & mobile FCM notifications. *(Phase 1 only exposes clean `/api/chat` and `/api/sync` contracts ready for mobile.)*
- Live2D (`.moc3`) runtime integration or custom room furniture editor.
- Changing the existing **`05:30`** morning briefing schedule (`05:30–07:30` window remains completely untouched).
- Deploying to production Cloudflare Worker or publishing GitHub Release `v2.8.0` until the user signs off on the local `cargo tauri dev` preview.

### Anti-Goals (Failure Conditions Even If Code Compiles)
- **Uncanny 1-image face warping:** Never deform a single static PNG to fake blinking or smiling. Blinking and smiling must swap cleanly aligned sprite frames.
- **Breaking v2.7.0 / `ecbc360` compatibility:** Calendar 3-column view, `.ics` import, Exam Radar, Tasks, Notes, KaTeX offline bank, Spotify widget, Mini-Mode, Telegram sync, and all existing `ecbc360` tests (`07:00–22:00` all-day hours, `> 60`-day rollover) must remain passing and regression-free.
- **Hanging or broken chat offline:** If Cloudflare Workers AI fails, times out, or Desktop is offline/unconfigured, chat must fall back cleanly to local `SoraNaturalLanguage` + `SoraPersona` within a strict timeout.
- **Privacy or secret regression:** Never keep unbounded chat logs (strictly enforce 7-day TTL + 24-turn cap, encrypted at rest with AES-GCM) and never send `botToken`, encryption keys, raw local-only private notes, or `SYNC_SECRET` to any LLM prompt or unauthenticated endpoint.

---

## 3. Constraints & Reference Assets

- **Branch & Base Commit:** Branch `feat/v2.8-sora-lobby` cut directly on top of `ecbc360` (`fix(sora): support all-day events, smart DD/MM year rollover, tui pronoun, and casual acks`).
- **User-Uploaded Sora Honda Reference Images (for Sprite Generation):**
  - Chibi proportions & wide kuudere eyes: `C:/Users/Gia Kiet/.gemini/antigravity/brain/60bbff4f-eb77-4149-b80a-ef68eab6200b/.user_uploaded/media_1797676472184_331b635d.jpg`
  - Full-body official uniform palette (peach-blonde outward-flipped bob, amber eyes, white shirt, thin crimson double-loop string ribbon, oversized sky-blue cardigan with white upper-arm band & double white cuff/hem stripes, grey pleated skirt, black knee socks): `C:/Users/Gia Kiet/.gemini/antigravity/brain/60bbff4f-eb77-4149-b80a-ef68eab6200b/.user_uploaded/media_1797676472278_26d40763.jpg`
  - Clean anime lineart/eye color portrait: `C:/Users/Gia Kiet/.gemini/antigravity/brain/60bbff4f-eb77-4149-b80a-ef68eab6200b/.user_uploaded/media_1797676472276_de708ae8.jpg`
  - Kuudere cheek blush expression: `C:/Users/Gia Kiet/.gemini/antigravity/brain/60bbff4f-eb77-4149-b80a-ef68eab6200b/.user_uploaded/media_1797676472334_f43f8662.jpg`
- **Asset Generation Toolchain:** Built-in `image-generator` subagent (zero external API keys required) + local Python/Pillow post-processing for clean alpha transparency and identical foot-baseline alignment across all 5 sprite frames.
- **Shared Core Modules:** `ui/js/natural-language.js` and `ui/js/sora-persona.js` are shared by BOTH Desktop WebView (`ui/index.html`) and Cloudflare Worker (`cloud/worker/index.mjs`); keep them zero-dependency pure JS.
- **Offline-First Desktop Assets:** All Chibi sprites (`ui/images/chibi/`) and Lobby room backdrop (`ui/images/lobby/`) live locally inside `ui/images/` (zero CDN hotlinks).
- **Security:** `POST /api/chat` enforces the exact same `Authorization: Bearer <SYNC_SECRET>` and HTTPS check (localhost allowed in dev) as `/api/sync`.

---

## 4. Approaches Considered

### A. Chibi Sora 2D Character Asset & Animation
1. **Multi-state 2D Chibi Sprite Set generated from the user's 4 official Sora references (Selected):**
   - Uses built-in `image-generator` referencing the 4 uploaded Kashikaze images to create 5 tightly aligned transparent PNGs (`idle`, `blink`, `smile`, `walk1`, `walk2`), presented as a visual preview sheet for user approval before wiring into `ui/images/chibi/`.
   - *Trade-off:* ~500 KB–1.2 MB total asset size and requires careful alpha-matting + baseline alignment, but yields authentic anime art quality with genuine blinking, smiling, and walking (and reuses cleanly on Android in Phase 3).
2. **Single static PNG + CSS squash/stretch only (Rejected):** Cannot blink or smile authentically.
3. **Pure SVG vector rig in code (Rejected):** Geometric/flat look does not match the user's chosen Kashikaze manga aesthetic.

### B. Lobby Background Treatment (User Choice 1A)
1. **Dedicated Cozy Anime Study/Dorm Room Backdrop for Lobby + Preserve `#sora-art-layer` for Calendar (Selected — User Choice 1A):**
   - Generate a cozy warm-lit anime room/desk backdrop (`ui/images/lobby/sora-room-night.jpg`, with subtle CSS daylight filter adjustment in Daylight mode) rendered inside `#sora-lobby-view`, while hiding `#sora-art-layer` whenever `#app.lobby-mode` is active so Chibi Sora walks cleanly across a real floor without colliding with a giant Sora portrait.
   - Switching to `📅 Lịch` or `📐 Bài tập` removes `.lobby-mode`, immediately restoring `#sora-art-layer` and the topbar `🖼` wallpaper switcher identically.
   - *Trade-off:* Adds 1 room backdrop asset to generate & review alongside the Chibi sprites, but gives the Lobby genuine visual-novel/dorm atmosphere.
2. **Dim/blur existing `#sora-art-layer` (Rejected):** Still shows a giant blurred face behind a tiny Chibi Sora.
3. **Stars-only void backdrop (Rejected):** Feels emptier than a cozy personal room.

### C. All-Day Event Compatibility with `ecbc360` (Our Engineering Call)
1. **Preserve `ecbc360`'s canonical `07:00–22:00`, `Cả ngày (07:00–22:00)`, and `> 60`-day rollover while completing sync/UI/conflict pieces (Selected — Our Call):**
   - Keeps all existing `ecbc360` unit tests passing, ensures zero schema churn in D1, and keeps un-updated `v2.7.0` desktops rendering sane daytime blocks if they sync before upgrading.
   - Completes what `ecbc360` omitted: preserve `allDay: true` through `cleanEvents()` and `cloudSnapshot()`, ignore `allDay` events in `findEventConflicts()`, skip 30-min pre-event pings (keeping the `05:30` morning briefing), exclude from study-hour workload totals, and render a dedicated All-Day banner strip in Week/Day views + `Cả ngày` modal toggle.
2. **Rewrite `ecbc360` to `00:00–23:59` and `30`-day rollover (Rejected):** Breaks existing passing tests and risks rendering ugly 24-hour blocks on un-updated desktops.

### D. Conversational AI & Rolling 7-Day Short-Term Memory (User Refined)
1. **Rule-first NLU + 0ms `ack` + Cloudflare Workers AI (`env.AI`) with Encrypted 7-Day Rolling Memory (Selected — User Refined):**
   - Deterministic schedule/task/exam/note/ack commands stay 0ms and 100% predictable.
   - Unmatched conversational messages invoke `env.AI` (`@cf/meta/llama-3.1-8b-instruct` → fallback `@cf/mistralai/mistral-small-3.1-24b-instruct`, 8s timeout) with a Sora Honda Kuudere system prompt + compact read-only agenda/exam context + recent short-term chat turns.
   - **Short-Term Memory (per user preference: 2–3 days up to 1 week):** Store a bounded `chatMemory` array (max **24 turns**, each ≤ 300 chars, **auto-pruned after 7 days** via `now - ts > 7 * 86400 * 1000`) inside the existing AES-GCM encrypted D1 `bot_state` (shared seamlessly across Telegram & Desktop `/api/chat`, and mirrored in Desktop `localStorage` for offline continuity). Update Worker landing page and Desktop consent modal copy accurately to reflect encrypted 7-day auto-expiring short-term memory.
2. **Unbounded permanent chat history (Rejected):** Unnecessary since long-term notes live on the app; bloats D1 payload and token budget.

---

## 5. Detailed Design

### 5.1 Topbar Navigation & Workspace Switcher (`ui/index.html`)
- Update `.workspace-switcher` to 3 tabs:
  1. `🏠 Sảnh` (`id="ws-tab-lobby"`, `switchMainView('lobby')`) — default landing view on fresh install and on first upgrade to v2.8 (tracked via one-time `ls_v28_lobby_defaulted` migration flag so user's subsequent choice in `ls_main_view` is always respected).
  2. `📅 Lịch` (`id="ws-tab-calendar"`, `switchMainView('calendar')`) — exact v2.7.0 3-column workspace (`#sidebar-left`, `#calendar-view`, `#sidebar-right`) with `#sora-art-layer` visible.
  3. `📐 Bài tập` (`id="ws-tab-exercises"`, `switchMainView('exercises')`) — existing 3-tier KaTeX Exercise Bank.
- When `mode === 'lobby'`:
  - `#app` receives class `.lobby-mode` (`grid-template-columns: minmax(0, 1fr)`), hiding `#sidebar-left`, `#sidebar-right`, `#sidebar-toggle-btn`, and `#sora-art-layer` (also dimming/hiding the `#wallpaper-toggle-btn` or labeling it clearly for Calendar mode).
  - `#sora-lobby-view` becomes visible; `#calendar-view` and `#exercise-bank-view` are hidden.
  - `SoraLobby.onShow()` starts the 60fps loop and refreshes HUD data.
- When leaving `lobby`: `SoraLobby.onHide()` cancels `requestAnimationFrame` cleanly.
- Keyboard shortcuts (outside inputs): `1` / `2` / `3` switch `Sảnh` / `Lịch` / `Bài tập`; `/` focuses the Lobby chat input when in `lobby`; `Space` continues toggling Spotify.

### 5.2 Sảnh Chính, Cozy Room Backdrop & Animated 2D Chibi Sora (`ui/js/sora-lobby.js`, `ui/images/lobby/`, `ui/images/chibi/`)
- **Visual Approval Checkpoint (Before Finalizing Assets):**
  - Generate `ui/images/lobby/sora-room-night.jpg` (cozy Japanese anime bedroom/study room with warm lamp light, wooden floor space across the lower third for walking, window overlooking starry night sky, zero characters in the room) and the 5 Chibi Sora sprites (`sora-chibi-idle.png`, `sora-chibi-blink.png`, `sora-chibi-smile.png`, `sora-chibi-walk1.png`, `sora-chibi-walk2.png`) from the user's 4 reference images.
  - Run Python/Pillow post-processing to verify crisp alpha transparency and identical foot-baseline height across all 5 sprites, assemble a single preview contact sheet, and **show it to the user for visual approval** before finalizing `ui/images/`.
- **Layout inside `#sora-lobby-view`:**
  - Full-bleed cozy room layer (`sora-room-night.jpg` with smooth CSS daylight palette adjustment in Daylight theme) + subtle bottom floor gradient for legibility.
  - **Top-left floating glass card:** Large clock (`HH:MM`), Vietnamese date, time-of-day Sora status line, and zen toggle (`👁 Ẩn HUD`) to hide floating cards for pure chill mode.
  - **Top-right floating glass card (`🎯 Sắp tới`):** Shows up to 2 upcoming events today (or next scheduled class) + nearest exam countdown from `SoraNaturalLanguage.collectUpcomingExams`. Clicking jumps straight to `📅 Lịch`.
  - **Center Interactive Stage (`#sora-stage`):**
    - Dynamic ground shadow ellipse beneath Sora's feet tracking her `x` position and vertical bounce.
    - Chibi Sora sprite (`~195–230px` responsive height, crisp rendering) swapping cleanly between `idle`, `blink`, `smile`, `walk1`, `walk2`.
    - Floating **Sora Speech Bubble** anchored above her head displaying Vietnamese text (`replyVi`), plus a reserved hidden subtitle slot (`replyJa`) ready for Phase 2 Ichinose Kana voice + Viet sub.
    - Optional tiny stage settings button allowing the user to upload a custom Chibi PNG override (`localStorage`) anytime.
  - **Bottom Direct Chat Dock:**
    - Glass input bar (`💬 Nhắn với Sora...`) + Send button + quick chips (`Hôm nay có gì?`, `Radar thi`, `Rảnh lúc nào?`) + toggleable compact chat history drawer (syncing with the 7-day rolling short-term memory in `localStorage` `ls_sora_chat_memory` and `/api/chat`).
- **60fps Animation State Machine (`SoraChibiStage`):**
  - **Autonomous Walking:** Every 4–9s picks a random destination `x` in `[14%, 86%]` of stage width; flips horizontally (`scaleX(dir)`) toward target; alternates `walk1` / `walk2` every ~220ms with smooth sine-wave vertical step bounce (`4–6px`) and gentle body sway (`±2deg`).
  - **Idle & Natural Blinking:** Stops at target; gentle breathing oscillation (`scaleY` 1.0 → 1.016 over 2.6s); random blink every `2.6s–5.4s` swapping to `blink` frame for `120–150ms` (20% chance of double-blink).
  - **Interactive Reactions:** Hovering near idle Sora makes her face the cursor; clicking/head-patting Sora triggers `react_smile` (swaps to `smile` blush frame for 2.4s, cute hop, 2–3 fading sparkle particles, Kuudere line in speech bubble); chat responses drive expression via returned `mood` (`happy`/`blush` → `smile`, `calm` → `idle`, `warn` → attentive tilt).
  - **Performance Guard:** Pauses `requestAnimationFrame` automatically on `document.hidden`, Mini-Mode entry, or switching away from `lobby`.

### 5.3 Tủ Môn Học → Kho Bài Tập Shortcut (`ui/js/subjects.js`, `ui/js/exercises.js`)
- On each subject card in `SubjectsModule.render()`, render a compact pill button `📐 Bài tập (N)` displaying live exercise count for that subject from `State.exercises`.
- Clicking calls `ExerciseBank.openForSubject(subj.id)` (selecting that subject in Tier 1 and calling `switchMainView('exercises')`).

### 5.4 Completing All-Day Events & Hybrid Workers AI Chat
1. **Sync & Conflict Completion (building cleanly on `ecbc360`):**
   - `cloud/worker/index.mjs` (`cleanEvents`): Preserve `allDay: event.allDay === true`.
   - `ui/js/telegram.js` (`cloudSnapshot` & `mergeLocalFields`): Preserve `allDay: Boolean(event.allDay)`.
   - `ui/js/natural-language.js` (`findEventConflicts`): Skip events where `candidate.allDay === true || event.allDay === true` so all-day reminders never report false overlaps with timed classes.
   - `cloud/worker/index.mjs` (30-min pre-event reminder cron): Skip `event.allDay === true` (already reported cleanly in the **`05:30`** morning briefing).
2. **Desktop Calendar All-Day UI (`ui/index.html`):**
   - **Event Modal:** Add `Cả ngày` checkbox (`#ev-allday`). When checked, sets `allDay: true`, disables `#ev-start` / `#ev-end` (defaulting stored values to `07:00`–`22:00` to match `ecbc360`).
   - **Week View & Day View:** Render a compact, column-aligned **All-Day strip** (`.allday-row`) directly below day headers and above the `07:00` grid whenever any visible day contains an `allDay` event. Exclude `allDay` events from the hourly timeline grid so they never block 15 hourly rows.
   - **Month View, Upcoming, & Workload:** Display `Cả ngày` badge instead of `07:00–22:00`; exclude `allDay` events from study-hour workload totals.
3. **Hybrid Cloudflare Workers AI Chat & Shared `POST /api/chat` (`cloud/worker/index.mjs`, `ui/js/sora-persona.js`):**
   - Extract shared message-handling core `processSoraMessage(text, state, env, { now, seed, cloudMode })` used by BOTH Telegram webhook and `POST /api/chat`, reading & updating `state.chatMemory` (bounded to **24 turns** and **auto-pruned after 7 days**, encrypted with AES-GCM inside `bot_state`).
   - **Hybrid AI fallback (`generateSoraAiReply`):**
     - Runs ONLY when `natural.intent === 'fallback'` AND `env.AI` is bound.
     - Model chain: `@cf/meta/llama-3.1-8b-instruct` → fallback `@cf/mistralai/mistral-small-3.1-24b-instruct`, 8s `AbortController` timeout, max 180 tokens, temperature 0.7.
     - System prompt embodies **Sora Honda (本田 空)** Kuudere tone (calm, deadpan, subtly caring, concise 1–3 Vietnamese sentences calling user `anh` and self `em`, never claiming to have altered schedules unless a command actually ran).
     - Prompt includes the pruned recent turns from `state.chatMemory` (up to the last 10 turns within the 7-day window) plus ONLY current Vietnam date/time, today's event summaries (max 6), nearest 3 exams with countdown days, and top 5 pending tasks (NEVER secrets, tokens, or local-only private notes).
     - Graceful fallback to `SoraPersona.chatReply('fallback', seed)` on timeout/error/missing `env.AI`.
   - **Authenticated `POST /api/chat`:**
     - Requires `Authorization: Bearer <SYNC_SECRET>` + HTTPS (`localhost` permitted for dev).
     - Request: `{ text: string }` (max 1000 chars).
     - Response: `{ ok: true, reply: string, replyJa: '', mood: 'calm' | 'happy' | 'blush' | 'warn', mutated: boolean, chatMemory: Array<{ role, text, ts }>, snapshot?: Snapshot }` — persists updated encrypted `bot_state` (including pruned `chatMemory` + any schedule/task/note mutation) to D1 cleanly.
   - **Privacy Copy Alignment:** Update the consent text in `ui/index.html` and the Worker landing page (`cloud/worker/index.mjs`) to state accurately that short-term chat memory is AES-GCM encrypted and auto-deleted after 7 days (while local-only app notes remain strictly on-device).
   - **Desktop Lobby Chat Client (`ui/js/sora-lobby.js`):**
     - When Cloud Sync is configured and online, calls `POST /api/chat` (updating local `ls_sora_chat_memory` and merging returned `snapshot` immediately on mutation so Calendar/Radar/Tasks update live).
     - When offline or unconfigured (or on network failure), executes local `SoraNaturalLanguage` + `SoraPersona` directly against `State` and appends to local 7-day pruned `ls_sora_chat_memory` so Lobby chat works 100% offline too.

### 5.5 Verification & Release Gate (User Choice 2A)
- All automated Worker and Frontend tests pass (`node --test cloud/worker/index.test.mjs cloud/worker/frontend.test.mjs`) with full coverage of new features.
- Launch `cargo tauri dev` locally on branch `feat/v2.8-sora-lobby` so the user verifies Sảnh chính, Chibi Sora animation, room backdrop, Calendar All-Day strip, Tủ Môn shortcut, and Sora chat in person.
- Only AFTER user approval of the live preview: deploy Worker (`npm run cloud:deploy`), bump version to `2.8.0`, build signed NSIS installer + `latest.json`, merge to `main`, and publish GitHub Release `v2.8.0`.

---

## 6. Builder Decisions (Left to Implementation Plan)

- Exact CSS spacing, glass shadow tokens, keyframe curves, and sparkle particle styles inside `#sora-lobby-view`.
- Exact `image-generator` prompts and Python/Pillow chroma-key/baseline-alignment script details (subject to user visual approval of the preview sheet).
- Exact unit test fixtures and `env.AI` mock helpers in `cloud/worker/index.test.mjs` and `cloud/worker/frontend.test.mjs`.
- Exact release notes phrasing when the user triggers the final `v2.8.0` publish after `cargo tauri dev` verification.
