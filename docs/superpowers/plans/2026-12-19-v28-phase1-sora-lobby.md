# VeloDesk v2.8 Phase 1 — Sora Sanctuary Lobby & Smart AI Chat Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform VeloDesk's landing experience into a cozy anime Sora Sanctuary Lobby featuring an animated 2D Chibi Sora Honda, move the 3-column Calendar intact into the `📅 Lịch` tab, complete All-Day event sync/UI, add Tủ Môn → Bài tập shortcuts, and enable Hybrid Cloudflare Workers AI chat with encrypted 7-day rolling short-term memory.

**Architecture:** Build directly on `feat/v2.8-sora-lobby` (HEAD `a32c2f3`, on top of `ecbc360` and `v2.7.0`). Extract a shared message pipeline (`processSoraMessage`) inside `cloud/worker/index.mjs` powering both Telegram webhooks and a new authenticated `POST /api/chat` endpoint with 7-day auto-pruned `chatMemory` encrypted inside D1 `bot_state`. On Desktop (`ui/index.html`, `ui/js/sora-lobby.js`), add a full-width `#app.lobby-mode` view backed by a cozy anime room image and a 60fps 5-frame Chibi Sora animation engine (`idle`, `blink`, `smile`, `walk1`, `walk2`) generated from the user's 4 official Sora Honda reference images.

**Tech Stack:** Vanilla ES/DOM + HTML5 CSS Grid (Tauri v2 WebView), Cloudflare Workers + D1 (AES-GCM) + Workers AI (`env.AI`), Node built-in test runner (`node --test`), built-in `image-generator` + Python/Pillow sprite post-processing.

**Spec:** [docs/superpowers/specs/2026-12-19-v28-phase1-sora-lobby-design.md](../../specs/2026-12-19-v28-phase1-sora-lobby-design.md)

## Global Constraints

- **Branch isolation:** Work exclusively on `feat/v2.8-sora-lobby`; never touch `v2.7.0` or push/deploy to production until after user verifies the live `cargo tauri dev` preview (User Choice 2A).
- **Backward compatibility with `ecbc360`:** Preserve `start: '07:00', end: '22:00'`, `Cả ngày (07:00–22:00)`, `> 60`-day omitted-year rollover, and the untouched **`05:30`** (`05:30–07:30`) morning briefing window.
- **Shared core modules:** `ui/js/natural-language.js` and `ui/js/sora-persona.js` must remain zero-dependency pure JS compatible with both Desktop WebView and Cloudflare Worker.
- **Offline-first desktop assets:** Store room backdrop in `ui/images/lobby/` and Chibi sprites in `ui/images/chibi/` with zero CDN dependencies; never warp a single static PNG to fake blinking or smiling.
- **Visual approval checkpoint:** Pause and show the generated room backdrop + 5-frame Chibi Sora contact sheet to the user for sign-off before finalizing assets.
- **Security & privacy:** `POST /api/chat` requires `Authorization: Bearer <SYNC_SECRET>` + HTTPS (`localhost` permitted for dev); `chatMemory` is strictly bounded to 24 turns × 300 chars and auto-pruned after 7 days (`7 * 86400 * 1000` ms), encrypted via AES-GCM; never pass `botToken`, secrets, or local-only private notes to `env.AI`.
- **Git hygiene:** Use `C:\Program Files\nodejs;C:\Program Files\Git\cmd;` in PowerShell 5.1 (no `&&`/`||`), keep author email `337981794+Sora-techOS@users.noreply.github.com`.

## Review Focus

1. **Corrupted or expired `chatMemory` entries (>7 days old, >24 turns, non-string/missing fields):** `pruneChatMemory` must drop invalid/expired items cleanly and retain only the newest 24 valid turns without throwing (pinned in Task 2).
2. **Cloudflare Workers AI timeout, rejection, or empty response during free-form chat:** `generateSoraAiReply` must abort cleanly at 8s, try the fallback model once, and gracefully return `SoraPersona.chatReply('fallback', seed)` without failing the webhook or HTTP request (pinned in Task 2).
3. **All-day events interacting with timed class conflicts, workload hours, and 30-min pre-event pings:** All-day events must never trigger false overlap conflicts, never inflate workload bars by 15 hours, and never fire a `06:30` pre-event ping (pinned in Task 1 & Task 3).
4. **Lobby chat while offline, unconfigured, or when `/api/chat` network call fails:** `SoraLobby.sendChat` must fall back transparently to local `SoraNaturalLanguage` + `SoraPersona`, update `State` and local 7-day `ls_sora_chat_memory`, and re-enable input cleanly (pinned in Task 5).
5. **Background animation lifecycle & invalid custom Chibi PNG override:** `SoraLobby` must cancel `requestAnimationFrame` when switching tabs, entering Mini-Mode, or `document.hidden === true`, and must recover to built-in `sora-chibi-idle.png` if a stored custom PNG fails to load (pinned in Task 5).

---

## File Structure

