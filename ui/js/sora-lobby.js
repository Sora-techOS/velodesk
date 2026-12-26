'use strict';

/* =====================================================
   VELODESK 2D MANGA CLASSROOM VISUAL NOVEL LOBBY
   B&W Manga Classroom Backdrop + 4 Rotating Manga Scenes ·
   Per-Scene Unique Interactive Touch Hotspots ·
   Dating-Sim Subtle CSS Motion & Comic Speech Bubble ·
   Zero WebGL / Zero rAF Loop · 7-Day Encrypted AI Chat
   ===================================================== */
const SoraLobby = {
  MEMORY_STORAGE_KEY: 'ls_sora_chat_memory',
  ZEN_HUD_KEY: 'ls_lobby_zen_hud',
  SCENE_STORAGE_KEY: 'ls_vn_scene_id',
  AUTO_ROTATE_KEY: 'ls_vn_auto_rotate',
  CHAT_MEMORY_TTL_MS: 7 * 86400 * 1000,
  CHAT_MEMORY_MAX_TURNS: 24,
  AUTO_ROTATE_MS: 45000,

  /**
   * 4 rotating 2D Manga Classroom scenes — each frame defines its own
   * object-aligned interactive touch zones (`panelHotspots` on Sora's manga
   * panel + `roomHotspots` on the B&W classroom background).
   */
  SCENES: [
    {
      id: 'gaze',
      shortLabel: 'Trong lớp',
      caption: 'Sora · Trong lớp học',
      img: './images/lobby/sora-manga-gaze.jpg',
      panelHotspots: [
        { id: 'hs-gaze-board', left: 0, top: 32, width: 11, height: 50, tipPos: 'tip-left', label: '📅 Bảng đen · Lịch học & Radar thi', action: 'calendar' },
        { id: 'hs-gaze-curtain', left: 83, top: 10, width: 16, height: 64, tipPos: '', label: '💡 Rèm cửa · Đổi Đêm / Ngày', action: 'theme' },
        { id: 'hs-gaze-hair', left: 24, top: 4, width: 52, height: 24, tipPos: '', label: '✨ Xoa đầu Sora', action: 'pat' },
        { id: 'hs-gaze-face', left: 26, top: 32, width: 48, height: 42, tipPos: 'tip-below', label: '💬 Trò chuyện với Sora', action: 'talk' },
      ],
      roomHotspots: [
        { id: 'hs-flank-cabinet', left: 3, top: 24, width: 14, height: 34, tipPos: 'tip-below', label: '📐 Tủ đồ · Kho bài tập KaTeX', action: 'exercises' },
        { id: 'hs-flank-desk', left: 79, top: 52, width: 18, height: 20, tipPos: 'tip-left', label: '➕ Bàn học · Thêm sự kiện mới', action: 'addEvent' },
      ],
    },
    {
      id: 'window',
      shortLabel: 'Bên cửa sổ',
      caption: 'Sora · Bên cửa sổ lớp',
      img: './images/lobby/sora-manga-window.jpg',
      panelHotspots: [
        { id: 'hs-win-glass', left: 2, top: 6, width: 25, height: 58, tipPos: 'tip-left', label: '✨ Cửa sổ · Gợi ý giờ tự học', action: 'suggest' },
        { id: 'hs-win-chair', left: 1, top: 76, width: 22, height: 23, tipPos: 'tip-left', label: '◱ Ghế học · Bật Mini-Mode', action: 'mini' },
        { id: 'hs-win-sora', left: 31, top: 14, width: 49, height: 62, tipPos: 'tip-below', label: '💬 Gọi Sora · Xem lịch hôm nay', action: 'today' },
        { id: 'hs-win-sky', left: 81, top: 12, width: 17, height: 52, tipPos: 'tip-right', label: '🖼 Đổi hình nền Lịch Sora', action: 'wallpaper' },
      ],
      roomHotspots: [
        { id: 'hs-flank-notes', left: 4, top: 55, width: 16, height: 18, tipPos: '', label: '📅 Vở học · Mở Lịch tuần', action: 'calendar' },
        { id: 'hs-flank-shelf', left: 81, top: 26, width: 16, height: 20, tipPos: 'tip-below', label: '📐 Kho bài tập KaTeX & Tủ Môn', action: 'exercises' },
      ],
    },
    {
      id: 'blush',
      shortLabel: 'Giờ giải lao',
      caption: 'Sora · Giờ giải lao',
      img: './images/lobby/sora-manga-blush.jpg',
      panelHotspots: [
        { id: 'hs-blush-bubble', left: 74, top: 4, width: 25, height: 45, tipPos: '', label: '💬 Khung thoại · Nhắn Sora AI', action: 'focusChat' },
        { id: 'hs-blush-collar', left: 18, top: 64, width: 42, height: 32, tipPos: 'tip-below', label: '🤖 Cài đặt Sora Telegram Bot', action: 'telegram' },
        { id: 'hs-blush-face', left: 22, top: 12, width: 50, height: 48, tipPos: '', label: '🌸 Chọc nhẹ Sora', action: 'poke' },
        { id: 'hs-blush-left', left: 2, top: 12, width: 18, height: 46, tipPos: 'tip-left', label: '📅 Mở Lịch & Radar kỳ thi', action: 'calendar' },
      ],
      roomHotspots: [
        { id: 'hs-flank-ex', left: 3, top: 24, width: 14, height: 34, tipPos: 'tip-below', label: '📐 Kho bài tập KaTeX & Tủ Môn', action: 'exercises' },
        { id: 'hs-flank-mini', left: 80, top: 54, width: 17, height: 19, tipPos: 'tip-left', label: '◱ Bật Mini-Mode tập trung', action: 'mini' },
      ],
    },
    {
      id: 'classroom',
      shortLabel: 'Lớp học B&W',
      caption: 'Toàn cảnh lớp học trắng đen',
      img: './images/lobby/classroom-bw.jpg',
      panelHotspots: [],
      roomHotspots: [
        { id: 'hs-cls-cabinet', left: 4, top: 16, width: 15, height: 40, tipPos: 'tip-right', label: '📐 Tủ đồ lớp · Kho bài tập KaTeX', action: 'exercises' },
        { id: 'hs-cls-windows', left: 42, top: 2, width: 54, height: 24, tipPos: 'tip-below', label: '💡 Dãy cửa sổ · Đổi Đêm / Ngày', action: 'theme' },
        { id: 'hs-cls-center-desk', left: 45, top: 29, width: 18, height: 24, tipPos: 'tip-right', label: '◱ Góc tự học · Bật Mini-Mode', action: 'mini' },
        { id: 'hs-cls-left-book', left: 26, top: 44, width: 22, height: 14, tipPos: 'tip-below', label: '📅 Vở mở · Lịch học & Radar thi', action: 'calendar' },
        { id: 'hs-cls-front-desk', left: 44, top: 65, width: 31, height: 20, tipPos: '', label: '➕ Bàn học · Thêm sự kiện mới', action: 'addEvent' },
        { id: 'hs-cls-right-book', left: 73, top: 53, width: 24, height: 15, tipPos: '', label: '✨ Sách ôn tập · Gợi ý tự học', action: 'suggest' },
      ],
    },
  ],

  initialized: false,
  visible: false,
  sending: false,
  drawerOpen: false,
  zenHud: false,
  autoRotate: true,
  sceneIndex: 0,
  visionPulseActive: false,
  visionPulseTimer: null,
  autoRotateTimer: null,
  speechTimer: null,
  reactTimer: null,
  bubbleActionKind: '',
  _resizeHandler: null,
  _altKeyDownHandler: null,
  _altKeyUpHandler: null,
  _pointerHandler: null,

  /* ---------- Lifecycle (Pure 2D CSS motion, ZERO rAF loop!) ---------- */
  init() {
    if (this.initialized) return;
    this.initialized = true;

    try {
      this.zenHud = localStorage.getItem(this.ZEN_HUD_KEY) === '1';
      this.autoRotate = localStorage.getItem(this.AUTO_ROTATE_KEY) !== '0';
      const savedScene = localStorage.getItem(this.SCENE_STORAGE_KEY);
      const foundIdx = this.SCENES.findIndex((s) => s.id === savedScene);
      if (foundIdx >= 0) this.sceneIndex = foundIdx;
    } catch (_e) {
      this.zenHud = false;
      this.autoRotate = true;
    }

    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      this._altKeyDownHandler = (e) => {
        if (e.key === 'Alt' && this.visible) this.triggerVisionPulse(3200);
      };
      this._altKeyUpHandler = (e) => {
        if (e.key === 'Alt' && this.visionPulseActive) this.clearVisionPulse();
      };
      document.addEventListener('keydown', this._altKeyDownHandler);
      document.addEventListener('keyup', this._altKeyUpHandler);

      const lobbyEl = document.getElementById('sora-lobby-view');
      if (lobbyEl && typeof lobbyEl.addEventListener === 'function') {
        this._pointerHandler = (e) => this.handlePointerParallax(e);
        lobbyEl.addEventListener('pointermove', this._pointerHandler);
      }
    }

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      this._resizeHandler = () => this.layoutStageFrame();
      window.addEventListener('resize', this._resizeHandler);
    }

    this.layoutStageFrame();
    this.applyZenHudClass();
    this.applyScene(this.sceneIndex, { persist: false });
    this.syncAutoRotateUI();
    this.refreshHud();
    this.renderChatHistory();

    // Gentle initial greeting inside Manga Speech Bubble
    const hour = new Date().getHours();
    const intro = globalThis.SoraPersona && typeof globalThis.SoraPersona.lobbyIdleLine === 'function'
      ? globalThis.SoraPersona.lobbyIdleLine(hour, Date.now())
      : 'Em ở lớp chờ anh nè. Có lịch hay bài tập gì cứ hỏi em nha.';
    this.showSpeech(intro, { mood: 'calm', durationMs: 9000 });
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

  handlePointerParallax(event) {
    if (!this.visible || typeof document === 'undefined') return;
    const para = document.getElementById('vn-sora-parallax');
    const view = document.getElementById('sora-lobby-view');
    if (!para || !para.style || !view || typeof view.getBoundingClientRect !== 'function') return;
    const rect = view.getBoundingClientRect();
    if (!rect || rect.width <= 0 || rect.height <= 0) return;
    const nx = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
    para.style.setProperty('--vn-px', `${(-nx * 5.5).toFixed(1)}px`);
    para.style.setProperty('--vn-py', `${(-ny * 4.0).toFixed(1)}px`);
  },

  onShow() {
    if (!this.initialized) this.init();
    this.visible = true;
    this.layoutStageFrame();
    this.applyScene(this.sceneIndex, { persist: false });
    this.refreshHud();
    this.renderChatHistory();
    this.startAutoRotateTimer();
  },

  onHide() {
    this.visible = false;
    this.clearVisionPulse();
    this.stopAutoRotateTimer();
  },

  pauseForMiniMode() {
    this.clearVisionPulse();
    this.stopAutoRotateTimer();
  },

  resumeFromMiniMode() {
    if (this.visible) {
      this.layoutStageFrame();
      this.refreshHud();
      this.startAutoRotateTimer();
    }
  },

  /* ---------- Rotating Manga Scenes & Per-Scene Interactive Hotspots ---------- */
  getCurrentScene() {
    return this.SCENES[this.sceneIndex] || this.SCENES[0];
  },

  setSceneById(id, opts = {}) {
    const idx = this.SCENES.findIndex((s) => s.id === id);
    if (idx < 0) return false;
    return this.applyScene(idx, opts);
  },

  cycleScene(delta = 1) {
    const len = this.SCENES.length;
    const next = ((this.sceneIndex + delta) % len + len) % len;
    return this.applyScene(next, { persist: true });
  },

  applyScene(index, { persist = true } = {}) {
    const len = this.SCENES.length;
    this.sceneIndex = ((Number(index) || 0) % len + len) % len;
    const scene = this.getCurrentScene();

    if (persist) {
      try { localStorage.setItem(this.SCENE_STORAGE_KEY, scene.id); } catch (_e) {}
    }

    if (typeof document !== 'undefined') {
      const view = document.getElementById('sora-lobby-view');
      if (view && typeof view.setAttribute === 'function') {
        view.setAttribute('data-scene', scene.id);
      }
      const img = document.getElementById('vn-sora-img');
      if (img && scene.id !== 'classroom') {
        img.src = scene.img;
        img.alt = scene.caption;
      }
      const cap = document.getElementById('vn-panel-caption');
      if (cap) cap.textContent = scene.caption;
      const lbl = document.getElementById('vn-scene-label');
      if (lbl) lbl.textContent = `${this.sceneIndex + 1}/${len} · ${scene.shortLabel}`;

      this.renderSceneHotspots(scene);
    }
    return scene;
  },

  renderSceneHotspots(scene) {
    if (typeof document === 'undefined' || !scene) return;
    const escapeText = typeof escHtml === 'function'
      ? escHtml
      : (s) => String(s || '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

    const buildButtons = (list) => (list || []).map((hs) => {
      const cls = `dorm-hotspot${hs.tipPos ? ` ${hs.tipPos}` : ''}`;
      const style = `left:${hs.left}%;top:${hs.top}%;width:${hs.width}%;height:${hs.height}%`;
      return `<button type="button" class="${cls}" id="${hs.id}" style="${style}" onclick="SoraLobby.handleHotspotAction('${hs.action}')" aria-label="${escapeText(hs.label)}"><span class="hs-beacon" aria-hidden="true"></span><span class="dorm-tip">${escapeText(hs.label)}</span></button>`;
    }).join('');

    const roomHost = document.getElementById('sora-hotspots');
    if (roomHost) roomHost.innerHTML = buildButtons(scene.roomHotspots);

    const panelHost = document.getElementById('vn-panel-hotspots');
    if (panelHost) panelHost.innerHTML = buildButtons(scene.panelHotspots);
  },

  handleHotspotAction(action) {
    if (action === 'calendar') {
      if (typeof switchMainView === 'function') switchMainView('calendar');
    } else if (action === 'exercises') {
      if (typeof switchMainView === 'function') switchMainView('exercises');
    } else if (action === 'addEvent') {
      if (typeof openEventModal === 'function') openEventModal();
    } else if (action === 'theme') {
      this.triggerLampThemeToggle();
    } else if (action === 'wallpaper') {
      if (typeof cycleWallpaper === 'function') cycleWallpaper();
    } else if (action === 'mini') {
      if (typeof MiniMode !== 'undefined' && typeof MiniMode.enter === 'function') MiniMode.enter();
    } else if (action === 'telegram') {
      if (typeof TelegramModule !== 'undefined' && typeof TelegramModule.openSettings === 'function') TelegramModule.openSettings();
    } else if (action === 'suggest') {
      this.openSmartSuggest();
    } else if (action === 'focusChat') {
      this.focusLobbyChat();
    } else if (action === 'today') {
      this.sendQuickChip('Hôm nay có gì?');
    } else if (action === 'pat' || action === 'poke' || action === 'talk') {
      this.interactWithSora(action);
    }
  },

  toggleAutoRotate() {
    this.autoRotate = !this.autoRotate;
    try { localStorage.setItem(this.AUTO_ROTATE_KEY, this.autoRotate ? '1' : '0'); } catch (_e) {}
    this.syncAutoRotateUI();
    if (this.autoRotate && this.visible) this.startAutoRotateTimer();
    else this.stopAutoRotateTimer();
  },

  syncAutoRotateUI() {
    if (typeof document === 'undefined') return;
    const btn = document.getElementById('vn-auto-rotate-btn');
    if (btn && btn.classList) btn.classList.toggle('active', this.autoRotate);
  },

  startAutoRotateTimer() {
    this.stopAutoRotateTimer();
    if (!this.autoRotate || !this.visible) return;
    if (typeof setInterval !== 'function') return;
    this.autoRotateTimer = setInterval(() => {
      if (!this.visible || this.sending) return;
      if (typeof document !== 'undefined') {
        if (document.hidden) return;
        const input = document.getElementById('lobby-chat-input');
        if (input && document.activeElement === input) return;
      }
      this.cycleScene(1);
    }, this.AUTO_ROTATE_MS);
  },

  stopAutoRotateTimer() {
    if (this.autoRotateTimer) {
      clearInterval(this.autoRotateTimer);
      this.autoRotateTimer = null;
    }
  },

  /* ---------- Dating-Sim Reaction Motion & Manga Speech Bubble ---------- */
  triggerVnMotion(kind = 'talk') {
    if (typeof document === 'undefined') return;
    const frame = document.getElementById('vn-sora-frame');
    if (!frame || !frame.classList) return;
    frame.classList.remove('vn-react-talk', 'vn-react-blush');
    void frame.offsetWidth; // restart CSS spring cleanly
    const cls = kind === 'blush' ? 'vn-react-blush' : 'vn-react-talk';
    frame.classList.add(cls);
    if (this.reactTimer) clearTimeout(this.reactTimer);
    this.reactTimer = setTimeout(() => {
      frame.classList.remove('vn-react-talk', 'vn-react-blush');
    }, 740);
  },

  interactWithSora(kind = 'talk') {
    const persona = globalThis.SoraPersona;
    const seed = Date.now();
    if (kind === 'pat') {
      this.setSceneById('blush', { persist: false });
      const line = persona && typeof persona.lobbyPatLine === 'function'
        ? persona.lobbyPatLine(seed)
        : 'Ư... tự nhiên xoa đầu em vậy? Được thôi, chỉ lần này thôi đó.';
      this.showSpeech(line, { mood: 'blush', durationMs: 7000 });
      this.triggerVnMotion('blush');
      return;
    }
    if (kind === 'poke') {
      const line = persona && typeof persona.lobbyPokeLine === 'function'
        ? persona.lobbyPokeLine(seed)
        : 'Ơ... đừng chọc em nữa mà, ngại chết đi được.';
      this.showSpeech(line, { mood: 'blush', durationMs: 7000 });
      this.triggerVnMotion('blush');
      return;
    }
    const line = persona && typeof persona.chatReply === 'function'
      ? persona.chatReply('greeting', seed)
      : 'Em nghe đây. Anh cần xem lịch hay ghi chú gì thì cứ nhắn nha.';
    this.showSpeech(line, { mood: 'happy', durationMs: 7000 });
    this.triggerVnMotion('talk');
    const input = typeof document !== 'undefined' ? document.getElementById('lobby-chat-input') : null;
    if (input && typeof input.focus === 'function') input.focus();
  },

  summarizeForMangaBubble(rawText) {
    const text = String(rawText || '').trim();
    if (text.length <= 210) return { text, actionKind: '' };
    const isExam = /radar|kỳ thi|sắp thi/i.test(text);
    const isCal = /lịch|tiết|hôm nay|ngày mai/i.test(text);
    const lines = text.split('\n').filter(Boolean);
    const compact = lines.slice(0, 4).join('\n');
    const clipped = compact.length > 210 ? `${compact.slice(0, 207)}…` : compact;
    return {
      text: clipped,
      actionKind: isExam ? 'calendar' : (isCal ? 'calendar' : 'history'),
    };
  },

  showSpeech(rawText, { mood = 'calm', durationMs = 8500 } = {}) {
    if (typeof document === 'undefined') return;
    const bubble = document.getElementById('manga-speech-bubble');
    const textEl = document.getElementById('manga-bubble-text');
    const actionBtn = document.getElementById('manga-bubble-action');
    if (!bubble || !textEl) return;

    const { text, actionKind } = this.summarizeForMangaBubble(rawText);
    if (!text) return;

    textEl.textContent = text;
    bubble.setAttribute('data-mood', mood || 'calm');
    bubble.hidden = false;
    if (bubble.classList) bubble.classList.add('visible');

    this.bubbleActionKind = actionKind;
    if (actionBtn) {
      if (actionKind === 'calendar') {
        actionBtn.textContent = '📅 Mở Lịch đầy đủ →';
        actionBtn.hidden = false;
      } else if (actionKind === 'history') {
        actionBtn.textContent = '💬 Xem chi tiết trong khung chat';
        actionBtn.hidden = false;
      } else {
        actionBtn.hidden = true;
      }
    }

    if (this.speechTimer) clearTimeout(this.speechTimer);
    if (durationMs > 0) {
      this.speechTimer = setTimeout(() => this.hideSpeech(), durationMs);
    }
  },

  hideSpeech() {
    if (this.speechTimer) {
      clearTimeout(this.speechTimer);
      this.speechTimer = null;
    }
    if (typeof document === 'undefined') return;
    const bubble = document.getElementById('manga-speech-bubble');
    if (bubble) {
      if (bubble.classList) bubble.classList.remove('visible');
      bubble.hidden = true;
    }
  },

  handleBubbleAction() {
    if (this.bubbleActionKind === 'calendar' && typeof switchMainView === 'function') {
      switchMainView('calendar');
    } else if (this.bubbleActionKind === 'history') {
      this.toggleChatDrawer(true);
    }
  },

  /* ---------- Interactive Hotspot Utilities ---------- */
  triggerVisionPulse(durationMs = 3200) {
    if (typeof document === 'undefined') return;
    const view = document.getElementById('sora-lobby-view');
    if (!view || !view.classList) return;
    if (this.visionPulseTimer) clearTimeout(this.visionPulseTimer);
    this.visionPulseActive = true;
    view.classList.add('vision-pulse');
    this.visionPulseTimer = setTimeout(() => this.clearVisionPulse(), Math.max(800, durationMs));
  },

  clearVisionPulse() {
    if (this.visionPulseTimer) {
      clearTimeout(this.visionPulseTimer);
      this.visionPulseTimer = null;
    }
    this.visionPulseActive = false;
    if (typeof document !== 'undefined') {
      const view = document.getElementById('sora-lobby-view');
      if (view && view.classList) view.classList.remove('vision-pulse');
    }
  },

  triggerLampThemeToggle() {
    if (typeof toggleTheme === 'function') toggleTheme();
  },

  openSmartSuggest() {
    if (typeof switchMainView === 'function') switchMainView('calendar');
    if (typeof IcsParser !== 'undefined' && typeof IcsParser.suggestStudySlots === 'function') {
      IcsParser.suggestStudySlots();
    }
  },

  focusLobbyChat() {
    if (typeof document === 'undefined') return;
    this.toggleChatDrawer(true);
    const input = document.getElementById('lobby-chat-input');
    if (input && typeof input.focus === 'function') input.focus();
  },

  /* ---------- HUD, Clock & Upcoming Radar ---------- */
  toggleZenHud() {
    this.zenHud = !this.zenHud;
    try { localStorage.setItem(this.ZEN_HUD_KEY, this.zenHud ? '1' : '0'); } catch (_e) {}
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
  },

  refreshHud() {
    this.refreshClock();
    if (typeof document === 'undefined') return;
    const now = (typeof State !== 'undefined' && State.now instanceof Date) ? State.now : new Date();

    const timeLineEl = document.getElementById('lobby-time-line');
    if (timeLineEl && globalThis.SoraPersona && typeof globalThis.SoraPersona.lobbyIdleLine === 'function') {
      timeLineEl.textContent = globalThis.SoraPersona.lobbyIdleLine(now.getHours(), now.getDate());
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

  /* ---------- 7-Day Local Chat Memory & Direct Sora Visual Novel Chat ---------- */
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
    try { localStorage.setItem(this.MEMORY_STORAGE_KEY, JSON.stringify(pruned)); } catch (_e) {}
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
      list.innerHTML = '<div class="lobby-chat-empty">Chưa có tin nhắn nào — thử hỏi Sora “Hôm nay có gì?” hoặc kể chuyện với em nha.</div>';
      return;
    }
    const escapeText = typeof escHtml === 'function'
      ? escHtml
      : (s) => String(s || '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    list.innerHTML = turns
      .map((t) => `<div class="lobby-chat-msg ${t.role === 'user' ? 'user' : 'sora'}"><span class="lobby-chat-who">${t.role === 'user' ? 'Anh' : 'Sora'}</span><div class="lobby-chat-text">${escapeText(t.text)}</div></div>`)
      .join('');
    list.scrollTop = list.scrollHeight;
  },

  parseLocalDate(value) {
    if (globalThis.TelegramModule && typeof globalThis.TelegramModule.parseEventDate === 'function') {
      return globalThis.TelegramModule.parseEventDate(value);
    }
    const now = new Date();
    const iso = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    let year; let month; let day; let inferred = false;
    if (iso) {
      year = Number(iso[1]); month = Number(iso[2]); day = Number(iso[3]);
    } else {
      const loc = String(value || '').match(/^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}))?$/);
      if (!loc) return null;
      day = Number(loc[1]); month = Number(loc[2]);
      if (loc[3]) { year = Number(loc[3]); } else { year = now.getFullYear(); inferred = true; }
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
      const fallback = persona ? persona.chatReply('fallback', seed) : 'Em nghe đây anh.';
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
        reply = persona ? persona.missingEventDetail(missing) : `Còn thiếu ${missing} kìa anh.`;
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
        reply = persona ? persona.eventAdded(ev, seed, conflicts) : `Em lên lịch ${ev.title} rồi đó.`;
      }
    } else if (parsed.intent === 'task') {
      if (parsed.error) {
        reply = persona ? persona.validationError(parsed.error === 'length' ? 'taskLength' : 'dueDate') : 'Thông tin việc chưa hợp lệ.';
        topic = 'error';
      } else if (!parsed.text) {
        reply = persona ? persona.missingTaskText() : 'Anh muốn em giữ việc gì nào?';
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
        reply = persona ? persona.taskAdded(task, seed) : `Em giữ việc "${task.text}" rồi nha.`;
      }
    } else if (parsed.intent === 'note') {
      if (!parsed.text) {
        reply = persona ? persona.missingNoteText() : 'Anh muốn em ghi chú gì nào?';
        topic = 'missing';
      } else {
        if (typeof addNote === 'function') {
          addNote(parsed.text);
        } else {
          if (!Array.isArray(State.notes)) State.notes = [];
          State.notes.unshift({ id: newId(), text: parsed.text, createdAt: Date.now(), processed: false });
          persistAndRefresh();
        }
        reply = persona ? persona.noteSaved(parsed.text, seed) : `Em note lại rồi nha: ${parsed.text}`;
      }
    } else if (parsed.intent === 'deleteNote') {
      const notes = Array.isArray(State.notes) ? State.notes : [];
      const fold = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase();
      const needle = fold(parsed.query || '');
      const removed = parsed.mode === 'all'
        ? [...notes]
        : notes.filter((n) => n && needle && fold(n.text).includes(needle));
      if (removed.length) {
        const ids = new Set(removed.map((n) => n.id));
        State.notes = notes.filter((n) => !ids.has(n.id));
        persistAndRefresh();
      }
      reply = persona && typeof persona.notesDeletedReply === 'function'
        ? persona.notesDeletedReply(removed, parsed.query)
        : (removed.length ? `Em bỏ ${removed.length} ghi chú rồi nha.` : 'Không thấy ghi chú đó đâu anh.');
    } else if (parsed.intent === 'findEvent') {
      const fold = (v) => String(v || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase();
      const needle = fold(parsed.query || '');
      const matches = (State.events || []).filter((ev) => ev && needle && fold(`${ev.title || ''} ${ev.location || ''}`).includes(needle));
      const taskMatches = (State.tasks || []).filter((t) => t && !t.done && needle && fold(t.text || '').includes(needle));
      reply = persona && typeof persona.eventLookupReply === 'function'
        ? persona.eventLookupReply(parsed.query, matches, taskMatches, today)
        : (matches.length ? `${matches[0].date} · ${matches[0].title}` : 'Không thấy lịch đó trên bảng.');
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
        reply = persona ? persona.emptyAgenda() : 'Hôm nay chưa có lịch nào đâu anh.';
      } else {
        const lines = [targetDate === today ? 'Lịch hôm nay của anh đây:' : `Lịch ngày ${persona ? persona.formatDisplayDate(targetDate) : targetDate} của anh:`];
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
      reply = persona ? persona.chatReply(parsed.topic, seed) : 'Em nghe đây anh.';
    } else if (parsed.intent === 'help') {
      reply = persona ? persona.greeting({ cloudMode: false }) : 'Sora đâyy. Cần em giúp gì cứ nhắn nha.';
    } else {
      reply = persona ? persona.chatReply('fallback', seed) : 'Em vẫn đang nghe đây anh.';
    }

    const mood = persona && typeof persona.classifyMood === 'function'
      ? persona.classifyMood(parsed.intent, topic, reply)
      : 'calm';
    return { reply, mood };
  },

  reactToChatReply(reply, mood = 'calm') {
    // Switch Manga expression frame cleanly to match Sora's mood (unless staying in classroom panorama)
    const cur = this.getCurrentScene();
    if (mood === 'blush') {
      this.setSceneById('blush', { persist: false });
      this.triggerVnMotion('blush');
    } else {
      if (cur.id === 'classroom') this.setSceneById('gaze', { persist: false });
      else if (mood === 'calm' && cur.id === 'blush') this.setSceneById('window', { persist: false });
      this.triggerVnMotion('talk');
    }
    this.showSpeech(reply, { mood, durationMs: 10000 });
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
            body: { text, persona: 'sora' },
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
            this.reactToChatReply(res.reply, mood);
            this.renderChatHistory();
            return { reply: res.reply, mood, source: 'cloud' };
          }
        } catch (_cloudErr) {
          // Transparently fall back to local NLU + Persona offline
        }
      }

      const local = this.handleLocalChat(text);
      this.appendLocalMemory(text, local.reply);
      this.reactToChatReply(local.reply, local.mood);
      this.renderChatHistory();
      return { reply: local.reply, mood: local.mood, source: 'local' };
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
