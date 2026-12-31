'use strict';

/* =====================================================
   MUSIC & SYNCED LYRICS STAGE (ui/js/music-stage.js)
   2-Column ultra-sheer split stage synced with native
   Windows SMTC Spotify + LRCLIB + IndexedDB live bg.
   ===================================================== */
(function () {
  const MEDIA_DB_NAME = 'velodesk_media_db';
  const MEDIA_STORE_NAME = 'backgrounds';
  const MEDIA_BG_KEY = 'music_stage_bg';
  const BG_FIT_STORAGE_KEY = 'ls_music_bg_fit';
  const VALID_BG_FITS = new Set(['auto', 'contain', 'fill', 'cover']);
  const LYRICS_CACHE_KEY = 'ls_lyrics_cache_v1';
  const LYRICS_CACHE_LIMIT = 60;
  const DEFAULT_BG_IMAGE = './images/sora-tanabata.jpg';
  const TICK_INTERVAL_MS = 40;
  const DEFAULT_LYRIC_LEAD_MS = 220;
  const LYRIC_OFFSET_STORAGE_KEY = 'ls_music_lyric_offset_ms';

  const SVG_PLAY = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 1.713a.7.7 0 0 1 1.05-.607l10.89 6.288a.7.7 0 0 1 0 1.212L4.05 14.894A.7.7 0 0 1 3 14.288V1.713z"/></svg>';
  const SVG_PAUSE = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.7 1a.7.7 0 0 0-.7.7v12.6a.7.7 0 0 0 .7.7h2.6a.7.7 0 0 0 .7-.7V1.7a.7.7 0 0 0-.7-.7H2.7zm8 0a.7.7 0 0 0-.7.7v12.6a.7.7 0 0 0 .7.7h2.6a.7.7 0 0 0 .7-.7V1.7a.7.7 0 0 0-.7-.7h-2.6z"/></svg>';
  const SVG_NOTE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/></svg>';

  function nowPerf() {
    return (typeof performance !== 'undefined' && typeof performance.now === 'function')
      ? performance.now()
      : Date.now();
  }

  function formatTime(ms) {
    const totalSec = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    if (h > 0) {
      return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    }
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function normalizeKey(track, artist) {
    return `${String(track || '').trim().toLowerCase()}::${String(artist || '').trim().toLowerCase()}`;
  }

  function cleanTrackForSearch(track, artist) {
    let t = String(track || '').trim();
    t = t.replace(/\s*[\(\[](?:[^)\]]*(?:remaster|feat\.?|ft\.?|from\s+["']|version|ver\.|edit|mono|stereo|deluxe|bonus|anniversary|live|soundtrack|ost)[^)\]]*)[\)\]]/gi, '');
    t = t.replace(/\s+[-—–]\s+(?:.*(?:remaster|from\s+["']|radio edit|single|ver\.|version|live|acoustic|mono|stereo|deluxe|anniversary|ost|soundtrack|mix|\b(?:199|200|201|202)\d\b).*)$/i, '');
    t = t.replace(/\s+/g, ' ').trim() || String(track || '').trim();

    let a = String(artist || '').trim();
    a = a.split(/[,;]/)[0] || a;
    a = a.split(/\s+(?:feat\.?|ft\.?|&)\s+/i)[0] || a;
    a = a.trim() || String(artist || '').trim();
    return { track: t, artist: a };
  }

  function parseLrc(text) {
    const raw = String(text || '');
    if (!raw.trim()) return [];
    let offsetMs = 0;
    const entries = [];
    const lines = raw.split(/\r?\n/);
    const tagRe = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
    const offsetRe = /^\[offset:\s*([+-]?\d+)\s*\]$/i;

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const offMatch = offsetRe.exec(trimmed);
      if (offMatch) {
        offsetMs = Number(offMatch[1]) || 0;
        continue;
      }

      const stamps = [];
      let match;
      tagRe.lastIndex = 0;
      while ((match = tagRe.exec(trimmed)) !== null) {
        const min = Number(match[1]) || 0;
        const sec = Number(match[2]) || 0;
        const fracRaw = match[3] || '0';
        const fracMs = fracRaw.length === 1
          ? Number(fracRaw) * 100
          : fracRaw.length === 2
            ? Number(fracRaw) * 10
            : Number(fracRaw.slice(0, 3));
        stamps.push((min * 60 + sec) * 1000 + fracMs);
      }
      if (!stamps.length) continue;

      const lyricText = trimmed.replace(tagRe, '').trim();
      for (const baseMs of stamps) {
        entries.push({
          timeMs: Math.max(0, baseMs + offsetMs),
          text: lyricText,
        });
      }
    }

    entries.sort((a, b) => a.timeMs - b.timeMs);
    const cleaned = [];
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      if (entry.text) {
        cleaned.push(entry);
        continue;
      }
      const next = entries[i + 1];
      if (next && (next.timeMs - entry.timeMs) >= 8000) {
        cleaned.push({ timeMs: entry.timeMs, text: '♪' });
      }
    }
    return cleaned;
  }

  function findActiveLineIndex(lines, posMs) {
    if (!Array.isArray(lines) || !lines.length) return -1;
    const target = Number(posMs) || 0;
    if (target < lines[0].timeMs) return -1;
    let lo = 0;
    let hi = lines.length - 1;
    let best = 0;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (lines[mid].timeMs <= target) {
        best = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    return best;
  }

  function resolveEffectiveBgFit(fitMode, mediaWidth, mediaHeight) {
    const mode = VALID_BG_FITS.has(fitMode) ? fitMode : 'auto';
    if (mode !== 'auto') return mode;
    const w = Number(mediaWidth) || 0;
    const h = Number(mediaHeight) || 0;
    if (w > 0 && h > 0) {
      return (w / h) >= 1.45 ? 'cover' : 'contain';
    }
    return 'contain';
  }

  function openMediaDb() {
    return new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      const req = indexedDB.open(MEDIA_DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(MEDIA_STORE_NAME)) {
          db.createObjectStore(MEDIA_STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
    });
  }

  async function idbGetBg() {
    const db = await openMediaDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE_NAME, 'readonly');
      const req = tx.objectStore(MEDIA_STORE_NAME).get(MEDIA_BG_KEY);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error || new Error('IndexedDB read failed'));
      tx.oncomplete = () => db.close();
    });
  }

  async function idbPutBg(record) {
    const db = await openMediaDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE_NAME, 'readwrite');
      const req = tx.objectStore(MEDIA_STORE_NAME).put(record, MEDIA_BG_KEY);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error || new Error('IndexedDB write failed'));
      tx.oncomplete = () => db.close();
    });
  }

  async function idbDeleteBg() {
    const db = await openMediaDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE_NAME, 'readwrite');
      const req = tx.objectStore(MEDIA_STORE_NAME).delete(MEDIA_BG_KEY);
      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error || new Error('IndexedDB delete failed'));
      tx.oncomplete = () => db.close();
    });
  }

  const MusicStage = {
    initialized: false,
    visible: false,
    pausedForMini: false,
    tickTimer: null,
    bgObjectUrl: '',
    bgMimeType: '',
    bgFitMode: 'auto',
    lyricOffsetMs: DEFAULT_LYRIC_LEAD_MS,
    mediaWidth: 0,
    mediaHeight: 0,
    activeTrackKey: '',
    activeLineIndex: -1,
    renderedTrackKey: '',
    _lastTimeText: '',
    _lastPctKey: '',
    lyricsStatus: 'idle', // idle | loading | synced | plain | instrumental | empty
    lyricsLines: [],
    plainText: '',
    inFlightRequests: new Map(),
    state: {
      found: false,
      playing: false,
      track: '',
      artist: '',
      album: '',
      thumbnail: '',
      basePositionMs: 0,
      durationMs: 0,
      anchorPerfNow: 0,
      canSeek: false,
    },
    _lastRenderedThumb: null,

    DEFAULT_LYRIC_LEAD_MS,
    parseLrc,
    findActiveLineIndex,
    cleanTrackForSearch,
    normalizeKey,
    formatTime,
    resolveEffectiveBgFit,

    readSavedLyricOffset() {
      try {
        const raw = localStorage.getItem(LYRIC_OFFSET_STORAGE_KEY);
        if (raw !== null && raw !== '') {
          const val = Number(raw);
          if (Number.isFinite(val)) {
            return Math.max(-3000, Math.min(3000, Math.round(val)));
          }
        }
      } catch (e) {}
      return DEFAULT_LYRIC_LEAD_MS;
    },

    updateOffsetLabel() {
      const el = document.getElementById('music-offset-label');
      if (!el) return;
      const sec = (this.lyricOffsetMs / 1000).toFixed(2);
      el.textContent = this.lyricOffsetMs >= 0 ? `+${sec}s` : `${sec}s`;
    },

    adjustLyricOffset(deltaMs) {
      this.lyricOffsetMs = Math.max(-3000, Math.min(3000, Math.round(this.lyricOffsetMs + (Number(deltaMs) || 0))));
      try { localStorage.setItem(LYRIC_OFFSET_STORAGE_KEY, String(this.lyricOffsetMs)); } catch (e) {}
      this.updateOffsetLabel();
      this.updateProgressDom(true);
      this.closeContextMenu();
    },

    resetLyricOffset() {
      this.lyricOffsetMs = DEFAULT_LYRIC_LEAD_MS;
      try { localStorage.removeItem(LYRIC_OFFSET_STORAGE_KEY); } catch (e) {}
      this.updateOffsetLabel();
      this.updateProgressDom(true);
      this.closeContextMenu();
    },

    init() {
      if (this.initialized) return;
      this.initialized = true;
      this.bgFitMode = this.readSavedBgFitMode();
      this.lyricOffsetMs = this.readSavedLyricOffset();
      this.bindEvents();
      this.renderPlayer();
      this.renderLyrics();
      this.updateOffsetLabel();
      this.updateEffectiveBgFit();
      this.restoreBackground();

      if (typeof location !== 'undefined' && location.hostname === '127.0.0.1' && /[?&]demo=1\b/.test(location.search || '')) {
        this.applyLocalDemoPreview();
        return;
      }

      if (window.electronAPI && typeof window.electronAPI.onSpotifyUpdate === 'function') {
        window.electronAPI.onSpotifyUpdate((payload) => this.applySpotifySnapshot(payload));
      }
      if (window.electronAPI && typeof window.electronAPI.getSpotifySnapshot === 'function') {
        Promise.resolve(window.electronAPI.getSpotifySnapshot())
          .then((snap) => { if (snap) this.applySpotifySnapshot(snap); })
          .catch(() => {});
      }
    },

    applyLocalDemoPreview() {
      this.state = {
        found: true,
        playing: false,
        track: 'Old Friend',
        artist: 'Nova Charisma',
        album: '',
        thumbnail: '',
        basePositionMs: 136000,
        durationMs: 243000,
        anchorPerfNow: nowPerf(),
        canSeek: true,
      };
      this.activeTrackKey = normalizeKey(this.state.track, this.state.artist);
      this.lyricsLines = parseLrc(
        '[02:10.00]We\'ve stolen from each other\n[02:15.50]Old friend\n[02:18.50]\n[02:20.00]Every time that I visited here'
      );
      this.lyricsStatus = 'synced';
      this.activeLineIndex = findActiveLineIndex(this.lyricsLines, this.state.basePositionMs + this.lyricOffsetMs);
      this.renderPlayer();
      this.renderLyrics();
      this.updateProgressDom(true);
    },

    bindEvents() {
      const view = document.getElementById('music-lyrics-view');
      if (view && typeof view.addEventListener === 'function') {
        view.addEventListener('dragover', (e) => {
          e.preventDefault();
          view.classList.add('drag-over');
        });
        view.addEventListener('dragleave', (e) => {
          if (e.target === view) view.classList.remove('drag-over');
        });
        view.addEventListener('drop', (e) => {
          e.preventDefault();
          view.classList.remove('drag-over');
          const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
          if (file) this.handleDroppedFile(file);
        });
        view.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          this.openContextMenu(e.clientX, e.clientY);
        });
      }

      const imgEl = document.getElementById('music-bg-img');
      if (imgEl && typeof imgEl.addEventListener === 'function') {
        imgEl.addEventListener('load', () => {
          this.mediaWidth = imgEl.naturalWidth || 0;
          this.mediaHeight = imgEl.naturalHeight || 0;
          this.updateEffectiveBgFit();
        });
      }

      const vidEl = document.getElementById('music-bg-video');
      if (vidEl && typeof vidEl.addEventListener === 'function') {
        vidEl.addEventListener('loadedmetadata', () => {
          this.mediaWidth = vidEl.videoWidth || 0;
          this.mediaHeight = vidEl.videoHeight || 0;
          this.updateEffectiveBgFit();
        });
      }

      if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
        document.addEventListener('click', (e) => {
          const menu = document.getElementById('music-context-menu');
          if (menu && !menu.hidden && !e.target.closest('#music-context-menu')) {
            this.closeContextMenu();
          }
        });
        document.addEventListener('visibilitychange', () => {
          this.syncMediaPlaybackState();
        });
      }
    },

    onShow() {
      this.visible = true;
      this.syncMediaPlaybackState();
      this.renderPlayer();
      this.updateProgressDom(true);
      this.scrollToActiveLine(false);
    },

    onHide() {
      this.visible = false;
      this.closeContextMenu();
      this.syncMediaPlaybackState();
    },

    pauseForMiniMode() {
      this.pausedForMini = true;
      this.syncMediaPlaybackState();
    },

    resumeFromMiniMode() {
      this.pausedForMini = false;
      this.syncMediaPlaybackState();
    },

    isStageActive() {
      const docHidden = typeof document !== 'undefined' && Boolean(document.hidden);
      return this.visible && !this.pausedForMini && !docHidden;
    },

    syncMediaPlaybackState() {
      const active = this.isStageActive();
      const video = document.getElementById('music-bg-video');
      const ambientVideo = document.getElementById('music-bg-ambient-video');
      [video, ambientVideo].forEach((vid) => {
        if (!vid) return;
        if (!vid.hidden && active && typeof vid.play === 'function') {
          const p = vid.play();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } else if (typeof vid.pause === 'function') {
          vid.pause();
        }
      });

      if (active && this.state.playing && this.state.found) {
        this.startTicker();
      } else {
        this.stopTicker();
      }
    },

    startTicker() {
      if (this.tickTimer) return;
      this.tickTimer = setInterval(() => {
        if (!this.isStageActive() || !this.state.playing || !this.state.found) {
          this.stopTicker();
          return;
        }
        this.updateProgressDom(false);
      }, TICK_INTERVAL_MS);
    },

    stopTicker() {
      if (this.tickTimer) {
        clearInterval(this.tickTimer);
        this.tickTimer = null;
      }
    },

    getEstimatedPositionMs() {
      let pos = this.state.basePositionMs || 0;
      if (this.state.playing && this.state.anchorPerfNow > 0) {
        pos += Math.max(0, nowPerf() - this.state.anchorPerfNow);
      }
      if (this.state.durationMs > 0) {
        pos = Math.min(pos, this.state.durationMs);
      }
      return Math.max(0, Math.floor(pos));
    },

    applySpotifySnapshot(payload) {
      if (!payload || !payload.found || !String(payload.track || '').trim()) {
        this.state = {
          found: false,
          playing: false,
          track: '',
          artist: '',
          album: '',
          thumbnail: '',
          basePositionMs: 0,
          durationMs: 0,
          anchorPerfNow: nowPerf(),
          canSeek: false,
        };
        this.activeTrackKey = '';
        this.activeLineIndex = -1;
        this.lyricsLines = [];
        this.plainText = '';
        this.lyricsStatus = 'idle';
        this.renderPlayer();
        this.renderLyrics();
        this.syncMediaPlaybackState();
        return;
      }

      const track = String(payload.track || '').trim();
      const artist = String(payload.artist || '').trim();
      const album = String(payload.album || '').trim();
      const key = normalizeKey(track, artist);
      const trackChanged = key !== this.activeTrackKey;
      const playing = Boolean(payload.playing);
      const durationMs = Math.max(0, Number(payload.durationMs) || 0);
      const incomingPosMs = Math.max(0, Number(payload.positionMs) || 0);
      const transitMs = payload.capturedAtMs
        ? Math.max(0, Math.min(300, Date.now() - Number(payload.capturedAtMs)))
        : 0;
      const liveIncomingMs = durationMs > 0
        ? Math.min(durationMs, incomingPosMs + (playing ? transitMs : 0))
        : incomingPosMs + (playing ? transitMs : 0);

      // Snap forward promptly if clock lags Spotify; allow small backward tolerance to avoid jitter.
      const prevEst = this.getEstimatedPositionMs();
      const forwardLag = liveIncomingMs - prevEst;
      const backwardJump = prevEst - liveIncomingMs;
      const shouldSnapAnchor = trackChanged
        || playing !== this.state.playing
        || !playing
        || forwardLag > 90
        || backwardJump > 420;

      this.state = {
        found: true,
        playing,
        track,
        artist,
        album,
        thumbnail: String(payload.thumbnail || ''),
        basePositionMs: shouldSnapAnchor ? liveIncomingMs : prevEst,
        durationMs,
        anchorPerfNow: nowPerf(),
        canSeek: Boolean(payload.canSeek || durationMs > 0),
      };

      if (trackChanged) {
        this.activeTrackKey = key;
        this.activeLineIndex = -1;
        this.renderPlayer();
        this.loadLyricsForCurrentTrack();
      } else {
        this.renderPlayer();
      }

      this.updateProgressDom(trackChanged || shouldSnapAnchor);
      this.syncMediaPlaybackState();
    },

    control(action) {
      if (action === 'playpause' && this.state.found) {
        // Optimistic toggle while SMTC confirms within 1s
        const est = this.getEstimatedPositionMs();
        this.state.playing = !this.state.playing;
        this.state.basePositionMs = est;
        this.state.anchorPerfNow = nowPerf();
        this.renderPlayer();
        this.syncMediaPlaybackState();
      }
      if (window.electronAPI && typeof window.electronAPI.sendMediaKey === 'function') {
        window.electronAPI.sendMediaKey(action);
      }
    },

    seekToMs(targetMs) {
      if (!this.state.found) return;
      const duration = this.state.durationMs || 0;
      const clamped = duration > 0
        ? Math.max(0, Math.min(duration, Math.floor(targetMs)))
        : Math.max(0, Math.floor(targetMs));

      this.state.basePositionMs = clamped;
      this.state.anchorPerfNow = nowPerf();
      this.updateProgressDom(true);
      this.scrollToActiveLine(true);

      if (window.electronAPI && typeof window.electronAPI.seekSpotify === 'function') {
        Promise.resolve(window.electronAPI.seekSpotify(clamped)).catch(() => {});
      }
    },

    seekFromBarClick(event) {
      if (!this.state.found || this.state.durationMs <= 0) return;
      const bar = event.currentTarget;
      if (!bar || typeof bar.getBoundingClientRect !== 'function') return;
      const rect = bar.getBoundingClientRect();
      if (!rect.width) return;
      const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
      this.seekToMs(ratio * this.state.durationMs);
    },

    renderPlayer() {
      const artEl = document.getElementById('music-album-art');
      const titleEl = document.getElementById('music-track-title');
      const artistEl = document.getElementById('music-track-artist');
      const playBtn = document.getElementById('music-play-btn');
      const durEl = document.getElementById('music-time-dur');
      const seekBar = document.getElementById('music-seek-bar');

      if (!titleEl || !artistEl || !playBtn) return;

      if (!this.state.found) {
        titleEl.textContent = 'Chưa phát Spotify';
        artistEl.textContent = 'Mở Spotify trên máy để đồng bộ nhạc & lời';
        playBtn.innerHTML = SVG_PLAY;
        if (durEl) durEl.textContent = '00:00';
        if (seekBar) seekBar.classList.add('disabled');
        if (artEl && this._lastRenderedThumb !== '__empty__') {
          artEl.innerHTML = SVG_NOTE;
          artEl.classList.remove('has-cover');
          this._lastRenderedThumb = '__empty__';
        }
        return;
      }

      titleEl.textContent = this.state.track;
      titleEl.title = this.state.track;
      artistEl.textContent = this.state.artist || 'Spotify';
      artistEl.title = this.state.artist || 'Spotify';
      playBtn.innerHTML = this.state.playing ? SVG_PAUSE : SVG_PLAY;
      playBtn.title = this.state.playing ? 'Tạm dừng' : 'Phát';
      if (durEl) durEl.textContent = formatTime(this.state.durationMs);
      if (seekBar) seekBar.classList.toggle('disabled', this.state.durationMs <= 0);

      if (artEl) {
        const thumbKey = this.state.thumbnail || '__none__';
        if (this._lastRenderedThumb !== thumbKey) {
          this._lastRenderedThumb = thumbKey;
          if (this.state.thumbnail) {
            artEl.innerHTML = `<img src="${this.state.thumbnail}" alt="Album cover">`;
            artEl.classList.add('has-cover');
          } else {
            artEl.innerHTML = SVG_NOTE;
            artEl.classList.remove('has-cover');
          }
        }
      }
    },

    updateProgressDom(forceUpdate) {
      const curEl = document.getElementById('music-time-cur');
      const fillEl = document.getElementById('music-seek-fill');
      const posMs = this.getEstimatedPositionMs();

      const timeText = formatTime(posMs);
      if (curEl && (forceUpdate || timeText !== this._lastTimeText)) {
        this._lastTimeText = timeText;
        curEl.textContent = timeText;
      }
      if (fillEl) {
        const pct = this.state.durationMs > 0
          ? Math.max(0, Math.min(100, (posMs / this.state.durationMs) * 100))
          : 0;
        const pctKey = pct.toFixed(1);
        if (forceUpdate || pctKey !== this._lastPctKey) {
          this._lastPctKey = pctKey;
          fillEl.style.width = `${pctKey}%`;
        }
      }

      if (this.lyricsStatus === 'synced' && this.lyricsLines.length) {
        const nextIdx = findActiveLineIndex(this.lyricsLines, posMs + this.lyricOffsetMs);
        if (nextIdx !== this.activeLineIndex || forceUpdate) {
          this.activeLineIndex = nextIdx;
          this.renderSyncedTrio();
        }
      }
    },

    renderSyncedTrio() {
      const listEl = document.getElementById('music-lyrics-list');
      if (!listEl) return;
      listEl.innerHTML = '';
      if (listEl.classList && typeof listEl.classList.add === 'function') {
        listEl.classList.add('trio-mode');
        listEl.classList.remove('plain-mode');
      }

      const len = this.lyricsLines.length;
      const idx = this.activeLineIndex;
      const slots = idx < 0
        ? [
          { role: 'prev', item: null },
          { role: 'active', item: { timeMs: 0, text: '♪' }, staticSlot: true },
          { role: 'next', item: len > 0 ? this.lyricsLines[0] : null },
        ]
        : [
          { role: 'prev', item: idx > 0 ? this.lyricsLines[idx - 1] : null },
          { role: 'active', item: this.lyricsLines[idx] || null },
          { role: 'next', item: idx + 1 < len ? this.lyricsLines[idx + 1] : null },
        ];

      slots.forEach(({ role, item, staticSlot }) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `music-lyric-line ${role}`;
        if (!item) {
          btn.classList.add('empty-slot');
          btn.textContent = '\u00a0';
          btn.disabled = true;
        } else {
          btn.textContent = item.text || '♪';
          if (!staticSlot) {
            btn.title = `Tua tới ${formatTime(item.timeMs)}`;
            btn.addEventListener('click', () => this.seekToMs(item.timeMs));
          } else {
            btn.disabled = true;
          }
        }
        listEl.appendChild(btn);
      });
    },

    updateActiveLyricClasses() {
      this.renderSyncedTrio();
    },

    scrollToActiveLine() {},

    readLyricsCache() {
      try {
        const raw = localStorage.getItem(LYRICS_CACHE_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return parsed && typeof parsed === 'object' ? parsed : {};
      } catch (e) {
        return {};
      }
    },

    writeLyricsCache(key, entry) {
      try {
        const cache = this.readLyricsCache();
        cache[key] = { ...entry, savedAt: Date.now() };
        const keys = Object.keys(cache);
        if (keys.length > LYRICS_CACHE_LIMIT) {
          keys.sort((a, b) => (cache[a].savedAt || 0) - (cache[b].savedAt || 0));
          for (let i = 0; i < keys.length - LYRICS_CACHE_LIMIT; i++) {
            delete cache[keys[i]];
          }
        }
        localStorage.setItem(LYRICS_CACHE_KEY, JSON.stringify(cache));
      } catch (e) {}
    },

    applyLyricsResult(key, result) {
      if (key !== this.activeTrackKey) return;
      this.renderedTrackKey = key;

      if (!result || !result.found) {
        this.lyricsLines = [];
        this.plainText = '';
        this.lyricsStatus = 'empty';
        this.activeLineIndex = -1;
        this.renderLyrics();
        return;
      }

      if (result.instrumental) {
        this.lyricsLines = [];
        this.plainText = '';
        this.lyricsStatus = 'instrumental';
        this.activeLineIndex = -1;
        this.renderLyrics();
        return;
      }

      const parsed = parseLrc(result.syncedLyrics);
      if (parsed.length) {
        this.lyricsLines = parsed;
        this.plainText = '';
        this.lyricsStatus = 'synced';
        this.activeLineIndex = findActiveLineIndex(parsed, this.getEstimatedPositionMs() + this.lyricOffsetMs);
        this.renderLyrics();
        return;
      }

      if (String(result.plainLyrics || '').trim()) {
        this.lyricsLines = [];
        this.plainText = String(result.plainLyrics).trim();
        this.lyricsStatus = 'plain';
        this.activeLineIndex = -1;
        this.renderLyrics();
        return;
      }

      this.lyricsLines = [];
      this.plainText = '';
      this.lyricsStatus = 'empty';
      this.activeLineIndex = -1;
      this.renderLyrics();
    },

    async loadLyricsForCurrentTrack() {
      const key = this.activeTrackKey;
      if (!key || !this.state.found) return;

      const cache = this.readLyricsCache();
      if (cache[key]) {
        this.applyLyricsResult(key, cache[key]);
        return;
      }

      if (this.inFlightRequests.has(key)) return;

      this.lyricsStatus = 'loading';
      this.lyricsLines = [];
      this.plainText = '';
      this.renderLyrics();

      const payload = {
        track: this.state.track,
        artist: this.state.artist,
        album: this.state.album,
        durationSec: Math.round((this.state.durationMs || 0) / 1000),
      };

      const reqPromise = this.fetchLyrics(payload)
        .then((res) => {
          const normalized = res || { found: false };
          if (normalized.found) {
            this.writeLyricsCache(key, normalized);
          }
          this.applyLyricsResult(key, normalized);
          return normalized;
        })
        .catch(() => {
          this.applyLyricsResult(key, { found: false });
          return { found: false };
        })
        .finally(() => {
          this.inFlightRequests.delete(key);
        });

      this.inFlightRequests.set(key, reqPromise);
      return reqPromise;
    },

    async fetchLyrics(payload) {
      if (window.electronAPI && typeof window.electronAPI.fetchSyncedLyrics === 'function') {
        return window.electronAPI.fetchSyncedLyrics(payload);
      }

      // Browser fallback when running ui/index.html standalone outside Tauri
      const cleaned = cleanTrackForSearch(payload.track, payload.artist);
      const getUrl = new URL('https://lrclib.net/api/get');
      getUrl.searchParams.set('track_name', payload.track);
      if (payload.artist) getUrl.searchParams.set('artist_name', payload.artist);
      if (payload.album) getUrl.searchParams.set('album_name', payload.album);
      if (payload.durationSec > 0) getUrl.searchParams.set('duration', String(payload.durationSec));

      try {
        const res = await fetch(getUrl.toString());
        if (res.ok) {
          const data = await res.json();
          if (data && (data.syncedLyrics || data.instrumental)) {
            return {
              found: true,
              instrumental: Boolean(data.instrumental),
              syncedLyrics: data.syncedLyrics || '',
              plainLyrics: data.plainLyrics || '',
              trackName: data.trackName || '',
              artistName: data.artistName || '',
              duration: Number(data.duration) || 0,
              source: 'lrclib-web-get',
            };
          }
        }
      } catch (e) {}

      try {
        const searchUrl = new URL('https://lrclib.net/api/search');
        searchUrl.searchParams.set('q', `${cleaned.track} ${cleaned.artist}`.trim());
        const res = await fetch(searchUrl.toString());
        if (res.ok) {
          const list = await res.json();
          if (Array.isArray(list) && list.length) {
            const best = list.find((item) => item && item.syncedLyrics) || list.find((item) => item && item.plainLyrics);
            if (best) {
              return {
                found: true,
                instrumental: Boolean(best.instrumental),
                syncedLyrics: best.syncedLyrics || '',
                plainLyrics: best.plainLyrics || '',
                trackName: best.trackName || '',
                artistName: best.artistName || '',
                duration: Number(best.duration) || 0,
                source: 'lrclib-web-search',
              };
            }
          }
        }
      } catch (e) {}

      return { found: false };
    },

    renderLyrics() {
      const listEl = document.getElementById('music-lyrics-list');
      if (!listEl) return;
      listEl.innerHTML = '';

      if (this.lyricsStatus === 'idle') {
        listEl.innerHTML = '<div class="music-lyric-state">♪ Đang chờ bài hát từ Spotify...</div>';
        return;
      }
      if (this.lyricsStatus === 'loading') {
        listEl.innerHTML = '<div class="music-lyric-state">Đang tìm lời bài hát khớp nhịp...</div>';
        return;
      }
      if (this.lyricsStatus === 'instrumental') {
        listEl.innerHTML = '<div class="music-lyric-state">♫ Bản nhạc không lời (Instrumental)</div>';
        return;
      }
      if (this.lyricsStatus === 'empty') {
        listEl.innerHTML = '<div class="music-lyric-state">Chưa tìm thấy lời đồng bộ cho bài này.<br><span class="music-lyric-hint">Kéo thả file .lrc vào màn hình hoặc chuột phải để nạp lời.</span></div>';
        return;
      }
      if (this.lyricsStatus === 'plain') {
        if (listEl.classList && typeof listEl.classList.add === 'function') {
          listEl.classList.remove('trio-mode');
          listEl.classList.add('plain-mode');
        }
        const plainLines = this.plainText.split(/\r?\n/);
        plainLines.forEach((line) => {
          const row = document.createElement('div');
          row.className = 'music-lyric-line plain';
          row.textContent = line || ' ';
          listEl.appendChild(row);
        });
        return;
      }

      this.renderSyncedTrio();
    },

    saveCustomLrc(track, artist, lrcText) {
      const parsed = parseLrc(lrcText);
      const key = normalizeKey(track || this.state.track, artist || this.state.artist);
      if (!key || key === '::') return false;
      const entry = {
        found: true,
        instrumental: false,
        syncedLyrics: parsed.length ? String(lrcText || '') : '',
        plainLyrics: parsed.length ? '' : String(lrcText || ''),
        trackName: track || this.state.track,
        artistName: artist || this.state.artist,
        duration: Math.round((this.state.durationMs || 0) / 1000),
        source: 'local-lrc',
      };
      this.writeLyricsCache(key, entry);
      if (key === this.activeTrackKey) {
        this.applyLyricsResult(key, entry);
      }
      return true;
    },

    async importLrcFile(file) {
      if (!file) return false;
      if (!this.state.found) {
        if (typeof showToast === 'function') {
          showToast('📄', 'Chưa có bài hát', 'Hãy mở phát bài hát trên Spotify trước khi gắn file .lrc.', 'warn');
        }
        return false;
      }
      const text = await file.text();
      const ok = this.saveCustomLrc(this.state.track, this.state.artist, text);
      if (ok && typeof showToast === 'function') {
        showToast('📄', 'Đã nạp lời bài hát', `Đã gắn ${file.name} cho "${this.state.track}".`, 'success');
      }
      return ok;
    },

    async handleDroppedFile(file) {
      if (!file) return;
      const nameLow = String(file.name || '').toLowerCase();
      const typeLow = String(file.type || '').toLowerCase();
      if (nameLow.endsWith('.lrc')) {
        await this.importLrcFile(file);
        return;
      }
      if (typeLow.startsWith('video/') || typeLow.startsWith('image/')) {
        await this.setBackgroundFile(file);
      }
    },

    openBackgroundPicker() {
      const inp = document.getElementById('music-bg-file-input');
      if (inp) inp.click();
    },

    openLrcPicker() {
      const inp = document.getElementById('music-lrc-file-input');
      if (inp) inp.click();
    },

    openContextMenu(x, y) {
      const menu = document.getElementById('music-context-menu');
      if (!menu) return;
      menu.hidden = false;
      const vw = typeof window !== 'undefined' ? window.innerWidth : 1180;
      const vh = typeof window !== 'undefined' ? window.innerHeight : 700;
      const maxX = Math.max(8, vw - 220);
      const maxY = Math.max(8, vh - 140);
      menu.style.left = `${Math.min(x, maxX)}px`;
      menu.style.top = `${Math.min(y, maxY)}px`;
    },

    closeContextMenu() {
      const menu = document.getElementById('music-context-menu');
      if (menu) menu.hidden = true;
    },

    revokeBgUrl() {
      if (this.bgObjectUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
        try { URL.revokeObjectURL(this.bgObjectUrl); } catch (e) {}
      }
      this.bgObjectUrl = '';
    },

    readSavedBgFitMode() {
      try {
        const raw = localStorage.getItem(BG_FIT_STORAGE_KEY);
        if (VALID_BG_FITS.has(raw)) return raw;
      } catch (e) {}
      return 'auto';
    },

    setBgFitMode(mode) {
      const next = VALID_BG_FITS.has(mode) ? mode : 'auto';
      this.bgFitMode = next;
      try { localStorage.setItem(BG_FIT_STORAGE_KEY, next); } catch (e) {}
      this.updateEffectiveBgFit();
      this.closeContextMenu();
    },

    updateEffectiveBgFit() {
      const view = document.getElementById('music-lyrics-view');
      const imgEl = document.getElementById('music-bg-img');
      const vidEl = document.getElementById('music-bg-video');
      const ambImg = document.getElementById('music-bg-ambient-img');
      const ambVid = document.getElementById('music-bg-ambient-video');
      const effective = resolveEffectiveBgFit(this.bgFitMode, this.mediaWidth, this.mediaHeight);

      if (view && typeof view.setAttribute === 'function') {
        view.setAttribute('data-bg-effective-fit', effective);
      }

      if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function') {
        document.querySelectorAll('[data-bg-fit-opt]').forEach((btn) => {
          const isMatch = btn.getAttribute('data-bg-fit-opt') === this.bgFitMode;
          if (btn.classList && typeof btn.classList.toggle === 'function') {
            btn.classList.toggle('active', isMatch);
          }
        });
      }

      const showAmbient = effective === 'contain';
      if (vidEl && !vidEl.hidden) {
        if (ambImg) ambImg.hidden = true;
        if (ambVid) {
          if (showAmbient && vidEl.src) {
            if (ambVid.src !== vidEl.src) ambVid.src = vidEl.src;
            ambVid.hidden = false;
          } else {
            if (typeof ambVid.pause === 'function') ambVid.pause();
            if (typeof ambVid.removeAttribute === 'function') ambVid.removeAttribute('src');
            ambVid.hidden = true;
          }
        }
      } else {
        if (ambVid) {
          if (typeof ambVid.pause === 'function') ambVid.pause();
          if (typeof ambVid.removeAttribute === 'function') ambVid.removeAttribute('src');
          ambVid.hidden = true;
        }
        if (ambImg) {
          if (showAmbient && imgEl && imgEl.src) {
            if (ambImg.src !== imgEl.src) ambImg.src = imgEl.src;
            ambImg.hidden = false;
          } else {
            ambImg.hidden = true;
          }
        }
      }
      this.syncMediaPlaybackState();
    },

    applyBackgroundBlob(blob, mimeType) {
      const imgEl = document.getElementById('music-bg-img');
      const vidEl = document.getElementById('music-bg-video');
      const ambVid = document.getElementById('music-bg-ambient-video');
      if (!imgEl || !vidEl) return;

      this.revokeBgUrl();
      this.mediaWidth = 0;
      this.mediaHeight = 0;
      if (ambVid) {
        if (typeof ambVid.pause === 'function') ambVid.pause();
        if (typeof ambVid.removeAttribute === 'function') ambVid.removeAttribute('src');
        ambVid.hidden = true;
      }

      if (!blob) {
        vidEl.pause();
        vidEl.removeAttribute('src');
        vidEl.hidden = true;
        imgEl.src = DEFAULT_BG_IMAGE;
        imgEl.hidden = false;
        this.bgMimeType = 'image/jpeg';
        if (imgEl.complete && imgEl.naturalWidth > 0) {
          this.mediaWidth = imgEl.naturalWidth;
          this.mediaHeight = imgEl.naturalHeight;
        }
        this.updateEffectiveBgFit();
        return;
      }

      const url = URL.createObjectURL(blob);
      this.bgObjectUrl = url;
      const mime = String(mimeType || blob.type || '').toLowerCase();
      this.bgMimeType = mime;

      if (mime.startsWith('video/')) {
        imgEl.hidden = true;
        vidEl.src = url;
        vidEl.hidden = false;
        this.updateEffectiveBgFit();
      } else {
        vidEl.pause();
        vidEl.removeAttribute('src');
        vidEl.hidden = true;
        imgEl.src = url;
        imgEl.hidden = false;
        if (imgEl.complete && imgEl.naturalWidth > 0) {
          this.mediaWidth = imgEl.naturalWidth;
          this.mediaHeight = imgEl.naturalHeight;
        }
        this.updateEffectiveBgFit();
      }
    },

    async restoreBackground() {
      try {
        const rec = await idbGetBg();
        if (rec && rec.blob) {
          this.applyBackgroundBlob(rec.blob, rec.mimeType);
          return;
        }
      } catch (e) {}
      this.applyBackgroundBlob(null, '');
    },

    async setBackgroundFile(file) {
      if (!file) return false;
      const mime = String(file.type || '').toLowerCase();
      if (!mime.startsWith('video/') && !mime.startsWith('image/')) {
        if (typeof showToast === 'function') {
          showToast('⚠️', 'Tệp không hợp lệ', 'Hãy chọn video (.mp4/.webm) hoặc ảnh (.gif/.png/.jpg/.webp).', 'warn');
        }
        return false;
      }
      this.applyBackgroundBlob(file, mime);
      try {
        await idbPutBg({
          blob: file,
          mimeType: mime,
          name: file.name || 'background',
          updatedAt: Date.now(),
        });
      } catch (e) {}
      if (typeof showToast === 'function') {
        showToast('🖼', 'Đã đổi nền sân khấu', `Đang hiển thị ${file.name || 'tệp nền mới'}.`, 'success');
      }
      return true;
    },

    async resetBackground() {
      this.closeContextMenu();
      this.applyBackgroundBlob(null, '');
      try {
        await idbDeleteBg();
      } catch (e) {}
      if (typeof showToast === 'function') {
        showToast('↺', 'Đã khôi phục nền', 'Đã đưa sân khấu về nền mặc định.', 'success');
      }
    },
  };

  globalThis.MusicStage = MusicStage;
})();