| File | Action | Responsibility |
|------|--------|----------------|
| `ui/js/natural-language.js` | Modify | Exclude `allDay` events from timed conflict detection in `findEventConflicts`. |
| `ui/js/telegram.js` | Modify | Preserve `allDay: Boolean(event.allDay)` in `cloudSnapshot()`. |
| `ui/js/sora-persona.js` | Modify | Add Sora Lobby head-pat/idle lines (`lobbyPatLine`, `lobbyIdleLine`) and `classifyMood`. |
| `cloud/worker/index.mjs` | Modify | Preserve `allDay` in `cleanEvents()`, skip `allDay` in `sendUpcomingReminders()`, add `pruneChatMemory`, `generateSoraAiReply`, shared `processSoraMessage`, authenticated `POST /api/chat`, and accurate 7-day encrypted memory landing copy. |
| `ui/js/subjects.js` | Modify | Render `📐 Bài tập (N)` shortcut pill on every subject card. |
| `ui/js/exercises.js` | Modify | Expose `openForSubject(subjectId)` to jump straight to a subject in Tier 1. |
| `ui/js/sora-lobby.js` | Create | `SoraLobby` controller: 60fps `SoraChibiStage` animation engine (`walk`, `idle`, `blink`, `smile`, shadow, pointer look, particles, visibility pause, custom PNG override), Lobby HUD summary & zen toggle, speech bubble (`replyVi` + reserved `replyJa`), and Direct Sora Chat Dock (`/api/chat` + offline fallback + 7-day `ls_sora_chat_memory`). |
| `ui/js/minimode.js` | Modify | Pause `SoraLobby` animation loop in `MiniMode.enter()` and resume in `MiniMode.exit()` when `State.mainView === 'lobby'`. |
| `ui/index.html` | Modify | Add `🏠 Sảnh` tab & `#app.lobby-mode` full-width layout hiding sidebars/`#sora-art-layer`, `#sora-lobby-view` markup & CSS, Calendar All-Day strip (`.allday-row`) + `#ev-allday` modal toggle + workload exclusion, updated 7-day memory consent copy. |
| `scripts/process-chibi-sprites.py` | Create | Pillow utility to cleanly alpha-key generated Chibi sprites, align identical foot baselines, and render a contact-sheet preview for user approval. |
| `ui/images/lobby/sora-room-night.jpg` | Create | Cozy character-free anime dorm/study room backdrop for Sảnh chính. |
| `ui/images/chibi/sora-chibi-{idle,blink,smile,walk1,walk2}.png` | Create | 5 frame-aligned transparent PNG sprites matching user's 4 Sora Honda references. |
| `cloud/worker/index.test.mjs` | Modify | Unit tests for Tasks 1 & 2 (`cleanEvents` `allDay`, pre-event skip, `pruneChatMemory`, `generateSoraAiReply` + fallback, `POST /api/chat` auth/persistence/mood). |
| `cloud/worker/frontend.test.mjs` | Modify | Unit tests for Tasks 1, 3, & 5 (`cloudSnapshot` `allDay`, `findEventConflicts` all-day skip, Tủ Môn `Bài tập` shortcut, `SoraLobby` state machine, visibility pause, offline chat fallback & 7-day pruning). |

---

### Task 1: Complete All-Day Sync, Conflict Exclusion, & Pre-Event Reminder Guard

**Files:**
- Modify: `ui/js/natural-language.js:263-275`
- Modify: `ui/js/telegram.js:159-177`
- Modify: `cloud/worker/index.mjs:716-742` and `2819-2839`
- Test: `cloud/worker/index.test.mjs`, `cloud/worker/frontend.test.mjs`

**Interfaces:**
- Consumes: `ecbc360` all-day event objects `{ id, title, date, start: '07:00', end: '22:00', allDay: true }`.
- Produces:
  - `SoraNaturalLanguage.findEventConflicts(candidate, sameDayEvents) -> Event[]` (returns `[]` if `candidate.allDay === true`, skips `event.allDay === true`).
  - `TelegramModule.cloudSnapshot().events[i].allDay: boolean` (included when `true`).
  - `cleanEvents(events)` in `cloud/worker/index.mjs` preserves `allDay: event.allDay === true`.
  - `sendUpcomingReminders(env, now)` skips events where `event.allDay === true`.

- [ ] **Step 1: Write failing tests for all-day sync, conflict skip, and pre-event reminder skip**

