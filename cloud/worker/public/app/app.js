'use strict';

(() => {
  const SYNC_KEY_STORAGE = 'vd_pwa_sync_key';
  const BASE_URL_STORAGE = 'vd_pwa_base_url';
  const CACHE_STATE_STORAGE = 'vd_pwa_cached_state';
  const DIRTY_SYNC_STORAGE = 'vd_pwa_dirty_sync';
  const SEEN_DROP_STORAGE = 'vd_pwa_seen_drop_ids';
  const SCENE_STORAGE = 'vd_ayaka_scene_id';
  const ZEN_MODE_STORAGE = 'vd_ayaka_zen_mode';
  const AUTO_ROTATE_STORAGE = 'vd_ayaka_auto_rotate';
  const HF_TOKEN_STORAGE = 'vd_pwa_hf_token';
  const WHATS_NEW_VER_STORAGE = 'vd_ayaka_last_seen_ver';
  const CURRENT_APP_VER = '3.8.0';
  const PWA_VERSION = 'v3.8.0';
  const LATEST_NATIVE_APK_VERSION = '3.8.0';
  const APK_DOWNLOAD_URL = 'https://github.com/Sora-techOS/velodesk/releases/latest/download/AyakaDesk.apk';
  const UPSCALE_PRIMARY_SPACE = 'https://phips-upscaler.hf.space';
  const UPSCALE_FALLBACK_SPACE = 'https://nick088-real-esrgan-pytorch.hf.space';
  const REFRESH_MS = 15000;
  const AUTO_ROTATE_MS = 40000;
  let swReloading = false;
  let swControllerListenerBound = false;
  let lastSwUpdateCheck = 0;

  const KATEX_DELIMITERS = [
    { left: '$$', right: '$$', display: true },
    { left: '\\[', right: '\\]', display: true },
    { left: '$', right: '$', display: false },
    { left: '\\(', right: '\\)', display: false },
  ];

  const SCENES = [
    {
      id: 'selfie',
      shortLabel: 'Selfie',
      img: '/images/ayaka-selfie.webp',
      hotspots: [
        { id: 'hs-selfie-window', left: 3, top: 32, width: 22, height: 28, tipPos: 'tip-left', label: 'Lịch & Radar thi', action: 'calendar' },
        { id: 'hs-selfie-face', left: 27, top: 20, width: 44, height: 32, tipPos: 'tip-below', label: 'Xoa đầu Ayaka', action: 'pat' },
        { id: 'hs-selfie-heart', left: 73, top: 18, width: 22, height: 16, tipPos: 'tip-right', label: 'Thả tim', action: 'poke' },
        { id: 'hs-selfie-thumb', left: 4, top: 62, width: 24, height: 11, tipPos: 'tip-left', label: 'Kho bài tập', action: 'exercises' },
        { id: 'hs-selfie-shutter', left: 37, top: 61, width: 28, height: 12, tipPos: '', label: 'Quét ảnh OCR', action: 'ocr' },
      ],
    },
    {
      id: 'classroom',
      shortLabel: 'Cửa sổ',
      img: '/images/ayaka-classroom.webp',
      hotspots: [
        { id: 'hs-cls-sky', left: 2, top: 40, width: 24, height: 28, tipPos: 'tip-left', label: 'Gợi ý giờ trống', action: 'freeSlots' },
        { id: 'hs-cls-hair', left: 16, top: 14, width: 58, height: 20, tipPos: 'tip-below', label: 'Xoa đầu Ayaka', action: 'pat' },
        { id: 'hs-cls-face', left: 24, top: 35, width: 48, height: 22, tipPos: '', label: 'Nhắn Ayaka', action: 'talk' },
        { id: 'hs-cls-blazer', left: 34, top: 59, width: 46, height: 15, tipPos: '', label: 'Việc & Ghi chú', action: 'tasks' },
      ],
    },
    {
      id: 'cat',
      shortLabel: 'Mèo trắng',
      img: '/images/ayaka-cat.webp',
      hotspots: [
        { id: 'hs-cat-pet', left: 4, top: 34, width: 44, height: 36, tipPos: 'tip-left', label: 'Vuốt mèo · Việc', action: 'cat' },
        { id: 'hs-cat-ayaka', left: 48, top: 16, width: 46, height: 28, tipPos: 'tip-right', label: 'Trò chuyện', action: 'talk' },
        { id: 'hs-cat-crest', left: 54, top: 48, width: 40, height: 22, tipPos: 'tip-right', label: 'Kho bài tập', action: 'exercises' },
        { id: 'hs-cat-top', left: 4, top: 16, width: 34, height: 14, tipPos: 'tip-left', label: 'Radar kỳ thi', action: 'calendar' },
      ],
    },
  ];

  const App = {
    syncKey: '',
    baseUrl: '',
    state: {
      events: [],
      tasks: [],
      subjects: [],
      notes: [],
      exercises: { chapters: [], items: [], customSubjects: [] },
      tombstones: [],
      chatMemory: [],
      lastPhotoBatch: null,
      crossContext: '',
      notificationPrefs: { webPushEnabled: true, telegramEnabled: true },
      telegramConfigured: false,
      pushConfigured: false,
      hfTokenConfigured: false,
      pcMedia: null,
      quickDrops: [],
      updatedAt: 0,
    },
    lastServerUpdatedAt: 0,
    pendingDropFile: null,
    katexLoadPromise: null,
    activeTab: 'lobby',
    sceneIndex: 0,
    zenMode: false,
    autoRotate: true,
    selectedDate: '',
    weekOffset: 0,
    tasksPane: 'tasks',
    exSubjectId: '',
    exChapterId: '__all__',
    exStatusFilter: 'all',
    exSearch: '',
    expandedSolutions: new Set(),
    editingOcrItemId: '',
    pendingPhotoDataUrl: '',
    lastPickedOcrFile: null,
    upscale: {
      file: null,
      origUrl: '',
      origImg: null,
      origW: 0,
      origH: 0,
      aiUrl: '',
      aiImg: null,
      aiModel: '',
      preset: 'enhance',
      scale: 2,
      maxSide: 2200,
      strength: 95,
      savedToVault: false,
      running: false,
      timerId: null,
      localHfToken: '',
    },
    drawerOpen: false,
    sendingChat: false,
    deferredInstallPrompt: null,
    bubbleActionKind: '',
    bubbleTimer: null,
    pulseTimer: null,
    rotateTimer: null,
    refreshTimer: null,
    hudTimer: null,
    syncDebounceTimer: null,
    mutationSeq: 0,
    dirtySync: false,
    syncInFlight: false,
    toastTimer: null,
    activeMathTarget: 'ex-prompt',
    swRegistration: null,
  };

  const $ = (id) => document.getElementById(id);

  function uid() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function fmtDate(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function displayDate(dateStr) {
    if (globalThis.AyakaPersona) return globalThis.AyakaPersona.formatDisplayDate(dateStr);
    const m = String(dateStr || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : dateStr;
  }

  function showToast(msg, durationMs = 2800) {
    const el = $('toast');
    if (!el || !msg) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(App.toastTimer);
    App.toastTimer = setTimeout(() => { el.hidden = true; }, durationMs);
  }

  function setSyncDot(status) {
    const dot = $('sync-dot');
    if (!dot) return;
    dot.classList.remove('syncing', 'offline');
    if (status === 'syncing') dot.classList.add('syncing');
    else if (status === 'offline') dot.classList.add('offline');
  }

  function hasMathSyntax(rawText) {
    return /(\$\$|\\\[|\\\(|[$][^$\n]+[$])/.test(String(rawText || ''));
  }

  function loadScriptOnce(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = () => resolve();
      s.onerror = () => reject(new Error(`Failed to load ${src}`));
      document.head.appendChild(s);
    });
  }

  function ensureKatexLoaded() {
    if (typeof window.renderMathInElement === 'function') return Promise.resolve();
    if (App.katexLoadPromise) return App.katexLoadPromise;
    const katexCss = document.body?.dataset?.katexCss || '/vendor/katex/katex.min.css';
    if (!document.getElementById('katex-css-link')) {
      const link = document.createElement('link');
      link.id = 'katex-css-link';
      link.rel = 'stylesheet';
      link.href = katexCss;
      document.head.appendChild(link);
    }
    const katexUrl = document.body?.dataset?.katexJs || '/vendor/katex/katex.min.js';
    const autoUrl = document.body?.dataset?.katexAutorender || '/vendor/katex/contrib/auto-render.min.js';
    App.katexLoadPromise = loadScriptOnce(katexUrl)
      .then(() => loadScriptOnce(autoUrl))
      .catch(() => { App.katexLoadPromise = null; });
    return App.katexLoadPromise;
  }

  function renderMathInto(el, rawText) {
    if (!el) return;
    const str = rawText == null ? '' : String(rawText);
    el.textContent = str;
    if (!hasMathSyntax(str)) return;
    const apply = () => {
      if (typeof window.renderMathInElement !== 'function') return;
      try {
        window.renderMathInElement(el, {
          delimiters: KATEX_DELIMITERS,
          throwOnError: false,
          strict: false,
          trust: false,
        });
      } catch (_e) {}
    };
    if (typeof window.renderMathInElement === 'function') {
      apply();
    } else {
      ensureKatexLoaded().then(apply);
    }
  }

  function getApiBase() {
    if (App.baseUrl) return App.baseUrl.replace(/\/+$/, '');
    return window.location.origin;
  }

  async function apiRequest(path, options = {}, keyOverride = '', baseOverride = '') {
    const base = (baseOverride || getApiBase()).replace(/\/+$/, '');
    const key = keyOverride || App.syncKey;
    const headers = {
      authorization: `Bearer ${key}`,
      ...(options.body && !(options.body instanceof FormData) ? { 'content-type': 'application/json' } : {}),
      ...(options.headers || {}),
    };
    const res = await fetch(`${base}${path}`, {
      method: options.method || 'GET',
      cache: 'no-store',
      headers,
      body: options.body
        ? (options.body instanceof FormData ? options.body : JSON.stringify(options.body))
        : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Lỗi kết nối (${res.status})`);
    }
    return data;
  }

  function saveCachedState() {
    try {
      localStorage.setItem(CACHE_STATE_STORAGE, JSON.stringify(App.state));
    } catch (_e) {}
  }

  function loadCachedState() {
    try {
      const parsed = JSON.parse(localStorage.getItem(CACHE_STATE_STORAGE) || 'null');
      if (parsed && typeof parsed === 'object') {
        applySnapshot(parsed, { persistCache: false });
      }
    } catch (_e) {}
  }

  function applySnapshot(snap, { persistCache = true } = {}) {
    if (!snap || typeof snap !== 'object') return;
    if (Array.isArray(snap.events)) App.state.events = snap.events;
    if (Array.isArray(snap.tasks)) App.state.tasks = snap.tasks;
    if (Array.isArray(snap.subjects)) App.state.subjects = snap.subjects;
    if (Array.isArray(snap.notes)) App.state.notes = snap.notes;
    if (snap.exercises && typeof snap.exercises === 'object') {
      App.state.exercises = {
        chapters: Array.isArray(snap.exercises.chapters) ? snap.exercises.chapters : [],
        items: Array.isArray(snap.exercises.items) ? snap.exercises.items : [],
        customSubjects: Array.isArray(snap.exercises.customSubjects) ? snap.exercises.customSubjects : [],
      };
    }
    if (Array.isArray(snap.tombstones)) App.state.tombstones = snap.tombstones;
    if (Array.isArray(snap.chatMemory)) App.state.chatMemory = snap.chatMemory;
    if ('lastPhotoBatch' in snap) App.state.lastPhotoBatch = snap.lastPhotoBatch || null;
    if (typeof snap.crossContext === 'string') App.state.crossContext = snap.crossContext;
    if (snap.notificationPrefs) App.state.notificationPrefs = snap.notificationPrefs;
    if (typeof snap.telegramConfigured === 'boolean') App.state.telegramConfigured = snap.telegramConfigured;
    if (typeof snap.pushConfigured === 'boolean') App.state.pushConfigured = snap.pushConfigured;
    if (typeof snap.hfTokenConfigured === 'boolean') App.state.hfTokenConfigured = snap.hfTokenConfigured;
    if ('pcMedia' in snap) App.state.pcMedia = snap.pcMedia || null;
    if (Array.isArray(snap.quickDrops)) App.state.quickDrops = snap.quickDrops;
    if (Number(snap.updatedAt) > 0) {
      App.state.updatedAt = Number(snap.updatedAt);
      App.lastServerUpdatedAt = Math.max(App.lastServerUpdatedAt || 0, Number(snap.updatedAt));
    }
    if (persistCache) saveCachedState();
    syncNativeAlarms();
    renderAll();
  }

  function syncNativeAlarms() {
    try {
      const base = getApiBase();
      const eventsStr = JSON.stringify(App.state.events || []);
      const tasksStr = JSON.stringify(App.state.tasks || []);
      const enabled = Boolean(App.state.notificationPrefs?.webPushEnabled !== false);
      if (window.AyakaNative && typeof window.AyakaNative.syncWidgetSnapshot === 'function') {
        window.AyakaNative.syncWidgetSnapshot(eventsStr, tasksStr, enabled, App.syncKey || '', base || '');
      } else if (window.AyakaNative && typeof window.AyakaNative.syncScheduleAlarms === 'function') {
        window.AyakaNative.syncScheduleAlarms(eventsStr, enabled, App.syncKey || '', base || '');
      }
    } catch (_e) {}
  }

  function applyWidgetAction(action) {
    const act = String(action || '').trim();
    if (!act) return;
    if (act === 'calendar' || act === 'exam') {
      switchTab('calendar');
      return;
    }
    if (act === 'tasks') {
      App.tasksPane = 'tasks';
      switchTab('tasks');
      return;
    }
    if (act === 'quick_note') {
      App.tasksPane = 'notes';
      switchTab('tasks');
      setTimeout(() => { $('note-text-input')?.focus(); }, 180);
      return;
    }
    if (act === 'quick_scan') {
      openOcrSheet();
      return;
    }
    if (act === 'quick_upscale') {
      openUpscaleSheet();
      return;
    }
    if (act === 'quick_drop') {
      openDropSheet();
      return;
    }
    if (act === 'quick_drop_clipboard') {
      openDropSheet();
      setTimeout(async () => {
        try {
          const txt = await navigator.clipboard.readText();
          if (txt) {
            const inp = $('drop-text-input');
            if (inp) inp.value = txt.slice(0, 2000);
            showToast('Đã dán sẵn Clipboard — bấm Gửi sang PC nha ✨');
          }
        } catch (_e) {}
      }, 220);
    }
  }

  function mergeWidgetCompletedTasks() {
    try {
      if (!window.AyakaNative || typeof window.AyakaNative.consumeWidgetCompletedTasks !== 'function') return;
      const raw = window.AyakaNative.consumeWidgetCompletedTasks();
      const ids = JSON.parse(raw || '[]');
      if (!Array.isArray(ids) || !ids.length) return;
      const idSet = new Set(ids.map((x) => String(x || '')));
      let changed = false;
      const now = Date.now();
      for (const t of (App.state.tasks || [])) {
        if (t && idSet.has(String(t.id)) && !t.done) {
          t.done = true;
          t.completedAt = now;
          t.updatedAt = now;
          changed = true;
        }
      }
      if (changed) {
        schedulePushSync();
        showToast('Đã đồng bộ việc vừa tick trên widget ✨');
      }
    } catch (_e) {}
  }

  function consumeNativeWidgetAction() {
    try {
      const url = new URL(window.location.href);
      const qAction = url.searchParams.get('widget_action');
      if (qAction) {
        url.searchParams.delete('widget_action');
        history.replaceState(null, '', url.pathname + url.search + url.hash);
        applyWidgetAction(qAction);
        return;
      }
    } catch (_e) {}
    try {
      if (window.AyakaNative && typeof window.AyakaNative.consumePendingWidgetAction === 'function') {
        const pending = String(window.AyakaNative.consumePendingWidgetAction() || '').trim();
        if (pending) applyWidgetAction(pending);
      }
    } catch (_e) {}
  }

  function addTombstone(type, id) {
    if (!Array.isArray(App.state.tombstones)) App.state.tombstones = [];
    App.state.tombstones.push({ type, id, updatedAt: Date.now() });
  }

  async function pullState(silent = true) {
    if (!App.syncKey) return;
    if (App.dirtySync) {
      await pushSync();
      return;
    }
    if (App.syncInFlight) return;
    const seqAtStart = App.mutationSeq;
    setSyncDot('syncing');
    try {
      const sinceParam = silent && App.lastServerUpdatedAt > 0 ? `&since=${App.lastServerUpdatedAt}` : '';
      const data = await apiRequest(`/api/state?persona=ayaka${sinceParam}`);
      if (App.dirtySync || App.syncInFlight || App.mutationSeq !== seqAtStart) return;
      if (data && data.unchanged === true) {
        if (Number(data.updatedAt) > 0) App.lastServerUpdatedAt = Number(data.updatedAt);
        setSyncDot('ok');
        return;
      }
      applySnapshot(data);
      setSyncDot('ok');
      if (!silent) showToast('Đã đồng bộ dữ liệu mới nhất ✨');
    } catch (err) {
      setSyncDot('offline');
      if (!silent) showToast(err.message || 'Chưa đồng bộ được, kiểm tra mạng nha.');
    }
  }

  function schedulePushSync() {
    App.mutationSeq += 1;
    App.dirtySync = true;
    try { localStorage.setItem(DIRTY_SYNC_STORAGE, '1'); } catch (_e) {}
    saveCachedState();
    syncNativeAlarms();
    renderAll();
    clearTimeout(App.syncDebounceTimer);
    App.syncDebounceTimer = setTimeout(() => { pushSync(); }, 450);
  }

  async function pushSync() {
    if (!App.syncKey) return;
    if (App.syncInFlight) {
      clearTimeout(App.syncDebounceTimer);
      App.syncDebounceTimer = setTimeout(() => { pushSync(); }, 250);
      return;
    }
    const seqSent = App.mutationSeq;
    App.syncInFlight = true;
    setSyncDot('syncing');
    try {
      const res = await apiRequest('/api/sync', {
        method: 'POST',
        body: {
          source: 'mobile',
          events: App.state.events,
          tasks: App.state.tasks,
          subjects: App.state.subjects,
          notes: App.state.notes,
          exercises: App.state.exercises,
          tombstones: App.state.tombstones,
        },
      });
      if (App.mutationSeq === seqSent) {
        App.dirtySync = false;
        try { localStorage.removeItem(DIRTY_SYNC_STORAGE); } catch (_e) {}
        if (res && res.snapshot) applySnapshot(res.snapshot);
        if (Number(res?.updatedAt) > 0) App.lastServerUpdatedAt = Number(res.updatedAt);
        setSyncDot('ok');
      } else {
        clearTimeout(App.syncDebounceTimer);
        App.syncDebounceTimer = setTimeout(() => { pushSync(); }, 200);
      }
    } catch (_e) {
      setSyncDot('offline');
    } finally {
      App.syncInFlight = false;
    }
  }

  function isEventOnDate(ev, targetDate) {
    if (!ev || !ev.date) return false;
    if (ev.until && targetDate > ev.until) return false;
    if (ev.date === targetDate) return true;
    if (!ev.recur || ev.recur === 'none') return false;
    const s = new Date(`${ev.date}T00:00:00Z`);
    const t = new Date(`${targetDate}T00:00:00Z`);
    if (!Number.isFinite(s.getTime()) || t < s) return false;
    const interval = Math.max(1, Number(ev.interval) || 1);
    const diffDays = Math.floor((t - s) / 86400000);
    if (ev.recur === 'daily') return diffDays % interval === 0;
    if (ev.recur === 'weekly') return s.getUTCDay() === t.getUTCDay() && Math.floor(diffDays / 7) % interval === 0;
    if (ev.recur === 'monthly') {
      const mDiff = (t.getUTCFullYear() - s.getUTCFullYear()) * 12 + (t.getUTCMonth() - s.getUTCMonth());
      return s.getUTCDate() === t.getUTCDate() && mDiff % interval === 0;
    }
    if (ev.recur === 'yearly') return s.getUTCDate() === t.getUTCDate() && s.getUTCMonth() === t.getUTCMonth();
    return false;
  }

  function getEventsForDate(dateStr) {
    return (App.state.events || [])
      .filter((ev) => isEventOnDate(ev, dateStr))
      .sort((a, b) => (a.allDay ? -1 : b.allDay ? 1 : String(a.start || '').localeCompare(String(b.start || ''))));
  }

  /* ---------- Navigation & Sheets ---------- */
  function switchTab(tab) {
    App.activeTab = tab;
    if (tab === 'exercises') ensureKatexLoaded();
    document.querySelectorAll('.tab-view').forEach((el) => {
      el.classList.toggle('active', el.id === `tab-${tab}`);
    });
    document.querySelectorAll('.nav-btn[data-tab]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });
    if (tab !== 'lobby') toggleDrawer(false);
    renderAll();
  }

  function createSvgIcon(elements, sizeClass = 'ico ico-sm') {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', sizeClass);
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.8');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    for (const [tag, attrs] of elements) {
      const node = document.createElementNS(ns, tag);
      for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
      svg.appendChild(node);
    }
    return svg;
  }

  function openSheet(id) {
    const el = $(id);
    if (!el) return;
    const panel = el.querySelector('.sheet-panel');
    if (panel) panel.style.transform = '';
    el.hidden = false;
  }

  function closeSheet(id) {
    const el = $(id);
    if (!el) return;
    const panel = el.querySelector('.sheet-panel');
    if (panel) panel.style.transform = '';
    el.hidden = true;
  }

  function setZenMode(enabled, { persist = true } = {}) {
    App.zenMode = Boolean(enabled);
    if (persist) {
      try { localStorage.setItem(ZEN_MODE_STORAGE, App.zenMode ? '1' : '0'); } catch (_e) {}
    }
    const lobby = $('tab-lobby');
    if (lobby) lobby.classList.toggle('zen-mode', App.zenMode);
    const btn = $('btn-zen-toggle');
    if (btn) btn.classList.toggle('is-active', App.zenMode);
    const icoOpen = $('zen-ico-open');
    const icoClosed = $('zen-ico-closed');
    if (icoOpen) icoOpen.hidden = App.zenMode;
    if (icoClosed) icoClosed.hidden = !App.zenMode;
  }

  function preloadScenes() {
    for (const scene of SCENES) {
      const im = new Image();
      im.src = scene.img;
    }
  }

  /* ---------- TAB 1: AYAKA LOBBY ---------- */
  function applyScene(index, { persist = true } = {}) {
    const len = SCENES.length;
    App.sceneIndex = ((Number(index) || 0) % len + len) % len;
    const scene = SCENES[App.sceneIndex];
    if (persist) {
      try { localStorage.setItem(SCENE_STORAGE, scene.id); } catch (_e) {}
    }
    const lobby = $('tab-lobby');
    if (lobby) lobby.dataset.scene = scene.id;
    const img = $('ayaka-scene-img');
    if (img) img.src = scene.img;
    const numEl = $('scene-num');
    const nameEl = $('scene-name');
    if (numEl && nameEl) {
      numEl.textContent = `${App.sceneIndex + 1}/${len}`;
      nameEl.textContent = ` · ${scene.shortLabel}`;
    } else {
      const lbl = $('scene-label');
      if (lbl) lbl.textContent = `${App.sceneIndex + 1}/${len} · ${scene.shortLabel}`;
    }
    renderHotspots(scene);
  }

  function renderHotspots(scene) {
    const host = $('ayaka-hotspots');
    if (!host) return;
    host.textContent = '';
    for (const hs of scene.hotspots) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `vn-hotspot${hs.tipPos ? ` ${hs.tipPos}` : ''}`;
      btn.style.left = `${hs.left}%`;
      btn.style.top = `${hs.top}%`;
      btn.style.width = `${hs.width}%`;
      btn.style.height = `${hs.height}%`;
      btn.setAttribute('aria-label', hs.label);

      const beacon = document.createElement('span');
      beacon.className = 'hs-beacon';
      beacon.setAttribute('aria-hidden', 'true');
      const tip = document.createElement('span');
      tip.className = 'hs-tip';
      tip.textContent = hs.label;
      btn.append(beacon, tip);
      btn.addEventListener('click', () => handleHotspot(hs.action));
      host.appendChild(btn);
    }
  }

  function triggerMotion(kind = 'talk') {
    const wrap = $('ayaka-portrait-wrap');
    if (!wrap) return;
    wrap.classList.remove('vn-react-talk', 'vn-react-blush');
    void wrap.offsetWidth;
    wrap.classList.add(kind === 'blush' ? 'vn-react-blush' : 'vn-react-talk');
    setTimeout(() => wrap.classList.remove('vn-react-talk', 'vn-react-blush'), 760);
  }

  function showBubble(rawText, { mood = 'calm', durationMs = 9500 } = {}) {
    const bubble = $('ayaka-bubble');
    const textEl = $('ayaka-bubble-text');
    const actionBtn = $('ayaka-bubble-action');
    if (!bubble || !textEl) return;

    const clean = String(rawText || '').trim();
    if (!clean) return;
    let display = clean;
    let actionKind = '';
    if (clean.length > 210 || clean.split('\n').length > 4) {
      const compact = clean.split('\n').filter(Boolean).slice(0, 4).join('\n');
      display = compact.length > 210 ? `${compact.slice(0, 207)}…` : compact;
      actionKind = /radar|kỳ thi|lịch/i.test(clean) ? 'calendar' : 'drawer';
    }
    textEl.textContent = display;
    bubble.dataset.mood = mood || 'calm';
    bubble.hidden = false;
    App.bubbleActionKind = actionKind;
    if (actionBtn) {
      if (actionKind === 'calendar') {
        actionBtn.textContent = 'Mở Lịch xem đủ →';
        actionBtn.hidden = false;
      } else if (actionKind === 'drawer') {
        actionBtn.textContent = 'Xem đầy đủ đoạn chat';
        actionBtn.hidden = false;
      } else {
        actionBtn.hidden = true;
      }
    }
    clearTimeout(App.bubbleTimer);
    if (durationMs > 0) {
      App.bubbleTimer = setTimeout(() => { bubble.hidden = true; }, durationMs);
    }
  }

  function triggerHotspotPulse(ms = 3600) {
    const lobby = $('tab-lobby');
    const pulseBtn = $('btn-hotspot-pulse');
    if (!lobby) return;
    lobby.classList.add('vision-pulse');
    if (pulseBtn) pulseBtn.classList.add('is-active');
    clearTimeout(App.pulseTimer);
    App.pulseTimer = setTimeout(() => {
      lobby.classList.remove('vision-pulse');
      if (pulseBtn) pulseBtn.classList.remove('is-active');
    }, ms);
  }

  function handleHotspot(action) {
    const persona = globalThis.AyakaPersona;
    if (action === 'calendar') { switchTab('calendar'); return; }
    if (action === 'tasks') { switchTab('tasks'); return; }
    if (action === 'exercises') { switchTab('exercises'); return; }
    if (action === 'ocr') { openOcrSheet(); return; }
    if (action === 'freeSlots') { sendChat('Hôm nay rảnh lúc nào?'); return; }
    if (action === 'pat') {
      triggerMotion('blush');
      showBubble(persona ? persona.lobbyPatLine(Date.now()) : 'Hì hì, ấm quá trời luôn!', { mood: 'blush' });
      return;
    }
    if (action === 'poke') {
      triggerMotion('blush');
      showBubble(persona ? persona.lobbyPokeLine(Date.now()) : 'Thả tim lại cho cậu nè ♡', { mood: 'blush' });
      return;
    }
    if (action === 'cat') {
      triggerMotion('talk');
      showBubble(persona ? persona.lobbyCatLine(Date.now()) : 'Bé mèo hiền lắm luôn á!', { mood: 'happy' });
      setTimeout(() => switchTab('tasks'), 900);
      return;
    }
    if (App.zenMode) setZenMode(false);
    triggerMotion('talk');
    showBubble(persona ? persona.chatReply('greeting', Date.now()) : 'Ayaka nghe đây cậu!', { mood: 'happy' });
    const inp = $('lobby-chat-input');
    if (inp) inp.focus();
  }

  function toggleDrawer(force) {
    App.drawerOpen = typeof force === 'boolean' ? force : !App.drawerOpen;
    const drawer = $('chat-drawer');
    if (drawer) drawer.hidden = !App.drawerOpen;
    if (App.drawerOpen) {
      renderChatHistory();
      renderDrawerBatch();
    }
  }

  function renderLobbyHud() {
    const now = new Date();
    const dows = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    const clock = $('hud-clock');
    const dateEl = $('hud-date');
    if (clock) clock.textContent = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    if (dateEl) dateEl.textContent = `${dows[now.getDay()]}, ${now.getDate()}/${now.getMonth() + 1}`;

    const todayStr = fmtDate(now);
    const todayEvs = getEventsForDate(todayStr);
    const nowMins = now.getHours() * 60 + now.getMinutes();
    const nextEv = todayEvs.find((ev) => {
      if (ev.allDay) return true;
      const parts = String(ev.end || '').split(':').map(Number);
      return parts.length === 2 && (parts[0] * 60 + parts[1]) >= nowMins;
    });
    const exams = globalThis.SoraNaturalLanguage
      ? globalThis.SoraNaturalLanguage.collectUpcomingExams(App.state.events || [], todayStr)
      : [];

    const nextPill = $('hud-next-pill');
    if (nextPill) {
      if (nextEv) {
        const timeStr = nextEv.allDay ? 'Cả ngày' : nextEv.start;
        nextPill.textContent = `${timeStr} · ${nextEv.title}${nextEv.location ? ` (${nextEv.location})` : ''}`;
      } else if (exams.length) {
        const ex = exams[0];
        const left = ex.daysLeft <= 0 ? 'Hôm nay!' : ex.daysLeft === 1 ? 'Ngày mai' : `Còn ${ex.daysLeft} ngày`;
        nextPill.textContent = `Thi: ${ex.title} — ${left}`;
      } else {
        const pending = (App.state.tasks || []).filter((t) => !t.done).length;
        nextPill.textContent = pending ? `Trống lịch · ${pending} việc chờ` : 'Hôm nay trống lịch';
      }
    }

    const crossPill = $('hud-cross-pill');
    if (crossPill) {
      if (App.state.crossContext) {
        crossPill.textContent = App.state.crossContext;
        crossPill.hidden = false;
      } else {
        crossPill.hidden = true;
      }
    }
  }

  function renderChatHistory() {
    const list = $('chat-history-list');
    if (!list) return;
    list.textContent = '';
    const turns = (App.state.chatMemory || []).slice(-20);
    if (!turns.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-box';
      empty.textContent = 'Chưa có tin nhắn nào — thử hỏi Ayaka “Hôm nay có gì?”, ghi chú nhanh hoặc chụp ảnh gửi tớ nha!';
      list.appendChild(empty);
      return;
    }
    for (const turn of turns) {
      const div = document.createElement('div');
      div.className = `chat-msg ${turn.role === 'user' ? 'user' : 'assistant'}`;
      const who = document.createElement('span');
      who.className = 'chat-msg-who';
      who.textContent = turn.role === 'user' ? 'Cậu' : 'Ayaka';
      const body = document.createElement('div');
      body.textContent = turn.text;
      div.append(who, body);
      list.appendChild(div);
    }
    list.scrollTop = list.scrollHeight;
  }

  async function sendChat(rawText) {
    const text = String(rawText || '').trim();
    if (!text || App.sendingChat) return;
    if (/^(?:làm nét ảnh|tăng cường ảnh|tăng chất lượng ảnh|upscale ảnh|làm nét|upscale)$/i.test(text)) {
      const inp0 = $('lobby-chat-input');
      if (inp0) inp0.value = '';
      openUpscaleSheet();
      return;
    }
    App.sendingChat = true;
    const inp = $('lobby-chat-input');
    const btn = $('lobby-chat-send');
    if (inp) inp.disabled = true;
    if (btn) btn.disabled = true;

    try {
      const res = await apiRequest('/api/chat', {
        method: 'POST',
        body: { text, persona: 'ayaka' },
      });
      if (res && res.ok) {
        if (Array.isArray(res.chatMemory)) App.state.chatMemory = res.chatMemory;
        if (res.snapshot) applySnapshot(res.snapshot);
        else {
          if ('batch' in res) App.state.lastPhotoBatch = res.batch || null;
          if (typeof res.crossContext === 'string') App.state.crossContext = res.crossContext;
          saveCachedState();
          renderAll();
        }
        const mood = res.mood || 'calm';
        triggerMotion(mood === 'blush' ? 'blush' : 'talk');
        showBubble(res.reply, { mood });
      }
    } catch (err) {
      showBubble(err.message || 'Ối, mạng hơi chập chờn rồi cậu thử gửi lại nha.', { mood: 'warn' });
    } finally {
      App.sendingChat = false;
      if (inp) {
        inp.disabled = false;
        inp.value = '';
      }
      if (btn) btn.disabled = false;
    }
  }

  /* ---------- Cloud 24/7 Smart Auto-Enhance (Polish-style 1-Click) ---------- */
  function pickSmartEnhancePlan(w, h) {
    const longest = Math.max(Number(w) || 0, Number(h) || 0);
    if (longest > 0 && longest < 1100) {
      return {
        preset: 'enhance',
        scale: 4,
        maxSide: 1100,
        model: '4xNomosUniDAT2_multijpg_ldl',
        planNote: 'Tự động: Khôi phục chi tiết & nâng 4x Ultra HD',
      };
    }
    if (longest <= 2200) {
      return {
        preset: 'enhance',
        scale: 2,
        maxSide: 2200,
        model: '2xNomosUni_esrgan_multijpg',
        planNote: 'Tự động: Khử vỡ nét & nâng 2x 4K HD',
      };
    }
    return {
      preset: 'enhance',
      scale: 2,
      maxSide: 1800,
      model: '2xNomosUni_esrgan_multijpg',
      planNote: 'Tự động: Tái tạo chi tiết & chuẩn hóa 4K HD',
    };
  }

  function resolveClientUpscaleModel(preset = 'enhance', scale = 2) {
    const s = Number(scale);
    if (s === 4) return '4xNomosUniDAT2_multijpg_ldl';
    if (s === 1) return '1xDeJPG_realplksr_otf';
    return '2xNomosUni_esrgan_multijpg';
  }

  function openUpscaleSheet() {
    openSheet('upscale-sheet');
    updateUpscaleTokenStatus();
  }

  function updateUpscaleTokenStatus() {
    const el = $('upscale-token-status');
    const clearBtn = $('btn-clear-hf-token');
    const hasToken = Boolean(App.upscale.localHfToken || App.state.hfTokenConfigured);
    if (el) {
      el.textContent = hasToken
        ? 'Đã gắn Token cá nhân ✓ (hạn mức GPU riêng)'
        : 'Đang dùng hạn mức miễn phí chung';
      el.style.color = hasToken ? 'var(--mint)' : 'var(--muted)';
    }
    if (clearBtn) clearBtn.hidden = !hasToken;
  }

  function loadImageFromUrl(url) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Không đọc được hình ảnh.'));
      img.src = url;
    });
  }

  async function handleUpscaleFilePicked(file) {
    if (!file) return;
    if (App.upscale.origUrl) URL.revokeObjectURL(App.upscale.origUrl);
    if (App.upscale.aiUrl) URL.revokeObjectURL(App.upscale.aiUrl);
    const url = URL.createObjectURL(file);
    try {
      const img = await loadImageFromUrl(url);
      App.upscale.file = file;
      App.upscale.origUrl = url;
      App.upscale.origImg = img;
      App.upscale.origW = img.naturalWidth || img.width;
      App.upscale.origH = img.naturalHeight || img.height;
      const plan = pickSmartEnhancePlan(App.upscale.origW, App.upscale.origH);
      App.upscale.preset = plan.preset;
      App.upscale.scale = plan.scale;
      App.upscale.maxSide = plan.maxSide;
      App.upscale.aiUrl = '';
      App.upscale.aiImg = null;
      App.upscale.savedToVault = false;
      $('upscale-input-img').src = url;
      $('upscale-input-meta').textContent = `${file.name || 'image'}\n${App.upscale.origW}×${App.upscale.origH} · ${(file.size / 1024).toFixed(0)} KB\n${plan.planNote}`;
      $('upscale-input-preview').hidden = false;
      $('upscale-result-wrap').hidden = true;
      $('upscale-status').hidden = true;
      $('btn-run-upscale').disabled = false;
    } catch (err) {
      URL.revokeObjectURL(url);
      showToast(err.message || 'Không mở được ảnh này.');
    }
  }

  async function prepareUpscaleBlob(file, img, maxSideOverride = 2200) {
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    const maxSide = Number(maxSideOverride) || 2200;
    if (Math.max(w, h) <= maxSide && file.size <= 5.5 * 1024 * 1024) {
      return file;
    }
    const ratio = Math.min(1, maxSide / Math.max(w, h));
    const tw = Math.max(1, Math.round(w * ratio));
    const th = Math.max(1, Math.round(h * ratio));
    const canvas = document.createElement('canvas');
    canvas.width = tw;
    canvas.height = th;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, tw, th);
    return new Promise((resolve) => {
      canvas.toBlob((blob) => resolve(blob || file), 'image/png');
    });
  }

  function parseClientSseComplete(sseText) {
    const lines = String(sseText || '').split(/\r?\n/);
    let eventType = '';
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      if (line.startsWith('event:')) {
        eventType = line.slice(6).trim();
        continue;
      }
      if (line.startsWith('data:')) {
        const dataStr = line.slice(5).trim();
        if (eventType === 'complete') return { ok: true, data: JSON.parse(dataStr) };
        if (eventType === 'error') return { ok: false, error: dataStr && dataStr !== 'null' ? dataStr : 'Cloud GPU báo lỗi.' };
      }
    }
    return { ok: false, error: 'Kết nối Cloud GPU bị ngắt giữa chừng.' };
  }

  async function runDirectGradioUpscale(blob, fileName, preset, scale, hfToken) {
    const model = resolveClientUpscaleModel(preset, scale);
    const authHeaders = hfToken ? { authorization: `Bearer ${hfToken}` } : {};
    const form = new FormData();
    form.append('files', blob, fileName || 'input.png');
    const upRes = await fetch(`${UPSCALE_PRIMARY_SPACE}/upload`, {
      method: 'POST',
      headers: authHeaders,
      body: form,
    });
    if (!upRes.ok) throw new Error(`Upload error (${upRes.status})`);
    const uploaded = await upRes.json();
    const remotePath = Array.isArray(uploaded) ? uploaded[0] : '';
    if (!remotePath) throw new Error('Thiếu đường dẫn ảnh trên Cloud GPU.');

    const callRes = await fetch(`${UPSCALE_PRIMARY_SPACE}/call/upscale_image`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...authHeaders },
      body: JSON.stringify({
        data: [{ path: remotePath, meta: { _type: 'gradio.FileData' } }, model],
      }),
    });
    if (!callRes.ok) throw new Error(`Inference call error (${callRes.status})`);
    const callJson = await callRes.json();
    const evId = callJson && callJson.event_id;
    if (!evId) throw new Error('Không nhận được mã xử lý.');

    const sseRes = await fetch(`${UPSCALE_PRIMARY_SPACE}/call/upscale_image/${encodeURIComponent(evId)}`, {
      headers: { accept: 'text/event-stream', ...authHeaders },
    });
    if (!sseRes.ok) throw new Error(`Stream error (${sseRes.status})`);
    const parsed = parseClientSseComplete(await sseRes.text());
    if (!parsed.ok) throw new Error(parsed.error);

    const data = parsed.data;
    const fileObj = (Array.isArray(data) && data[1] && (data[1].path || data[1].url))
      ? data[1]
      : (Array.isArray(data) && Array.isArray(data[0]) && data[0][1])
        ? data[0][1]
        : (Array.isArray(data) ? data[0] : null);
    if (!fileObj) throw new Error('Cloud GPU không trả về ảnh.');

    const dlCandidates = [];
    if (fileObj.path && String(fileObj.path).startsWith('/')) {
      dlCandidates.push(`${UPSCALE_PRIMARY_SPACE}/file=${fileObj.path}`);
    }
    if (fileObj.url && String(fileObj.url).startsWith('https://')) {
      dlCandidates.push(fileObj.url);
    }
    for (const url of dlCandidates) {
      const binRes = await fetch(url, { headers: authHeaders });
      if (binRes.ok) {
        const ct = (binRes.headers.get('content-type') || '').toLowerCase();
        const outBlob = await binRes.blob();
        if (outBlob.size > 256 && (ct.startsWith('image/') || ct === 'application/octet-stream')) {
          return { blob: outBlob, model };
        }
      }
    }
    throw new Error('Không tải được ảnh HD từ Cloud GPU.');
  }

  function renderUpscaleComposite() {
    const canvas = $('upscale-after-canvas');
    const origImg = App.upscale.origImg;
    const aiImg = App.upscale.aiImg;
    if (!canvas || !origImg || !aiImg) return;

    let tw = aiImg.naturalWidth || aiImg.width;
    let th = aiImg.naturalHeight || aiImg.height;
    canvas.width = tw;
    canvas.height = th;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, tw, th);
    ctx.drawImage(origImg, 0, 0, tw, th);
    ctx.globalAlpha = Math.max(0.5, Math.min(1, App.upscale.strength / 100));
    ctx.drawImage(aiImg, 0, 0, tw, th);
    ctx.globalAlpha = 1;

    $('upscale-dim-badge').textContent = `${App.upscale.origW}×${App.upscale.origH} → ${tw}×${th} · HD`;
  }

  async function runCloudUpscale() {
    if (!App.upscale.file || !App.upscale.origImg || App.upscale.running) return;
    App.upscale.running = true;
    const runBtn = $('btn-run-upscale');
    const status = $('upscale-status');
    runBtn.disabled = true;
    status.hidden = false;
    $('upscale-result-wrap').hidden = true;

    const startedAt = Date.now();
    const tick = () => {
      const sec = ((Date.now() - startedAt) / 1000).toFixed(1);
      status.textContent = `✨ Đang tăng cường chất lượng ảnh... ${sec}s`;
    };
    tick();
    clearInterval(App.upscale.timerId);
    App.upscale.timerId = setInterval(tick, 500);

    try {
      const plan = pickSmartEnhancePlan(App.upscale.origW, App.upscale.origH);
      App.upscale.preset = plan.preset;
      App.upscale.scale = plan.scale;
      App.upscale.maxSide = plan.maxSide;
      const uploadBlob = await prepareUpscaleBlob(
        App.upscale.file,
        App.upscale.origImg,
        plan.maxSide
      );
      let outBlob = null;
      let usedModel = resolveClientUpscaleModel(plan.preset, plan.scale);

      const useWorkerOnly = Boolean(App.state.hfTokenConfigured && !App.upscale.localHfToken);
      if (!useWorkerOnly) {
        try {
          const direct = await runDirectGradioUpscale(
            uploadBlob,
            App.upscale.file.name || 'input.png',
            App.upscale.preset,
            App.upscale.scale,
            App.upscale.localHfToken
          );
          outBlob = direct.blob;
          usedModel = direct.model;
        } catch (_directErr) {
          // Automatic fallback through Cloudflare Worker proxy (includes secondary Space failover)
          outBlob = null;
        }
      }

      if (!outBlob) {
        const fd = new FormData();
        fd.append('image', uploadBlob, App.upscale.file.name || 'input.png');
        fd.append('preset', App.upscale.preset);
        fd.append('scale', String(App.upscale.scale));
        if (App.upscale.localHfToken) fd.append('hfToken', App.upscale.localHfToken);
        const res = await fetch(`${getApiBase()}/api/upscale`, {
          method: 'POST',
          headers: { authorization: `Bearer ${App.syncKey}` },
          body: fd,
        });
        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          throw new Error(errJson.error || `Lỗi xử lý (${res.status}).`);
        }
        usedModel = res.headers.get('x-upscale-model') || usedModel;
        outBlob = await res.blob();
      }

      if (App.upscale.aiUrl) URL.revokeObjectURL(App.upscale.aiUrl);
      const aiUrl = URL.createObjectURL(outBlob);
      const aiImg = await loadImageFromUrl(aiUrl);
      App.upscale.aiUrl = aiUrl;
      App.upscale.aiImg = aiImg;
      App.upscale.aiModel = usedModel;

      $('upscale-before-img').src = App.upscale.origUrl;
      $('upscale-compare-box').style.setProperty('--split', '50%');
      App.upscale.strength = Number($('upscale-strength-slider').value) || 95;
      $('upscale-strength-val').textContent = `${App.upscale.strength}%`;
      renderUpscaleComposite();

      const elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
      status.textContent = `Xong trong ${elapsed}s! Kéo thanh ngang trên ảnh để soi trước / sau nha ✨`;
      $('upscale-result-wrap').hidden = false;
    } catch (err) {
      status.textContent = err.message || 'Cloud GPU đang bận, cậu thử lại sau ít giây nha.';
    } finally {
      clearInterval(App.upscale.timerId);
      App.upscale.timerId = null;
      App.upscale.running = false;
      runBtn.disabled = !App.upscale.file;
    }
  }

  function exportUpscalePngBlob() {
    const canvas = $('upscale-after-canvas');
    return new Promise((resolve) => {
      canvas.toBlob((blob) => resolve(blob), 'image/png');
    });
  }

  async function upscaleSingleFileToCanvas(file) {
    const url = URL.createObjectURL(file);
    let aiUrl = '';
    try {
      const origImg = await loadImageFromUrl(url);
      const origW = origImg.naturalWidth || origImg.width;
      const origH = origImg.naturalHeight || origImg.height;
      const plan = pickSmartEnhancePlan(origW, origH);
      const uploadBlob = await prepareUpscaleBlob(file, origImg, plan.maxSide);
      let outBlob = null;
      let usedModel = resolveClientUpscaleModel(plan.preset, plan.scale);

      const useWorkerOnly = Boolean(App.state.hfTokenConfigured && !App.upscale.localHfToken);
      if (!useWorkerOnly) {
        try {
          const direct = await runDirectGradioUpscale(
            uploadBlob,
            file.name || 'input.png',
            plan.preset,
            plan.scale,
            App.upscale.localHfToken
          );
          outBlob = direct.blob;
          usedModel = direct.model;
        } catch (_directErr) {
          outBlob = null;
        }
      }
      if (!outBlob) {
        const fd = new FormData();
        fd.append('image', uploadBlob, file.name || 'input.png');
        fd.append('preset', plan.preset);
        fd.append('scale', String(plan.scale));
        if (App.upscale.localHfToken) fd.append('hfToken', App.upscale.localHfToken);
        const res = await fetch(`${getApiBase()}/api/upscale`, {
          method: 'POST',
          headers: { authorization: `Bearer ${App.syncKey}` },
          body: fd,
        });
        if (!res.ok) {
          const errJson = await res.json().catch(() => ({}));
          throw new Error(errJson.error || `Lỗi xử lý (${res.status}).`);
        }
        usedModel = res.headers.get('x-upscale-model') || usedModel;
        outBlob = await res.blob();
      }
      aiUrl = URL.createObjectURL(outBlob);
      const aiImg = await loadImageFromUrl(aiUrl);
      const tw = aiImg.naturalWidth || aiImg.width;
      const th = aiImg.naturalHeight || aiImg.height;
      const canvas = document.createElement('canvas');
      canvas.width = tw;
      canvas.height = th;
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(origImg, 0, 0, tw, th);
      ctx.globalAlpha = Math.max(0.5, Math.min(1, (Number(App.upscale.strength) || 95) / 100));
      ctx.drawImage(aiImg, 0, 0, tw, th);
      ctx.globalAlpha = 1;
      return { canvas, preset: plan.preset, model: usedModel, origW, origH };
    } finally {
      URL.revokeObjectURL(url);
      if (aiUrl) URL.revokeObjectURL(aiUrl);
    }
  }

  async function downloadUpscaledImage() {
    const blob = await exportUpscalePngBlob();
    if (!blob) return;
    const sp = window.AyakaSharePublish;
    const fileName = sp
      ? sp.buildFileName(App.upscale.file?.name || 'velodesk-hd', App.upscale.preset)
      : `${(App.upscale.file?.name || 'velodesk-hd').replace(/\.[^.]+$/, '')}-enhanced-HD.png`;
    try {
      if (sp && typeof sp.savePngBlob === 'function') {
        const saved = await sp.savePngBlob(blob, fileName);
        if (saved.mode === 'cancelled') return;
        App.upscale.savedToVault = true;
        if (saved.mode === 'native' || saved.mode === 'fsa') {
          showToast(`Đã lưu vào album ${saved.label} (Google Photos) ✨`);
        } else {
          showToast('Đã tải ảnh HD (.PNG) gốc không nén ✨');
        }
        return;
      }
    } catch (err) {
      showToast(err.message || 'Không lưu được ảnh.');
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    showToast('Đã tải ảnh HD (.PNG) gốc không nén ✨');
  }

  async function shareUpscaledImage() {
    const blob = await exportUpscalePngBlob();
    if (!blob) return;
    const file = new File([blob], 'ayaka-enhanced-HD.png', { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] }) && typeof navigator.share === 'function') {
      try {
        await navigator.share({ files: [file], title: 'Ảnh HD từ Ayaka' });
        return;
      } catch (_e) {
        return;
      }
    }
    await downloadUpscaledImage();
  }

  async function saveHfTokenFromUi() {
    const inp = $('upscale-hf-token-input');
    const val = (inp.value || '').trim();
    if (!/^hf_[A-Za-z0-9]{16,200}$/.test(val)) {
      showToast('Mã token cần bắt đầu bằng hf_ nha.');
      return;
    }
    try {
      await apiRequest('/api/upscale/token', { method: 'POST', body: { hfToken: val } });
      App.upscale.localHfToken = val;
      localStorage.setItem(HF_TOKEN_STORAGE, val);
      App.state.hfTokenConfigured = true;
      inp.value = '';
      updateUpscaleTokenStatus();
      showToast('Đã lưu Token cá nhân mã hóa ✨');
    } catch (err) {
      showToast(err.message || 'Không lưu được token.');
    }
  }

  async function clearHfTokenFromUi() {
    try {
      await apiRequest('/api/upscale/token', { method: 'POST', body: { hfToken: '' } });
    } catch (_e) {}
    App.upscale.localHfToken = '';
    localStorage.removeItem(HF_TOKEN_STORAGE);
    App.state.hfTokenConfigured = false;
    updateUpscaleTokenStatus();
    showToast('Đã xóa Token cá nhân.');
  }

  /* ---------- OCR SHEET & EDITABLE NUMBERED CARDS ---------- */
  function openOcrSheet() {
    openSheet('ocr-sheet');
    renderOcrCards();
  }

  function compressImageFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Không đọc được ảnh.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Định dạng ảnh không hỗ trợ.'));
        img.onload = () => {
          const maxSide = 1600;
          let { width, height } = img;
          if (width > maxSide || height > maxSide) {
            const scale = maxSide / Math.max(width, height);
            width = Math.round(width * scale);
            height = Math.round(height * scale);
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          resolve(canvas.toDataURL('image/jpeg', 0.85));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function handlePickedFile(file) {
    if (!file) return;
    try {
      App.lastPickedOcrFile = file;
      const dataUrl = await compressImageFile(file);
      App.pendingPhotoDataUrl = dataUrl;
      $('ocr-preview-img').src = dataUrl;
      $('ocr-preview-wrap').hidden = false;
      $('ocr-status').hidden = true;
    } catch (err) {
      showToast(err.message || 'Không mở được ảnh này.');
    }
  }

  async function submitOcrPhoto() {
    if (!App.pendingPhotoDataUrl) return;
    const scanBtn = $('ocr-scan-btn');
    const status = $('ocr-status');
    scanBtn.disabled = true;
    status.textContent = '✨ Ayaka đang đọc ảnh cho cậu, đợi xíu nha...';
    status.hidden = false;

    try {
      const caption = ($('ocr-caption-input').value || '').trim();
      const res = await apiRequest('/api/photo', {
        method: 'POST',
        body: {
          imageDataUrl: App.pendingPhotoDataUrl,
          caption,
          persona: 'ayaka',
        },
      });
      if (res.snapshot) applySnapshot(res.snapshot);
      if (Array.isArray(res.chatMemory)) App.state.chatMemory = res.chatMemory;
      if ('batch' in res) App.state.lastPhotoBatch = res.batch || null;
      saveCachedState();
      status.textContent = res.reply || 'Đã quét xong!';
      App.pendingPhotoDataUrl = '';
      $('ocr-preview-wrap').hidden = true;
      $('ocr-caption-input').value = '';
      renderOcrCards();
      renderDrawerBatch();
      renderChatHistory();
      showBubble(res.reply, { mood: res.mood || 'happy' });
      triggerMotion('talk');
    } catch (err) {
      status.textContent = err.message || 'Chưa quét được ảnh, cậu thử lại nha.';
    } finally {
      scanBtn.disabled = false;
    }
  }

  function buildOcrCardsDom(container) {
    container.textContent = '';
    const batch = App.state.lastPhotoBatch;
    if (!batch || !Array.isArray(batch.items) || !batch.items.length) return false;

    for (const item of batch.items) {
      const rec = item.record || {};
      const card = document.createElement('div');
      card.className = 'ocr-card';

      const head = document.createElement('div');
      head.className = 'ocr-card-head';
      const badge = document.createElement('span');
      badge.className = 'ocr-num-badge';
      const kindLabel = item.kind === 'event'
        ? (rec.category === 'exam' ? 'Lịch thi' : 'Lịch')
        : item.kind === 'task' ? 'Bài tập' : 'Ghi chú';
      badge.textContent = `#${item.index} · ${kindLabel}`;

      const tools = document.createElement('div');
      tools.style.display = 'flex';
      tools.style.gap = '6px';
      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'mini-btn';
      editBtn.textContent = App.editingOcrItemId === item.id ? 'Đóng' : 'Sửa';
      editBtn.addEventListener('click', () => {
        App.editingOcrItemId = App.editingOcrItemId === item.id ? '' : item.id;
        renderOcrCards();
        renderDrawerBatch();
      });
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'mini-btn danger';
      delBtn.textContent = 'Bỏ';
      delBtn.addEventListener('click', () => mutateOcrItem('delete', item, {}));
      tools.append(editBtn, delBtn);
      head.append(badge, tools);

      const summary = document.createElement('div');
      summary.className = 'ocr-card-summary';
      if (item.kind === 'event') {
        const loc = rec.location ? ` · ${rec.location}` : '';
        summary.textContent = `${rec.title || ''}\n${displayDate(rec.date)} · ${rec.start || ''}–${rec.end || ''}${loc}`;
      } else if (item.kind === 'task') {
        const due = rec.dueDate ? ` · hạn ${displayDate(rec.dueDate)}` : '';
        const stars = rec.diff > 0 ? ` · ${'★'.repeat(Math.min(5, rec.diff))}` : '';
        summary.textContent = `${rec.text || ''}${due}${stars}`;
      } else {
        renderMathInto(summary, rec.text || '');
      }
      card.append(head, summary);

      if (App.editingOcrItemId === item.id) {
        const form = document.createElement('form');
        form.className = 'ocr-card-edit';
        form.autocomplete = 'off';

        if (item.kind === 'event') {
          const tIn = document.createElement('input');
          tIn.type = 'text'; tIn.value = rec.title || ''; tIn.placeholder = 'Tên môn / lịch';
          const dIn = document.createElement('input');
          dIn.type = 'date'; dIn.value = rec.date || '';
          const row = document.createElement('div');
          row.className = 'two-col';
          const sIn = document.createElement('input'); sIn.type = 'time'; sIn.value = rec.start || '08:00';
          const eIn = document.createElement('input'); eIn.type = 'time'; eIn.value = rec.end || '10:00';
          row.append(sIn, eIn);
          const locIn = document.createElement('input');
          locIn.type = 'text'; locIn.value = rec.location || ''; locIn.placeholder = 'Phòng / Địa điểm';
          const save = document.createElement('button');
          save.type = 'submit'; save.className = 'btn-primary btn-sm'; save.textContent = 'Lưu mục này';
          form.append(tIn, dIn, row, locIn, save);
          form.addEventListener('submit', (e) => {
            e.preventDefault();
            mutateOcrItem('update', item, {
              title: tIn.value.trim(),
              date: dIn.value,
              start: sIn.value,
              end: eIn.value,
              location: locIn.value.trim(),
            });
          });
        } else if (item.kind === 'task') {
          const txtIn = document.createElement('input');
          txtIn.type = 'text'; txtIn.value = rec.text || ''; txtIn.placeholder = 'Nội dung bài tập';
          const row = document.createElement('div');
          row.className = 'two-col';
          const dueIn = document.createElement('input'); dueIn.type = 'date'; dueIn.value = rec.dueDate || '';
          const diffIn = document.createElement('select');
          for (let d = 1; d <= 5; d += 1) {
            const opt = document.createElement('option');
            opt.value = String(d);
            opt.textContent = `${'★'.repeat(d)} (${d}/5)`;
            if (Number(rec.diff) === d) opt.selected = true;
            diffIn.appendChild(opt);
          }
          row.append(dueIn, diffIn);
          const save = document.createElement('button');
          save.type = 'submit'; save.className = 'btn-primary btn-sm'; save.textContent = 'Lưu mục này';
          form.append(txtIn, row, save);
          form.addEventListener('submit', (e) => {
            e.preventDefault();
            mutateOcrItem('update', item, {
              text: txtIn.value.trim(),
              dueDate: dueIn.value,
              diff: Number(diffIn.value),
            });
          });
        } else {
          const noteIn = document.createElement('textarea');
          noteIn.rows = 3; noteIn.value = rec.text || ''; noteIn.placeholder = 'Nội dung ghi chú';
          const save = document.createElement('button');
          save.type = 'submit'; save.className = 'btn-primary btn-sm'; save.textContent = 'Lưu ghi chú';
          form.append(noteIn, save);
          form.addEventListener('submit', (e) => {
            e.preventDefault();
            mutateOcrItem('update', item, { text: noteIn.value.trim() });
          });
        }
        card.appendChild(form);
      }

      container.appendChild(card);
    }
    return true;
  }

  function renderOcrCards() {
    const sec = $('ocr-results-section');
    const list = $('ocr-cards-list');
    if (!sec || !list) return;
    const has = buildOcrCardsDom(list);
    sec.hidden = !has;
  }

  function renderDrawerBatch() {
    const host = $('drawer-batch-host');
    if (!host) return;
    const wrap = document.createElement('div');
    wrap.className = 'ocr-cards-list';
    const has = buildOcrCardsDom(wrap);
    host.textContent = '';
    if (!has) {
      host.hidden = true;
      return;
    }
    const title = document.createElement('div');
    title.className = 'tier-label';
    title.style.marginBottom = '6px';
    title.textContent = 'Kết quả vừa quét (chạm sửa hoặc nhắn theo số)';
    host.append(title, wrap);
    host.hidden = false;
  }

  async function mutateOcrItem(action, item, patch) {
    try {
      const res = await apiRequest('/api/photo/item', {
        method: 'POST',
        body: { action, kind: item.kind, id: item.id, patch, persona: 'ayaka' },
      });
      App.editingOcrItemId = '';
      if (res.snapshot) applySnapshot(res.snapshot);
      if ('batch' in res) App.state.lastPhotoBatch = res.batch || null;
      saveCachedState();
      renderOcrCards();
      renderDrawerBatch();
      if (res.reply) {
        const st = $('ocr-status');
        if (st) { st.textContent = res.reply; st.hidden = false; }
        showToast(action === 'delete' ? `Đã bỏ mục #${item.index}` : `Đã cập nhật mục #${item.index} ✨`);
      }
    } catch (err) {
      showToast(err.message || 'Không sửa được mục này.');
    }
  }

  /* ---------- TAB 2: CALENDAR & EXAM RADAR ---------- */
  function getWeekStart(offsetWeeks = 0) {
    const now = new Date();
    const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7) + offsetWeeks * 7);
    return mon;
  }

  function renderCalendarTab() {
    const todayStr = fmtDate(new Date());
    if (!App.selectedDate) App.selectedDate = todayStr;

    // Exam Radar
    const exams = globalThis.SoraNaturalLanguage
      ? globalThis.SoraNaturalLanguage.collectUpcomingExams(App.state.events || [], todayStr)
      : [];
    $('radar-count').textContent = String(exams.length);
    const radarList = $('exam-radar-list');
    radarList.textContent = '';
    if (!exams.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-box';
      empty.style.width = '100%';
      empty.textContent = 'Chưa có lịch thi sắp tới — chụp ảnh lịch thi gửi Ayaka để lên radar nha!';
      radarList.appendChild(empty);
    } else {
      for (const ex of exams.slice(0, 12)) {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = `radar-card${ex.daysLeft <= 3 ? ' urgent' : ex.daysLeft <= 7 ? ' soon' : ''}`;
        card.style.textAlign = 'left';
        const badge = document.createElement('div');
        badge.className = 'radar-badge';
        badge.textContent = ex.daysLeft <= 0 ? 'Hôm nay' : ex.daysLeft === 1 ? 'Ngày mai' : `Còn ${ex.daysLeft} ngày`;
        const title = document.createElement('div');
        title.className = 'radar-title';
        title.textContent = ex.title;
        const meta = document.createElement('div');
        meta.className = 'radar-meta';
        meta.textContent = `${displayDate(ex.date)} · ${ex.start}–${ex.end}${ex.location ? ` · ${ex.location}` : ''}`;
        card.append(badge, title, meta);
        card.addEventListener('click', () => openEventEditor(ex));
        radarList.appendChild(card);
      }
    }

    // Week Strip
    const mon = getWeekStart(App.weekOffset);
    const sun = new Date(mon);
    sun.setDate(mon.getDate() + 6);
    $('cal-range-label').textContent = `${mon.getDate()}/${mon.getMonth() + 1} – ${sun.getDate()}/${sun.getMonth() + 1}/${sun.getFullYear()}`;
    const strip = $('week-strip');
    strip.textContent = '';
    const dows = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];
    for (let i = 0; i < 7; i += 1) {
      const d = new Date(mon);
      d.setDate(mon.getDate() + i);
      const dStr = fmtDate(d);
      const evs = getEventsForDate(dStr);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `day-pill${dStr === todayStr ? ' today' : ''}${dStr === App.selectedDate ? ' active' : ''}`;
      const dow = document.createElement('span'); dow.textContent = dows[i];
      const num = document.createElement('strong'); num.textContent = String(d.getDate());
      btn.append(dow, num);
      if (evs.length) {
        const dot = document.createElement('span');
        dot.className = 'day-dot';
        btn.appendChild(dot);
      }
      btn.addEventListener('click', () => {
        App.selectedDate = dStr;
        renderCalendarTab();
      });
      strip.appendChild(btn);
    }

    // Day Events
    const dayEvs = getEventsForDate(App.selectedDate);
    const allDay = dayEvs.filter((e) => e.allDay);
    const timed = dayEvs.filter((e) => !e.allDay);
    $('selected-day-title').textContent = App.selectedDate === todayStr
      ? `Hôm nay (${displayDate(App.selectedDate)})`
      : `Ngày ${displayDate(App.selectedDate)}`;
    $('selected-day-count').textContent = `${dayEvs.length} lịch`;

    const adHost = $('cal-allday-list');
    adHost.textContent = '';
    if (allDay.length) {
      adHost.hidden = false;
      for (const ev of allDay) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'allday-chip';
        chip.textContent = ev.title;
        chip.addEventListener('click', () => openEventEditor(ev));
        adHost.appendChild(chip);
      }
    } else {
      adHost.hidden = true;
    }

    const list = $('cal-day-events');
    list.textContent = '';
    if (!timed.length && !allDay.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-box';
      empty.textContent = 'Ngày này trống lịch ✨';
      list.appendChild(empty);
      return;
    }
    for (const ev of timed) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `event-card cat-${ev.category || 'event'}`;
      const main = document.createElement('div');
      main.className = 'ev-main';
      const t = document.createElement('div'); t.className = 'ev-title'; t.textContent = ev.title;
      main.appendChild(t);
      if (ev.location) {
        const l = document.createElement('div'); l.className = 'ev-loc'; l.textContent = ev.location;
        main.appendChild(l);
      }
      const time = document.createElement('div');
      time.className = 'ev-time';
      time.textContent = `${ev.start}–${ev.end}`;
      card.append(main, time);
      card.addEventListener('click', () => openEventEditor(ev));
      list.appendChild(card);
    }
  }

  function openEventEditor(ev = null) {
    $('event-sheet-title').textContent = ev ? 'Chỉnh sửa lịch' : 'Thêm lịch mới';
    $('ev-id').value = ev ? ev.id : '';
    $('ev-title').value = ev ? ev.title : '';
    $('ev-date').value = ev ? ev.date : (App.selectedDate || fmtDate(new Date()));
    $('ev-category').value = ev ? (ev.category || 'event') : 'event';
    $('ev-allday').checked = Boolean(ev && ev.allDay);
    $('ev-start').value = ev ? (ev.start || '08:00') : '08:00';
    $('ev-end').value = ev ? (ev.end || '10:00') : '10:00';
    $('ev-location').value = ev ? (ev.location || '') : '';
    $('ev-time-row').hidden = Boolean(ev && ev.allDay);
    $('btn-delete-event').hidden = !ev;
    openSheet('event-sheet');
  }

  function saveEventForm(e) {
    e.preventDefault();
    const id = $('ev-id').value.trim();
    const title = $('ev-title').value.trim();
    const date = $('ev-date').value;
    const category = $('ev-category').value;
    const allDay = $('ev-allday').checked;
    const start = allDay ? '07:00' : ($('ev-start').value || '08:00');
    const end = allDay ? '22:00' : ($('ev-end').value || '10:00');
    const location = $('ev-location').value.trim();
    if (!title || !date) return;
    if (!allDay && start >= end) {
      showToast('Giờ kết thúc phải sau giờ bắt đầu nha cậu.');
      return;
    }
    const colorMap = { school: 'ev-purple', self: 'ev-green', deadline: 'ev-amber', exam: 'ev-red', event: 'ev-teal' };
    const now = Date.now();
    if (id) {
      const existing = App.state.events.find((ev) => ev.id === id);
      if (existing) {
        Object.assign(existing, {
          title, date, start, end, category, location,
          color: colorMap[category] || 'ev-teal',
          updatedAt: now,
        });
        if (allDay) existing.allDay = true; else delete existing.allDay;
      }
    } else {
      App.state.events.push({
        id: uid(), title, date, start, end, category, location,
        color: colorMap[category] || 'ev-teal',
        source: 'manual', recur: 'none', interval: 1, until: '', diff: category === 'exam' ? 5 : 2,
        ...(allDay ? { allDay: true } : {}),
        updatedAt: now,
      });
    }
    App.selectedDate = date;
    closeSheet('event-sheet');
    schedulePushSync();
    showToast(id ? 'Đã sửa lịch rồi nè ✨' : 'Đã lên lịch & gửi qua bàn Sora nha ✨');
  }

  function deleteCurrentEvent() {
    const id = $('ev-id').value.trim();
    if (!id) return;
    App.state.events = App.state.events.filter((ev) => ev.id !== id);
    addTombstone('events', id);
    closeSheet('event-sheet');
    schedulePushSync();
    showToast('Đã gỡ lịch này rồi nha.');
  }

  /* ---------- TAB 3: TASKS & QUICK NOTES ---------- */
  function renderTasksTab() {
    const todayStr = fmtDate(new Date());
    const pendingRaw = (App.state.tasks || []).filter((t) => t && !t.done);
    const done = (App.state.tasks || []).filter((t) => t && t.done);
    const pending = globalThis.SoraNaturalLanguage
      ? globalThis.SoraNaturalLanguage.sortPendingTasks(pendingRaw, todayStr)
      : pendingRaw;
    const notes = (App.state.notes || []).filter((n) => n && n.text);

    $('tasks-count').textContent = String(pending.length);
    $('notes-count').textContent = String(notes.length);
    $('seg-tasks').classList.toggle('active', App.tasksPane === 'tasks');
    $('seg-notes').classList.toggle('active', App.tasksPane === 'notes');
    $('pane-tasks').hidden = App.tasksPane !== 'tasks';
    $('pane-notes').hidden = App.tasksPane !== 'notes';

    const buildTaskRow = (task) => {
      const row = document.createElement('div');
      row.className = `task-row${task.done ? ' done' : ''}`;
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.className = 'task-check';
      cb.checked = Boolean(task.done);
      cb.addEventListener('change', () => {
        task.done = cb.checked;
        task.completedAt = task.done ? Date.now() : null;
        task.updatedAt = Date.now();
        schedulePushSync();
      });

      const body = document.createElement('div');
      body.className = 'task-body';
      const txt = document.createElement('div');
      txt.className = 'task-text';
      txt.textContent = task.text;
      body.appendChild(txt);

      const meta = document.createElement('div');
      meta.className = 'task-meta';
      if (task.dueDate) {
        const due = document.createElement('span');
        if (!task.done && task.dueDate < todayStr) {
          due.className = 'due-overdue';
          due.textContent = `Quá hạn ${displayDate(task.dueDate)}`;
        } else if (!task.done && task.dueDate === todayStr) {
          due.className = 'due-today';
          due.textContent = 'Hạn hôm nay';
        } else {
          due.textContent = `Hạn ${displayDate(task.dueDate)}`;
        }
        meta.appendChild(due);
      }
      if (task.diff > 0) {
        const stars = document.createElement('span');
        stars.textContent = '★'.repeat(Math.min(5, task.diff));
        meta.appendChild(stars);
      }
      if (meta.childNodes.length) body.appendChild(meta);

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'icon-pill icon-pill-sm mini-danger-ico';
      del.setAttribute('aria-label', 'Xóa việc');
      del.appendChild(createSvgIcon([['path', { d: 'M18 6 6 18' }], ['path', { d: 'm6 6 12 12' }]], 'ico ico-sm'));
      del.addEventListener('click', () => {
        App.state.tasks = App.state.tasks.filter((t) => t.id !== task.id);
        addTombstone('tasks', task.id);
        schedulePushSync();
      });

      row.append(cb, body, del);
      return row;
    };

    const pendHost = $('task-list-pending');
    pendHost.textContent = '';
    if (!pending.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-box';
      empty.textContent = 'Chưa có việc nào đang chờ ✨';
      pendHost.appendChild(empty);
    } else {
      pending.forEach((t) => pendHost.appendChild(buildTaskRow(t)));
    }

    const doneWrap = $('task-done-wrap');
    const doneHost = $('task-list-done');
    doneHost.textContent = '';
    if (done.length) {
      doneWrap.hidden = false;
      $('task-done-summary').textContent = `Đã hoàn thành (${done.length})`;
      done.slice(0, 30).forEach((t) => doneHost.appendChild(buildTaskRow(t)));
    } else {
      doneWrap.hidden = true;
    }

    // Notes
    const noteHost = $('note-list');
    noteHost.textContent = '';
    if (!notes.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-box';
      empty.textContent = 'Chưa có ghi chú nào — ghi nhanh ở trên để gửi qua bàn Sora nha!';
      noteHost.appendChild(empty);
    } else {
      for (const note of notes) {
        const card = document.createElement('div');
        card.className = 'note-card';
        const txt = document.createElement('div');
        txt.className = 'note-text';
        renderMathInto(txt, note.text);

        const acts = document.createElement('div');
        acts.className = 'note-actions';

        const toTask = document.createElement('button');
        toTask.type = 'button';
        toTask.className = 'mini-btn';
        toTask.textContent = '→ Việc';
        toTask.addEventListener('click', () => {
          App.state.tasks.unshift({
            id: uid(), text: note.text.slice(0, 250), done: false, diff: 2, dueDate: '', subjectId: '',
            createdAt: Date.now(), updatedAt: Date.now(),
          });
          schedulePushSync();
          showToast('Đã chuyển ghi chú thành Việc cần làm ✨');
        });

        const toEx = document.createElement('button');
        toEx.type = 'button';
        toEx.className = 'mini-btn';
        toEx.textContent = '→ KaTeX';
        toEx.addEventListener('click', () => {
          switchTab('exercises');
          openExerciseEditor(null, note.text);
        });

        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'mini-btn';
        editBtn.textContent = 'Sửa';
        editBtn.addEventListener('click', () => {
          const next = window.prompt('Sửa ghi chú:', note.text);
          if (next && next.trim()) {
            note.text = next.trim().slice(0, 1000);
            note.updatedAt = Date.now();
            schedulePushSync();
          }
        });

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'mini-btn danger';
        delBtn.textContent = 'Xóa';
        delBtn.addEventListener('click', () => {
          App.state.notes = App.state.notes.filter((n) => n.id !== note.id);
          addTombstone('notes', note.id);
          schedulePushSync();
        });

        acts.append(toTask, toEx, editBtn, delBtn);
        card.append(txt, acts);
        noteHost.appendChild(card);
      }
    }
  }

  /* ---------- TAB 4: 3-TIER KATEX EXERCISE BANK ---------- */
  function getExerciseSubjects() {
    const bank = App.state.exercises || { chapters: [], items: [], customSubjects: [] };
    const map = new Map();
    for (const s of (App.state.subjects || [])) {
      if (s && s.id && s.name) map.set(s.id, { id: s.id, name: s.name, code: s.code || '' });
    }
    for (const s of (bank.customSubjects || [])) {
      if (s && s.id && s.name && !map.has(s.id)) map.set(s.id, { id: s.id, name: s.name, code: s.code || '' });
    }
    for (const ch of (bank.chapters || [])) {
      if (ch && ch.subjectId && !map.has(ch.subjectId)) {
        map.set(ch.subjectId, { id: ch.subjectId, name: ch.subjectName || 'Môn đã lưu', code: '' });
      }
    }
    for (const ex of (bank.items || [])) {
      if (ex && ex.subjectId && !map.has(ex.subjectId)) {
        map.set(ex.subjectId, { id: ex.subjectId, name: ex.subjectName || 'Môn đã lưu', code: '' });
      }
    }
    return [...map.values()].map((s) => {
      const items = (bank.items || []).filter((x) => x.subjectId === s.id);
      return { ...s, total: items.length, done: items.filter((x) => x.status === 'done').length };
    });
  }

  function renderExercisesTab() {
    const bank = App.state.exercises || { chapters: [], items: [], customSubjects: [] };
    const subjects = getExerciseSubjects();
    if (!App.exSubjectId || !subjects.some((s) => s.id === App.exSubjectId)) {
      App.exSubjectId = subjects.length ? subjects[0].id : '';
      App.exChapterId = '__all__';
    }

    const totalDone = bank.items.filter((x) => x.status === 'done').length;
    $('ex-stat-label').textContent = `${totalDone}/${bank.items.length} đã nắm`;

    // Tier 1
    const t1 = $('ex-tier1-list');
    t1.textContent = '';
    if (!subjects.length) {
      const hint = document.createElement('div');
      hint.className = 'muted-text';
      hint.textContent = 'Chưa có môn — bấm "+ Môn" để tạo Tầng 1.';
      t1.appendChild(hint);
    } else {
      for (const s of subjects) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `tier-pill${s.id === App.exSubjectId ? ' active' : ''}`;
        btn.textContent = `${s.code ? `${s.code} · ` : ''}${s.name} (${s.done}/${s.total})`;
        btn.addEventListener('click', () => {
          App.exSubjectId = s.id;
          App.exChapterId = '__all__';
          renderExercisesTab();
        });
        t1.appendChild(btn);
      }
    }

    // Tier 2
    const t2 = $('ex-tier2-list');
    t2.textContent = '';
    const chapters = (bank.chapters || [])
      .filter((ch) => ch.subjectId === App.exSubjectId)
      .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0));

    const allBtn = document.createElement('button');
    allBtn.type = 'button';
    allBtn.className = `tier-pill${App.exChapterId === '__all__' ? ' active' : ''}`;
    allBtn.textContent = 'Tất cả chương';
    allBtn.addEventListener('click', () => {
      App.exChapterId = '__all__';
      renderExercisesTab();
    });
    t2.appendChild(allBtn);

    for (const ch of chapters) {
      const chItems = bank.items.filter((x) => x.chapterId === ch.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `tier-pill${App.exChapterId === ch.id ? ' active' : ''}`;
      btn.textContent = `${ch.name} (${chItems.length})`;
      btn.addEventListener('click', () => {
        App.exChapterId = ch.id;
        renderExercisesTab();
      });
      t2.appendChild(btn);
    }

    const delChBtn = $('btn-delete-chapter');
    if (delChBtn) delChBtn.hidden = App.exChapterId === '__all__';

    // Tier 3
    const q = App.exSearch.trim().toLowerCase();
    const statusOrder = { todo: 0, review: 1, done: 2 };
    const filtered = bank.items.filter((ex) => {
      if (App.exSubjectId && ex.subjectId !== App.exSubjectId) return false;
      if (App.exChapterId !== '__all__' && ex.chapterId !== App.exChapterId) return false;
      if (App.exStatusFilter !== 'all' && ex.status !== App.exStatusFilter) return false;
      if (q) {
        const hay = `${ex.title || ''} ${ex.prompt || ''} ${ex.solution || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => {
      const sDiff = (statusOrder[a.status] ?? 0) - (statusOrder[b.status] ?? 0);
      if (sDiff !== 0) return sDiff;
      return (Number(b.updatedAt || b.createdAt) || 0) - (Number(a.updatedAt || a.createdAt) || 0);
    });

    const t3 = $('ex-tier3-list');
    t3.textContent = '';
    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-box';
      empty.textContent = bank.items.length
        ? 'Không có bài tập khớp bộ lọc.'
        : 'Kho bài tập đang trống — bấm "+ Bài tập" để lưu công thức KaTeX nha!';
      t3.appendChild(empty);
      return;
    }

    const statusMeta = {
      todo: { label: '○ Chưa làm', next: 'review' },
      review: { label: '◐ Đang ôn', next: 'done' },
      done: { label: '● Đã nắm', next: 'todo' },
    };

    for (const ex of filtered) {
      const card = document.createElement('article');
      card.className = 'ex-card';

      const top = document.createElement('div');
      top.className = 'ex-card-top';
      const meta = statusMeta[ex.status] || statusMeta.todo;
      const stBtn = document.createElement('button');
      stBtn.type = 'button';
      stBtn.className = `ex-status-btn ${ex.status || 'todo'}`;
      stBtn.textContent = meta.label;
      stBtn.addEventListener('click', () => {
        ex.status = meta.next;
        ex.updatedAt = Date.now();
        schedulePushSync();
      });

      const right = document.createElement('div');
      right.style.display = 'flex';
      right.style.gap = '6px';
      right.style.alignItems = 'center';
      const stars = document.createElement('span');
      stars.className = 'muted-text';
      stars.textContent = '★'.repeat(Math.max(1, Math.min(5, Number(ex.diff) || 3)));
      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'mini-btn';
      editBtn.textContent = 'Sửa';
      editBtn.addEventListener('click', () => openExerciseEditor(ex));
      right.append(stars, editBtn);
      top.append(stBtn, right);

      const title = document.createElement('div');
      title.className = 'ex-title';
      renderMathInto(title, ex.title);

      const prompt = document.createElement('div');
      prompt.className = 'ex-math-box';
      renderMathInto(prompt, ex.prompt || '');

      card.append(top, title, prompt);

      if (ex.solution) {
        const expanded = App.expandedSolutions.has(ex.id);
        const solToggle = document.createElement('button');
        solToggle.type = 'button';
        solToggle.className = 'mini-btn';
        solToggle.style.width = 'fit-content';
        solToggle.textContent = expanded ? 'Ẩn lời giải' : 'Xem lời giải';
        solToggle.addEventListener('click', () => {
          if (App.expandedSolutions.has(ex.id)) App.expandedSolutions.delete(ex.id);
          else App.expandedSolutions.add(ex.id);
          renderExercisesTab();
        });
        card.appendChild(solToggle);
        if (expanded) {
          const solBox = document.createElement('div');
          solBox.className = 'ex-math-box ex-solution-box';
          renderMathInto(solBox, ex.solution);
          card.appendChild(solBox);
        }
      }
      t3.appendChild(card);
    }
  }

  function populateExerciseModalSelects(subjectId, chapterId) {
    const subjects = getExerciseSubjects();
    const sSel = $('ex-subject-select');
    sSel.textContent = '';
    if (!subjects.length) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'Tổng hợp (tự tạo)';
      sSel.appendChild(opt);
    } else {
      for (const s of subjects) {
        const opt = document.createElement('option');
        opt.value = s.id;
        opt.textContent = s.code ? `${s.code} - ${s.name}` : s.name;
        if (s.id === subjectId) opt.selected = true;
        sSel.appendChild(opt);
      }
    }
    populateChapterSelect(sSel.value, chapterId);
  }

  function populateChapterSelect(subjectId, selectedChId = '') {
    const cSel = $('ex-chapter-select');
    cSel.textContent = '';
    const chapters = (App.state.exercises.chapters || []).filter((c) => c.subjectId === subjectId);
    if (!chapters.length) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = 'Chương 1: Tổng hợp (tự tạo)';
      cSel.appendChild(opt);
    } else {
      for (const ch of chapters) {
        const opt = document.createElement('option');
        opt.value = ch.id;
        opt.textContent = ch.name;
        if (ch.id === selectedChId) opt.selected = true;
        cSel.appendChild(opt);
      }
    }
  }

  function openExerciseEditor(ex = null, prefillPrompt = '') {
    $('ex-sheet-title').textContent = ex ? 'Chỉnh sửa bài tập' : 'Thêm bài tập KaTeX';
    $('ex-id').value = ex ? ex.id : '';
    const subjId = ex ? ex.subjectId : App.exSubjectId;
    const chId = ex ? ex.chapterId : (App.exChapterId === '__all__' ? '' : App.exChapterId);
    populateExerciseModalSelects(subjId, chId);
    $('ex-title').value = ex ? ex.title : (prefillPrompt ? prefillPrompt.slice(0, 60) : '');
    $('ex-prompt').value = ex ? (ex.prompt || '') : prefillPrompt;
    $('ex-solution').value = ex ? (ex.solution || '') : '';
    $('ex-diff').value = String(ex ? (ex.diff || 3) : 3);
    $('ex-status').value = ex ? (ex.status || 'todo') : 'todo';
    $('btn-delete-exercise').hidden = !ex;
    openSheet('exercise-sheet');
  }

  function saveExerciseForm(e) {
    e.preventDefault();
    const id = $('ex-id').value.trim();
    const title = $('ex-title').value.trim();
    const prompt = $('ex-prompt').value.trim();
    const solution = $('ex-solution').value.trim();
    const diff = Number($('ex-diff').value) || 3;
    const status = $('ex-status').value || 'todo';
    if (!title && !prompt) return;

    const now = Date.now();
    let subjectId = $('ex-subject-select').value;
    if (!subjectId) {
      const subj = { id: uid(), name: 'Tổng hợp', code: '', links: [], updatedAt: now };
      App.state.subjects.push(subj);
      subjectId = subj.id;
    }
    const subjObj = getExerciseSubjects().find((s) => s.id === subjectId);
    let chapterId = $('ex-chapter-select').value;
    if (!chapterId) {
      const ch = {
        id: uid(), subjectId, subjectName: subjObj ? subjObj.name : '',
        name: 'Chương 1: Tổng hợp', order: 1, createdAt: now, updatedAt: now,
      };
      App.state.exercises.chapters.push(ch);
      chapterId = ch.id;
    }

    if (id) {
      const existing = App.state.exercises.items.find((x) => x.id === id);
      if (existing) {
        Object.assign(existing, {
          subjectId, subjectName: subjObj ? subjObj.name : '', chapterId,
          title: title || prompt.slice(0, 60), prompt, solution, diff, status, updatedAt: now,
        });
      }
    } else {
      App.state.exercises.items.unshift({
        id: uid(), subjectId, subjectName: subjObj ? subjObj.name : '', chapterId,
        title: title || prompt.slice(0, 60), prompt, solution, diff, status,
        source: 'mobile', createdAt: now, updatedAt: now,
      });
    }
    App.exSubjectId = subjectId;
    App.exChapterId = chapterId;
    closeSheet('exercise-sheet');
    schedulePushSync();
    showToast('Đã lưu bài tập KaTeX ✨');
  }

  /* ---------- WEB PUSH (VAPID) & SETTINGS ---------- */
  function urlBase64ToUint8Array(base64String) {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
    const raw = atob(base64);
    const arr = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i += 1) arr[i] = raw.charCodeAt(i);
    return arr;
  }

  function arrayBufferToBase64Url(buf) {
    const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i += 1) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function keysEqual(bufA, arrB) {
    if (!bufA || !arrB) return false;
    const a = bufA instanceof Uint8Array ? bufA : new Uint8Array(bufA);
    const b = arrB instanceof Uint8Array ? arrB : new Uint8Array(arrB);
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i += 1) {
      if (a[i] !== b[i]) return false;
    }
    return true;
  }

  async function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return null;
    if (window.AyakaNative && typeof window.AyakaNative.isNativeApp === 'function') {
      navigator.serviceWorker.getRegistrations()
        .then((regs) => regs.forEach((r) => r.unregister().catch(() => {})))
        .catch(() => {});
      return null;
    }
    try {
      const hadController = Boolean(navigator.serviceWorker.controller);
      if (!swControllerListenerBound) {
        swControllerListenerBound = true;
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          if (hadController && !swReloading) {
            swReloading = true;
            showToast('Đã có bản mới — đang tải lại...', 2000);
            setTimeout(() => window.location.reload(), 350);
          }
        });
      }
      const reg = await navigator.serviceWorker.register('/sw.js', {
        scope: '/',
        updateViaCache: 'none',
      });
      App.swRegistration = reg;
      if (reg.waiting && hadController) {
        reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      }
      reg.addEventListener('updatefound', () => {
        const next = reg.installing;
        if (!next) return;
        next.addEventListener('statechange', () => {
          if (next.state === 'installed' && navigator.serviceWorker.controller) {
            next.postMessage({ type: 'SKIP_WAITING' });
          }
        });
      });
      lastSwUpdateCheck = Date.now();
      return reg;
    } catch (_e) {
      return null;
    }
  }

  function getInstalledNativeApkVersion() {
    try {
      if (window.AyakaNative && typeof window.AyakaNative.getNativeVersion === 'function') {
        const v = String(window.AyakaNative.getNativeVersion() || '').trim();
        if (/^\d+\.\d+\.\d+$/.test(v)) return v;
      }
      const m = String(navigator.userAgent || '').match(/AyakaDeskNative\/(\d+\.\d+\.\d+)/);
      return m ? m[1] : '';
    } catch {
      return '';
    }
  }

  function compareSemver(a, b) {
    const pa = String(a || '0.0.0').split('.').map((x) => parseInt(x, 10) || 0);
    const pb = String(b || '0.0.0').split('.').map((x) => parseInt(x, 10) || 0);
    for (let i = 0; i < 3; i += 1) {
      if (pa[i] !== pb[i]) return pa[i] < pb[i] ? -1 : 1;
    }
    return 0;
  }

  function isNativeApkOutdated() {
    const installed = getInstalledNativeApkVersion();
    return Boolean(installed && compareSemver(installed, LATEST_NATIVE_APK_VERSION) < 0);
  }

  function checkNativeApkUpdate() {
    const banner = $('apk-update-banner');
    const txt = $('apk-update-text');
    if (!banner) return;
    const installed = getInstalledNativeApkVersion();
    if (installed && compareSemver(installed, LATEST_NATIVE_APK_VERSION) < 0) {
      if (txt) txt.textContent = `Có AyakaDesk APK v${LATEST_NATIVE_APK_VERSION} (đang dùng v${installed})`;
      banner.hidden = false;
    } else {
      banner.hidden = true;
    }
  }

  function triggerNativeApkUpdate() {
    if (window.AyakaNative && typeof window.AyakaNative.downloadAndInstallApk === 'function') {
      const btn = $('btn-apk-update-now');
      const cardBtn = $('btn-native-apk-update');
      if (btn) { btn.disabled = true; btn.textContent = 'Đang tải...'; }
      if (cardBtn) { cardBtn.disabled = true; cardBtn.textContent = 'Đang tải...'; }
      window.AyakaNative.downloadAndInstallApk(APK_DOWNLOAD_URL);
      return;
    }
    // Older native APK without in-app installer bridge: open direct APK URL to upgrade in-place
    window.open(APK_DOWNLOAD_URL, '_blank', 'noopener,noreferrer');
    showToast('Đang mở tải AyakaDesk.apk — bấm Cài đặt để cập nhật giữ nguyên dữ liệu nha.');
  }

  async function forceCheckPwaUpdate() {
    if (isNativeApkOutdated()) {
      triggerNativeApkUpdate();
      return;
    }
    const btn = $('btn-check-pwa-update');
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Đang kiểm tra...';
    }
    try {
      if ('serviceWorker' in navigator) {
        const reg = App.swRegistration || await navigator.serviceWorker.getRegistration('/') || await registerServiceWorker();
        if (reg) {
          await reg.update().catch(() => {});
          if (reg.waiting) {
            reg.waiting.postMessage({ type: 'SKIP_WAITING' });
            return;
          }
        }
      }
      if ('caches' in window && typeof caches.keys === 'function') {
        const keys = await caches.keys();
        await Promise.all(keys.filter((k) => k.startsWith('velodesk-ayaka-pwa-')).map((k) => caches.delete(k)));
      }
      window.location.replace(`/app?_swr_reload=1&v=${Date.now()}`);
    } catch (_e) {
      window.location.replace(`/app?_swr_reload=1&v=${Date.now()}`);
    }
  }

  async function refreshSettingsSheet() {
    const pushToggle = $('toggle-web-push');
    const tgToggle = $('toggle-telegram-notif');
    const pushText = $('push-status-text');
    const tgText = $('tg-status-text');
    const verEl = $('pwa-version-label');
    if (verEl) verEl.textContent = `Phiên bản ${PWA_VERSION} · Xem có gì mới`;
    $('toggle-auto-rotate').checked = App.autoRotate;

    const isNative = Boolean(window.AyakaNative && typeof window.AyakaNative.getNotificationStatus === 'function');
    const apkCard = $('setting-apk-download-card');
    const apkDesc = $('apk-card-desc');
    const apkBtn = $('btn-native-apk-update');
    if (apkCard) apkCard.hidden = false;
    if (isNative) {
      const installedVer = getInstalledNativeApkVersion();
      const outdated = isNativeApkOutdated();
      if (apkDesc) {
        apkDesc.textContent = outdated
          ? `Nhân APK đang là v${installedVer} → Có bản mới v${LATEST_NATIVE_APK_VERSION}`
          : `Nhân APK hiện tại: v${installedVer || LATEST_NATIVE_APK_VERSION} (mới nhất)`;
      }
      if (apkBtn) apkBtn.textContent = outdated ? 'Cập nhật APK' : 'Tải lại APK';
    } else {
      if (apkDesc) apkDesc.textContent = 'Lưu album AyakaDesk tự động & nhắc lịch offline';
      if (apkBtn) apkBtn.textContent = 'Tải .apk';
    }
    const folderCard = $('setting-save-folder-card');
    if (folderCard) folderCard.hidden = isNative || !('showDirectoryPicker' in window);

    const widgetCard = $('setting-home-widget-card');
    const widgetDesc = $('widget-card-desc');
    const widgetBtn = $('btn-pin-home-widget');
    if (widgetCard) {
      const hasWidgetBridge = Boolean(
        window.AyakaNative && typeof window.AyakaNative.requestPinHomeWidget === 'function'
      );
      widgetCard.hidden = !hasWidgetBridge;
      if (hasWidgetBridge) {
        let count = 0;
        let canPin = false;
        try {
          count = Number(window.AyakaNative.getInstalledWidgetCount?.() || 0);
          canPin = Boolean(window.AyakaNative.canPinHomeWidget?.());
        } catch (_e) {}
        if (widgetDesc) {
          widgetDesc.textContent = count > 0
            ? `Đang ghim ${count} widget · 0% pin nền, tự cập nhật khi sync`
            : 'Lịch hôm nay, phòng thi & nút Ghi chú / Quét (0% pin nền)';
        }
        if (widgetBtn) {
          widgetBtn.textContent = count > 0 ? 'Ghim thêm' : (canPin ? 'Ghim ra màn' : 'Hướng dẫn');
        }
      }
    }

    const armorCard = $('setting-alarm-armor-card');
    const armorDesc = $('alarm-armor-desc');
    const exactBtn = $('btn-armor-exact');
    const batBtn = $('btn-armor-battery');
    if (armorCard) {
      const hasArmor = Boolean(window.AyakaNative && typeof window.AyakaNative.getAlarmArmorStatus === 'function');
      armorCard.hidden = !hasArmor;
      if (hasArmor) {
        try {
          const st = JSON.parse(window.AyakaNative.getAlarmArmorStatus() || '{}');
          const exactOk = Boolean(st.exactAlarmGranted);
          const batOk = Boolean(st.batteryUnrestricted);
          if (armorDesc) {
            armorDesc.textContent = (exactOk && batOk)
              ? 'Đã bảo vệ đủ: chuông thi chính xác & không bị đóng băng nền'
              : `Chuông đúng giờ: ${exactOk ? 'OK' : 'Cần bật'} · Chạy nền pin: ${batOk ? 'OK' : 'Cần bật'}`;
            armorDesc.style.color = (exactOk && batOk) ? 'var(--mint)' : '#fcd34d';
          }
          if (exactBtn) exactBtn.textContent = exactOk ? 'Chuông đúng giờ: OK' : 'Bật chuông đúng giờ';
          if (batBtn) batBtn.textContent = batOk ? 'Pin tự do: OK' : 'Tắt tối ưu pin';
        } catch (_e) {}
      }
    }

    try {
      const cfg = await apiRequest('/api/push/config');
      App.state.notificationPrefs = cfg.notificationPrefs || App.state.notificationPrefs;
      App.state.pushConfigured = Boolean(cfg.pushConfigured);
      App.state.telegramConfigured = Boolean(cfg.telegramConfigured);
      tgToggle.checked = Boolean(App.state.notificationPrefs.telegramEnabled);
      tgText.textContent = cfg.telegramConfigured
        ? 'Đang kết nối song song — bật/tắt tùy ý'
        : 'Chưa nối Telegram Bot trên PC';

      if (isNative) {
        const st = JSON.parse(window.AyakaNative.getNotificationStatus() || '{}');
        pushToggle.disabled = false;
        pushToggle.checked = Boolean(st.granted && App.state.notificationPrefs.webPushEnabled !== false);
        pushText.textContent = st.granted
          ? 'Thông báo gốc Android (kêu đúng giờ cả khi mất mạng)'
          : 'Gạt bật để cấp quyền nhắc lịch trước 30 phút';
        return;
      }

      const supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
      if (!supported) {
        pushToggle.checked = false;
        pushToggle.disabled = true;
        pushText.textContent = 'Trình duyệt chưa hỗ trợ Web Push (dùng Chrome Android).';
      } else if (!cfg.pushConfigured) {
        pushToggle.checked = false;
        pushText.textContent = 'Chưa cấu hình VAPID trên máy chủ.';
      } else {
        const reg = App.swRegistration || await registerServiceWorker();
        const sub = reg ? await reg.pushManager.getSubscription() : null;
        pushToggle.disabled = false;
        pushToggle.checked = Boolean(sub && App.state.notificationPrefs.webPushEnabled);
        pushText.textContent = sub
          ? `Đã bật trên máy này (${cfg.subscriptionCount} thiết bị)`
          : 'Gạt bật để nhận nhắc trước tiết 30 phút & sáng/tối';
      }
    } catch (_e) {}
  }

  async function handleWebPushToggle(checked) {
    const pushToggle = $('toggle-web-push');
    if (window.AyakaNative && typeof window.AyakaNative.requestNotificationPermission === 'function') {
      try {
        if (checked) {
          const ok = Boolean(window.AyakaNative.requestNotificationPermission());
          if (!ok) {
            pushToggle.checked = false;
            showToast('Cậu cấp quyền Thông báo cho Ayaka Desk trong Cài đặt Android nha.');
            return;
          }
        }
        App.state.notificationPrefs.webPushEnabled = checked;
        await apiRequest('/api/push/prefs', { method: 'POST', body: { webPushEnabled: checked } }).catch(() => {});
        syncNativeAlarms();
        showToast(checked ? 'Đã bật nhắc lịch gốc trên Android ✨' : 'Đã tắt nhắc lịch trên máy này.');
        refreshSettingsSheet();
      } catch (err) {
        pushToggle.checked = !checked;
        showToast(err.message || 'Không đổi được trạng thái thông báo.');
      }
      return;
    }
    try {
      const reg = App.swRegistration || await registerServiceWorker();
      if (!reg || !('PushManager' in window)) {
        pushToggle.checked = false;
        showToast('Trình duyệt không hỗ trợ Web Push.');
        return;
      }
      if (checked) {
        if (Notification.permission === 'denied') {
          pushToggle.checked = false;
          showToast('Chrome đang chặn thông báo — vào Cài đặt trang web để cho phép Thông báo nha.');
          return;
        }
        const cfg = await apiRequest('/api/push/config');
        if (!cfg.pushConfigured || !cfg.vapidPublicKey) {
          pushToggle.checked = false;
          showToast('Chưa cấu hình VAPID trên máy chủ.');
          return;
        }
        const perm = await Notification.requestPermission();
        if (perm !== 'granted') {
          pushToggle.checked = false;
          showToast('Cậu cần cấp quyền Thông báo cho Chrome nha.');
          return;
        }
        const activeReg = await Promise.race([
          navigator.serviceWorker.ready,
          new Promise((resolve) => setTimeout(() => resolve(reg), 6000)),
        ]);
        const expectedKey = urlBase64ToUint8Array(cfg.vapidPublicKey);
        let sub = await activeReg.pushManager.getSubscription();
        if (sub) {
          const existingKey = sub.options && sub.options.applicationServerKey;
          const jsonCheck = typeof sub.toJSON === 'function' ? sub.toJSON() : null;
          const hasKeys = Boolean(jsonCheck && jsonCheck.keys && jsonCheck.keys.p256dh && jsonCheck.keys.auth);
          if (!hasKeys || (existingKey && !keysEqual(existingKey, expectedKey))) {
            await sub.unsubscribe().catch(() => {});
            sub = null;
          }
        }
        if (!sub) {
          sub = await activeReg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: expectedKey,
          });
        }
        const rawJson = typeof sub.toJSON === 'function' ? sub.toJSON() : {};
        const p256dh = (rawJson.keys && rawJson.keys.p256dh)
          || (typeof sub.getKey === 'function' && sub.getKey('p256dh') ? arrayBufferToBase64Url(sub.getKey('p256dh')) : '');
        const auth = (rawJson.keys && rawJson.keys.auth)
          || (typeof sub.getKey === 'function' && sub.getKey('auth') ? arrayBufferToBase64Url(sub.getKey('auth')) : '');
        if (!p256dh || !auth) {
          throw new Error('Không lấy được khóa Push từ trình duyệt — thử tải lại trang nha.');
        }
        await apiRequest('/api/push/subscribe', {
          method: 'POST',
          body: {
            subscription: {
              endpoint: sub.endpoint,
              keys: { p256dh, auth },
            },
            deviceLabel: navigator.userAgent.slice(0, 60),
          },
        });
        showToast('Đã bật thông báo nền Ayaka ✨');
      } else {
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          await apiRequest('/api/push/unsubscribe', {
            method: 'POST',
            body: { endpoint: sub.endpoint },
          }).catch(() => {});
          await sub.unsubscribe().catch(() => {});
        }
        await apiRequest('/api/push/prefs', {
          method: 'POST',
          body: { webPushEnabled: false },
        });
        showToast('Đã tắt thông báo nền trên máy này.');
      }
      refreshSettingsSheet();
    } catch (err) {
      pushToggle.checked = !checked;
      showToast(err.message || 'Không đổi được trạng thái thông báo.');
    }
  }

  /* ---------- Remote PC Spotify Control & Quick Drop ---------- */
  function renderPcSpotifyBar() {
    const bar = $('pc-spotify-bar');
    if (!bar) return;
    const pm = App.state.pcMedia;
    if (!pm || !pm.found || !pm.track) {
      bar.hidden = true;
      return;
    }
    bar.hidden = false;
    $('pc-sp-track').textContent = pm.track;
    $('pc-sp-artist').textContent = pm.artist || (pm.source ? `${pm.source} PC` : 'PC Media');
    const icoPlay = $('sp-ico-play');
    const icoPause = $('sp-ico-pause');
    if (icoPlay) icoPlay.hidden = Boolean(pm.isPlaying);
    if (icoPause) icoPause.hidden = !pm.isPlaying;
    $('pc-sp-vol-label').textContent = pm.muted ? 'Mute' : `${Math.round(Number(pm.volumePct ?? 100))}%`;
    const eq = $('pc-sp-eq');
    if (eq) eq.classList.toggle('playing', Boolean(pm.isPlaying));
    const fill = $('pc-sp-progress-fill');
    if (fill) {
      const dur = Number(pm.durationMs) || 0;
      const pos = Number(pm.positionMs) || 0;
      const pct = dur > 0 ? Math.max(0, Math.min(100, (pos / dur) * 100)) : 0;
      fill.style.width = `${pct.toFixed(1)}%`;
    }
  }

  async function sendRemoteMedia(action) {
    const pm = App.state.pcMedia;
    if (pm) {
      if (action === 'playpause') pm.isPlaying = !pm.isPlaying;
      else if (action === 'vol_up') { pm.volumePct = Math.min(100, (Number(pm.volumePct) || 0) + 10); pm.muted = false; }
      else if (action === 'vol_down') { pm.volumePct = Math.max(0, (Number(pm.volumePct) || 0) - 10); }
      renderPcSpotifyBar();
    }
    try {
      const res = await apiRequest('/api/remote-media/command', {
        method: 'POST',
        body: { action },
      });
      if (res && res.pcMedia) {
        App.state.pcMedia = res.pcMedia;
        renderPcSpotifyBar();
      }
      if (Number(res?.updatedAt) > 0) App.lastServerUpdatedAt = Number(res.updatedAt);
    } catch (err) {
      showToast(err.message || 'Chưa gửi được lệnh Spotify tới PC.');
    }
  }

  function readSeenDropIds() {
    try {
      return new Set(JSON.parse(localStorage.getItem(SEEN_DROP_STORAGE) || '[]'));
    } catch {
      return new Set();
    }
  }

  function markDropsSeen(ids) {
    try {
      const set = readSeenDropIds();
      for (const id of ids) if (id) set.add(id);
      localStorage.setItem(SEEN_DROP_STORAGE, JSON.stringify([...set].slice(-60)));
    } catch {}
    const dot = $('drop-unread-dot');
    if (dot) dot.hidden = true;
  }

  function updateDropUnreadDot() {
    const dot = $('drop-unread-dot');
    if (!dot) return;
    const seen = readSeenDropIds();
    const hasUnread = (App.state.quickDrops || []).some((d) => d && d.sender === 'pc' && !seen.has(d.id));
    dot.hidden = !hasUnread;
  }

  function fmtBytesShort(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  }

  function fileToBase64Async(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => {
        const s = String(r.result || '');
        const idx = s.indexOf(',');
        resolve(idx >= 0 ? s.slice(idx + 1) : s);
      };
      r.onerror = () => reject(new Error('Không đọc được file.'));
      r.readAsDataURL(file);
    });
  }

  async function sendDropToPc({ text = '', url = '', file = null, intent = '' } = {}) {
    const payload = {
      sender: 'mobile',
      text: String(text || '').trim(),
      url: String(url || '').trim(),
      intent: String(intent || '').trim(),
    };
    if (file) {
      if (file.size > 25 * 1024 * 1024) {
        throw new Error('File vượt quá 25 MB (giới hạn Quick Drop).');
      }
      payload.fileName = file.name || `shared_${Date.now()}.bin`;
      payload.mimeType = file.type || 'application/octet-stream';
      payload.dataBase64 = await fileToBase64Async(file);
    }
    const res = await apiRequest('/api/drop', { method: 'POST', body: payload });
    if (Array.isArray(res?.items)) App.state.quickDrops = res.items;
    if (Number(res?.updatedAt) > 0) App.lastServerUpdatedAt = Number(res.updatedAt);
    renderDropList();
    showToast(intent === 'pc_wallpaper' ? 'Đã gửi & đặt nền Sân khấu Nhạc PC ✨' : 'Đã gửi sang máy tính rồi nè ✨');
    return res;
  }

  async function canvasToWallpaperBlob(canvas) {
    if (!canvas || !canvas.width) return null;
    for (const q of [0.95, 0.90, 0.82]) {
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', q));
      if (blob && blob.size <= 12 * 1024 * 1024) return blob;
    }
    return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88));
  }

  function renderDropList() {
    const host = $('drop-list');
    if (!host) return;
    host.textContent = '';
    const items = Array.isArray(App.state.quickDrops) ? App.state.quickDrops : [];
    if (!items.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-box';
      empty.textContent = 'Chưa có mục nào. Dán link hoặc chọn ảnh gốc bên trên để bắn thẳng qua PC nha!';
      host.appendChild(empty);
      return;
    }
    for (const item of items) {
      const card = document.createElement('div');
      card.className = 'drop-card';
      const head = document.createElement('div');
      head.className = 'drop-card-head';
      const who = document.createElement('span');
      who.className = 'drop-card-sender';
      if (item.sender === 'pc') {
        who.appendChild(createSvgIcon([
          ['rect', { x: 2, y: 4, width: 20, height: 13, rx: 2 }],
          ['line', { x1: 8, x2: 16, y1: 20, y2: 20 }],
          ['line', { x1: 12, x2: 12, y1: 17, y2: 20 }],
        ], 'ico ico-sm'));
        who.appendChild(document.createTextNode('Từ máy tính'));
      } else {
        who.appendChild(createSvgIcon([
          ['rect', { x: 6, y: 2, width: 12, height: 20, rx: 2 }],
          ['line', { x1: 12, x2: 12.01, y1: 18, y2: 18 }],
        ], 'ico ico-sm'));
        who.appendChild(document.createTextNode('Từ điện thoại'));
      }
      const tm = document.createElement('span');
      tm.textContent = item.hasFile
        ? `${fmtBytesShort(item.byteSize)} · ${new Date(item.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`
        : new Date(item.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      head.append(who, tm);
      card.appendChild(head);

      const body = document.createElement('div');
      body.className = 'drop-card-text';
      body.textContent = item.hasFile
        ? `${item.fileName}${item.text ? `\n${item.text}` : ''}`
        : (item.text || item.url || '');
      card.appendChild(body);

      const actions = document.createElement('div');
      actions.className = 'drop-card-actions';
      if (item.text || item.url) {
        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'pill-btn btn-xs';
        copyBtn.textContent = 'Copy';
        copyBtn.addEventListener('click', async () => {
          try {
            await navigator.clipboard.writeText(item.text || item.url);
            showToast('Đã copy vào bộ nhớ tạm ✨');
          } catch {
            showToast('Không copy được.');
          }
        });
        actions.appendChild(copyBtn);
      }
      if (item.url) {
        const openA = document.createElement('a');
        openA.className = 'pill-btn btn-xs';
        openA.href = item.url;
        openA.target = '_blank';
        openA.rel = 'noopener noreferrer';
        openA.style.textDecoration = 'none';
        openA.textContent = 'Mở link ↗';
        actions.appendChild(openA);
      }
      if (item.hasFile) {
        const saveBtn = document.createElement('button');
        saveBtn.type = 'button';
        saveBtn.className = 'btn-primary btn-xs';
        saveBtn.textContent = 'Lưu về máy';
        saveBtn.addEventListener('click', async () => {
          saveBtn.disabled = true;
          try {
            const resp = await fetch(`${getApiBase()}/api/drop/${encodeURIComponent(item.id)}/file`, {
              headers: { authorization: `Bearer ${App.syncKey}` },
            });
            if (!resp.ok) throw new Error('Không tải được file.');
            const blob = await resp.blob();
            if (window.AyakaSharePublish && item.kind === 'image') {
              await window.AyakaSharePublish.savePngBlob(blob, item.fileName || `pc_${item.id}.png`);
              showToast('Đã lưu ảnh gốc vào album AyakaDesk ✨');
            } else {
              const u = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = u;
              a.download = item.fileName || 'drop.bin';
              document.body.appendChild(a);
              a.click();
              a.remove();
              setTimeout(() => URL.revokeObjectURL(u), 2000);
              showToast('Đã tải file xuống máy.');
            }
          } catch (err) {
            showToast(err.message || 'Lỗi tải file.');
          } finally {
            saveBtn.disabled = false;
          }
        });
        actions.appendChild(saveBtn);
      }
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'link-btn danger';
      delBtn.textContent = 'Xóa';
      delBtn.addEventListener('click', async () => {
        try {
          const res = await apiRequest('/api/drop/delete', { method: 'POST', body: { id: item.id } });
          if (Array.isArray(res?.items)) App.state.quickDrops = res.items;
          if (Number(res?.updatedAt) > 0) App.lastServerUpdatedAt = Number(res.updatedAt);
          renderDropList();
        } catch (err) {
          showToast(err.message || 'Không xóa được.');
        }
      });
      actions.appendChild(delBtn);
      card.appendChild(actions);
      host.appendChild(card);
    }
  }

  function openDropSheet() {
    openSheet('drop-sheet');
    markDropsSeen((App.state.quickDrops || []).map((d) => d.id));
    renderDropList();
  }

  function renderNavBadges() {
    const pendingCount = (App.state.tasks || []).filter((t) => t && !t.done).length;
    const taskBadge = $('nav-badge-tasks');
    if (taskBadge) {
      taskBadge.hidden = pendingCount === 0;
      taskBadge.textContent = pendingCount > 99 ? '99+' : String(pendingCount);
    }
    const calDot = $('nav-dot-calendar');
    if (calDot) {
      const exams = globalThis.SoraNaturalLanguage
        ? globalThis.SoraNaturalLanguage.collectUpcomingExams(App.state.events || [], fmtDate(new Date()))
        : [];
      const urgent = exams.some((ex) => Number(ex.daysLeft) <= 3);
      calDot.hidden = !urgent;
    }
  }

  /* ---------- Render Orchestrator ---------- */
  function renderAll() {
    renderLobbyHud();
    renderPcSpotifyBar();
    renderNavBadges();
    updateDropUnreadDot();
    if (App.drawerOpen) {
      renderChatHistory();
      renderDrawerBatch();
    }
    if (App.activeTab === 'calendar') renderCalendarTab();
    if (App.activeTab === 'tasks') renderTasksTab();
    if (App.activeTab === 'exercises') renderExercisesTab();
    if (!$('ocr-sheet').hidden) renderOcrCards();
    if (!$('drop-sheet')?.hidden) renderDropList();
  }

  function stopTimers() {
    clearInterval(App.refreshTimer);
    clearInterval(App.rotateTimer);
    clearInterval(App.hudTimer);
    clearTimeout(App.syncDebounceTimer);
    clearTimeout(App.bubbleTimer);
    clearTimeout(App.pulseTimer);
    App.refreshTimer = null;
    App.rotateTimer = null;
    App.hudTimer = null;
    App.syncDebounceTimer = null;
    App.bubbleTimer = null;
    App.pulseTimer = null;
  }

  function startTimers() {
    stopTimers();
    App.refreshTimer = setInterval(() => {
      if (!document.hidden && App.syncKey) pullState(true);
    }, REFRESH_MS);

    App.rotateTimer = setInterval(() => {
      if (!App.autoRotate || document.hidden || App.activeTab !== 'lobby' || App.drawerOpen || App.sendingChat) return;
      const inp = $('lobby-chat-input');
      if (inp && document.activeElement === inp) return;
      applyScene(App.sceneIndex + 1, { persist: true });
    }, AUTO_ROTATE_MS);

    App.hudTimer = setInterval(renderLobbyHud, 30000);
  }

  function enterApp() {
    $('login-gate').hidden = true;
    $('app-shell').hidden = false;
    loadCachedState();
    try {
      App.dirtySync = localStorage.getItem(DIRTY_SYNC_STORAGE) === '1';
    } catch (_e) {}
    applyScene(App.sceneIndex, { persist: false });
    setZenMode(App.zenMode, { persist: false });
    renderAll();
    try { window.AyakaNative?.markAppInteractive?.(); } catch (_e) {}
    setTimeout(preloadScenes, 1800);
    const intro = globalThis.AyakaPersona
      ? globalThis.AyakaPersona.lobbyIdleLine(new Date().getHours(), Date.now())
      : 'Ayaka đây nè! Hôm nay cậu cần tớ ghi chú hay xem lịch gì không?';
    showBubble(intro, { mood: 'calm', durationMs: 8500 });
    startTimers();
    mergeWidgetCompletedTasks();
    if (App.dirtySync) {
      pushSync().then(() => pullState(true));
    } else {
      pullState(true);
    }
    registerServiceWorker();
    checkNativeApkUpdate();
    if (window.location.hash === '#drop') openDropSheet();
    window.AyakaSharePublish?.checkIncomingShare();
    consumeNativeWidgetAction();
    scheduleWhatsNewAutoShow();
  }

  /* ---------- What's New Showcase (Kiểu A, v3.7.1) ---------- */
  const MOBILE_RELEASES = [
    {
      version: '3.8.0',
      title: 'Có gì mới ở v3.8.0',
      items: [
        {
          icon: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
          title: 'Đếm ngược giờ thi trực tiếp ngoài màn hình khóa',
          tag: 'BÁO THI',
          desc: '45 phút trước giờ thi (30 phút trước tiết học) hiện thẻ đếm ngược từng giây kèm số phòng [B1.04] và nút “Đã vào phòng” để tắt gọn.',
          action: 'alarm_armor',
          actionLabel: 'Kiểm tra Chuông →',
        },
        {
          icon: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
          title: 'AirDrop 25 MB & 1 chạm gắn Ô gạt OriginOS',
          tag: 'AIRDROP',
          desc: 'Nâng giới hạn gửi ảnh/file gấp 5 lần lên 25 MB. Từ PC chỉ cần Copy file/ảnh rồi nhấn Alt+Shift+D hoặc chuột phải trong Explorer để bắn thẳng sang máy.',
          action: 'drop',
          actionLabel: 'Mở AirDrop →',
        },
        {
          icon: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/></svg>',
          title: 'Đăng ảnh Web 4K & Thẻ 3D Holographic',
          tag: 'GALLERY',
          desc: 'Ảnh làm nét đăng lên gkietsosad.pages.dev giữ trọn độ nét 4K tới 4.8 MB không bị bóp mờ, thẻ ghim có hiệu ứng ánh kim 3D.',
          action: 'upscale',
          actionLabel: 'Mở Làm nét HD →',
        },
      ],
    },
    {
      version: '3.7.1',
      title: 'Bảng giới thiệu tính năng mới',
      items: [
        {
          icon: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/></svg>',
          title: 'Bảng giới thiệu tính năng mới mỗi lần lên đời',
          tag: 'MỚI',
          desc: 'Tự trượt nhẹ 1 lần sau khi cập nhật (vuốt xuống để đóng ngay). Xem lại bất cứ lúc nào tại mục Cập nhật ứng dụng trong Cài đặt.',
          action: 'settings',
          actionLabel: 'Mở Cài đặt →',
        },
        {
          icon: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 2 3 14h7l-1 8 10-12h-7l1-8z"/></svg>',
          title: 'Mở sảnh tức thì < 0.2s & Đặt nền Nhạc PC 1 chạm',
          tag: 'TỐC ĐỘ',
          desc: 'Vào app ngay lập tức kể cả khi 4G yếu; sau khi làm nét ảnh có ngay nút đẩy thẳng sang làm hình nền Sân khấu Nhạc trên PC.',
          action: 'upscale',
          actionLabel: 'Mở Làm nét HD →',
        },
        {
          icon: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="8" height="8" x="3" y="3" rx="2"/><rect width="8" height="8" x="13" y="3" rx="2"/><rect width="18" height="8" x="3" y="13" rx="2"/></svg>',
          title: 'Widget 4×3 cuộn tick việc & Ô gạt nhanh OriginOS',
          tag: 'TIỆN ÍCH',
          desc: 'Kéo dài dọc widget ngoài màn hình chính lên 4×3 để cuộn lịch và tick xong việc trực tiếp; kéo thanh trạng thái iQOO thêm ô “Gửi sang PC”.',
          action: 'widget',
          actionLabel: 'Ghim Widget →',
        },
        {
          icon: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
          title: 'Giáp bảo vệ Chuông Thi Chuẩn Xác trên OriginOS',
          tag: 'BÁO THI',
          desc: 'Giữ chuông nhắc giờ thi kêu đúng từng giây, không bị hệ thống pin đóng băng ngầm.',
          action: 'alarm_armor',
          actionLabel: 'Kiểm tra Chuông →',
        },
      ],
    },
    {
      version: '3.7.0',
      title: 'Đồng bộ Gzip & Lối tắt nhanh',
      items: [
        {
          icon: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>',
          title: 'Nén Gzip trước khi mã hóa AES-GCM',
          tag: 'CLOUD',
          desc: 'Nhẹ băng thông 4G hơn 60–80% và tự dọn lịch sử xóa cũ sau 14 ngày.',
        },
        {
          icon: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/></svg>',
          title: 'Lối tắt nhấn giữ biểu tượng App',
          tag: 'LỐI TẮT',
          desc: 'Nhấn giữ icon AyakaDesk ngoài màn hình chính để mở thẳng Quét đề, Làm nét HD, Gửi sang PC hoặc Ghi chú.',
        },
      ],
    },
    {
      version: '3.6.6',
      title: 'Widget iQOO Z11 & Cắt khung ảnh',
      items: [
        {
          icon: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="18" height="14" x="3" y="5" rx="2"/><path d="M3 10h18"/></svg>',
          title: 'Widget 4×2 chuẩn OriginOS & Huy hiệu phòng thi',
          tag: 'WIDGET',
          desc: 'Tự bung khít 4 cột trên màn hình iQOO Z11 và ghim riêng phòng thi [B1.04] không bị cắt chữ.',
          action: 'widget',
          actionLabel: 'Ghim Widget →',
        },
        {
          icon: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 2v14a2 2 0 0 0 2 2h14"/><path d="M18 22V8a2 2 0 0 0-2-2H2"/></svg>',
          title: 'Cắt khung 8 góc trước khi đăng Web',
          tag: 'GALLERY',
          desc: 'Cắt ảnh tỉ lệ 16:10 khít thẻ trước khi đăng lên gkietsosad.pages.dev.',
          action: 'upscale',
          actionLabel: 'Mở Làm nét HD →',
        },
      ],
    },
  ];

  function renderWhatsNewSheet(ver = CURRENT_APP_VER) {
    const rel = MOBILE_RELEASES.find((r) => r.version === ver) || MOBILE_RELEASES[0];
    const titleEl = $('wn-sheet-title');
    const subEl = $('wn-sheet-sub');
    if (titleEl) titleEl.textContent = rel.title;
    if (subEl) subEl.textContent = `AyakaDesk v${rel.version} · Tính năng nổi bật`;

    const tabsEl = $('wn-version-tabs');
    if (tabsEl) {
      tabsEl.innerHTML = '';
      MOBILE_RELEASES.forEach((r) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = `math-chip${r.version === rel.version ? ' active' : ''}`;
        chip.dataset.wnVer = r.version;
        chip.textContent = `v${r.version}`;
        tabsEl.appendChild(chip);
      });
    }

    const listEl = $('wn-cards-list');
    if (listEl) {
      listEl.innerHTML = '';
      rel.items.forEach((item) => {
        const card = document.createElement('div');
        card.className = 'wn-feature-card';

        const ico = document.createElement('div');
        ico.className = 'wn-feature-ico';
        ico.innerHTML = item.icon;
        card.appendChild(ico);

        const body = document.createElement('div');
        body.className = 'wn-feature-body';

        const top = document.createElement('div');
        top.className = 'wn-feature-top';
        const t = document.createElement('span');
        t.className = 'wn-feature-title';
        t.textContent = item.title;
        const tag = document.createElement('span');
        tag.className = 'wn-feature-tag';
        tag.textContent = item.tag;
        top.appendChild(t);
        top.appendChild(tag);
        body.appendChild(top);

        const desc = document.createElement('div');
        desc.className = 'wn-feature-desc';
        desc.textContent = item.desc;
        body.appendChild(desc);

        if (item.action && item.actionLabel) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'pill-btn btn-xs wn-feature-btn';
          btn.dataset.wnAction = item.action;
          btn.textContent = item.actionLabel;
          body.appendChild(btn);
        }

        card.appendChild(body);
        listEl.appendChild(card);
      });
    }
  }

  function openWhatsNewSheet(ver = CURRENT_APP_VER) {
    renderWhatsNewSheet(ver);
    openSheet('whats-new-sheet');
  }

  function handleWhatsNewAction(action) {
    closeSheet('whats-new-sheet');
    if (action === 'upscale') {
      openUpscaleSheet();
    } else if (action === 'drop') {
      openDropSheet();
    } else if (action === 'ocr') {
      openOcrSheet();
    } else if (action === 'settings') {
      refreshSettingsSheet();
      openSheet('settings-sheet');
    } else if (action === 'widget') {
      if (window.AyakaNative && typeof window.AyakaNative.requestPinHomeWidget === 'function') {
        try {
          window.AyakaNative.requestPinHomeWidget();
          showToast('Đã gửi yêu cầu ghim Widget ra màn hình chính.');
        } catch (_e) {
          refreshSettingsSheet();
          openSheet('settings-sheet');
        }
      } else {
        refreshSettingsSheet();
        openSheet('settings-sheet');
      }
    } else if (action === 'alarm_armor') {
      refreshSettingsSheet();
      openSheet('settings-sheet');
      setTimeout(() => {
        $('setting-alarm-armor-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 120);
    }
  }

  function scheduleWhatsNewAutoShow() {
    let lastSeen = '';
    try {
      lastSeen = localStorage.getItem(WHATS_NEW_VER_STORAGE) || '';
    } catch (_e) {
      return;
    }
    if (lastSeen === CURRENT_APP_VER) return;
    setTimeout(() => {
      if (document.querySelector('.sheet-overlay:not([hidden])')) return;
      const drawer = $('chat-drawer');
      if (drawer && !drawer.hidden) return;
      try { localStorage.setItem(WHATS_NEW_VER_STORAGE, CURRENT_APP_VER); } catch (_e) {}
      openWhatsNewSheet(CURRENT_APP_VER);
    }, 700);
  }

  /* ---------- Event Wiring (Zero Inline Handlers, Strict CSP) ---------- */
  function bindEvents() {
    // Login Gate
    $('login-key-toggle').addEventListener('click', () => {
      const inp = $('login-key-input');
      inp.type = inp.type === 'password' ? 'text' : 'password';
    });

    $('login-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const key = $('login-key-input').value.trim();
      const customUrl = $('login-url-input').value.trim();
      const errEl = $('login-error');
      const submitBtn = $('login-submit');
      errEl.hidden = true;
      if (!key) return;
      submitBtn.disabled = true;
      submitBtn.textContent = 'Đang kết nối...';
      try {
        const data = await apiRequest('/api/state?persona=ayaka', {}, key, customUrl || window.location.origin);
        App.syncKey = key;
        App.baseUrl = customUrl || '';
        localStorage.setItem(SYNC_KEY_STORAGE, key);
        if (customUrl) localStorage.setItem(BASE_URL_STORAGE, customUrl);
        else localStorage.removeItem(BASE_URL_STORAGE);
        applySnapshot(data);
        try { localStorage.setItem(WHATS_NEW_VER_STORAGE, CURRENT_APP_VER); } catch (_e) {}
        enterApp();
      } catch (err) {
        errEl.textContent = err.message || 'Khóa đồng bộ chưa đúng hoặc chưa kết nối được.';
        errEl.hidden = false;
      } finally {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Kết nối với Ayaka';
      }
    });

    // Bottom Navigation
    document.querySelectorAll('.nav-btn[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });
    $('nav-btn-ocr').addEventListener('click', openOcrSheet);

    // Lobby controls
    $('btn-hud-clock')?.addEventListener('click', () => switchTab('calendar'));
    $('hud-next-pill')?.addEventListener('click', () => switchTab('calendar'));
    $('btn-scene-cycle').addEventListener('click', () => applyScene(App.sceneIndex + 1, { persist: true }));
    $('btn-zen-toggle')?.addEventListener('click', () => setZenMode(!App.zenMode));
    $('btn-hotspot-pulse').addEventListener('click', () => triggerHotspotPulse(3800));
    $('btn-open-settings').addEventListener('click', () => {
      openSheet('settings-sheet');
      refreshSettingsSheet();
    });
    $('bubble-close').addEventListener('click', () => { $('ayaka-bubble').hidden = true; });
    $('ayaka-bubble-action').addEventListener('click', () => {
      if (App.bubbleActionKind === 'calendar') switchTab('calendar');
      else toggleDrawer(true);
    });
    $('btn-toggle-drawer').addEventListener('click', () => toggleDrawer());
    $('btn-close-drawer').addEventListener('click', () => toggleDrawer(false));
    $('btn-lobby-camera').addEventListener('click', openOcrSheet);
    $('btn-drawer-ocr').addEventListener('click', openOcrSheet);
    $('chip-open-ocr').addEventListener('click', openOcrSheet);
    $('chip-open-upscale').addEventListener('click', openUpscaleSheet);
    $('btn-open-drop')?.addEventListener('click', openDropSheet);
    $('chip-open-drop')?.addEventListener('click', openDropSheet);
    $('btn-sp-prev')?.addEventListener('click', () => sendRemoteMedia('prev'));
    $('btn-sp-play')?.addEventListener('click', () => sendRemoteMedia('playpause'));
    $('btn-sp-next')?.addEventListener('click', () => sendRemoteMedia('next'));
    $('btn-sp-voldown')?.addEventListener('click', () => sendRemoteMedia('vol_down'));
    $('btn-sp-volup')?.addEventListener('click', () => sendRemoteMedia('vol_up'));

    $('btn-drop-paste')?.addEventListener('click', async () => {
      try {
        const txt = await navigator.clipboard.readText();
        if (txt) $('drop-text-input').value = txt.slice(0, 2000);
        else showToast('Clipboard đang trống.');
      } catch {
        showToast('Nhấn giữ ô nhập để dán thủ công nha.');
      }
    });
    $('drop-file-input')?.addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!f) return;
      App.pendingDropFile = f;
      const el = $('drop-picked-file');
      if (el) {
        el.textContent = `Đã chọn: ${f.name} (${fmtBytesShort(f.size)})`;
        el.hidden = false;
      }
      const wpBtn = $('btn-drop-set-pc-bg');
      if (wpBtn) wpBtn.hidden = !/^(image|video)\//i.test(f.type || '');
    });
    $('btn-drop-set-pc-bg')?.addEventListener('click', async () => {
      const file = App.pendingDropFile;
      if (!file) return;
      const btn = $('btn-drop-set-pc-bg');
      btn.disabled = true;
      try {
        await sendDropToPc({ file, text: 'Đặt làm nền Sân khấu Nhạc PC', intent: 'pc_wallpaper' });
        App.pendingDropFile = null;
        btn.hidden = true;
        const el = $('drop-picked-file');
        if (el) { el.hidden = true; el.textContent = ''; }
      } catch (err) {
        showToast(err.message || 'Không gửi được nền sang PC.');
      } finally {
        btn.disabled = false;
      }
    });
    $('btn-upscale-set-pc-bg')?.addEventListener('click', async () => {
      const canvas = $('upscale-after-canvas');
      if (!canvas || !canvas.width) {
        showToast('Chưa có ảnh đã tăng cường.');
        return;
      }
      const btn = $('btn-upscale-set-pc-bg');
      btn.disabled = true;
      try {
        const blob = await canvasToWallpaperBlob(canvas);
        if (!blob) throw new Error('Không xuất được ảnh nền.');
        const ext = blob.type === 'image/webp' ? 'webp' : 'jpg';
        const baseName = (App.upscale.file?.name || 'ayaka-hd').replace(/\.[^.]+$/, '');
        const wpFile = new File([blob], `${baseName}-pc-stage.${ext}`, { type: blob.type });
        await sendDropToPc({ file: wpFile, text: 'Đặt làm nền Sân khấu Nhạc PC', intent: 'pc_wallpaper' });
      } catch (err) {
        showToast(err.message || 'Chưa đặt được nền PC.');
      } finally {
        btn.disabled = false;
      }
    });
    $('drop-send-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = $('btn-drop-send');
      const text = $('drop-text-input').value.trim();
      const file = App.pendingDropFile;
      if (!text && !file) {
        showToast('Nhập chữ/link hoặc chọn file trước nha.');
        return;
      }
      if (btn) btn.disabled = true;
      try {
        await sendDropToPc({ text, file });
        $('drop-text-input').value = '';
        App.pendingDropFile = null;
        const el = $('drop-picked-file');
        if (el) { el.hidden = true; el.textContent = ''; }
        const wpBtn = $('btn-drop-set-pc-bg');
        if (wpBtn) wpBtn.hidden = true;
      } catch (err) {
        showToast(err.message || 'Gửi thất bại.');
      } finally {
        if (btn) btn.disabled = false;
      }
    });
    $('btn-drop-clear-all')?.addEventListener('click', async () => {
      try {
        const res = await apiRequest('/api/drop/delete', { method: 'POST', body: { all: true } });
        App.state.quickDrops = res?.items || [];
        renderDropList();
        showToast('Đã dọn sạch hộp AirDrop.');
      } catch (err) {
        showToast(err.message || 'Không dọn được.');
      }
    });
    $('btn-ocr-to-upscale').addEventListener('click', () => {
      closeSheet('ocr-sheet');
      openUpscaleSheet();
      if (App.lastPickedOcrFile) {
        handleUpscaleFilePicked(App.lastPickedOcrFile);
      }
    });

    // Cloud 24/7 Upscaler events
    $('upscale-file-input').addEventListener('change', (e) => {
      const list = e.target.files ? [...e.target.files] : [];
      e.target.value = '';
      if (!list.length) return;
      if (list.length > 1 && window.AyakaSharePublish?.runCapCutBatch) {
        window.AyakaSharePublish.runCapCutBatch(list);
      } else {
        const box = $('upscale-batch-box');
        if (box) box.hidden = true;
        handleUpscaleFilePicked(list[0]);
      }
    });
    $('btn-upscale-pick-new').addEventListener('click', () => $('upscale-file-input').click());
    document.addEventListener('paste', (e) => {
      const sheet = $('upscale-sheet');
      if (!sheet || sheet.hidden) return;
      const items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      for (const item of items) {
        if (item.type && item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) {
            e.preventDefault();
            handleUpscaleFilePicked(f);
            break;
          }
        }
      }
    });
    $('btn-run-upscale').addEventListener('click', runCloudUpscale);
    $('upscale-strength-slider').addEventListener('input', (e) => {
      App.upscale.strength = Number(e.target.value) || 95;
      $('upscale-strength-val').textContent = `${App.upscale.strength}%`;
      renderUpscaleComposite();
    });
    $('btn-upscale-download').addEventListener('click', downloadUpscaledImage);
    $('btn-upscale-publish')?.addEventListener('click', () => {
      const canvas = $('upscale-after-canvas');
      if (!canvas || !canvas.width) {
        showToast('Chưa có ảnh đã tăng cường để đăng.');
        return;
      }
      window.AyakaSharePublish?.openPublisherFromCanvas(
        canvas,
        App.upscale.file?.name || 'ayaka-hd.png',
        {
          alreadySaved: Boolean(App.upscale.savedToVault),
          savePngBlob: exportUpscalePngBlob,
        }
      );
    });
    $('btn-upscale-share').addEventListener('click', shareUpscaledImage);
    $('btn-save-hf-token').addEventListener('click', saveHfTokenFromUi);
    $('btn-clear-hf-token').addEventListener('click', clearHfTokenFromUi);

    // Pointer / Touch drag for Before/After comparison split handle
    const cmpBox = $('upscale-compare-box');
    let draggingSplit = false;
    const setSplitFromClientX = (clientX) => {
      const rect = cmpBox.getBoundingClientRect();
      if (!rect.width) return;
      const pct = Math.max(2, Math.min(98, ((clientX - rect.left) / rect.width) * 100));
      cmpBox.style.setProperty('--split', `${pct.toFixed(1)}%`);
    };
    cmpBox.addEventListener('pointerdown', (e) => {
      draggingSplit = true;
      if (cmpBox.setPointerCapture) cmpBox.setPointerCapture(e.pointerId);
      setSplitFromClientX(e.clientX);
    });
    cmpBox.addEventListener('pointermove', (e) => {
      if (!draggingSplit) return;
      setSplitFromClientX(e.clientX);
    });
    cmpBox.addEventListener('pointerup', () => { draggingSplit = false; });
    cmpBox.addEventListener('pointercancel', () => { draggingSplit = false; });

    document.querySelectorAll('.q-chip[data-prompt]').forEach((chip) => {
      chip.addEventListener('click', () => sendChat(chip.dataset.prompt));
    });

    $('lobby-chat-form').addEventListener('submit', (e) => {
      e.preventDefault();
      sendChat($('lobby-chat-input').value);
    });

    // Subtle pointer parallax on portrait stage
    const stage = $('ayaka-stage');
    stage.addEventListener('pointermove', (e) => {
      const rect = stage.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      const para = $('ayaka-parallax');
      para.style.setProperty('--px', `${(-nx * 5).toFixed(1)}px`);
      para.style.setProperty('--py', `${(-ny * 4).toFixed(1)}px`);
    });

    // Calendar tab
    $('btn-cal-today').addEventListener('click', () => {
      App.weekOffset = 0;
      App.selectedDate = fmtDate(new Date());
      renderCalendarTab();
    });
    $('btn-week-prev').addEventListener('click', () => { App.weekOffset -= 1; renderCalendarTab(); });
    $('btn-week-next').addEventListener('click', () => { App.weekOffset += 1; renderCalendarTab(); });
    $('btn-add-event').addEventListener('click', () => openEventEditor(null));
    $('btn-radar-scan').addEventListener('click', openOcrSheet);
    $('ev-allday').addEventListener('change', (e) => { $('ev-time-row').hidden = e.target.checked; });
    $('event-form').addEventListener('submit', saveEventForm);
    $('btn-delete-event').addEventListener('click', deleteCurrentEvent);

    // Tasks & Notes tab
    $('seg-tasks').addEventListener('click', () => { App.tasksPane = 'tasks'; renderTasksTab(); });
    $('seg-notes').addEventListener('click', () => { App.tasksPane = 'notes'; renderTasksTab(); });
    $('btn-tasks-scan').addEventListener('click', openOcrSheet);

    $('task-add-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const text = $('task-text-input').value.trim();
      if (!text) return;
      App.state.tasks.unshift({
        id: uid(),
        text: text.slice(0, 250),
        done: false,
        dueDate: $('task-due-input').value || '',
        diff: Number($('task-diff-input').value) || 0,
        subjectId: '',
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });
      $('task-text-input').value = '';
      $('task-due-input').value = '';
      schedulePushSync();
      showToast('Đã thêm việc & gửi qua cho Sora nha ✨');
    });

    $('note-add-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const text = $('note-text-input').value.trim();
      if (!text) return;
      App.state.notes.unshift({
        id: uid(),
        text: text.slice(0, 1000),
        createdAt: Date.now(),
        processed: false,
        updatedAt: Date.now(),
      });
      $('note-text-input').value = '';
      schedulePushSync();
      showToast('Tớ note lại rồi nè, để gửi qua cho Sora kẹp trên bàn nha ✨');
    });

    // Exercises tab
    $('btn-add-subject').addEventListener('click', () => {
      const name = window.prompt('Tên môn học mới (VD: Giải tích, Cấu trúc dữ liệu):');
      if (!name || !name.trim()) return;
      const code = window.prompt('Mã môn (tùy chọn, VD: MA006):') || '';
      const subj = { id: uid(), name: name.trim(), code: code.trim().toUpperCase(), links: [], updatedAt: Date.now() };
      App.state.subjects.push(subj);
      App.exSubjectId = subj.id;
      App.exChapterId = '__all__';
      schedulePushSync();
    });

    $('btn-add-chapter').addEventListener('click', () => {
      if (!App.exSubjectId) {
        showToast('Chọn hoặc tạo 1 môn ở Tầng 1 trước nha.');
        return;
      }
      const name = window.prompt('Tên chương / chủ đề mới (VD: Chương 2: Tích phân):');
      if (!name || !name.trim()) return;
      const subj = getExerciseSubjects().find((s) => s.id === App.exSubjectId);
      const count = (App.state.exercises.chapters || []).filter((c) => c.subjectId === App.exSubjectId).length;
      const ch = {
        id: uid(),
        subjectId: App.exSubjectId,
        subjectName: subj ? subj.name : '',
        name: name.trim(),
        order: count + 1,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      App.state.exercises.chapters.push(ch);
      App.exChapterId = ch.id;
      schedulePushSync();
    });

    const delChapterBtn = $('btn-delete-chapter');
    if (delChapterBtn) {
      delChapterBtn.addEventListener('click', () => {
        if (!App.exChapterId || App.exChapterId === '__all__') return;
        const ch = (App.state.exercises.chapters || []).find((c) => c.id === App.exChapterId);
        if (!ch) return;
        const related = (App.state.exercises.items || []).filter((x) => x.chapterId === ch.id);
        const warn = related.length
          ? `Xóa chương "${ch.name}" và ${related.length} bài tập bên trong?`
          : `Xóa chương "${ch.name}"?`;
        if (!window.confirm(warn)) return;
        addTombstone('exerciseChapters', ch.id);
        for (const item of related) addTombstone('exerciseItems', item.id);
        App.state.exercises.chapters = (App.state.exercises.chapters || []).filter((c) => c.id !== ch.id);
        App.state.exercises.items = (App.state.exercises.items || []).filter((x) => x.chapterId !== ch.id);
        App.exChapterId = '__all__';
        schedulePushSync();
        showToast(`Đã xóa chương "${ch.name}".`);
      });
    }

    $('btn-add-exercise').addEventListener('click', () => openExerciseEditor(null));
    $('ex-subject-select').addEventListener('change', (e) => populateChapterSelect(e.target.value, ''));
    $('ex-search-input').addEventListener('input', (e) => { App.exSearch = e.target.value; renderExercisesTab(); });
    document.querySelectorAll('#ex-status-filters .f-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        App.exStatusFilter = btn.dataset.status;
        document.querySelectorAll('#ex-status-filters .f-pill').forEach((b) => b.classList.toggle('active', b === btn));
        renderExercisesTab();
      });
    });

    ['ex-prompt', 'ex-solution'].forEach((id) => {
      $(id).addEventListener('focus', () => { App.activeMathTarget = id; });
    });
    document.querySelectorAll('.math-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        const area = $(App.activeMathTarget || 'ex-prompt');
        if (!area) return;
        const snippet = btn.dataset.tex || '';
        const start = area.selectionStart || area.value.length;
        area.value = area.value.slice(0, start) + snippet + area.value.slice(area.selectionEnd || start);
        area.focus();
      });
    });

    $('exercise-form').addEventListener('submit', saveExerciseForm);
    $('btn-delete-exercise').addEventListener('click', () => {
      const id = $('ex-id').value.trim();
      if (!id) return;
      App.state.exercises.items = App.state.exercises.items.filter((x) => x.id !== id);
      addTombstone('exerciseItems', id);
      closeSheet('exercise-sheet');
      schedulePushSync();
      showToast('Đã xóa bài tập.');
    });

    // OCR Sheet
    $('ocr-camera-input').addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) handlePickedFile(e.target.files[0]);
      e.target.value = '';
    });
    $('ocr-gallery-input').addEventListener('change', (e) => {
      if (e.target.files && e.target.files[0]) handlePickedFile(e.target.files[0]);
      e.target.value = '';
    });
    $('ocr-clear-btn').addEventListener('click', () => {
      App.pendingPhotoDataUrl = '';
      $('ocr-preview-wrap').hidden = true;
    });
    $('ocr-scan-btn').addEventListener('click', submitOcrPhoto);
    $('ocr-undo-all-btn').addEventListener('click', async () => {
      await sendChat('hủy');
      renderOcrCards();
      renderDrawerBatch();
    });
    $('ocr-quick-edit-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const inp = $('ocr-quick-edit-input');
      const val = inp.value.trim();
      if (!val) return;
      inp.value = '';
      await sendChat(val);
      renderOcrCards();
      renderDrawerBatch();
      const st = $('ocr-status');
      const lastReply = App.state.chatMemory[App.state.chatMemory.length - 1];
      if (st && lastReply && lastReply.role === 'assistant') {
        st.textContent = lastReply.text;
        st.hidden = false;
      }
    });

    // Settings Sheet
    $('toggle-web-push').addEventListener('change', (e) => handleWebPushToggle(e.target.checked));
    $('toggle-telegram-notif').addEventListener('change', async (e) => {
      try {
        const res = await apiRequest('/api/push/prefs', {
          method: 'POST',
          body: { telegramEnabled: e.target.checked },
        });
        App.state.notificationPrefs = res.notificationPrefs;
        showToast(e.target.checked ? 'Đã bật nhắc song song qua Telegram.' : 'Đã tạm tắt nhắc qua Telegram.');
      } catch (err) {
        e.target.checked = !e.target.checked;
        showToast(err.message || 'Không lưu được tùy chọn.');
      }
    });
    $('btn-push-test').addEventListener('click', async () => {
      if (window.AyakaNative && typeof window.AyakaNative.sendTestNotification === 'function') {
        const sent = Boolean(window.AyakaNative.sendTestNotification());
        showToast(sent ? 'Đã bắn thông báo thử gốc trên Android ✨' : 'Cậu cần cấp quyền Thông báo trước nha.');
        return;
      }
      if (!$('toggle-web-push').checked) {
        showToast('Gạt bật công tắc Thông báo nền ở bên phải trước rồi thử nha.');
        return;
      }
      try {
        await apiRequest('/api/push/test', { method: 'POST', body: {} });
        showToast('Đã gửi thông báo thử — ngó thanh trạng thái máy nha ✨');
      } catch (err) {
        showToast(err.message || 'Chưa gửi được thông báo thử.');
      }
    });
    const updateBtn = $('btn-check-pwa-update');
    if (updateBtn) updateBtn.addEventListener('click', forceCheckPwaUpdate);
    $('btn-apk-update-now')?.addEventListener('click', triggerNativeApkUpdate);
    $('btn-native-apk-update')?.addEventListener('click', triggerNativeApkUpdate);
    $('btn-pin-home-widget')?.addEventListener('click', () => {
      try {
        if (window.AyakaNative && typeof window.AyakaNative.requestPinHomeWidget === 'function') {
          const ok = Boolean(window.AyakaNative.requestPinHomeWidget());
          if (ok) {
            showToast('Chọn Thêm / Ghim trên màn hình chính nha cậu ✨');
            return;
          }
        }
      } catch (_e) {}
      showToast('Nhấn giữ màn hình chính → Widget → chọn “Ayaka · Lịch & Thi (4×2)” nha!', 4500);
    });
    $('btn-pin-quick-tile')?.addEventListener('click', () => {
      try {
        if (window.AyakaNative && typeof window.AyakaNative.requestAddQuickTile === 'function') {
          const status = String(window.AyakaNative.requestAddQuickTile() || '');
          if (status === 'prompted') return;
        }
      } catch (_e) {}
      showToast('Kéo thanh trạng thái → biểu tượng Sửa → kéo ô “Gửi sang PC” lên thanh gạt nha!', 4500);
    });
    window.addEventListener('ayaka:tile-result', (e) => {
      const code = Number(e?.detail?.code);
      if (code === 2) showToast('Đã gắn ô “Gửi sang PC” vào thanh trạng thái ✨');
      else if (code === 1) showToast('Ô “Gửi sang PC” đã có sẵn trên thanh trạng thái rồi nè.');
    });
    window.addEventListener('ayaka:widget-action', consumeNativeWidgetAction);
    window.addEventListener('ayaka:native-resume', () => {
      mergeWidgetCompletedTasks();
      if (!$('settings-sheet')?.hidden) refreshSettingsSheet();
    });
    $('btn-armor-exact')?.addEventListener('click', () => {
      try { window.AyakaNative?.openExactAlarmSettings?.(); } catch (_e) {}
    });
    $('btn-armor-battery')?.addEventListener('click', () => {
      try { window.AyakaNative?.requestBatteryUnrestricted?.(); } catch (_e) {}
    });
    $('btn-apk-update-dismiss')?.addEventListener('click', () => {
      const b = $('apk-update-banner');
      if (b) b.hidden = true;
    });
    $('btn-open-whats-new')?.addEventListener('click', () => {
      closeSheet('settings-sheet');
      openWhatsNewSheet(CURRENT_APP_VER);
    });
    $('pwa-version-label')?.addEventListener('click', () => {
      closeSheet('settings-sheet');
      openWhatsNewSheet(CURRENT_APP_VER);
    });
    $('btn-wn-got-it')?.addEventListener('click', () => closeSheet('whats-new-sheet'));
    $('btn-wn-check-update')?.addEventListener('click', () => {
      closeSheet('whats-new-sheet');
      forceCheckPwaUpdate();
    });
    $('wn-version-tabs')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-wn-ver]');
      if (btn) renderWhatsNewSheet(btn.dataset.wnVer);
    });
    $('wn-cards-list')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-wn-action]');
      if (btn) handleWhatsNewAction(btn.dataset.wnAction);
    });
    window.addEventListener('ayaka:apk-update', (e) => {
      const detail = (e && e.detail) || {};
      const txt = $('apk-update-text');
      const bBtn = $('btn-apk-update-now');
      const cBtn = $('btn-native-apk-update');
      if (detail.stage === 'downloading') {
        const label = `Đang tải ${detail.percent || 0}%`;
        if (bBtn) { bBtn.disabled = true; bBtn.textContent = label; }
        if (cBtn) { cBtn.disabled = true; cBtn.textContent = label; }
      } else if (detail.stage === 'permission') {
        if (txt) txt.textContent = 'Bật “Cho phép cài từ nguồn này” rồi quay lại nha!';
        if (bBtn) { bBtn.disabled = false; bBtn.textContent = 'Cập nhật'; }
        if (cBtn) { cBtn.disabled = false; cBtn.textContent = 'Cập nhật APK'; }
        showToast('Bật quyền cài ứng dụng cho Ayaka Desk rồi quay lại app sẽ tự mở cài đặt.');
      } else if (detail.stage === 'installing') {
        if (bBtn) { bBtn.disabled = false; bBtn.textContent = 'Cài ngay'; }
        if (cBtn) { cBtn.disabled = false; cBtn.textContent = 'Cài ngay'; }
      } else if (detail.stage === 'error') {
        if (bBtn) { bBtn.disabled = false; bBtn.textContent = 'Thử lại'; }
        if (cBtn) { cBtn.disabled = false; cBtn.textContent = 'Thử lại'; }
        showToast(detail.error || 'Chưa tải được bản cập nhật APK.');
      }
    });
    $('toggle-auto-rotate').addEventListener('change', (e) => {
      App.autoRotate = e.target.checked;
      localStorage.setItem(AUTO_ROTATE_STORAGE, App.autoRotate ? '1' : '0');
    });
    $('btn-sync-now').addEventListener('click', () => pullState(false));
    $('btn-install-pwa').addEventListener('click', async () => {
      if (!App.deferredInstallPrompt) return;
      App.deferredInstallPrompt.prompt();
      await App.deferredInstallPrompt.userChoice.catch(() => {});
      App.deferredInstallPrompt = null;
      $('btn-install-pwa').hidden = true;
    });
    $('btn-logout').addEventListener('click', () => {
      if (!window.confirm('Đăng xuất và xóa khóa đồng bộ trên trình duyệt này?')) return;
      stopTimers();
      App.dirtySync = false;
      App.syncInFlight = false;
      App.lastServerUpdatedAt = 0;
      localStorage.removeItem(SYNC_KEY_STORAGE);
      localStorage.removeItem(CACHE_STATE_STORAGE);
      localStorage.removeItem(DIRTY_SYNC_STORAGE);
      App.syncKey = '';
      closeSheet('settings-sheet');
      $('app-shell').hidden = true;
      $('login-gate').hidden = false;
    });

    // Close sheets
    document.querySelectorAll('.sheet-close').forEach((btn) => {
      btn.addEventListener('click', () => closeSheet(btn.dataset.close));
    });
    document.querySelectorAll('.sheet-overlay').forEach((overlay) => {
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) closeSheet(overlay.id);
      });
    });

    // Swipe-down-to-dismiss on bottom sheet headers (120 Hz touch feel)
    document.querySelectorAll('.sheet-panel .sheet-head').forEach((head) => {
      const panel = head.closest('.sheet-panel');
      const overlay = head.closest('.sheet-overlay');
      if (!panel || !overlay) return;
      let startY = 0;
      let deltaY = 0;
      let tracking = false;
      head.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1 || e.target.closest('button')) return;
        startY = e.touches[0].clientY;
        deltaY = 0;
        tracking = true;
        panel.style.transition = 'none';
      }, { passive: true });
      head.addEventListener('touchmove', (e) => {
        if (!tracking || e.touches.length !== 1) return;
        deltaY = Math.max(0, e.touches[0].clientY - startY);
        if (deltaY > 4) panel.style.transform = `translateY(${deltaY}px)`;
      }, { passive: true });
      const endSwipe = () => {
        if (!tracking) return;
        tracking = false;
        panel.style.transition = 'transform 0.18s cubic-bezier(0.22, 1, 0.36, 1)';
        if (deltaY > 68) {
          panel.style.transform = 'translateY(100%)';
          setTimeout(() => closeSheet(overlay.id), 160);
        } else {
          panel.style.transform = '';
        }
        setTimeout(() => { panel.style.transition = ''; }, 200);
      };
      head.addEventListener('touchend', endSwipe, { passive: true });
      head.addEventListener('touchcancel', endSwipe, { passive: true });
    });

    // VisualViewport keyboard detector (auto-hides bottom nav while typing)
    if (window.visualViewport) {
      let maxViewportH = window.visualViewport.height;
      let lastWidth = window.visualViewport.width;
      window.visualViewport.addEventListener('resize', () => {
        const vv = window.visualViewport;
        if (Math.abs(vv.width - lastWidth) > 80) {
          lastWidth = vv.width;
          maxViewportH = vv.height;
        } else if (vv.height > maxViewportH) {
          maxViewportH = vv.height;
        }
        document.body.classList.toggle('kb-open', (maxViewportH - vv.height) > 110);
      });
    }

    // PWA install prompt & visibility refresh
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      App.deferredInstallPrompt = e;
      $('btn-install-pwa').hidden = false;
    });

    window.addEventListener('online', () => {
      if (!App.syncKey) return;
      if (App.dirtySync) pushSync().then(() => pullState(true));
      else pullState(true);
    });

    window.addEventListener('hashchange', () => {
      if (window.location.hash === '#drop' && App.syncKey) openDropSheet();
    });

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && App.syncKey) {
        pullState(true);
        if (App.swRegistration && Date.now() - lastSwUpdateCheck > 30000) {
          lastSwUpdateCheck = Date.now();
          App.swRegistration.update().catch(() => {});
        }
      }
    });
  }

  function boot() {
    try {
      App.syncKey = localStorage.getItem(SYNC_KEY_STORAGE) || '';
      App.baseUrl = localStorage.getItem(BASE_URL_STORAGE) || '';
      App.upscale.localHfToken = localStorage.getItem(HF_TOKEN_STORAGE) || '';
      App.autoRotate = localStorage.getItem(AUTO_ROTATE_STORAGE) !== '0';
      App.zenMode = localStorage.getItem(ZEN_MODE_STORAGE) === '1';
      const savedScene = localStorage.getItem(SCENE_STORAGE);
      const found = SCENES.findIndex((s) => s.id === savedScene);
      if (found >= 0) App.sceneIndex = found;
    } catch (_e) {}

    App.selectedDate = fmtDate(new Date());
    window.AyakaQuickDrop = {
      sendToPc: sendDropToPc,
      openSheet: openDropSheet,
    };

    window.AyakaSharePublish?.bindApp({
      getSyncKey: () => App.syncKey,
      getApiBase,
      apiRequest,
      showToast,
      showBubble,
      openSheet,
      closeSheet,
      openUpscaleWithFiles: (files, { autoBatch = false } = {}) => {
        openUpscaleSheet();
        if (autoBatch && files.length > 1) {
          window.AyakaSharePublish?.runCapCutBatch(files);
        } else if (files[0]) {
          handleUpscaleFilePicked(files[0]);
        }
      },
      openOcrWithFile: (file, caption = '') => {
        openOcrSheet();
        if (caption) $('ocr-caption-input').value = caption.slice(0, 300);
        if (file) handlePickedFile(file);
      },
      upscaleSingleFileToCanvas,
      prefillChatInput: (txt) => {
        switchTab('lobby');
        const inp = $('lobby-chat-input');
        if (inp) {
          inp.value = String(txt || '').slice(0, 1000);
          inp.focus();
        }
      },
    });
    bindEvents();

    const hash = window.location.hash.replace('#', '');
    if (['lobby', 'calendar', 'tasks', 'exercises'].includes(hash)) {
      App.activeTab = hash;
    }

    if (App.syncKey) {
      enterApp();
      if (App.activeTab !== 'lobby') switchTab(App.activeTab);
    } else {
      $('login-gate').hidden = false;
      $('app-shell').hidden = true;
      try { window.AyakaNative?.markAppInteractive?.(); } catch (_e) {}
      window.AyakaSharePublish?.checkIncomingShare();
    }
  }

  document.addEventListener('DOMContentLoaded', boot);
  window.addEventListener('load', () => {
    if (App.syncKey) renderAll();
  });
})();
