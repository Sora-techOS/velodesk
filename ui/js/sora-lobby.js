'use strict';

/* =====================================================
   SORA SANCTUARY 2.5D DIEGETIC DORM ENGINE (js/sora-lobby.js)
   5-Layer 16:9 Stage · Trapezoid NavMesh + Bézier Steering ·
   Perspective Depth Scaling · 2.5D Chair Occlusion ·
   Schedule-Aware Desk Studying · 2-Zone Touch & 6 Hotspots
   ===================================================== */
const SoraLobby = {
  SPRITES: {
    idle: './images/chibi/sora-chibi-idle.png',
    blink: './images/chibi/sora-chibi-blink.png',
    smile: './images/chibi/sora-chibi-smile.png',
    walk1: './images/chibi/sora-chibi-walk1.png',
    walk2: './images/chibi/sora-chibi-walk2.png',
    'pat-bliss': './images/chibi/sora-chibi-pat-bliss.png',
    flustered: './images/chibi/sora-chibi-flustered.png',
    'sit-study': './images/chibi/sora-chibi-sit-study.png',
  },

  // Measured exact 16:9 coordinates on sora-room-night.jpg (1344x756)
  FLOOR_Y_MIN: 76,
  FLOOR_Y_MAX: 94,
  WALKABLE_POLYGON: [
    { x: 11, y: 76 },
    { x: 48, y: 76 },
    { x: 76, y: 80 },
    { x: 87, y: 94 },
    { x: 7, y: 94 },
  ],

  WAYPOINTS: {
    WP_RUG_CENTER: { id: 'WP_RUG_CENTER', x: 28, y: 83, facing: 1 },
    WP_WINDOW_GAZE: { id: 'WP_WINDOW_GAZE', x: 33, y: 76.5, facing: -1 },
    WP_DESK_FRONT: { id: 'WP_DESK_FRONT', x: 52, y: 83, facing: 1 },
    ANCHOR_DESK_SEAT: { id: 'ANCHOR_DESK_SEAT', x: 58.9, y: 73.5, facing: -1, scale: 0.96 },
    WP_BOOKSHELF: { id: 'WP_BOOKSHELF', x: 73, y: 82, facing: 1 },
    WP_BED_EDGE: { id: 'WP_BED_EDGE', x: 81.5, y: 88, facing: -1 },
  },

  MEMORY_STORAGE_KEY: 'ls_sora_chat_memory',
  CUSTOM_SPRITE_KEY: 'ls_chibi_custom_sprite',
  ZEN_HUD_KEY: 'ls_lobby_zen_hud',
  CHAT_MEMORY_TTL_MS: 7 * 86400 * 1000,
  CHAT_MEMORY_MAX_TURNS: 24,

  initialized: false,
  visible: false,
  running: false,
  rafId: null,
  sending: false,
  drawerOpen: false,
  zenHud: false,
  visionPulseActive: false,
  visionPulseTimer: null,
  speechHideTimer: null,
  speechHoverPaused: false,

  // 2.5D Actor State Machine
  state: 'idle', // 'idle' | 'walk' | 'sit_study' | 'react_smile' | 'react_pat' | 'react_flustered'
  activeFrame: 'idle',
  mood: 'calm',
  x: 34,
  y: 84,
  facing: 1, // 1 = right, -1 = left
  currentWaypoint: 'WP_RUG_CENTER',
  targetWaypoint: null,
  pathQueue: [],
  activeLeg: null, // { p0, p1, p2, durationMs, elapsedMs, targetWpId }
  customSpriteUrl: '',
  chairOccluderActive: false,
  activeStudyEvent: null,
  manualStudyInvite: false,
  lastScheduleCheckAt: 0,
  lastTickAt: 0,
  nextWalkAt: 0,
  nextBlinkAt: 0,
  blinkEndAt: 0,
  doubleBlinkPending: false,
  reactStartAt: 0,
  reactEndAt: 0,
  walkPhase: 0,
  walkFrameTimer: 0,
  walkFrameToggle: false,
  breathPhase: 0,
  patCount: 0,
  pokeTimestamps: [],
  _visibilityHandler: null,
  _resizeHandler: null,
  _altKeyDownHandler: null,
  _altKeyUpHandler: null,

  nowMs() {
    return typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now();
  },

  /* ---------- 2.5D Perspective & NavMesh Pure Math ---------- */
  perspectiveScale(yPct) {
    const span = this.FLOOR_Y_MAX - this.FLOOR_Y_MIN;
    const t = Math.max(0, Math.min(1, (Number(yPct) - this.FLOOR_Y_MIN) / (span || 1)));
    return Number((0.86 + 0.20 * t).toFixed(4));
  },

  easeInOutSine(t) {
    const u = Math.max(0, Math.min(1, Number(t) || 0));
    return (1 - Math.cos(Math.PI * u)) / 2;
  },

  evalBezier(p0, p1, p2, t) {
    const u = Math.max(0, Math.min(1, t));
    const inv = 1 - u;
    return {
      x: inv * inv * p0.x + 2 * inv * u * p1.x + u * u * p2.x,
      y: inv * inv * p0.y + 2 * inv * u * p1.y + u * u * p2.y,
    };
  },

  isPointInFloor(x, y) {
    const poly = this.WALKABLE_POLYGON;
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const xi = poly[i].x;
      const yi = poly[i].y;
      const xj = poly[j].x;
      const yj = poly[j].y;
      const intersect = ((yi > y) !== (yj > y))
        && (x < ((xj - xi) * (y - yi)) / ((yj - yi) || 1e-9) + xi);
      if (intersect) inside = !inside;
    }
    return inside;
  },

  clampToFloor(x, y) {
    const cy = Math.max(this.FLOOR_Y_MIN, Math.min(this.FLOOR_Y_MAX, Number(y) || 84));
    const t = (cy - this.FLOOR_Y_MIN) / (this.FLOOR_Y_MAX - this.FLOOR_Y_MIN);
    const leftEdge = 11 - 4 * t; // 11% at y=76 -> 7% at y=94
    const rightEdge = cy <= 80
      ? 48 + 28 * ((cy - 76) / 4)
      : 76 + 11 * ((cy - 80) / 14);
    const cx = Math.max(leftEdge, Math.min(rightEdge, Number(x) || 34));
    return { x: Number(cx.toFixed(2)), y: Number(cy.toFixed(2)) };
  },

  buildCurveLeg(fromPt, toPt, targetWpId = '') {
    const dx = toPt.x - fromPt.x;
    const dy = toPt.y - fromPt.y;
    const dist = Math.hypot(dx, dy);
    const midX = (fromPt.x + toPt.x) / 2;
    const midY = (fromPt.y + toPt.y) / 2;
    // Slight organic arc toward the foreground floor when walking horizontally
    const arcBias = targetWpId === 'ANCHOR_DESK_SEAT' ? 0 : Math.min(2.6, dist * 0.08);
    const p1 = targetWpId === 'ANCHOR_DESK_SEAT'
      ? { x: midX, y: midY }
      : this.clampToFloor(midX, midY + arcBias);
    const avgScale = this.perspectiveScale(midY);
    const speedPctPerSec = 11.5 * avgScale;
    const durationMs = Math.max(420, Math.round((dist / Math.max(3, speedPctPerSec)) * 1000));
    return {
      p0: { x: fromPt.x, y: fromPt.y },
      p1,
      p2: { x: toPt.x, y: toPt.y },
      durationMs,
      elapsedMs: 0,
      targetWpId,
    };
  },

  /* ---------- Schedule-Aware Desk Studying Resolver ---------- */
  resolveActiveStudyEvent(events, now = new Date()) {
    if (!Array.isArray(events) || !events.length) return null;
    const nlu = globalThis.SoraNaturalLanguage;
    const todayStr = typeof fmtDate === 'function'
      ? fmtDate(now)
      : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const nowMin = now.getHours() * 60 + now.getMinutes();

    const todaysEvents = typeof getEventsForDate === 'function'
      ? getEventsForDate(todayStr)
      : events.filter((ev) => ev && ev.date === todayStr);

    const parseMin = (str) => {
      if (nlu && typeof nlu.timeToMinutes === 'function') return nlu.timeToMinutes(str);
      const m = String(str || '').match(/^(\d{1,2}):(\d{2})$/);
      return m ? Number(m[1]) * 60 + Number(m[2]) : null;
    };

    const matches = todaysEvents.filter((ev) => {
      if (!ev || ev.allDay === true) return false; // UX Decision #3: All-day events NEVER lock Sora to desk!
      const s = parseMin(ev.start);
      const e = parseMin(ev.end);
      return s !== null && e !== null && e > s && nowMin >= s && nowMin < e;
    });
    if (!matches.length) return null;
    // Prefer exam > school > self > deadline > event
    const prio = { exam: 0, school: 1, self: 2, deadline: 3, event: 4 };
    matches.sort((a, b) => (prio[a.category] ?? 5) - (prio[b.category] ?? 5));
    return matches[0];
  },

  /* ---------- Lifecycle ---------- */
  init() {
    if (this.initialized) return;
    this.initialized = true;

    try {
      this.customSpriteUrl = localStorage.getItem(this.CUSTOM_SPRITE_KEY) || '';
      this.zenHud = localStorage.getItem(this.ZEN_HUD_KEY) === '1';
    } catch (_e) {
      this.customSpriteUrl = '';
      this.zenHud = false;
    }

    if (typeof Image === 'function') {
      Object.values(this.SPRITES).forEach((src) => {
        const pre = new Image();
        pre.src = src;
      });
    }

    const img = typeof document !== 'undefined' ? document.getElementById('sora-chibi-img') : null;
    if (img) {
      img.onerror = () => this.handleSpriteError();
      this.applySpriteFrame('idle');
    }

    const pointerHost = typeof document !== 'undefined'
      ? (document.getElementById('sora-lobby-view') || document.getElementById('sora-stage'))
      : null;
    if (pointerHost && typeof pointerHost.addEventListener === 'function') {
      pointerHost.addEventListener('pointermove', (e) => this.handleStagePointerMove(e.clientX));
    }

    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      this._visibilityHandler = () => {
        if (document.hidden) {
          this.stopLoop();
        } else if (this.visible && !(typeof MiniMode !== 'undefined' && MiniMode.active)) {
          this.startLoop();
        }
      };
      document.addEventListener('visibilitychange', this._visibilityHandler);

      this._altKeyDownHandler = (e) => {
        if (e.key === 'Alt' && this.visible) {
          this.triggerVisionPulse(2200);
        }
      };
      this._altKeyUpHandler = (e) => {
        if (e.key === 'Alt' && this.visionPulseActive) {
          this.clearVisionPulse();
        }
      };
      document.addEventListener('keydown', this._altKeyDownHandler);
      document.addEventListener('keyup', this._altKeyUpHandler);
    }

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      this._resizeHandler = () => this.layoutStageFrame();
      window.addEventListener('resize', this._resizeHandler);
    }

    this.layoutStageFrame();
    this.applyZenHudClass();

    // Initialize Three.js 3D Dormitory (v3.0) if WebGL & Three.js are available
    if (globalThis.SoraDorm3D && typeof globalThis.SoraDorm3D.init === 'function') {
      const ok3d = globalThis.SoraDorm3D.init();
      if (ok3d && typeof document !== 'undefined') {
        const bubble = document.getElementById('sora-speech-bubble');
        const anchor = document.getElementById('dorm3d-speech-anchor');
        if (bubble && anchor && typeof anchor.appendChild === 'function') {
          anchor.appendChild(bubble);
        }
      }
    }

    this.refreshHud();
    this.renderChatHistory();
    this.syncScheduleBehavior(new Date(), { immediate: true });
    this.renderActorPosition(0, 0, 1);

    // Wire hover-pause & click-to-dismiss on Manga speech bubble
    if (typeof document !== 'undefined') {
      const bubbleEl = document.getElementById('sora-speech-bubble');
      if (bubbleEl && typeof bubbleEl.addEventListener === 'function') {
        bubbleEl.addEventListener('pointerenter', () => {
          this.speechHoverPaused = true;
          if (this.speechHideTimer && typeof clearTimeout === 'function') {
            clearTimeout(this.speechHideTimer);
            this.speechHideTimer = null;
          }
        });
        bubbleEl.addEventListener('pointerleave', () => {
          this.speechHoverPaused = false;
          this.scheduleSpeechHide(2400);
        });
        bubbleEl.addEventListener('click', (e) => {
          if (e && e.target && e.target.id === 'sora-bubble-action') return;
          this.hideSpeech();
        });
      }
    }

    const hour = new Date().getHours();
    const initialLine = this.activeStudyEvent && globalThis.SoraPersona && typeof globalThis.SoraPersona.lobbyStudyNudgeLine === 'function'
      ? globalThis.SoraPersona.lobbyStudyNudgeLine(this.activeStudyEvent.title, Date.now())
      : (globalThis.SoraPersona && typeof globalThis.SoraPersona.lobbyIdleLine === 'function'
        ? globalThis.SoraPersona.lobbyIdleLine(hour, Date.now())
        : 'Tớ vẫn ở sảnh canh lịch giùm cậu nè, Ayaka.');
    this.showSpeech(initialLine, { mood: 'calm', persistBubble: true, durationMs: 6500 });
  },

  layoutStageFrame() {
    if (typeof document === 'undefined') return;
    const view = document.getElementById('sora-lobby-view');
    const frame = document.getElementById('sora-stage-frame');
    if (!view || !frame || typeof view.getBoundingClientRect !== 'function') return;
    const rect = view.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;
    const ratio = 16 / 9;
    let w = rect.width;
    let h = w / ratio;
    if (h < rect.height) {
      h = rect.height;
      w = h * ratio;
    }
    if (frame.style) {
      frame.style.width = `${Math.round(w)}px`;
      frame.style.height = `${Math.round(h)}px`;
    }
  },

  isPausedByEnvironment() {
    if (!this.visible) return true;
    if (typeof document !== 'undefined' && document.hidden) return true;
    if (typeof MiniMode !== 'undefined' && MiniMode.active) return true;
    return false;
  },

  onShow() {
    if (!this.initialized) this.init();
    this.visible = true;
    this.layoutStageFrame();
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => {
        this.layoutStageFrame();
        if (globalThis.SoraDorm3D && globalThis.SoraDorm3D.available) {
          globalThis.SoraDorm3D.resize();
        }
      });
    }
    this.refreshHud();
    this.renderChatHistory();
    this.syncScheduleBehavior(new Date());
    if (globalThis.SoraDorm3D && globalThis.SoraDorm3D.available) {
      globalThis.SoraDorm3D.syncSchedule(new Date());
    }
    this.applySpriteFrame(this.activeFrame || 'idle');
    this.startLoop();
  },

  onHide() {
    this.visible = false;
    this.clearVisionPulse();
    this.stopLoop();
  },

  pauseForMiniMode() {
    this.stopLoop();
  },

  resumeFromMiniMode() {
    if (this.visible && !(typeof document !== 'undefined' && document.hidden)) {
      this.layoutStageFrame();
      if (globalThis.SoraDorm3D && globalThis.SoraDorm3D.available) {
        globalThis.SoraDorm3D.resize();
      }
      this.startLoop();
    }
  },

  startLoop() {
    if (this.running || this.isPausedByEnvironment()) return;
    if (globalThis.SoraDorm3D && globalThis.SoraDorm3D.available) {
      this.running = true;
      globalThis.SoraDorm3D.start();
      return;
    }
    if (typeof requestAnimationFrame !== 'function') return;
    const now = this.nowMs();
    this.running = true;
    this.lastTickAt = now;
    if (!this.nextWalkAt || this.nextWalkAt < now) {
      this.nextWalkAt = now + 5000 + Math.random() * 4500;
    }
    if (!this.nextBlinkAt || this.nextBlinkAt < now) {
      this.nextBlinkAt = now + 2600 + Math.random() * 2800;
    }
    this.rafId = requestAnimationFrame((ts) => this.tick(ts));
  },

  stopLoop() {
    if (globalThis.SoraDorm3D && typeof globalThis.SoraDorm3D.stop === 'function') {
      globalThis.SoraDorm3D.stop();
    }
    if (this.rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.rafId);
    }
    this.rafId = null;
    this.running = false;
  },

  setDormTimeOverride(mode) {
    if (globalThis.SoraDorm3D && globalThis.SoraDorm3D.available) {
      return globalThis.SoraDorm3D.setTimeOverride(mode);
    }
    return null;
  },

  /* ---------- Sprite & Occluder Controls ---------- */
  applySpriteFrame(frame) {
    this.activeFrame = this.SPRITES[frame] ? frame : 'idle';
    const img = typeof document !== 'undefined' ? document.getElementById('sora-chibi-img') : null;
    if (!img) return;
    const desiredSrc = this.customSpriteUrl || this.SPRITES[this.activeFrame];
    if (img.dataset && img.dataset.activeSrc === desiredSrc) return;
    if (img.dataset) img.dataset.activeSrc = desiredSrc;
    img.src = desiredSrc;
  },

  setChairOccluder(active) {
    this.chairOccluderActive = Boolean(active);
    if (typeof document === 'undefined') return;
    const el = document.getElementById('sora-chair-occluder');
    if (el) el.hidden = !this.chairOccluderActive;
  },

  handleSpriteError() {
    const hadCustom = Boolean(this.customSpriteUrl);
    this.clearCustomSprite();
    const img = typeof document !== 'undefined' ? document.getElementById('sora-chibi-img') : null;
    if (img) {
      if (img.dataset) img.dataset.activeSrc = this.SPRITES.idle;
      img.src = this.SPRITES.idle;
    }
    if (hadCustom && typeof showToast === 'function') {
      showToast('⚠️', 'Ảnh Chibi tùy chỉnh bị lỗi', 'Đã tự động khôi phục về Chibi Sora mặc định.', 'warn');
    }
  },

  setCustomSprite(dataUrl) {
    const clean = typeof dataUrl === 'string' ? dataUrl.trim() : '';
    if (!clean) return false;
    this.customSpriteUrl = clean;
    try {
      localStorage.setItem(this.CUSTOM_SPRITE_KEY, clean);
    } catch (_e) {}
    const img = typeof document !== 'undefined' ? document.getElementById('sora-chibi-img') : null;
    if (img) {
      img.onerror = () => this.handleSpriteError();
      if (img.dataset) img.dataset.activeSrc = clean;
      img.src = clean;
    }
    return true;
  },

  clearCustomSprite() {
    this.customSpriteUrl = '';
    try {
      localStorage.removeItem(this.CUSTOM_SPRITE_KEY);
    } catch (_e) {}
    const img = typeof document !== 'undefined' ? document.getElementById('sora-chibi-img') : null;
    if (img) {
      const fallback = this.SPRITES[this.activeFrame] || this.SPRITES.idle;
      if (img.dataset) img.dataset.activeSrc = fallback;
      img.src = fallback;
    }
  },

  handleCustomSpriteFile(file) {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      if (typeof showToast === 'function') {
        showToast('⚠️', 'Ảnh quá lớn', 'Hãy chọn ảnh PNG/WebP/JPG nhỏ hơn 2MB nha.', 'warn');
      }
      return;
    }
    if (typeof FileReader !== 'function') return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const result = String((e && e.target && e.target.result) || '');
      if (result) {
        this.setCustomSprite(result);
        if (typeof showToast === 'function') {
          showToast('✨', 'Đã đổi ảnh Chibi', 'Bạn có thể bấm nút đặt lại bất cứ lúc nào.', 'success');
        }
      }
    };
    reader.readAsDataURL(file);
  },

  /* ---------- Waypoint Pathing & Schedule Awareness ---------- */
  walkToWaypoint(waypointId) {
    const target = this.WAYPOINTS[waypointId];
    if (!target) return false;

    const queue = [];
    // If seated at desk, stand up smoothly via WP_DESK_FRONT first
    if (this.state === 'sit_study' || this.currentWaypoint === 'ANCHOR_DESK_SEAT') {
      this.setChairOccluder(false);
      if (waypointId !== 'WP_DESK_FRONT') {
        queue.push('WP_DESK_FRONT');
      }
    }
    // If heading into desk seat, always approach via WP_DESK_FRONT
    if (waypointId === 'ANCHOR_DESK_SEAT' && this.currentWaypoint !== 'WP_DESK_FRONT') {
      if (!queue.includes('WP_DESK_FRONT')) queue.push('WP_DESK_FRONT');
    }
    queue.push(waypointId);

    this.pathQueue = queue;
    this.targetWaypoint = waypointId;
    this.advancePathLeg();
    return true;
  },

  advancePathLeg() {
    if (!this.pathQueue.length) {
      this.activeLeg = null;
      return false;
    }
    const nextWpId = this.pathQueue.shift();
    const dest = this.WAYPOINTS[nextWpId];
    if (!dest) return false;
    this.activeLeg = this.buildCurveLeg({ x: this.x, y: this.y }, { x: dest.x, y: dest.y }, nextWpId);
    this.facing = dest.x >= this.x ? 1 : -1;
    this.state = 'walk';
    this.walkFrameTimer = 0;
    return true;
  },

  syncScheduleBehavior(now = new Date(), { immediate = false } = {}) {
    const events = (typeof State !== 'undefined' && Array.isArray(State.events)) ? State.events : [];
    const prevStudy = this.activeStudyEvent;
    const active = this.resolveActiveStudyEvent(events, now);
    this.activeStudyEvent = active;
    const wantsDesk = Boolean(active || this.manualStudyInvite);

    if (wantsDesk) {
      if (immediate) {
        const seat = this.WAYPOINTS.ANCHOR_DESK_SEAT;
        this.x = seat.x;
        this.y = seat.y;
        this.facing = seat.facing;
        this.currentWaypoint = 'ANCHOR_DESK_SEAT';
        this.state = 'sit_study';
        this.activeLeg = null;
        this.pathQueue = [];
        this.setChairOccluder(true);
        this.applySpriteFrame('sit-study');
      } else if (this.state !== 'sit_study' && this.targetWaypoint !== 'ANCHOR_DESK_SEAT') {
        this.walkToWaypoint('ANCHOR_DESK_SEAT');
      }
    } else if (this.state === 'sit_study' || this.targetWaypoint === 'ANCHOR_DESK_SEAT') {
      this.setChairOccluder(false);
      this.walkToWaypoint('WP_RUG_CENTER');
      if (prevStudy && globalThis.SoraPersona && typeof globalThis.SoraPersona.lobbyStudyFinishedLine === 'function') {
        this.showSpeech(globalThis.SoraPersona.lobbyStudyFinishedLine(prevStudy.title, Date.now()), { mood: 'happy', skipMoodOverride: true });
      }
    }
  },

  toggleDeskStudySeat() {
    if (globalThis.SoraDorm3D && globalThis.SoraDorm3D.available) {
      globalThis.SoraDorm3D.toggleDeskStudySeat();
      return;
    }
    if (this.activeStudyEvent) {
      const line = globalThis.SoraPersona && typeof globalThis.SoraPersona.lobbyStudyNudgeLine === 'function'
        ? globalThis.SoraPersona.lobbyStudyNudgeLine(this.activeStudyEvent.title, Date.now())
        : `Đang trong giờ ${this.activeStudyEvent.title} đó Ayaka... học cùng tớ đi!`;
      this.showSpeech(line, { mood: 'calm', skipMoodOverride: true });
      return;
    }
    this.manualStudyInvite = !this.manualStudyInvite;
    this.syncScheduleBehavior(new Date());
    if (this.manualStudyInvite) {
      this.showSpeech('Được thôi, tớ ra bàn ngồi học cùng cậu nha, Ayaka.', { mood: 'happy', skipMoodOverride: true });
    } else {
      this.showSpeech('Nghỉ tay một lát rồi hẵng học tiếp nha cậu.', { mood: 'calm', skipMoodOverride: true });
    }
  },

  /* ---------- Interactive Touch (2-Zone Honkai Style) ---------- */
  handleStagePointerMove(clientX) {
    if (this.state !== 'idle' || typeof document === 'undefined') return;
    const frame = document.getElementById('sora-stage-frame') || document.getElementById('sora-stage');
    if (!frame || typeof frame.getBoundingClientRect !== 'function') return;
    const rect = frame.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    if (Math.abs(pct - this.x) <= 22) {
      this.facing = pct >= this.x ? 1 : -1;
    }
  },

  spawnSparkles(count = 3, glyphs = ['✨', '🌸', '✦']) {
    if (typeof document === 'undefined') return;
    const host = (globalThis.SoraDorm3D && globalThis.SoraDorm3D.available)
      ? (document.getElementById('dorm3d-sparkles') || document.getElementById('sora-particles'))
      : document.getElementById('sora-particles');
    if (!host || typeof document.createElement !== 'function') return;
    for (let i = 0; i < count; i += 1) {
      const el = document.createElement('span');
      el.className = 'sora-sparkle';
      el.textContent = glyphs[i % glyphs.length];
      const dx = (i - 1) * 28 + (Math.random() * 14 - 7);
      const dy = -12 - Math.random() * 20;
      if (el.style) {
        el.style.left = `calc(50% + ${Math.round(dx)}px)`;
        el.style.top = `${Math.round(20 + dy)}px`;
        el.style.animationDelay = `${i * 90}ms`;
      }
      if (typeof host.appendChild === 'function') host.appendChild(el);
      if (typeof setTimeout === 'function') {
        setTimeout(() => {
          if (el.parentNode && typeof el.parentNode.removeChild === 'function') {
            el.parentNode.removeChild(el);
          }
        }, 1000);
      }
    }
  },

  handleSoraClick(event) {
    if (this.state === 'sit_study') {
      const title = this.activeStudyEvent ? this.activeStudyEvent.title : '';
      const line = globalThis.SoraPersona && typeof globalThis.SoraPersona.lobbyStudyNudgeLine === 'function'
        ? globalThis.SoraPersona.lobbyStudyNudgeLine(title, Date.now())
        : 'Đang trong giờ học đó, Ayaka... tập trung cùng tớ đi.';
      this.showSpeech(line, { mood: 'calm' });
      this.spawnSparkles(2, ['✏️', '✨']);
      return;
    }

    let zone = 'head';
    if (event && event.currentTarget && typeof event.currentTarget.getBoundingClientRect === 'function') {
      const rect = event.currentTarget.getBoundingClientRect();
      if (rect && rect.height > 0 && typeof event.clientY === 'number') {
        const ratio = (event.clientY - rect.top) / rect.height;
        zone = ratio <= 0.35 ? 'head' : 'body';
      }
    }
    this.triggerTouch(zone);
  },

  triggerTouch(zone = 'head', nowEpochMs = Date.now()) {
    const now = this.nowMs();
    const isStudying = this.state === 'sit_study'
      || Boolean(globalThis.SoraDorm3D && globalThis.SoraDorm3D.available && globalThis.SoraDorm3D.mode === 'sit_study');
    if (isStudying) {
      const title = this.activeStudyEvent ? this.activeStudyEvent.title : '';
      const line = globalThis.SoraPersona && typeof globalThis.SoraPersona.lobbyStudyNudgeLine === 'function'
        ? globalThis.SoraPersona.lobbyStudyNudgeLine(title, nowEpochMs)
        : 'Đang trong giờ học đó Ayaka... tập trung cùng tớ đi!';
      this.showSpeech(line, { mood: 'calm', skipMoodOverride: true });
      this.spawnSparkles(2, ['✏️', '✨']);
      return { zone: 'study', frame: 'sit-study', pout: false };
    }

    if (zone === 'body') {
      this.pokeTimestamps = this.pokeTimestamps.filter((ts) => nowEpochMs - ts <= 5000);
      this.pokeTimestamps.push(nowEpochMs);
      const isPout = this.pokeTimestamps.length >= 3;
      this.state = 'react_flustered';
      this.mood = isPout ? 'warn' : 'blush';
      this.reactStartAt = now;
      this.reactEndAt = now + 2600;
      this.activeLeg = null;
      this.applySpriteFrame('flustered');
      if (globalThis.SoraDorm3D && globalThis.SoraDorm3D.available) {
        globalThis.SoraDorm3D.triggerReaction('flustered', 2600);
      }
      this.spawnSparkles(isPout ? 3 : 2, isPout ? ['💢', '✦'] : ['///', '✨']);
      const line = isPout
        ? (globalThis.SoraPersona && typeof globalThis.SoraPersona.lobbyPoutLine === 'function'
          ? globalThis.SoraPersona.lobbyPoutLine(nowEpochMs)
          : 'Chọc tớ ba lần liền rồi đó Ayaka... quay lại học bài đi!')
        : (globalThis.SoraPersona && typeof globalThis.SoraPersona.lobbyPokeLine === 'function'
          ? globalThis.SoraPersona.lobbyPokeLine(nowEpochMs)
          : 'Ơ... tự nhiên chọc tớ vậy, Ayaka? Đừng nghịch nữa.');
      this.showSpeech(line, { mood: this.mood, skipMoodOverride: true });
      return { zone: 'body', frame: 'flustered', pout: isPout };
    }

    // Top 35% head-pat → warm bliss closed eyes
    this.patCount += 1;
    this.state = 'react_pat';
    this.mood = 'blush';
    this.reactStartAt = now;
    this.reactEndAt = now + 2500;
    this.activeLeg = null;
    this.applySpriteFrame('pat-bliss');
    if (globalThis.SoraDorm3D && globalThis.SoraDorm3D.available) {
      globalThis.SoraDorm3D.triggerReaction('pat', 2500);
    }
    this.spawnSparkles(3, ['✨', '🌸', '✦']);
    const line = globalThis.SoraPersona && typeof globalThis.SoraPersona.lobbyPatLine === 'function'
      ? globalThis.SoraPersona.lobbyPatLine(this.patCount + nowEpochMs)
      : 'Ư... tự nhiên xoa đầu tớ vậy, Ayaka? Được thôi, chỉ lần này thôi đó.';
    this.showSpeech(line, { mood: 'blush', skipMoodOverride: true });
    return { zone: 'head', frame: 'pat-bliss', pout: false };
  },

  // Backward-compatible direct smile/pat API
  triggerPat() {
    const now = this.nowMs();
    this.patCount += 1;
    this.state = 'react_smile';
    this.mood = 'blush';
    this.reactStartAt = now;
    this.reactEndAt = now + 2400;
    this.applySpriteFrame('smile');
    this.spawnSparkles(3);

    const line = globalThis.SoraPersona && typeof globalThis.SoraPersona.lobbyPatLine === 'function'
      ? globalThis.SoraPersona.lobbyPatLine(this.patCount + Date.now())
      : 'Ư... tự nhiên xoa đầu tớ vậy, Ayaka? Được thôi, chỉ lần này thôi đó.';
    this.showSpeech(line, { mood: 'blush', skipMoodOverride: true });
  },

  /* ---------- Diegetic Props, Lamp Click Audio & Vision Pulse ---------- */
  playLampSwitchSound() {
    try {
      const ctx = typeof getAudioCtx === 'function'
        ? getAudioCtx()
        : (typeof AudioContext === 'function' ? new AudioContext() : null);
      if (!ctx) return;
      if (ctx.state === 'suspended' && typeof ctx.resume === 'function') ctx.resume();
      const t = ctx.currentTime;
      // Short crisp mechanical desk-lamp toggle "tách"
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1650, t);
      osc.frequency.exponentialRampToValueAtTime(320, t + 0.032);
      gain.gain.setValueAtTime(0.14, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.038);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.042);
    } catch (_e) {}
  },

  triggerLampThemeToggle() {
    this.playLampSwitchSound();
    if (typeof toggleTheme === 'function') toggleTheme();
    const isDaylight = typeof document !== 'undefined'
      && document.documentElement
      && document.documentElement.getAttribute('data-theme') === 'pastel';
    const line = globalThis.SoraPersona && typeof globalThis.SoraPersona.lobbyThemeToggleLine === 'function'
      ? globalThis.SoraPersona.lobbyThemeToggleLine(isDaylight, Date.now())
      : (isDaylight ? 'Sáng sủa hơn rồi đó.' : 'Tắt bớt đèn cho dịu mắt nha, Ayaka.');
    this.showSpeech(line, { mood: 'happy' });
  },

  focusLobbyChat() {
    this.toggleChatDrawer(true);
    if (typeof document === 'undefined') return;
    const inp = document.getElementById('lobby-chat-input');
    if (inp && typeof inp.focus === 'function') inp.focus();
  },

  triggerVisionPulse(durationMs = 2200) {
    this.visionPulseActive = true;
    if (typeof document !== 'undefined') {
      const view = document.getElementById('sora-lobby-view');
      if (view && view.classList) view.classList.add('vision-pulse');
    }
    if (globalThis.SoraDorm3D && globalThis.SoraDorm3D.available) {
      globalThis.SoraDorm3D.setVisionPulse(true);
    }
    if (this.visionPulseTimer && typeof clearTimeout === 'function') {
      clearTimeout(this.visionPulseTimer);
    }
    if (typeof setTimeout === 'function' && durationMs > 0) {
      this.visionPulseTimer = setTimeout(() => this.clearVisionPulse(), durationMs);
    }
  },

  clearVisionPulse() {
    this.visionPulseActive = false;
    if (this.visionPulseTimer && typeof clearTimeout === 'function') {
      clearTimeout(this.visionPulseTimer);
      this.visionPulseTimer = null;
    }
    if (typeof document !== 'undefined') {
      const view = document.getElementById('sora-lobby-view');
      if (view && view.classList) view.classList.remove('vision-pulse');
    }
    if (globalThis.SoraDorm3D && globalThis.SoraDorm3D.available) {
      globalThis.SoraDorm3D.setVisionPulse(false);
    }
  },

  applyMood(mood) {
    const valid = ['calm', 'happy', 'blush', 'warn'].includes(mood) ? mood : 'calm';
    this.mood = valid;
    if (this.state === 'sit_study' || this.state === 'walk') {
      const bubble = typeof document !== 'undefined' ? document.getElementById('sora-speech-bubble') : null;
      if (bubble && bubble.dataset) bubble.dataset.mood = valid;
      return;
    }
    const now = this.nowMs();
    if (valid === 'blush' || valid === 'happy') {
      this.state = 'react_smile';
      this.reactStartAt = now;
      this.reactEndAt = now + 2400;
      this.applySpriteFrame('smile');
      if (valid === 'blush') this.spawnSparkles(3);
    } else if (this.state !== 'walk') {
      this.state = 'idle';
      this.applySpriteFrame('idle');
    }
    const bubble = typeof document !== 'undefined' ? document.getElementById('sora-speech-bubble') : null;
    if (bubble && bubble.dataset) {
      bubble.dataset.mood = valid;
    }
  },

  hideSpeech() {
    if (this.speechHideTimer && typeof clearTimeout === 'function') {
      clearTimeout(this.speechHideTimer);
      this.speechHideTimer = null;
    }
    if (typeof document !== 'undefined') {
      const bubble = document.getElementById('sora-speech-bubble');
      if (bubble && bubble.classList && typeof bubble.classList.remove === 'function') {
        bubble.classList.remove('visible');
      }
    }
  },

  scheduleSpeechHide(durationMs = 6000) {
    if (this.speechHideTimer && typeof clearTimeout === 'function') {
      clearTimeout(this.speechHideTimer);
      this.speechHideTimer = null;
    }
    if (this.speechHoverPaused || !durationMs || durationMs <= 0) return;
    if (typeof setTimeout === 'function') {
      this.speechHideTimer = setTimeout(() => {
        if (!this.speechHoverPaused) this.hideSpeech();
      }, durationMs);
    }
  },

  summarizeForBubble(fullText) {
    const raw = String(fullText || '').trim();
    if (!raw) return { text: '', truncated: false, action: '' };
    const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    // Keep short single/two-line replies untouched!
    if (lines.length <= 2 && raw.length <= 135) {
      return { text: raw, truncated: false, action: '' };
    }
    const isScheduleOrExam = /lịch|radar|kỳ thi|tiết|khung giờ|khoảng trống/i.test(raw);
    const bulletLines = lines.filter((l) => /^[•\-🔴🟠🟣📅📌]/.test(l));
    if (bulletLines.length >= 2) {
      const firstItem = bulletLines[0].replace(/^[•\-🔴🟠🟣📅📌\s]+/, '').trim();
      const shortFirst = firstItem.length > 52 ? `${firstItem.slice(0, 51)}…` : firstItem;
      const summary = `${lines[0].replace(/:$/, '')} (${bulletLines.length} mục) — gần nhất: ${shortFirst}`;
      return {
        text: summary.length > 138 ? `${summary.slice(0, 137)}…` : summary,
        truncated: true,
        action: isScheduleOrExam ? 'calendar' : 'drawer',
      };
    }
    const joined = lines.slice(0, 2).join(' ');
    return {
      text: joined.length > 135 ? `${joined.slice(0, 134)}…` : joined,
      truncated: true,
      action: isScheduleOrExam ? 'calendar' : 'drawer',
    };
  },

  showSpeech(replyVi, {
    mood = 'calm',
    replyJa = '',
    persistBubble = false,
    skipMoodOverride = false,
    durationMs = null,
    summarize = false,
  } = {}) {
    const rawText = String(replyVi || '').trim();
    if (!rawText) return;
    const display = summarize
      ? this.summarizeForBubble(rawText)
      : { text: rawText, truncated: false, action: '' };

    if (typeof document !== 'undefined') {
      const bubble = document.getElementById('sora-speech-bubble');
      const viEl = document.getElementById('sora-bubble-vi');
      const jaEl = document.getElementById('sora-bubble-ja');
      const actEl = document.getElementById('sora-bubble-action');
      if (viEl) viEl.textContent = display.text;
      if (jaEl) {
        jaEl.textContent = replyJa ? String(replyJa) : '';
        jaEl.hidden = !replyJa;
      }
      if (actEl) {
        if (display.truncated && display.action) {
          actEl.hidden = false;
          actEl.textContent = display.action === 'calendar' ? '📅 Mở Lịch xem đủ' : '💬 Xem đủ trong Chat';
          actEl.dataset.action = display.action;
        } else {
          actEl.hidden = true;
        }
      }
      if (bubble) {
        if (bubble.classList && typeof bubble.classList.add === 'function') {
          bubble.classList.add('visible');
        }
        if (bubble.dataset) bubble.dataset.mood = mood || 'calm';
      }
    }
    if (!persistBubble && !skipMoodOverride && (mood === 'blush' || mood === 'happy' || mood === 'warn')) {
      this.applyMood(mood);
    }
    // Auto-dismiss after 5.8s (short) or 8.5s (chat/longer) so the 3D room stays unobstructed!
    const autoMs = typeof durationMs === 'number'
      ? durationMs
      : (display.truncated || rawText.length > 90 ? 8500 : 5800);
    this.scheduleSpeechHide(autoMs);
  },

  handleBubbleAction(event) {
    if (event && typeof event.stopPropagation === 'function') event.stopPropagation();
    const actEl = typeof document !== 'undefined' ? document.getElementById('sora-bubble-action') : null;
    const action = actEl && actEl.dataset ? actEl.dataset.action : 'drawer';
    this.hideSpeech();
    if (action === 'calendar' && typeof switchMainView === 'function') {
      switchMainView('calendar');
    } else {
      this.toggleChatDrawer(true);
    }
  },

  /* ---------- 60fps Animation Frame Loop ---------- */
  renderActorPosition(bounceY, swayDeg, breathY) {
    if (typeof document === 'undefined') return;
    const actor = document.getElementById('sora-actor-wrap');
    const img = document.getElementById('sora-chibi-img');
    const shadow = document.getElementById('sora-shadow');
    const depthScale = this.state === 'sit_study'
      ? (this.WAYPOINTS.ANCHOR_DESK_SEAT.scale || 0.96)
      : this.perspectiveScale(this.y);

    if (actor && actor.style) {
      actor.style.left = `${this.x.toFixed(2)}%`;
      actor.style.top = `${this.y.toFixed(2)}%`;
      actor.style.zIndex = this.state === 'sit_study' ? '14' : String(Math.round(this.y));
    }
    if (img && img.style) {
      const sx = (this.facing * depthScale).toFixed(4);
      const sy = (breathY * depthScale).toFixed(4);
      img.style.transform = `translateY(${(-bounceY).toFixed(2)}px) scale(${sx}, ${sy}) rotate(${swayDeg.toFixed(2)}deg)`;
    }
    if (shadow && shadow.style) {
      if (this.state === 'sit_study') {
        shadow.style.opacity = '0';
      } else {
        const s = Math.max(0.7, depthScale * (1 - bounceY * 0.018));
        shadow.style.opacity = String(Math.min(0.65, 0.34 + (depthScale - 0.86) * 1.1).toFixed(2));
        shadow.style.transform = `translateX(-50%) scale(${s.toFixed(3)})`;
      }
    }
  },

  tick(ts) {
    if (this.isPausedByEnvironment()) {
      this.stopLoop();
      return;
    }
    const now = typeof ts === 'number' && Number.isFinite(ts) ? ts : this.nowMs();
    const dt = Math.min(0.05, Math.max(0.001, (now - (this.lastTickAt || now)) / 1000));
    this.lastTickAt = now;

    // Periodic 15s check for active timed class / self-study / exam
    if (now - this.lastScheduleCheckAt >= 15000) {
      this.lastScheduleCheckAt = now;
      this.syncScheduleBehavior(new Date());
    }

    let bounceY = 0;
    let swayDeg = 0;
    let breathY = 1;
    let frame = 'idle';

    if (this.state === 'sit_study') {
      frame = 'sit-study';
      this.setChairOccluder(true);
      this.breathPhase += dt * ((2 * Math.PI) / 3.0);
      breathY = 1 + 0.006 * (1 + Math.sin(this.breathPhase));
      // Subtle studious writing tilt
      swayDeg = Math.sin(this.breathPhase * 0.7) * 0.8;
    } else if (this.state === 'react_smile' || this.state === 'react_pat' || this.state === 'react_flustered') {
      frame = this.state === 'react_pat'
        ? 'pat-bliss'
        : this.state === 'react_flustered'
          ? 'flustered'
          : 'smile';
      const elapsed = Math.max(0, (now - this.reactStartAt) / 1000);
      const hopHeight = this.state === 'react_flustered' ? 16 : 11;
      if (elapsed < 0.42) {
        bounceY = Math.sin((elapsed / 0.42) * Math.PI) * hopHeight;
      }
      breathY = 1 + 0.01 * Math.sin(elapsed * 5);
      if (now >= this.reactEndAt) {
        this.state = 'idle';
        this.nextWalkAt = now + 5000 + Math.random() * 4500;
        this.nextBlinkAt = now + 2000 + Math.random() * 2200;
      }
    } else if (this.state === 'walk' && this.activeLeg) {
      const leg = this.activeLeg;
      leg.elapsedMs += dt * 1000;
      const rawU = Math.min(1, leg.elapsedMs / leg.durationMs);
      const easedU = this.easeInOutSine(rawU);
      const pos = this.evalBezier(leg.p0, leg.p1, leg.p2, easedU);
      const dx = pos.x - this.x;
      if (Math.abs(dx) > 0.01) this.facing = dx >= 0 ? 1 : -1;
      this.x = pos.x;
      this.y = pos.y;

      this.walkPhase += dt * 9.5;
      this.walkFrameTimer += dt * 1000;
      if (this.walkFrameTimer >= 220) {
        this.walkFrameTimer = 0;
        this.walkFrameToggle = !this.walkFrameToggle;
      }
      frame = this.walkFrameToggle ? 'walk2' : 'walk1';
      bounceY = Math.abs(Math.sin(this.walkPhase)) * 5.2;
      swayDeg = Math.sin(this.walkPhase) * 1.7;

      if (rawU >= 1) {
        this.currentWaypoint = leg.targetWpId || this.currentWaypoint;
        const reachedWp = this.WAYPOINTS[this.currentWaypoint];
        if (this.pathQueue.length) {
          this.advancePathLeg();
        } else {
          this.activeLeg = null;
          if (this.currentWaypoint === 'ANCHOR_DESK_SEAT') {
            this.state = 'sit_study';
            this.facing = reachedWp ? reachedWp.facing : -1;
            this.setChairOccluder(true);
            frame = 'sit-study';
          } else {
            this.state = 'idle';
            if (reachedWp && reachedWp.facing) this.facing = reachedWp.facing;
            this.nextWalkAt = now + 6000 + Math.random() * 5000;
            this.nextBlinkAt = now + 2200 + Math.random() * 2600;
            frame = 'idle';
            // Ambient flavor line at special waypoints occasionally
            this.maybeSpeakAtWaypoint(this.currentWaypoint);
          }
        }
      }
    } else {
      // Idle breathing + blinking + autonomous 2.5D waypoint roaming
      this.breathPhase += dt * ((2 * Math.PI) / 2.6);
      breathY = 1 + 0.008 * (1 + Math.sin(this.breathPhase));
      if (this.mood === 'warn') swayDeg = -1.6;

      if (now >= this.nextBlinkAt && now <= this.blinkEndAt) {
        frame = 'blink';
      } else if (now > this.blinkEndAt && this.blinkEndAt > 0) {
        this.blinkEndAt = 0;
        if (this.doubleBlinkPending) {
          this.doubleBlinkPending = false;
          this.nextBlinkAt = now + 110;
          this.blinkEndAt = this.nextBlinkAt + 125;
        } else {
          this.nextBlinkAt = now + 2600 + Math.random() * 2800;
        }
      } else if (now >= this.nextBlinkAt && this.blinkEndAt === 0) {
        this.blinkEndAt = now + 135;
        this.doubleBlinkPending = Math.random() < 0.2;
        frame = 'blink';
      }

      if (now >= this.nextWalkAt) {
        const hour = new Date().getHours();
        const pool = hour >= 23 || hour < 5
          ? ['WP_BED_EDGE', 'WP_BED_EDGE', 'WP_WINDOW_GAZE', 'WP_RUG_CENTER']
          : ['WP_RUG_CENTER', 'WP_WINDOW_GAZE', 'WP_DESK_FRONT', 'WP_BOOKSHELF', 'WP_BED_EDGE'];
        const candidates = pool.filter((id) => id !== this.currentWaypoint);
        const pickId = candidates[Math.floor(Math.random() * candidates.length)] || 'WP_RUG_CENTER';
        this.walkToWaypoint(pickId);
      }
    }

    this.applySpriteFrame(frame);
    this.renderActorPosition(bounceY, swayDeg, breathY);

    this.rafId = requestAnimationFrame((nextTs) => this.tick(nextTs));
  },

  maybeSpeakAtWaypoint(wpId) {
    if (Math.random() > 0.35) return;
    const persona = globalThis.SoraPersona;
    if (!persona) return;
    const hour = new Date().getHours();
    const isDaylight = typeof document !== 'undefined'
      && document.documentElement
      && document.documentElement.getAttribute('data-theme') === 'pastel';
    if (wpId === 'WP_BED_EDGE' && (hour >= 23 || hour < 5) && typeof persona.lobbySleepyLine === 'function') {
      this.showSpeech(persona.lobbySleepyLine(Date.now()), { mood: 'calm', persistBubble: true });
    } else if (wpId === 'WP_WINDOW_GAZE' && typeof persona.lobbyWindowLine === 'function') {
      this.showSpeech(persona.lobbyWindowLine(isDaylight, Date.now()), { mood: 'calm', persistBubble: true });
    }
  },

  /* ---------- HUD, Diegetic Wall Calendar & Hotspots Refresh ---------- */
  toggleZenHud() {
    this.zenHud = !this.zenHud;
    try {
      localStorage.setItem(this.ZEN_HUD_KEY, this.zenHud ? '1' : '0');
    } catch (_e) {}
    this.applyZenHudClass();
  },

  applyZenHudClass() {
    if (typeof document === 'undefined') return;
    const view = document.getElementById('sora-lobby-view');
    const btn = document.getElementById('lobby-zen-btn');
    if (view && view.classList && typeof view.classList.toggle === 'function') {
      view.classList.toggle('zen-hud', this.zenHud);
    }
    if (btn) btn.textContent = this.zenHud ? '👁 Hiện HUD' : '👁 Ẩn HUD';
  },

  toggleChatDrawer(forceState) {
    this.drawerOpen = typeof forceState === 'boolean' ? forceState : !this.drawerOpen;
    if (typeof document === 'undefined') return;
    const drawer = document.getElementById('lobby-chat-drawer');
    if (drawer) drawer.hidden = !this.drawerOpen;
    if (this.drawerOpen) this.renderChatHistory();
  },

  refreshClock() {
    if (typeof document === 'undefined') return;
    const now = (typeof State !== 'undefined' && State.now instanceof Date) ? State.now : new Date();
    const clockEl = document.getElementById('lobby-clock');
    const dateEl = document.getElementById('lobby-date');
    if (clockEl) {
      clockEl.textContent = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    }
    if (dateEl) {
      const dows = ['Chủ Nhật', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
      dateEl.textContent = `${dows[now.getDay()]}, ${now.getDate()}/${now.getMonth() + 1}/${now.getFullYear()}`;
    }
    // Update diegetic wall calendar date numbers
    const calDayEl = document.getElementById('diegetic-cal-day');
    const calMonthEl = document.getElementById('diegetic-cal-month');
    if (calDayEl) calDayEl.textContent = String(now.getDate()).padStart(2, '0');
    if (calMonthEl) calMonthEl.textContent = `TH${now.getMonth() + 1}`;
  },

  refreshHud() {
    this.refreshClock();
    if (typeof document === 'undefined') return;
    const now = (typeof State !== 'undefined' && State.now instanceof Date) ? State.now : new Date();
    this.syncScheduleBehavior(now);

    const timeLineEl = document.getElementById('lobby-time-line');
    if (timeLineEl) {
      if (this.activeStudyEvent) {
        timeLineEl.textContent = `✏️ Đang học cùng Ayaka: ${this.activeStudyEvent.title}`;
      } else if (globalThis.SoraPersona && typeof globalThis.SoraPersona.lobbyIdleLine === 'function') {
        timeLineEl.textContent = globalThis.SoraPersona.lobbyIdleLine(now.getHours(), now.getDate());
      }
    }

    const todayStr = typeof fmtDate === 'function'
      ? fmtDate(now)
      : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const eventsToday = typeof getEventsForDate === 'function'
      ? getEventsForDate(todayStr)
      : (Array.isArray(State && State.events) ? State.events.filter((e) => e && e.date === todayStr) : []);

    const exams = (
      globalThis.SoraNaturalLanguage
      && typeof globalThis.SoraNaturalLanguage.collectUpcomingExams === 'function'
      && Array.isArray(State && State.events)
    )
      ? globalThis.SoraNaturalLanguage.collectUpcomingExams(State.events, todayStr)
      : [];

    // Update Diegetic Wall Calendar cues (urgent exam red pin + All-Day sticky note)
    const examPin = document.getElementById('diegetic-cal-pin');
    if (examPin) {
      const urgentExam = exams.length && exams[0].daysLeft <= 3;
      examPin.classList.toggle('urgent', Boolean(urgentExam));
    }
    const allDayToday = eventsToday.filter((ev) => ev && ev.allDay);
    const stickyEl = document.getElementById('diegetic-allday-sticky');
    if (stickyEl) {
      stickyEl.hidden = !allDayToday.length;
      if (allDayToday.length) {
        stickyEl.textContent = `☀️ ${allDayToday[0].title}`;
      }
    }

    // Update dynamic hotspot tooltips
    const deskTip = document.getElementById('hs-desk-tip');
    if (deskTip) {
      const timedCount = eventsToday.filter((e) => e && !e.allDay).length;
      deskTip.textContent = `📅 Lịch học & Radar thi (Hôm nay: ${timedCount} tiết)`;
    }
    const shelfTip = document.getElementById('hs-bookshelf-tip');
    const exItems = (typeof State !== 'undefined' && State.exercises && Array.isArray(State.exercises.items))
      ? State.exercises.items
      : [];
    const doneEx = exItems.filter((item) => item && item.status === 'done').length;
    if (shelfTip) {
      shelfTip.textContent = `📐 Kho bài tập KaTeX & Tủ Môn (${doneEx}/${exItems.length} đã nắm)`;
    }

    // Sync live Wall Calendar texture, exam pin, all-day note & hover tips in 3D Dorm
    if (globalThis.SoraDorm3D && globalThis.SoraDorm3D.available) {
      const timedCount = eventsToday.filter((e) => e && !e.allDay).length;
      globalThis.SoraDorm3D.refreshRoomData({
        day: now.getDate(),
        month: now.getMonth() + 1,
        urgentExam: Boolean(exams.length && exams[0].daysLeft <= 3),
        allDayTitle: allDayToday.length ? allDayToday[0].title : '',
        timedCount,
        doneEx,
        totalEx: exItems.length,
      });
      globalThis.SoraDorm3D.syncSchedule(now);
    }

    const listEl = document.getElementById('lobby-upcoming-list');
    if (!listEl) return;

    const nowMins = now.getHours() * 60 + now.getMinutes();
    const upcomingToday = eventsToday
      .filter((ev) => {
        if (!ev) return false;
        if (ev.allDay) return true;
        const endMin = globalThis.SoraNaturalLanguage && typeof globalThis.SoraNaturalLanguage.timeToMinutes === 'function'
          ? globalThis.SoraNaturalLanguage.timeToMinutes(ev.end)
          : null;
        return endMin === null || endMin >= nowMins;
      })
      .sort((a, b) => (a.allDay ? -1 : b.allDay ? 1 : String(a.start || '').localeCompare(String(b.start || ''))))
      .slice(0, 2);

    const escapeText = typeof escHtml === 'function'
      ? escHtml
      : (s) => String(s || '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

    const rows = [];
    upcomingToday.forEach((ev) => {
      const timeLabel = ev.allDay ? '☀️ Cả ngày' : `${ev.start}–${ev.end}`;
      const loc = ev.location ? ` · ${escapeText(ev.location)}` : '';
      rows.push(`<div class="lobby-hud-row"><span class="lobby-hud-dot"></span><div class="lobby-hud-copy"><div class="lobby-hud-item-title">${escapeText(ev.title)}</div><div class="lobby-hud-item-meta">${timeLabel}${loc}</div></div></div>`);
    });

    if (exams.length) {
      const nextExam = exams[0];
      const badge = nextExam.daysLeft <= 0 ? 'Hôm nay!' : nextExam.daysLeft === 1 ? 'Ngày mai' : `Còn ${nextExam.daysLeft} ngày`;
      rows.push(`<div class="lobby-hud-row exam"><span class="lobby-hud-dot exam"></span><div class="lobby-hud-copy"><div class="lobby-hud-item-title">🎯 ${escapeText(nextExam.title)}</div><div class="lobby-hud-item-meta">${badge} · ${nextExam.date.split('-').reverse().slice(0, 2).join('/')}</div></div></div>`);
    }

    if (!rows.length) {
      const pendingCount = Array.isArray(State && State.tasks) ? State.tasks.filter((t) => t && !t.done).length : 0;
      listEl.innerHTML = `<div class="lobby-hud-empty">${pendingCount ? `Hôm nay trống lịch · Còn ${pendingCount} việc cần làm.` : 'Hôm nay nhẹ nhàng, chưa có lịch gấp ✨'}</div>`;
    } else {
      listEl.innerHTML = rows.join('');
    }
  },

  /* ---------- 7-Day Local Chat Memory & Direct Chat ---------- */
  pruneLocalMemory(items, nowMs = Date.now()) {
    if (!Array.isArray(items)) return [];
    const cutoff = nowMs - this.CHAT_MEMORY_TTL_MS;
    const valid = [];
    for (const item of items) {
      if (!item || typeof item !== 'object') continue;
      if (item.role !== 'user' && item.role !== 'assistant') continue;
      if (typeof item.text !== 'string') continue;
      const text = item.text.trim().slice(0, 300);
      if (!text) continue;
      const ts = Number(item.ts);
      if (!Number.isFinite(ts) || ts < cutoff) continue;
      valid.push({ role: item.role, text, ts });
    }
    return valid.slice(-this.CHAT_MEMORY_MAX_TURNS);
  },

  loadLocalMemory(nowMs = Date.now()) {
    try {
      const raw = JSON.parse(localStorage.getItem(this.MEMORY_STORAGE_KEY) || '[]');
      return this.pruneLocalMemory(raw, nowMs);
    } catch (_e) {
      return [];
    }
  },

  saveLocalMemory(items, nowMs = Date.now()) {
    const pruned = this.pruneLocalMemory(items, nowMs);
    try {
      localStorage.setItem(this.MEMORY_STORAGE_KEY, JSON.stringify(pruned));
    } catch (_e) {}
    return pruned;
  },

  appendLocalMemory(userText, replyText, nowMs = Date.now()) {
    const existing = this.loadLocalMemory(nowMs);
    if (userText && String(userText).trim()) {
      existing.push({ role: 'user', text: String(userText).trim().slice(0, 300), ts: nowMs });
    }
    if (replyText && String(replyText).trim()) {
      existing.push({ role: 'assistant', text: String(replyText).trim().slice(0, 300), ts: nowMs });
    }
    return this.saveLocalMemory(existing, nowMs);
  },

  renderChatHistory() {
    if (typeof document === 'undefined') return;
    const list = document.getElementById('lobby-chat-history');
    if (!list) return;
    const turns = this.loadLocalMemory().slice(-12);
    if (!turns.length) {
      list.innerHTML = '<div class="lobby-chat-empty">Chưa có tin nhắn nào — thử hỏi Sora “Hôm nay có gì?” hoặc kể chuyện với tớ nha, Ayaka.</div>';
      return;
    }
    const escapeText = typeof escHtml === 'function'
      ? escHtml
      : (s) => String(s || '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    list.innerHTML = turns
      .map((t) => `<div class="lobby-chat-msg ${t.role === 'user' ? 'user' : 'sora'}"><span class="lobby-chat-who">${t.role === 'user' ? 'Ayaka' : 'Sora'}</span><div class="lobby-chat-text">${escapeText(t.text)}</div></div>`)
      .join('');
    list.scrollTop = list.scrollHeight;
  },

  parseLocalDate(value) {
    if (globalThis.TelegramModule && typeof globalThis.TelegramModule.parseEventDate === 'function') {
      return globalThis.TelegramModule.parseEventDate(value);
    }
    const now = new Date();
    const iso = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    let year;
    let month;
    let day;
    let inferred = false;
    if (iso) {
      year = Number(iso[1]);
      month = Number(iso[2]);
      day = Number(iso[3]);
    } else {
      const loc = String(value || '').match(/^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}))?$/);
      if (!loc) return null;
      day = Number(loc[1]);
      month = Number(loc[2]);
      if (loc[3]) {
        year = Number(loc[3]);
      } else {
        year = now.getFullYear();
        inferred = true;
      }
    }
    let date = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const parsed = new Date(`${date}T00:00:00Z`);
    if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) return null;
    if (inferred) {
      const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
      const daysBehind = Math.round((new Date(`${todayKey}T00:00:00Z`).getTime() - parsed.getTime()) / 86400000);
      if (daysBehind > 60) {
        year += 1;
        date = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      }
    }
    return date;
  },

  parseLocalTime(value) {
    if (globalThis.TelegramModule && typeof globalThis.TelegramModule.parseEventTime === 'function') {
      return globalThis.TelegramModule.parseEventTime(value);
    }
    const m = String(value || '').match(/^(\d{1,2})(?:[:gh](\d{2}))?$/i);
    if (!m) return null;
    const h = Number(m[1]);
    const mm = Number(m[2] || 0);
    if (h > 23 || mm > 59) return null;
    return `${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
  },

  handleLocalChat(text) {
    const persona = globalThis.SoraPersona;
    const nlu = globalThis.SoraNaturalLanguage;
    const now = new Date();
    const today = typeof fmtDate === 'function'
      ? fmtDate(now)
      : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const seed = Date.now();

    if (!nlu || typeof nlu.parseNaturalMessage !== 'function') {
      const fallback = persona ? persona.chatReply('fallback', seed) : 'Tớ nghe đây, Ayaka.';
      return { reply: fallback, mood: 'calm' };
    }

    const parsed = nlu.parseNaturalMessage(text, {
      today,
      parseDate: (v) => this.parseLocalDate(v),
      parseTime: (v) => this.parseLocalTime(v),
    });

    const newId = () => (typeof uid === 'function' ? uid() : `lobby-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
    const persistAndRefresh = () => {
      if (typeof saveToStorage === 'function') saveToStorage();
      if (typeof renderCalendar === 'function') renderCalendar();
      if (typeof renderMiniCal === 'function') renderMiniCal();
      if (typeof renderTasks === 'function') renderTasks();
      if (typeof renderNotes === 'function') renderNotes();
      if (typeof updateWorkload === 'function') updateWorkload();
      if (typeof updateUpcoming === 'function') updateUpcoming();
      this.refreshHud();
    };

    let reply = '';
    let topic = parsed.topic || '';

    if (parsed.intent === 'event') {
      if (parsed.error) {
        reply = persona ? persona.validationError(parsed.error === 'length' ? 'eventLength' : parsed.error) : 'Thông tin lịch chưa hợp lệ.';
        topic = 'error';
      } else if (parsed.needs && parsed.needs.length) {
        const missing = parsed.needs.includes('date') ? 'ngày' : parsed.needs.includes('time') ? 'giờ bắt đầu và giờ kết thúc' : parsed.needs.includes('endTime') ? 'giờ kết thúc' : 'tên lịch';
        reply = persona ? persona.missingEventDetail(missing) : `Còn thiếu ${missing} kìa, Ayaka.`;
        topic = 'missing';
      } else {
        if (!Array.isArray(State.events)) State.events = [];
        const sameDay = typeof getEventsForDate === 'function'
          ? getEventsForDate(parsed.date)
          : State.events.filter((ev) => ev && ev.date === parsed.date);
        const conflicts = typeof nlu.findEventConflicts === 'function'
          ? nlu.findEventConflicts(parsed, sameDay)
          : [];
        const ev = {
          id: newId(),
          title: parsed.title,
          date: parsed.date,
          start: parsed.start,
          end: parsed.end,
          color: 'ev-teal',
          category: 'event',
          recur: parsed.recur || 'none',
          interval: parsed.interval || 1,
          until: parsed.until || '',
          location: parsed.location || '',
          diff: 2,
          note: '',
          source: 'manual',
          ...(parsed.allDay ? { allDay: true } : {}),
        };
        State.events.push(ev);
        persistAndRefresh();
        reply = persona ? persona.eventAdded(ev, seed, conflicts) : `Tớ lên lịch ${ev.title} rồi đó.`;
      }
    } else if (parsed.intent === 'task') {
      if (parsed.error) {
        reply = persona ? persona.validationError(parsed.error === 'length' ? 'taskLength' : 'dueDate') : 'Thông tin việc chưa hợp lệ.';
        topic = 'error';
      } else if (!parsed.text) {
        reply = persona ? persona.missingTaskText() : 'Ayaka muốn tớ giữ việc gì nào?';
        topic = 'missing';
      } else {
        if (!Array.isArray(State.tasks)) State.tasks = [];
        const task = {
          id: newId(),
          text: parsed.text,
          done: false,
          diff: 0,
          dueDate: parsed.dueDate || '',
          subjectId: '',
          createdAt: Date.now(),
        };
        State.tasks.push(task);
        persistAndRefresh();
        reply = persona ? persona.taskAdded(task, seed) : `Tớ giữ việc "${task.text}" rồi nha.`;
      }
    } else if (parsed.intent === 'note') {
      if (!parsed.text) {
        reply = persona ? persona.missingNoteText() : 'Ayaka muốn tớ ghi chú gì nào?';
        topic = 'missing';
      } else {
        if (typeof addNote === 'function') {
          addNote(parsed.text);
        } else {
          if (!Array.isArray(State.notes)) State.notes = [];
          State.notes.unshift({ id: newId(), text: parsed.text, createdAt: Date.now(), processed: false });
          persistAndRefresh();
        }
        reply = persona ? persona.noteSaved(parsed.text, seed) : `Tớ note lại rồi nha: ${parsed.text}`;
      }
    } else if (parsed.intent === 'exams') {
      const exams = typeof nlu.collectUpcomingExams === 'function'
        ? nlu.collectUpcomingExams(State.events || [], today)
        : [];
      reply = persona ? persona.examRadarReply(exams) : `Có ${exams.length} lịch thi sắp tới.`;
    } else if (parsed.intent === 'deadlines') {
      const pending = (State.tasks || []).filter((t) => t && !t.done);
      const sorted = typeof nlu.sortPendingTasks === 'function' ? nlu.sortPendingTasks(pending, today) : pending;
      reply = persona ? persona.deadlinesReply(sorted, today) : `Còn ${sorted.length} việc cần làm.`;
    } else if (parsed.intent === 'freeSlots') {
      const targetDate = parsed.date || today;
      const evs = typeof getEventsForDate === 'function'
        ? getEventsForDate(targetDate)
        : (State.events || []).filter((e) => e && e.date === targetDate);
      const slots = typeof nlu.findFreeSlotsForDate === 'function'
        ? nlu.findFreeSlotsForDate({
            dateStr: targetDate,
            events: evs,
            todayStr: today,
            nowMinutes: now.getHours() * 60 + now.getMinutes(),
            slotLen: 60,
          })
        : [];
      const label = targetDate === today ? 'hôm nay' : (persona ? persona.formatDisplayDate(targetDate) : targetDate);
      reply = persona ? persona.freeSlotsReply(label, slots) : `Có ${slots.length} khung giờ trống.`;
    } else if (parsed.intent === 'today' || parsed.intent === 'scheduleDate') {
      const targetDate = parsed.intent === 'scheduleDate' && parsed.date ? parsed.date : today;
      const evs = (typeof getEventsForDate === 'function'
        ? getEventsForDate(targetDate)
        : (State.events || []).filter((e) => e && e.date === targetDate))
        .sort((a, b) => String(a.start || '').localeCompare(String(b.start || '')));
      const pending = (State.tasks || []).filter((t) => t && !t.done);
      if (!evs.length && (!pending.length || targetDate !== today)) {
        reply = persona ? persona.emptyAgenda() : 'Hôm nay chưa có lịch nào đâu Ayaka.';
      } else {
        const lines = [targetDate === today ? 'Lịch hôm nay của Ayaka đây:' : `Lịch ngày ${persona ? persona.formatDisplayDate(targetDate) : targetDate} của cậu:`];
        evs.slice(0, 8).forEach((ev) => {
          const timeStr = ev.allDay ? 'Cả ngày' : `${ev.start}–${ev.end}`;
          const loc = ev.location ? ` · 📍 ${ev.location}` : '';
          lines.push(`• ${timeStr} — ${ev.title}${loc}`);
        });
        if (targetDate === today && pending.length) {
          lines.push(`📌 Còn ${pending.length} việc chưa hoàn thành.`);
        }
        reply = lines.join('\n');
      }
    } else if (parsed.intent === 'chat') {
      reply = persona ? persona.chatReply(parsed.topic, seed) : 'Tớ nghe đây, Ayaka.';
    } else if (parsed.intent === 'help') {
      reply = persona ? persona.greeting({ cloudMode: false }) : 'Sora đâyy. Cần tớ giúp gì cứ nhắn nha.';
    } else {
      reply = persona ? persona.chatReply('fallback', seed) : 'Tớ vẫn đang nghe đây, Ayaka.';
    }

    const mood = persona && typeof persona.classifyMood === 'function'
      ? persona.classifyMood(parsed.intent, topic, reply)
      : 'calm';
    return { reply, mood };
  },

  async sendChat(rawText) {
    const text = String(rawText || '').trim();
    if (!text || this.sending) return null;

    this.sending = true;
    const inputEl = typeof document !== 'undefined' ? document.getElementById('lobby-chat-input') : null;
    const sendBtn = typeof document !== 'undefined' ? document.getElementById('lobby-chat-send') : null;
    if (inputEl) inputEl.disabled = true;
    if (sendBtn) sendBtn.disabled = true;

    try {
      const tg = globalThis.TelegramModule;
      const cloudCfg = tg && typeof tg.readConfig === 'function' ? tg.readConfig() : null;
      const canUseCloud = Boolean(cloudCfg && cloudCfg.cloudUrl && typeof tg.cloudRequest === 'function');

      if (canUseCloud) {
        try {
          const res = await tg.cloudRequest('/api/chat', {
            method: 'POST',
            body: { text },
          });
          if (res && res.ok && typeof res.reply === 'string') {
            if (Array.isArray(res.chatMemory)) {
              this.saveLocalMemory(res.chatMemory);
            } else {
              this.appendLocalMemory(text, res.reply);
            }
            if (res.mutated && res.snapshot && typeof tg.applyCloudSnapshot === 'function') {
              await tg.applyCloudSnapshot(res.snapshot);
            }
            const mood = res.mood || 'calm';
            const replyJa = typeof res.replyJa === 'string' ? res.replyJa : '';
            this.showSpeech(res.reply, { mood, replyJa, summarize: true, durationMs: 8500 });
            this.renderChatHistory();
            return { reply: res.reply, replyJa, mood, source: 'cloud' };
          }
        } catch (_cloudErr) {
          // Transparently fall back to local NLU + Persona offline
        }
      }

      const local = this.handleLocalChat(text);
      this.appendLocalMemory(text, local.reply);
      this.showSpeech(local.reply, { mood: local.mood, replyJa: '', summarize: true, durationMs: 8500 });
      this.renderChatHistory();
      return { reply: local.reply, replyJa: '', mood: local.mood, source: 'local' };
    } finally {
      this.sending = false;
      if (inputEl) {
        inputEl.disabled = false;
        inputEl.value = '';
        if (typeof inputEl.focus === 'function') inputEl.focus();
      }
      if (sendBtn) sendBtn.disabled = false;
    }
  },

  submitChatForm(event) {
    if (event && typeof event.preventDefault === 'function') event.preventDefault();
    const inputEl = typeof document !== 'undefined' ? document.getElementById('lobby-chat-input') : null;
    if (!inputEl) return;
    const text = inputEl.value.trim();
    if (!text) return;
    this.sendChat(text);
  },

  sendQuickChip(text) {
    if (!text) return;
    this.sendChat(text);
  },
};

globalThis.SoraLobby = SoraLobby;