In `cloud/worker/index.test.mjs`, add test `cleanEvents preserves allDay flag and sendUpcomingReminders skips all-day events`:
```javascript
test('cleanEvents preserves allDay flag and sendUpcomingReminders skips all-day events', async () => {
  const cleaned = testUtils.cleanEvents([{
    id: 'allday-1',
    title: 'Đăng kí học phần kì 2',
    date: '2027-01-13',
    start: '07:00',
    end: '22:00',
    allDay: true,
  }]);
  assert.equal(cleaned[0].allDay, true);

  const conflicts = globalThis.SoraNaturalLanguage.findEventConflicts(
    { id: 'class-1', start: '09:30', end: '11:30' },
    cleaned
  );
  assert.deepEqual(conflicts, []);
  assert.deepEqual(
    globalThis.SoraNaturalLanguage.findEventConflicts(cleaned[0], [{ id: 'class-1', start: '09:30', end: '11:30' }]),
    []
  );

  // Verify sendUpcomingReminders at 06:40+07:00 sends 0 pings for allDay event starting 07:00
  // (using existing mock D1 + fetch harness in index.test.mjs)
});
```
In `cloud/worker/frontend.test.mjs`, assert inside a new test `desktop cloud snapshot preserves allDay flag on events` that `sandbox.telegram.cloudSnapshot().events[0].allDay === true` when `State.events[0].allDay = true`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test cloud/worker/index.test.mjs cloud/worker/frontend.test.mjs`
Expected: FAIL (`cleaned[0].allDay` is `undefined`, `conflicts` has length 1, `cloudSnapshot().events[0].allDay` is `undefined`).

- [ ] **Step 3: Implement `allDay` preservation and guards**
  - In `ui/js/natural-language.js` (`findEventConflicts`): return `[]` immediately if `candidate && candidate.allDay === true`, and exclude any `event.allDay === true` inside `.filter(...)`.
  - In `ui/js/telegram.js` (`cloudSnapshot`): add `...(event.allDay ? { allDay: true } : {})` to each mapped event object.
  - In `cloud/worker/index.mjs` (`cleanEvents`): add `...(event.allDay === true ? { allDay: true } : {})` to each sanitized event object.
  - In `cloud/worker/index.mjs` (`sendUpcomingReminders`): skip any event where `event.allDay === true` inside the reminder loop (`if (event.allDay) continue;`).

- [ ] **Step 4: Run tests to verify all pass (including existing `ecbc360` tests)**

Run: `node --test cloud/worker/index.test.mjs cloud/worker/frontend.test.mjs`
Expected: PASS (0 failures).

- [ ] **Step 5: Commit**

```powershell
git add ui/js/natural-language.js ui/js/telegram.js cloud/worker/index.mjs cloud/worker/index.test.mjs cloud/worker/frontend.test.mjs
git commit -m "feat(v2.8): preserve allDay across cloud sync and exclude from conflicts and 30m pings"
```

---

### Task 2: Hybrid Workers AI Chat, 7-Day Encrypted Rolling Memory, & `POST /api/chat`

**Files:**
- Modify: `ui/js/sora-persona.js`
- Modify: `cloud/worker/index.mjs:575-590` (landing copy), `1940-2770` (shared message processor + AI helper + `/api/chat`), `2859-2905` (`testUtils` exports)
- Modify: `ui/index.html:1625-1632` (Cloud consent text)
- Test: `cloud/worker/index.test.mjs`

**Interfaces:**
- Consumes: `SoraNaturalLanguage.parseNaturalMessage`, `SoraNaturalLanguage.collectUpcomingExams`, `SoraPersona`, `env.AI`, `authorizedSync`, `encryptPayload`, `loadState`, `saveSnapshot`.
- Produces:
  - `SoraPersona.classifyMood(intent, topic, reply) -> 'calm' | 'happy' | 'blush' | 'warn'`
  - `SoraPersona.lobbyPatLine(seed) -> string` and `SoraPersona.lobbyIdleLine(hour, seed) -> string`
  - `pruneChatMemory(memory, nowMs) -> Array<{ role: 'user' | 'assistant', text: string, ts: number }>` (max 24 items, each `text` ≤ 300 chars, drops items where `nowMs - ts > 7 * 86400 * 1000` or invalid).
  - `generateSoraAiReply(messageText, state, env, nowMs) -> Promise<string>` (tries `@cf/meta/llama-3.1-8b-instruct` then `@cf/mistralai/mistral-small-3.1-24b-instruct`, 8s timeout, max 180 tokens, passes pruned last 10 turns + read-only today/exams/tasks summary, returns `''` on failure/missing `env.AI`).
  - `processSoraMessage(text, state, env, { now, seed, cloudMode }) -> Promise<{ replies: string[], mood: string, mutated: boolean, intent: string }>` (shared by Telegram webhook and `/api/chat`; records user+assistant turn into `state.chatMemory` pruned to 7 days / 24 turns).
  - `POST /api/chat` (requires `Authorization: Bearer <SYNC_SECRET>` + HTTPS/localhost): accepts `{ text: string }` (1..1000 chars), returns `{ ok: true, reply: string, replyJa: '', mood: 'calm' | 'happy' | 'blush' | 'warn', mutated: boolean, chatMemory: Array<{ role, text, ts }>, snapshot?: Snapshot }` and persists encrypted `state` to D1.

- [ ] **Step 1: Write failing tests in `cloud/worker/index.test.mjs`**

Add tests covering:
1. `pruneChatMemory drops expired (>7 days), invalid entries, and caps at 24 turns`:
   - Mix of valid recent turns, a turn 8 days old (`now - 8 * 86400000`), malformed `{ role: 'system', text: 123 }`, a 400-char turn (truncated to 300), and 30 valid recent turns → asserts exact length `24`, expired/malformed dropped, newest preserved, text length ≤ 300.
2. `generateSoraAiReply uses env.AI with 7-day memory + read-only agenda without leaking secrets and falls back gracefully`:
   - Mock `env.AI.run`: inspect prompt messages to assert `botToken` and `SYNC_SECRET` are NEVER present, today's event & upcoming exam ARE summarized, and recent `chatMemory` turns ARE included.
   - Mock `env.AI.run` throwing on first model → succeeds on fallback model (`@cf/mistralai/mistral-small-3.1-24b-instruct`).
   - Mock `env.AI.run` throwing on both models (or returning empty text) → returns `''` so caller falls back to `SoraPersona.chatReply('fallback', seed)`.
3. `POST /api/chat requires auth, executes NLU mutations + AI chat, persists 7-day chatMemory, and returns mood + snapshot`:
   - Unauthenticated request returns `401`.
   - Authenticated `POST /api/chat` with `"thêm lịch cả ngày 13/1 nhắc tui đăng kí học phần"` returns `200`, `ok: true`, `mutated: true`, `replyJa: ''`, `snapshot.events` containing the new `allDay: true` event, and `chatMemory.length === 2`.
   - Authenticated `POST /api/chat` with free-form chat `"hôm nay trời lạnh quá em ơi"` invokes mocked `env.AI`, returns `ok: true`, `mutated: false`, AI reply string, valid `mood`, and `chatMemory.length === 4`.

- [ ] **Step 2: Run tests to verify they fail**

Run: `node --test cloud/worker/index.test.mjs`
Expected: FAIL (`testUtils.pruneChatMemory` is undefined, `POST /api/chat` returns 404).

- [ ] **Step 3: Implement persona helpers, 7-day memory, Workers AI chat, shared processor, & `POST /api/chat`**
  - In `ui/js/sora-persona.js`:
    - Add `lobbyPatLine(seed)` (6 short Kuudere head-pat/click reactions in Sora Honda voice, e.g. `"Ư... tự nhiên xoa đầu em vậy anh? Được rồi, cho anh một lần này thôi đó."`, `"Em không có giận đâu... chỉ hơi bất ngờ chút thôi."`).
    - Add `lobbyIdleLine(hour, seed)` (time-of-day short ambient lines for Sảnh chính speech bubble).
    - Add `classifyMood(intent, topic, reply)` returning `'blush'` for `affection` / `thanks` / head-pat keywords, `'happy'` for `done` / `event` / `task` / `greeting` / `goodmorning` / `ack`, `'warn'` for validation errors / `missing` / conflict `⚠️`, and `'calm'` otherwise.
  - In `cloud/worker/index.mjs`:
    - Implement `CHAT_MEMORY_MAX_TURNS = 24`, `CHAT_MEMORY_TTL_MS = 7 * 86400 * 1000`, `pruneChatMemory(memory, nowMs)`, and `appendChatMemory(state, userText, replyText, nowMs)`.
    - Implement `generateSoraAiReply(messageText, state, env, nowMs)` using `env.AI.run` across `['@cf/meta/llama-3.1-8b-instruct', '@cf/mistralai/mistral-small-3.1-24b-instruct']` with 8s timeout race, max `180` tokens, Sora Honda Kuudere system prompt (1–3 concise Vietnamese sentences, calling user `anh`, self `em`, never claiming to have modified schedules unless a deterministic command ran), last ≤10 turns from `pruneChatMemory(state.chatMemory, nowMs)`, and compact read-only today/exam/task context.
    - Extract `processSoraMessage(text, state, env, { now, seed, cloudMode })` from `handleAuthorizedUpdate` (preserving all existing slash commands, pending-request merge/cancel, photo undo/batch correction, and NLU branches) and call `generateSoraAiReply` when `natural.intent === 'fallback'`. Append turns to `state.chatMemory` via `appendChatMemory`.
    - Add `POST /api/chat` route inside `handleApi()` validating `text` (non-empty string ≤ 1000 chars), running `processSoraMessage`, encrypting & saving updated `state` to D1, and returning `{ ok: true, reply: replies.join('\n\n'), replyJa: '', mood, mutated, chatMemory: state.chatMemory, ...(mutated ? { snapshot: buildClientSnapshot(state) } : {}) }`.
    - Update `cloud/worker/index.mjs` landing tag (`AES-GCM · Nhớ mạch ngắn 7 ngày`) and `ui/index.html:1627` consent text accurately (`mạch chat ngắn được mã hóa AES-GCM và tự xóa sau 7 ngày; ghi chú riêng trên máy không tải lên`).
    - Export `pruneChatMemory`, `generateSoraAiReply`, `processSoraMessage` on `testUtils`.

- [ ] **Step 4: Run full test suite to verify everything passes**

Run: `node --test cloud/worker/index.test.mjs cloud/worker/frontend.test.mjs`
Expected: PASS (0 failures).

- [ ] **Step 5: Commit**

```powershell
git add ui/js/sora-persona.js cloud/worker/index.mjs ui/index.html cloud/worker/index.test.mjs
git commit -m "feat(v2.8): add Hybrid Workers AI chat, 7-day encrypted chatMemory, and POST /api/chat"
```

---

### Task 3: Desktop Calendar All-Day UI & Tủ Môn Học → Bài Tập Shortcut

**Files:**
- Modify: `ui/index.html` (CSS for `.allday-row` & `.allday-pill`, Event Modal `#ev-allday` checkbox around lines 1810–1830, `renderWeekView` lines 2699–2748, `renderDayView` lines 2750–2780, `renderMonthView` lines 2782–2813, `openModal`/`saveEvent` lines 2874–2968, `updateUpcoming`/`updateWorkload` lines 3434–3511)
- Modify: `ui/js/subjects.js:169-212`
- Modify: `ui/js/exercises.js:375-385`
- Test: `cloud/worker/frontend.test.mjs`

