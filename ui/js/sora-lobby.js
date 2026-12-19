'use strict';

/* =====================================================
   SORA SANCTUARY LOBBY & 60FPS 2D CHIBI ENGINE (js/sora-lobby.js)
   ===================================================== */
const SoraLobby = {
  SPRITES: {
    idle: './images/chibi/sora-chibi-idle.png',
    blink: './images/chibi/sora-chibi-blink.png',
    smile: './images/chibi/sora-chibi-smile.png',
    walk1: './images/chibi/sora-chibi-walk1.png',
    walk2: './images/chibi/sora-chibi-walk2.png',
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

  // Character state machine
  state: 'idle', // 'idle' | 'walk' | 'react_smile'
  activeFrame: 'idle',
  mood: 'calm',
  x: 50,
  targetX: 50,
  facing: 1, // 1 = right, -1 = left
  customSpriteUrl: '',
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
  _visibilityHandler: null,

  nowMs() {
    return typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now();
  },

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

    // Preload all 5 transparent Chibi sprites for zero-flicker frame swaps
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

    const stage = typeof document !== 'undefined' ? document.getElementById('sora-stage') : null;
    if (stage && typeof stage.addEventListener === 'function') {
      stage.addEventListener('pointermove', (e) => this.handleStagePointerMove(e.clientX));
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
    }

    this.applyZenHudClass();
    this.refreshHud();
    this.renderChatHistory();

    // Seed initial welcoming Sora line in speech bubble
    const hour = new Date().getHours();
    const initialLine = globalThis.SoraPersona && typeof globalThis.SoraPersona.lobbyIdleLine === 'function'
      ? globalThis.SoraPersona.lobbyIdleLine(hour, Date.now())
      : 'Em vẫn ở sảnh canh lịch giùm anh nè. Cần gì cứ nhắn em.';
    this.showSpeech(initialLine, { mood: 'calm', persistBubble: true });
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
    this.refreshHud();
    this.renderChatHistory();
    this.applySpriteFrame(this.activeFrame || 'idle');
    this.startLoop();
  },

  onHide() {
    this.visible = false;
    this.stopLoop();
  },

  pauseForMiniMode() {
    this.stopLoop();
  },

  resumeFromMiniMode() {
    if (this.visible && !(typeof document !== 'undefined' && document.hidden)) {
      this.startLoop();
    }
  },

  startLoop() {
    if (this.running || this.isPausedByEnvironment()) return;
    if (typeof requestAnimationFrame !== 'function') return;
    const now = this.nowMs();
    this.running = true;
    this.lastTickAt = now;
    if (!this.nextWalkAt || this.nextWalkAt < now) {
      this.nextWalkAt = now + 4000 + Math.random() * 4500;
    }
    if (!this.nextBlinkAt || this.nextBlinkAt < now) {
      this.nextBlinkAt = now + 2600 + Math.random() * 2800;
    }
    this.rafId = requestAnimationFrame((ts) => this.tick(ts));
  },

  stopLoop() {
    if (this.rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.rafId);
    }
    this.rafId = null;
    this.running = false;
  },

  applySpriteFrame(frame) {
    this.activeFrame = this.SPRITES[frame] ? frame : 'idle';
    const img = typeof document !== 'undefined' ? document.getElementById('sora-chibi-img') : null;
    if (!img) return;
    const desiredSrc = this.customSpriteUrl || this.SPRITES[this.activeFrame];
    if (img.dataset && img.dataset.activeSrc === desiredSrc) return;
    if (img.dataset) img.dataset.activeSrc = desiredSrc;
    img.src = desiredSrc;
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

  handleStagePointerMove(clientX) {
    if (this.state !== 'idle' || typeof document === 'undefined') return;
    const stage = document.getElementById('sora-stage');
    if (!stage || typeof stage.getBoundingClientRect !== 'function') return;
    const rect = stage.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    if (Math.abs(pct - this.x) <= 24) {
      this.facing = pct >= this.x ? 1 : -1;
    }
  },

  spawnSparkles(count = 3) {
    if (typeof document === 'undefined') return;
    const host = document.getElementById('sora-particles');
    if (!host || typeof document.createElement !== 'function') return;
    const glyphs = ['✨', '🌸', '✦'];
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
      : 'Ư... tự nhiên xoa đầu em vậy anh? Được rồi, cho anh một lần này thôi đó.';
    this.showSpeech(line, { mood: 'blush' });
  },

  applyMood(mood) {
    const valid = ['calm', 'happy', 'blush', 'warn'].includes(mood) ? mood : 'calm';
    this.mood = valid;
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

  showSpeech(replyVi, { mood = 'calm', replyJa = '', persistBubble = false } = {}) {
    const text = String(replyVi || '').trim();
    if (!text) return;
    if (typeof document !== 'undefined') {
      const bubble = document.getElementById('sora-speech-bubble');
      const viEl = document.getElementById('sora-bubble-vi');
      const jaEl = document.getElementById('sora-bubble-ja');
      if (viEl) viEl.textContent = text;
      if (jaEl) {
        jaEl.textContent = replyJa ? String(replyJa) : '';
        jaEl.hidden = !replyJa;
      }
      if (bubble) {
        if (bubble.classList && typeof bubble.classList.add === 'function') {
          bubble.classList.add('visible');
        }
        if (bubble.dataset) bubble.dataset.mood = mood || 'calm';
      }
    }
    if (!persistBubble && (mood === 'blush' || mood === 'happy' || mood === 'warn')) {
      this.applyMood(mood);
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

    let bounceY = 0;
    let swayDeg = 0;
    let breathY = 1;
    let frame = 'idle';

    if (this.state === 'react_smile') {
      frame = 'smile';
      const elapsed = Math.max(0, (now - this.reactStartAt) / 1000);
      if (elapsed < 0.42) {
        bounceY = Math.sin((elapsed / 0.42) * Math.PI) * 14;
      }
      breathY = 1 + 0.01 * Math.sin(elapsed * 5);
      if (now >= this.reactEndAt) {
        this.state = 'idle';
        this.nextWalkAt = now + 4200 + Math.random() * 4200;
        this.nextBlinkAt = now + 2000 + Math.random() * 2200;
      }
    } else if (this.state === 'walk') {
      const speedPctPerSec = 10.5;
      const delta = this.targetX - this.x;
      const step = speedPctPerSec * dt;
      if (Math.abs(delta) <= step) {
        this.x = this.targetX;
        this.state = 'idle';
        this.nextWalkAt = now + 4500 + Math.random() * 4500;
        this.nextBlinkAt = now + 2200 + Math.random() * 2600;
        frame = 'idle';
      } else {
        this.facing = delta >= 0 ? 1 : -1;
        this.x += Math.sign(delta) * step;
        this.walkPhase += dt * 9.5;
        this.walkFrameTimer += dt * 1000;
        if (this.walkFrameTimer >= 220) {
          this.walkFrameTimer = 0;
          this.walkFrameToggle = !this.walkFrameToggle;
        }
        frame = this.walkFrameToggle ? 'walk2' : 'walk1';
        bounceY = Math.abs(Math.sin(this.walkPhase)) * 5.5;
        swayDeg = Math.sin(this.walkPhase) * 1.8;
      }
    } else {
      // Idle breathing + natural blinking + autonomous wander trigger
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
        let dest = 14 + Math.random() * 72;
        if (Math.abs(dest - this.x) < 16) {
          dest = this.x > 50 ? 22 + Math.random() * 18 : 60 + Math.random() * 20;
        }
        this.targetX = Math.max(14, Math.min(86, dest));
        this.facing = this.targetX >= this.x ? 1 : -1;
        this.state = 'walk';
        this.walkFrameTimer = 0;
      }
    }

    this.applySpriteFrame(frame);

    if (typeof document !== 'undefined') {
      const actor = document.getElementById('sora-actor-wrap');
      const img = document.getElementById('sora-chibi-img');
      const shadow = document.getElementById('sora-shadow');
      if (actor && actor.style) {
        actor.style.left = `${this.x.toFixed(2)}%`;
      }
      if (img && img.style) {
        img.style.transform = `translateY(${(-bounceY).toFixed(2)}px) scaleX(${this.facing}) scaleY(${breathY.toFixed(4)}) rotate(${swayDeg.toFixed(2)}deg)`;
      }
      if (shadow && shadow.style) {
        const s = Math.max(0.74, 1 - bounceY * 0.018);
        shadow.style.transform = `translateX(-50%) scale(${s.toFixed(3)})`;
      }
    }

    this.rafId = requestAnimationFrame((nextTs) => this.tick(nextTs));
  },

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
  },

  refreshHud() {
    this.refreshClock();
    if (typeof document === 'undefined') return;
    const now = (typeof State !== 'undefined' && State.now instanceof Date) ? State.now : new Date();
    const timeLineEl = document.getElementById('lobby-time-line');
    if (timeLineEl && globalThis.SoraPersona && typeof globalThis.SoraPersona.lobbyIdleLine === 'function') {
      timeLineEl.textContent = globalThis.SoraPersona.lobbyIdleLine(now.getHours(), now.getDate());
    }

    const listEl = document.getElementById('lobby-upcoming-list');
    if (!listEl) return;

    const todayStr = typeof fmtDate === 'function'
      ? fmtDate(now)
      : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const eventsToday = typeof getEventsForDate === 'function'
      ? getEventsForDate(todayStr)
      : (Array.isArray(State && State.events) ? State.events.filter((e) => e && e.date === todayStr) : []);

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

    const exams = (
      globalThis.SoraNaturalLanguage
      && typeof globalThis.SoraNaturalLanguage.collectUpcomingExams === 'function'
      && Array.isArray(State && State.events)
    )
      ? globalThis.SoraNaturalLanguage.collectUpcomingExams(State.events, todayStr)
      : [];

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
            this.showSpeech(res.reply, { mood, replyJa });
            this.renderChatHistory();
            return { reply: res.reply, replyJa, mood, source: 'cloud' };
          }
        } catch (_cloudErr) {
          // Transparently fall back to local NLU + Persona offline
        }
      }

      const local = this.handleLocalChat(text);
      this.appendLocalMemory(text, local.reply);
      this.showSpeech(local.reply, { mood: local.mood, replyJa: '' });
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