**Interfaces:**
- Consumes: `State.events` (with optional `allDay: true`), `State.exercises`, `State.subjects`, `switchMainView('exercises')`.
- Produces:
  - `toggleAllDayInput(checked)` in `ui/index.html` toggling disabled state of `#ev-start` / `#ev-end`.
  - `ExerciseBank.openForSubject(subjectId)` selecting Tier 1 subject and switching main view to `'exercises'`.
  - `.subj-ex-btn` button (`📐 Bài tập (N)`) on every card rendered by `SubjectsModule.render()`.

- [ ] **Step 1: Write failing frontend tests in `cloud/worker/frontend.test.mjs`**

Add tests:
1. `SubjectsModule renders direct Exercise Bank shortcut with live count and invokes ExerciseBank.openForSubject`:
   - Populate `State.subjects` (`id: 'subj-1', name: 'Giải tích'`) and `State.exercises` (2 exercises for `'subj-1'`).
   - Run `SubjectsModule.render()` in VM with minimal DOM stub → assert rendered card HTML contains `Bài tập` and `2`, and clicking `.subj-ex-btn` calls `ExerciseBank.openForSubject('subj-1')`.
2. `index.html calendar includes all-day modal checkbox, week/day all-day strip helper, and workload skips allDay events`:
   - Static & VM assertions on `ui/index.html`: verify `#ev-allday`, `.allday-row` in `renderWeekView`/`renderDayView`, and that `updateWorkload()` skips `allDay: true` events when summing hours.

- [ ] **Step 2: Run frontend tests to verify they fail**

Run: `node --test cloud/worker/frontend.test.mjs`
Expected: FAIL (`subj-ex-btn` not found, `#ev-allday` not found).

- [ ] **Step 3: Implement All-Day Calendar UI and Tủ Môn → Bài tập shortcut**
  - In `ui/js/exercises.js`: add `openForSubject(subjectId)` calling `this.selectSubject(subjectId)` and `if (typeof switchMainView === 'function') switchMainView('exercises');`.
  - In `ui/js/subjects.js` (`SubjectsModule.render`): count exercises matching `subj.id` in `State.exercises`, render `<button type="button" class="subj-link-btn subj-ex-btn" title="Mở kho bài tập KaTeX môn này">📐 Bài tập${exCount ? ` (${exCount})` : ''}</button>` inside `.subj-links`, and wire click to `ExerciseBank.openForSubject(subj.id)`.
  - In `ui/index.html`:
    - Add `#ev-allday` checkbox row above `#ev-start`/`#ev-end` in Event Modal (`onchange="toggleAllDayInput(this.checked)"`); wire `openModal` to load `Boolean(ev.allDay)` and `saveEvent` to persist `allDay: isAllDay` (using `'07:00'` and `'22:00'` when checked).
    - In `renderWeekView` and `renderDayView`: separate `allDayEvents = dayEvents.filter(e => e.allDay)` and `timedEvents = dayEvents.filter(e => !e.allDay)`. If any visible day has `allDayEvents`, render a column-aligned `.allday-row` directly below headers with clickable `.allday-pill` chips; render only `timedEvents` on the hourly grid.
    - In `renderMonthView`: prefix `allDay` event chips with `☀️ ` or `.allday` pill styling.
    - In `updateUpcoming`: display `Cả ngày` instead of `07:00–22:00` for `ev.allDay`.
    - In `updateWorkload`: skip `if (ev.allDay) return;` inside the study-hours bar loop so an all-day reminder never adds 15h to workload bars.

- [ ] **Step 4: Run tests to verify all pass**

Run: `node --test cloud/worker/index.test.mjs cloud/worker/frontend.test.mjs`
Expected: PASS (0 failures).

- [ ] **Step 5: Commit**

```powershell
git add ui/index.html ui/js/subjects.js ui/js/exercises.js cloud/worker/frontend.test.mjs
git commit -m "feat(v2.8): add Calendar All-Day strip/toggle and Subject Locker Exercise shortcut"
```

---

### Task 4: Generate Cozy Anime Room Backdrop & 5-State 2D Chibi Sora Sprites (Visual Approval Gate)

**Files:**
- Create: `scripts/process-chibi-sprites.py`
- Create: `ui/images/lobby/sora-room-night.jpg`
- Create: `ui/images/chibi/sora-chibi-idle.png`
- Create: `ui/images/chibi/sora-chibi-blink.png`
- Create: `ui/images/chibi/sora-chibi-smile.png`
- Create: `ui/images/chibi/sora-chibi-walk1.png`
- Create: `ui/images/chibi/sora-chibi-walk2.png`
- Scratch Preview (in artifact dir): `C:\Users\Gia Kiet\.gemini\antigravity\brain\60bbff4f-eb77-4149-b80a-ef68eab6200b\scratch\v28-lobby-assets-preview.png`

**Interfaces:**
- Consumes: User's 4 uploaded Sora Honda reference images under `C:\Users\Gia Kiet\.gemini\antigravity\brain\60bbff4f-eb77-4149-b80a-ef68eab6200b\.user_uploaded\`.
- Produces:
  - `ui/images/lobby/sora-room-night.jpg` (16:9 cozy anime study/dorm room, zero characters, clear wooden floor across lower third).
  - 5 identical-dimension (`512x512`) transparent PNGs in `ui/images/chibi/` with identical foot baseline (`y = 480px`) and clean alpha edges (`idle`, `blink`, `smile`, `walk1`, `walk2`).

- [ ] **Step 1: Generate cozy anime room backdrop via `image-generator`**

Generate a 16:9 anime background illustration (no people, no characters) of a warm, cozy Japanese student study/dorm room at night: soft indigo starry sky outside a window with sheer curtains, warm glowing desk lamp, wooden bookshelves and desk in the middle ground, and a clean unobstructed warm wooden floor spanning the bottom ~30% where a 2D chibi character can walk across cleanly. Save to `ui/images/lobby/sora-room-night.jpg`.

- [ ] **Step 2: Generate consistent 5-state 2D Chibi Sora Honda sprite sheet via `image-generator`**

Using the user's 4 uploaded reference images (official Kashikaze chibi head/body ratio, full-body uniform colors: warm peach-blonde shoulder-length outward-flipped bob hair, golden-amber eyes, crisp white collared shirt, thin crimson double-loop string ribbon tie, oversized sky-blue cardigan with thick white upper-arm band and double white stripes on cuffs/hem, grey pleated skirt, black knee-high socks & loafers):
- Generate base `idle` chibi standing sprite on a solid flat pure-chroma background (`#00FF00` or pure white with crisp outline, zero drop shadow).
- Generate tightly matched edits from that exact base sprite for `blink` (eyes gently closed), `smile` (soft kuudere smile + faint cheek blush `////`), `walk1` (left foot forward gentle step), and `walk2` (right foot forward gentle step) so head size, hair silhouette, and colors stay 100% consistent across frames.

- [ ] **Step 3: Write `scripts/process-chibi-sprites.py` & verify sprite alignment + transparency**

Write a clean Python/Pillow script that:
1. Removes the solid background cleanly with flood-fill + anti-aliased edge feathering (preserving white shirt/stripes inside the black outline!).
2. Crops tight alpha bounding box for each of the 5 sprites, normalizes uniform height, and centers each sprite onto a `512x512` RGBA canvas aligned to the exact same foot baseline (`y = 480`).
3. Saves the 5 PNGs to `ui/images/chibi/sora-chibi-{idle,blink,smile,walk1,walk2}.png`.
4. Builds a single visual contact sheet (`v28-lobby-assets-preview.png` in conversation scratch folder) showing the room backdrop + all 5 sprites over a dark checkered backdrop + a composite mockup of Chibi Sora standing on the room floor.
5. Verifies via assertions: all 5 PNGs exist, mode is `RGBA`, dimensions are `(512, 512)`, corner pixels have `alpha == 0`, and non-empty opaque pixel bounding box bottom sits within ±2px of `y = 480`.

- [ ] **Step 4: Pause for User Visual Approval Checkpoint**

Show the user `v28-lobby-assets-preview.png` (and inspect with `read_file` ourselves first!) to confirm they love the Chibi Sora look and cozy room before moving on (re-generating any frame if the user requests tweaks).

- [ ] **Step 5: Commit approved assets and processor script**

```powershell
git add scripts/process-chibi-sprites.py ui/images/lobby/ ui/images/chibi/
git commit -m "assets(v2.8): add cozy anime Sora Room backdrop and 5-state 2D Chibi Sora sprites"
```

---

### Task 5: Sảnh Chính (`🏠 Sảnh`), Animated 2D Chibi Sora Engine, & Direct Sora Chat Dock

**Files:**
- Create: `ui/js/sora-lobby.js`
- Modify: `ui/index.html` (topbar 3-tab `.workspace-switcher`, `#app.lobby-mode` CSS, `#sora-lobby-view` HTML/CSS, `switchMainView('lobby' | 'calendar' | 'exercises')`, keyboard shortcuts `1`/`2`/`3`/`/`, script tag `<script src="js/sora-lobby.js"></script>`)
- Modify: `ui/js/minimode.js` (pause/resume `SoraLobby` on Mini-Mode toggle)
- Modify: `ui/js/telegram.js` (call `SoraLobby.refreshHud()` inside `applyCloudSnapshot`)
- Test: `cloud/worker/frontend.test.mjs`

**Interfaces:**
- Consumes: `ui/images/lobby/sora-room-night.jpg`, `ui/images/chibi/sora-chibi-{idle,blink,smile,walk1,walk2}.png`, `State`, `SoraNaturalLanguage`, `SoraPersona`, `TelegramModule.cloudRequest`, `TelegramModule.applyCloudSnapshot`, `switchMainView`.
- Produces:
  - `SoraLobby.init()`, `SoraLobby.onShow()`, `SoraLobby.onHide()`, `SoraLobby.refreshHud()`, `SoraLobby.toggleZenHud()`, `SoraLobby.triggerPat()`, `SoraLobby.sendChat(text) -> Promise<{ reply, mood, source: 'cloud' | 'local' }>`, `SoraLobby.pruneLocalMemory(items, nowMs)`, `SoraLobby.setCustomSprite(dataUrl)`, `SoraLobby.clearCustomSprite()`.
  - `switchMainView(v)` accepting `'lobby' | 'calendar' | 'exercises'` (default `'lobby'` on first v2.8 launch via `ls_v28_lobby_defaulted`).

- [ ] **Step 1: Write failing tests for `SoraLobby` in `cloud/worker/frontend.test.mjs`**

Add tests in `cloud/worker/frontend.test.mjs` running `ui/js/sora-lobby.js` in Node VM:
1. `SoraLobby animation engine handles blink/walk/pat states and pauses cleanly on hide/visibilitychange`:
   - Start `SoraLobby.onShow()` → asserts `requestAnimationFrame` scheduled (`running === true`).
   - Trigger `SoraLobby.triggerPat()` → asserts state switches to `'react_smile'`, active frame is `'smile'`, and speech bubble displays a Sora Kuudere line.
   - Call `SoraLobby.onHide()` (and simulate `document.hidden = true`) → asserts `cancelAnimationFrame` called and `running === false`.
2. `SoraLobby.sendChat uses /api/chat when cloud configured, falls back offline cleanly, and prunes local memory at 7 days`:
   - Test cloud mode: mocks `TelegramModule.cloudRequest('/api/chat', ...)` returning `{ ok: true, reply: 'Chào anh.', replyJa: '', mood: 'happy', mutated: false, chatMemory: [...] }` → asserts bubble text updated, mood applied, `source === 'cloud'`.
   - Test offline/error fallback: mocks `cloudRequest` rejecting → asserts `SoraLobby.sendChat('thêm lịch cả ngày 13/1 nhắc tui đăng kí học phần')` still adds the `allDay: true` event to local `State.events`, returns `source === 'local'`, does not throw, and appends to `ls_sora_chat_memory` while pruning entries older than 7 days.
3. `SoraLobby recovers cleanly when custom chibi sprite fails to load`:
   - Set invalid custom sprite string → invoke image `onerror` handler → asserts `clearCustomSprite()` clears override and resets sprite `src` to built-in `./images/chibi/sora-chibi-idle.png`.

- [ ] **Step 2: Run frontend tests to verify they fail**

Run: `node --test cloud/worker/frontend.test.mjs`
Expected: FAIL (`ui/js/sora-lobby.js` not found).

- [ ] **Step 3: Implement `ui/js/sora-lobby.js` and wire `#sora-lobby-view` + `#app.lobby-mode` into `ui/index.html`**
  - Create `ui/js/sora-lobby.js`:
    - Implement `SoraLobby` with preloaded sprite URLs (`idle`, `blink`, `smile`, `walk1`, `walk2`), custom PNG override (`ls_chibi_custom_sprite`) with automatic `onerror` recovery to built-in sprites.
    - Implement 60fps `requestAnimationFrame` loop (`SoraChibiStage`):
      - Autonomous pacing across `14%–86%` of stage width every 4–9s, smooth horizontal flip (`scaleX(dir)`), alternating `walk1`/`walk2` every ~220ms, sine-wave step bounce (`5px`), dynamic ground shadow ellipse tracking `x` and bounce scale.
      - Idle breathing (`scaleY` 1.0 → 1.016), natural blink scheduler (`2.6s–5.4s`, `130ms` duration, 20% double-blink), gentle pointer facing when cursor hovers near idle Sora.
      - Click/head-pat reaction (`triggerPat()`): `smile` frame for 2.4s + mini-hop + 3 fading sparkle particles + `SoraPersona.lobbyPatLine`.
      - Auto-pause when `!visible || document.hidden || MiniMode.active`.
    - Implement HUD refresh (`refreshHud()`): live clock, Vietnamese date, time-of-day Sora ambient greeting, zen HUD toggle (`👁 Ẩn HUD`), and compact top-right **"Sắp tới & Radar thi"** card (max 2 upcoming events + nearest exam countdown; clicking switches to `calendar`).
    - Implement speech bubble above Sora (`replyVi` + reserved hidden `.sora-ja-sub` slot ready for Phase 2 voice/sub) + bottom Direct Sora Chat Dock with quick chips (`Hôm nay có gì?`, `Radar thi`, `Rảnh lúc nào?`), toggleable recent chat drawer, and `sendChat(text)` calling `POST /api/chat` when cloud is configured/online (applying returned `snapshot` immediately on `mutated === true`) and falling back cleanly to local `SoraNaturalLanguage` + `SoraPersona` + 7-day pruned `ls_sora_chat_memory` when offline/unconfigured.
  - Update `ui/index.html`:
    - Add `🏠 Sảnh` as first button in `.workspace-switcher` (`#ws-tab-lobby`), keeping `📅 Lịch` (`#ws-tab-calendar`) and `📐 Bài tập` (`#ws-tab-exercises`).
    - Add CSS for `#app.lobby-mode` (`grid-template-columns: minmax(0, 1fr)`, hiding `#sidebar-left`, `#sidebar-right`, `#sidebar-toggle-btn`, `#sora-art-layer`, and dimming `#wallpaper-toggle-btn`), plus `#sora-lobby-view`, room backdrop layer (with smooth Daylight theme warmth filter), stage floor vignette, floating glass HUD cards, Chibi stage, speech bubble, sparkle keyframes, and bottom chat dock.
    - Update `switchMainView(v)` to accept `'lobby' | 'calendar' | 'exercises'`, toggle `#app.lobby-mode`, call `SoraLobby.onShow()` / `SoraLobby.onHide()`, and run one-time v2.8 default migration (`ls_v28_lobby_defaulted`).
    - Update keyboard shortcuts (`1`/`2`/`3` switch tabs; `/` focuses `#lobby-chat-input` in Lobby mode) and hook `SoraLobby.refreshHud()` into `updateClock`, `updateUpcoming`, and `TelegramModule.applyCloudSnapshot`.
    - Pause `SoraLobby` in `MiniMode.enter()` and resume in `MiniMode.exit()` if `State.mainView === 'lobby'`.

- [ ] **Step 4: Run full automated test suite to verify all pass**

Run: `node --test cloud/worker/index.test.mjs cloud/worker/frontend.test.mjs`
Expected: PASS (0 failures).

- [ ] **Step 5: Commit**

```powershell
git add ui/js/sora-lobby.js ui/index.html ui/js/minimode.js ui/js/telegram.js cloud/worker/frontend.test.mjs
git commit -m "feat(v2.8): add Sora Sanctuary Lobby, animated 2D Chibi Sora stage, and direct Sora chat dock"
```

---

### Task 6: Full Regression Verification & Live Desktop Preview (`cargo tauri dev` — User Choice 2A Gate)

**Files:**
- Verify only (no production deploy, no version bump, no release publishing until user confirms live preview).

**Interfaces:**
- Consumes: All deliverables from Tasks 1–5 on branch `feat/v2.8-sora-lobby`.
- Produces: Clean verification report + live running VeloDesk dev window for user acceptance testing.

- [ ] **Step 1: Run complete JavaScript & Worker test suite**

Run:
```powershell
$env:Path = "C:\Program Files\nodejs;" + $env:Path
node --test cloud/worker/index.test.mjs cloud/worker/frontend.test.mjs
```
Expected: All tests PASS with 0 failures.

- [ ] **Step 2: Run Rust compilation check (`cargo check`)**

Run:
```powershell
$env:Path = "$env:USERPROFILE\.cargo\bin;" + $env:Path
Set-Location src-tauri
cargo check
```
Expected: Finished `dev` profile cleanly with exit code 0.

- [ ] **Step 3: Launch live desktop dev preview (`cargo tauri dev`) for user verification**

Run `npx.cmd tauri dev` as a background daemon so VeloDesk opens directly on the user's Windows screen with:
- `🏠 Sảnh` default view showing the cozy anime room + animated 2D Chibi Sora walking, blinking, and smiling on click
- Topbar switching cleanly between `🏠 Sảnh`, `📅 Lịch` (exact 3-column layout + All-Day strip + manga wallpapers), and `📐 Bài tập` (plus Tủ Môn `📐 Bài tập` shortcut)
- Direct Sora chat bar working with both deterministic commands (`cả ngày`, `Radar thi`) and natural AI banter.

- [ ] **Step 4: Hand off live dev preview to user for approval before release**

Stop and wait for the user's feedback on the live preview. Only once the user explicitly approves will we proceed to deploying the Worker (`npm run cloud:deploy`), bumping to `v2.8.0`, building/signing the NSIS updater, merging to `main`, and publishing GitHub Release `v2.8.0`.
