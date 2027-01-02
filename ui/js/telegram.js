'use strict';

const CLOUD_REFRESH_INTERVAL_MS = 5000;

const TelegramModule = {
  tokenKey: 'ls_telegram_bot_token',
  chatIdKey: 'ls_telegram_allowed_chat_id',
  cloudUrlKey: 'ls_telegram_cloud_url',
  cloudConsentKey: 'ls_telegram_cloud_consent',
  nowPlayingShareKey: 'ls_cloud_share_now_playing',
  _lastNowPlayingKey: '',
  _lastNowPlayingSentAt: 0,
  _lastPcMediaKey: '',
  _lastPcMediaSentAt: 0,
  _lastCloudUpdatedAt: 0,
  _executedMediaCmdIds: new Set(),
  updateIdKey: 'ls_telegram_last_update_id',
  commandQueue: Promise.resolve(),
  pendingNaturalRequest: null,
  dailyDigestInFlight: new Set(),
  dailyDigestSent: new Set(),
  cloudSyncTimer: null,
  cloudRefreshTimer: null,
  suppressCloudSync: false,
  cloudSettingsPersistenceWarning: '',

  readConfig() {
    try {
      return {
        token: localStorage.getItem(this.tokenKey) || '',
        chatId: localStorage.getItem(this.chatIdKey) || '',
        cloudUrl: localStorage.getItem(this.cloudUrlKey) || '',
      };
    } catch (error) {
      this.setStatus('Không thể đọc cài đặt Telegram trên thiết bị.');
      return { token: '', chatId: '' };
    }
  },

  setStatus(message) {
    const status = document.getElementById('telegram-status');
    if (status) status.textContent = message || 'Chưa thiết lập';
  },

  async restoreCloudSettings() {
    if (
      !window.electronAPI ||
      typeof window.electronAPI.getTelegramCloudSettings !== 'function'
    ) return;

    const saved = await window.electronAPI.getTelegramCloudSettings();
    const cloudUrl = localStorage.getItem(this.cloudUrlKey) || (saved && saved.cloudUrl) || '';
    const chatId = localStorage.getItem(this.chatIdKey) || (saved && saved.chatId) || '';
    if (!cloudUrl) return;

    const settings = {
      cloudUrl: this.normalizeCloudUrl(cloudUrl),
      chatId,
      consent: localStorage.getItem(this.cloudConsentKey) === '1'
        || Boolean(saved && saved.consent),
    };
    if (settings.chatId && !/^[1-9]\d{0,18}$/.test(settings.chatId)) {
      throw new Error('Chat ID đã lưu không hợp lệ; vui lòng kiểm tra cài đặt Telegram.');
    }

    localStorage.setItem(this.cloudUrlKey, settings.cloudUrl);
    localStorage.setItem(this.chatIdKey, settings.chatId);
    localStorage.setItem(this.cloudConsentKey, settings.consent ? '1' : '0');
    await window.electronAPI.setTelegramCloudSettings(settings);
  },

  async initialize() {
    if (
      !window.electronAPI ||
      typeof window.electronAPI.configureTelegram !== 'function'
    ) {
      this.setStatus('Telegram Bot chỉ hoạt động trong ứng dụng desktop.');
      return;
    }

    try {
      await this.restoreCloudSettings();
      this.cloudSettingsPersistenceWarning = '';
    } catch (error) {
      this.cloudSettingsPersistenceWarning =
        error.message || 'Không thể khôi phục cài đặt Telegram đã lưu trên máy.';
    }

    await window.electronAPI.onTelegramStatus((message) => this.setStatus(message));
    await window.electronAPI.onTelegramCommand((payload) => {
      this.commandQueue = this.commandQueue
        .then(() => this.handleCommand(payload))
        .catch(() => this.setStatus('Không xử lý được lệnh Telegram.'));
      return this.commandQueue;
    });

    const config = this.readConfig();
    if (config.cloudUrl) {
      try {
        await window.electronAPI.configureTelegram('', '');
      } catch (error) {
        this.setStatus(error.message || 'Không thể tắt polling cục bộ khi dùng Worker.');
      }
      this.startCloudRefresh();
      try {
        await this.syncCloudState(false);
        this.setStatus(this.cloudSettingsPersistenceWarning
          ? `Sora đang chạy 24/7 trên Worker. ${this.cloudSettingsPersistenceWarning}`
          : 'Sora đang chạy 24/7 trên Worker và dữ liệu đã đồng bộ.');
      } catch (error) {
        this.setStatus(error.message || 'Không thể kết nối Worker đồng bộ; sẽ tự thử lại sau 10 giây.');
      }
      return;
    }
    if (!config.token || !config.chatId) {
      this.setStatus(this.cloudSettingsPersistenceWarning || 'Chưa thiết lập Telegram Bot.');
      return;
    }

    try {
      await window.electronAPI.configureTelegram(config.token, config.chatId);
      this.setStatus('Đang kết nối Telegram Bot...');
    } catch (error) {
      this.setStatus(error.message || 'Không thể khởi động Telegram Bot.');
    }
  },

  async openSettings() {
    try {
      await this.restoreCloudSettings();
    } catch (error) {
      this.setStatus(error.message || 'Không thể khôi phục cài đặt Telegram đã lưu trên máy.');
    }
    const config = this.readConfig();
    document.getElementById('telegram-bot-token').value = '';
    document.getElementById('telegram-bot-token').placeholder = config.token
      ? 'Đã lưu trên máy — để trống nếu giữ token hiện tại'
      : config.cloudUrl
        ? 'Bot token đã lưu mã hóa trên Worker — không cần nhập lại'
      : 'Để trống khi khôi phục Worker 24/7; chỉ nhập khi cấu hình bot mới';
    document.getElementById('telegram-chat-id').value = config.chatId;
    document.getElementById('telegram-chat-id').placeholder =
      'Chỉ cần khi cấu hình bot mới; có thể để trống khi khôi phục Worker';
    document.getElementById('telegram-cloud-url').value = config.cloudUrl;
    document.getElementById('telegram-cloud-key').value = '';
    document.getElementById('telegram-cloud-consent').checked =
      localStorage.getItem(this.cloudConsentKey) === '1';
    const npShareEl = document.getElementById('telegram-now-playing-share');
    if (npShareEl) npShareEl.checked = localStorage.getItem(this.nowPlayingShareKey) === '1';
    document.getElementById('telegram-cloud-key').placeholder = config.cloudUrl
      ? 'Đã lưu an toàn trên máy — để trống nếu giữ khóa hiện tại'
      : 'Nhập SYNC_SECRET nếu chưa lưu trong Windows Credential Manager';
    document.getElementById('telegram-modal-overlay').classList.add('open');
  },

  closeSettings() {
    document.getElementById('telegram-modal-overlay').classList.remove('open');
  },

  syncLiveWebTopbarBtn() {
    const btn = document.getElementById('live-web-presence-btn');
    const dot = document.getElementById('live-web-dot');
    if (!btn) return;
    const on = localStorage.getItem(this.nowPlayingShareKey) === '1';
    btn.classList.toggle('is-live-on', on);
    btn.title = on
      ? 'Đang phát Live Status lên gkietsosad.pages.dev (Nhấn để tắt)'
      : 'Phát Live Status nhạc & osu! lên gkietsosad.pages.dev (Nhấn để bật)';
    if (dot) dot.style.background = on ? '#4ade80' : '#71717a';
  },

  toggleNowPlayingShare() {
    const next = localStorage.getItem(this.nowPlayingShareKey) !== '1';
    this.setNowPlayingShare(next);
    if (typeof showToast === 'function') {
      showToast(
        next ? '🟢' : '⚪',
        next ? 'Đã bật Live Web Status' : 'Đã tắt Live Web Status',
        next
          ? 'Đang chia sẻ bài hát, lời đang hát & osu! lên gkietsosad.pages.dev.'
          : 'Đã ẩn trạng thái trực tiếp trên website.',
        next ? 'success' : ''
      );
    }
  },

  setNowPlayingShare(enabled) {
    try {
      localStorage.setItem(this.nowPlayingShareKey, enabled ? '1' : '0');
      this._lastNowPlayingKey = '';
      this._lastNowPlayingSentAt = 0;
      this._lastLyricSentAt = 0;
      this.syncLiveWebTopbarBtn();
      const cfg = this.readConfig();
      if (!cfg.cloudUrl) return;
      if (!enabled) {
        this.cloudRequest('/api/public/now-playing', { method: 'POST', body: { isPlaying: false, track: '', osuRunning: false } }).catch(() => {});
      } else if (typeof MusicStage !== 'undefined' && MusicStage && MusicStage.state) {
        this.publishNowPlaying({
          track: MusicStage.state.found ? MusicStage.state.track : '',
          artist: MusicStage.state.found ? MusicStage.state.artist : '',
          album: MusicStage.state.found ? MusicStage.state.album : '',
          source: MusicStage.state.source || 'Spotify',
          isPlaying: Boolean(MusicStage.state.found && MusicStage.state.playing),
          lyricLine: MusicStage.state.found && MusicStage.state.playing && typeof MusicStage.getActiveLyricText === 'function'
            ? MusicStage.getActiveLyricText()
            : '',
          osuRunning: Boolean(MusicStage.state.osuRunning),
          osuBeatmap: MusicStage.state.osuBeatmap || '',
        });
      }
    } catch (_e) {}
  },

  publishNowPlaying(media) {
    try {
      if (localStorage.getItem(this.nowPlayingShareKey) !== '1') return;
      const cfg = this.readConfig();
      if (!cfg.cloudUrl || !media) return;
      const isPlaying = Boolean(media.isPlaying && media.track);
      const track = isPlaying ? String(media.track || '').trim() : '';
      const artist = isPlaying ? String(media.artist || '').trim() : '';
      const album = isPlaying ? String(media.album || '').trim() : '';
      const source = String(media.source || 'Spotify').trim() || 'Spotify';
      const lyricLine = isPlaying ? String(media.lyricLine || '').trim().slice(0, 140) : '';
      const osuRunning = Boolean(media.osuRunning);
      const osuBeatmap = osuRunning ? String(media.osuBeatmap || '').trim().slice(0, 120) : '';
      const coreKey = `${isPlaying ? 1 : 0}::${source}::${track}::${artist}::${osuRunning ? 1 : 0}::${osuBeatmap}`;
      const fullKey = `${coreKey}::${lyricLine}`;
      const nowMs = Date.now();
      const coreChanged = coreKey !== this._lastNowPlayingCoreKey;
      const lyricChanged = fullKey !== this._lastNowPlayingKey;
      if (!coreChanged) {
        if (!isPlaying && !osuRunning) return;
        if (!lyricChanged && (nowMs - (this._lastNowPlayingSentAt || 0)) < 60000) return;
        if (lyricChanged && (nowMs - (this._lastLyricSentAt || 0)) < 8000) return;
      }
      this._lastNowPlayingCoreKey = coreKey;
      this._lastNowPlayingKey = fullKey;
      this._lastNowPlayingSentAt = nowMs;
      if (lyricChanged) this._lastLyricSentAt = nowMs;
      this.cloudRequest('/api/public/now-playing', {
        method: 'POST',
        body: { track, artist, album, source, isPlaying, lyricLine, osuRunning, osuBeatmap },
      }).catch(() => {});
    } catch (_e) {}
  },

  async copySavedCloudKey() {
    try {
      const secret = await this.cloudSyncSecret();
      if (!secret) {
        if (typeof showToast === 'function') showToast('⚠️', 'Chưa có khóa', 'Chưa tìm thấy Cloud Sync Key trong Windows Credential Manager.', 'warn');
        return;
      }
      await navigator.clipboard.writeText(secret);
      if (typeof showToast === 'function') showToast('📋', 'Đã sao chép khóa', 'Đã copy Cloud Sync Key vào Clipboard — bấm Ctrl+V trên web.', 'success');
    } catch (error) {
      if (typeof showToast === 'function') showToast('⚠️', 'Không copy được', error.message || 'Không đọc được kho khóa Windows.', 'warn');
    }
  },

  cloudSnapshot() {
    let tombstones = [];
    try {
      tombstones = JSON.parse(localStorage.getItem('ls_cloud_tombstones') || '[]');
    } catch (error) {
      tombstones = [];
    }
    const rawEx = State.exercises && typeof State.exercises === 'object'
      ? State.exercises
      : { chapters: [], items: [], customSubjects: [] };
    return {
      source: 'pc',
      events: (State.events || []).map((event) => ({
        id: event.id,
        date: event.date,
        title: event.title,
        start: event.start,
        end: event.end,
        category: event.category,
        source: event.source,
        color: event.color,
        location: event.location,
        subjectId: event.subjectId,
        subjectName: event.subjectName,
        subjectCode: event.subjectCode,
        recur: event.recur,
        interval: event.interval,
        until: event.until,
        diff: event.diff,
        updatedAt: event.updatedAt,
        ...(event.allDay ? { allDay: true } : {}),
      })),
      tasks: (State.tasks || []).map((task) => ({
        id: task.id,
        text: task.text,
        done: task.done,
        dueDate: task.dueDate,
        subjectId: task.subjectId,
        diff: task.diff,
        createdAt: task.createdAt,
        completedAt: task.completedAt,
        updatedAt: task.updatedAt,
      })),
      subjects: (State.subjects || []).map((subject) => ({
        id: subject.id,
        name: subject.name,
        code: subject.code,
        links: Array.isArray(subject.links)
          ? subject.links.flatMap((link) => {
              if (!link || typeof link.url !== 'string') return [];
              try {
                const url = new URL(link.url);
                return url.protocol === 'https:'
                  ? [{ label: link.label, url: url.href }]
                  : [];
              } catch (error) {
                return [];
              }
            })
          : [],
        updatedAt: subject.updatedAt,
      })),
      notes: (State.notes || [])
        .filter((note) => note && typeof note.id === 'string' && typeof note.text === 'string')
        .map((note) => ({
          id: note.id,
          text: note.text.slice(0, 1000),
          createdAt: Number(note.createdAt) || 0,
          processed: note.processed === true,
          updatedAt: Number(note.updatedAt) || Number(note.createdAt) || 0,
        })),
      exercises: {
        chapters: (Array.isArray(rawEx.chapters) ? rawEx.chapters : []).map((ch) => ({
          id: ch.id,
          subjectId: ch.subjectId || '',
          subjectName: ch.subjectName || '',
          name: ch.name || '',
          order: Number(ch.order) || 0,
          createdAt: Number(ch.createdAt) || 0,
          updatedAt: Number(ch.updatedAt) || Number(ch.createdAt) || 0,
        })),
        items: (Array.isArray(rawEx.items) ? rawEx.items : []).map((ex) => ({
          id: ex.id,
          subjectId: ex.subjectId || '',
          subjectName: ex.subjectName || '',
          chapterId: ex.chapterId || '',
          title: ex.title || '',
          prompt: ex.prompt || '',
          solution: ex.solution || '',
          diff: Number(ex.diff) || 3,
          status: ex.status || 'todo',
          source: ex.source || 'manual',
          createdAt: Number(ex.createdAt) || 0,
          updatedAt: Number(ex.updatedAt) || Number(ex.createdAt) || 0,
        })),
        customSubjects: (Array.isArray(rawEx.customSubjects) ? rawEx.customSubjects : []).map((s) => ({
          id: s.id,
          name: s.name || '',
          code: s.code || '',
          updatedAt: Number(s.updatedAt) || 0,
        })),
      },
      tombstones,
    };
  },

  async cloudSyncSecret() {
    if (!window.electronAPI || typeof window.electronAPI.getCloudSyncSecret !== 'function') {
      throw new Error('Không thể truy cập kho khóa bảo mật của Windows.');
    }
    const secret = await window.electronAPI.getCloudSyncSecret();
    if (!secret) throw new Error('Chưa lưu Cloud sync key trong Windows Credential Manager.');
    return secret;
  },

  normalizeCloudUrl(value) {
    let parsed;
    try {
      parsed = new URL(value.trim());
    } catch (error) {
      throw new Error('Worker URL không hợp lệ.');
    }
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.search || parsed.hash) {
      throw new Error('Worker URL phải là HTTPS hợp lệ, không chứa thông tin đăng nhập.');
    }
    return parsed.toString().replace(/\/+$/, '');
  },

  async cloudRequest(path, options = {}, urlOverride = '', secretOverride = '') {
    const config = this.readConfig();
    const baseUrl = this.normalizeCloudUrl(urlOverride || config.cloudUrl);
    const secret = secretOverride || await this.cloudSyncSecret();
    const headers = {
      authorization: `Bearer ${secret}`,
      ...(options.body ? { 'content-type': 'application/json' } : {}),
      ...(options.headers || {}),
    };
    const response = await fetch(`${baseUrl}${path}`, {
      method: options.method || 'GET',
      cache: 'no-store',
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
    let result;
    try {
      result = await response.json();
    } catch (error) {
      throw new Error(`Worker returned an invalid response (${response.status}).`, { cause: error });
    }
    if (!response.ok) {
      throw new Error(result?.error || `Worker request failed (${response.status}).`);
    }
    return result;
  },

  async applyCloudSnapshot(snapshot) {
    if (
      !snapshot ||
      !Array.isArray(snapshot.events) ||
      !Array.isArray(snapshot.tasks) ||
      !Array.isArray(snapshot.subjects)
    ) {
      throw new Error('Worker trả về dữ liệu đồng bộ không hợp lệ.');
    }
    this.suppressCloudSync = true;
    try {
      const mergeLocalFields = (localItems, cloudItems) => {
        const localById = new Map(localItems.map((item) => [item.id, item]));
        return cloudItems.map((item) => ({
          ...(localById.get(item.id) || {}),
          ...item,
        }));
      };
      State.events = mergeLocalFields(State.events, snapshot.events);
      State.tasks = mergeLocalFields(State.tasks, snapshot.tasks);
      State.subjects = mergeLocalFields(State.subjects, snapshot.subjects);

      let notesUpdated = false;
      if (Array.isArray(snapshot.notes)) {
        const localById = new Map((State.notes || []).map((n) => [n.id, n]));
        const tombstoneNoteIds = new Set(
          (snapshot.tombstones || []).filter((t) => t && t.type === 'notes').map((t) => t.id)
        );
        const mergedMap = new Map();
        (State.notes || []).forEach((n) => {
          if (n && n.id && !tombstoneNoteIds.has(n.id)) mergedMap.set(n.id, n);
        });
        snapshot.notes.forEach((n) => {
          if (!n || typeof n.id !== 'string' || typeof n.text !== 'string') return;
          const prev = localById.get(n.id);
          if (!prev || (Number(n.updatedAt) || 0) >= (Number(prev.updatedAt) || 0)) {
            mergedMap.set(n.id, { ...(prev || {}), ...n });
          }
        });
        State.notes = [...mergedMap.values()].sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
        notesUpdated = true;
      }

      const mergePreservingUnacked = (localItems, cloudItems, tombstoneType) => {
        const localById = new Map((localItems || []).filter((x) => x && x.id).map((x) => [x.id, x]));
        const deletedIds = new Set(
          (snapshot.tombstones || []).filter((t) => t && t.type === tombstoneType).map((t) => t.id)
        );
        const out = new Map();
        (localItems || []).forEach((item) => {
          if (item && item.id && !deletedIds.has(item.id)) out.set(item.id, item);
        });
        (cloudItems || []).forEach((item) => {
          if (!item || !item.id || deletedIds.has(item.id)) return;
          const prev = localById.get(item.id);
          if (!prev || (Number(item.updatedAt) || 0) >= (Number(prev.updatedAt) || 0)) {
            out.set(item.id, { ...(prev || {}), ...item });
          }
        });
        return [...out.values()];
      };

      if (snapshot.exercises && typeof snapshot.exercises === 'object') {
        const curEx = State.exercises && typeof State.exercises === 'object'
          ? State.exercises
          : { chapters: [], items: [], customSubjects: [] };
        State.exercises = {
          chapters: mergePreservingUnacked(curEx.chapters || [], snapshot.exercises.chapters || [], 'exerciseChapters'),
          items: mergePreservingUnacked(curEx.items || [], snapshot.exercises.items || [], 'exerciseItems'),
          customSubjects: mergePreservingUnacked(curEx.customSubjects || [], snapshot.exercises.customSubjects || [], 'exerciseCustomSubjects'),
        };
      }

      const incomingNotes = Array.isArray(snapshot.pendingNotes) ? snapshot.pendingNotes : [];
      const ackNoteIds = [];
      let addedNoteCount = 0;
      if (incomingNotes.length) {
        if (!Array.isArray(State.notes)) State.notes = [];
        const existingNoteIds = new Set(State.notes.map((n) => n && n.id));
        incomingNotes.forEach((note) => {
          if (!note || typeof note.id !== 'string' || typeof note.text !== 'string' || !note.text.trim()) return;
          ackNoteIds.push(note.id);
          if (!existingNoteIds.has(note.id)) {
            State.notes.unshift({
              id: note.id,
              text: note.text.trim().slice(0, 1000),
              createdAt: Number(note.createdAt) || Date.now(),
              processed: false,
              updatedAt: Number(note.createdAt) || Date.now(),
            });
            existingNoteIds.add(note.id);
            addedNoteCount += 1;
          }
        });
      }

      localStorage.setItem('ls_cloud_tombstones', JSON.stringify(snapshot.tombstones || []));
      saveToStorage();
      localStorage.removeItem('ls_cloud_dirty');
      renderCalendar();
      renderMiniCal();
      renderTasks();
      if ((addedNoteCount > 0 || notesUpdated) && typeof renderNotes === 'function') {
        renderNotes();
        if (addedNoteCount > 0 && typeof showToast === 'function') {
          showToast('📝', 'Ghi chú mới gửi qua bàn', `Đã nhận ${addedNoteCount} ghi chú mới vào mục Ghi chú.`, 'success');
        }
      }
      SubjectsModule.render();
      if (typeof ExerciseBank !== 'undefined' && typeof ExerciseBank.render === 'function') ExerciseBank.render();
      updateWorkload();
      updateUpcoming();
      if (ackNoteIds.length) {
        this.cloudRequest('/api/notes/ack', {
          method: 'POST',
          body: { ids: ackNoteIds },
        }).catch(() => {});
      }
    } finally {
      this.suppressCloudSync = false;
    }
  },

  publishPcMediaState(media, force = false) {
    try {
      const cfg = this.readConfig();
      if (!cfg.cloudUrl || !media) return;
      const found = Boolean(media.found && media.track);
      const isPlaying = Boolean(found && media.playing);
      const volumePct = Math.max(0, Math.min(100, Math.round((Number(media.volume ?? 1)) * 100)));
      const muted = Boolean(media.muted);
      const key = `${found ? 1 : 0}|${isPlaying ? 1 : 0}|${media.track || ''}|${media.artist || ''}|${Math.round(volumePct / 2)}|${muted ? 1 : 0}`;
      const nowMs = Date.now();
      if (!force && key === this._lastPcMediaKey && (nowMs - this._lastPcMediaSentAt) < 45000) return;
      if (!force && (nowMs - this._lastPcMediaSentAt) < 1200 && key.split('|').slice(0, 4).join('|') === this._lastPcMediaKey.split('|').slice(0, 4).join('|')) return;
      this._lastPcMediaKey = key;
      this._lastPcMediaSentAt = nowMs;
      this.cloudRequest('/api/remote-media/state', {
        method: 'POST',
        body: {
          found,
          isPlaying,
          track: found ? String(media.track || '').trim() : '',
          artist: found ? String(media.artist || '').trim() : '',
          album: found ? String(media.album || '').trim() : '',
          source: String(media.source || 'Spotify'),
          positionMs: Math.max(0, Math.floor(Number(media.positionMs) || 0)),
          durationMs: Math.max(0, Math.floor(Number(media.durationMs) || 0)),
          volumePct,
          muted,
        },
      }).then((res) => {
        if (Number(res?.updatedAt) > 0) this._lastCloudUpdatedAt = Number(res.updatedAt);
        if (Array.isArray(res?.commands) && res.commands.length) {
          this.executeRemoteMediaCommands(res.commands);
        }
      }).catch(() => {});
    } catch (_e) {}
  },

  executeRemoteMediaCommands(commands) {
    if (!Array.isArray(commands) || !commands.length) return;
    if (typeof MusicStage === 'undefined' || !MusicStage) return;
    let ranAny = false;
    for (const cmd of commands) {
      if (!cmd || !cmd.id || this._executedMediaCmdIds.has(cmd.id)) continue;
      this._executedMediaCmdIds.add(cmd.id);
      if (this._executedMediaCmdIds.size > 60) {
        const first = this._executedMediaCmdIds.values().next().value;
        if (first) this._executedMediaCmdIds.delete(first);
      }
      ranAny = true;
      if (cmd.action === 'playpause') MusicStage.control('playpause');
      else if (cmd.action === 'play' && !MusicStage.state.playing) MusicStage.control('playpause');
      else if (cmd.action === 'pause' && MusicStage.state.playing) MusicStage.control('playpause');
      else if (cmd.action === 'prev') MusicStage.control('prev');
      else if (cmd.action === 'next') MusicStage.control('next');
      else if (cmd.action === 'vol_up') MusicStage.adjustVolume(10);
      else if (cmd.action === 'vol_down') MusicStage.adjustVolume(-10);
      else if (cmd.action === 'mute') MusicStage.toggleMute();
      else if (cmd.action === 'set_volume' && Number.isFinite(Number(cmd.value))) {
        MusicStage.setVolumePercent(Number(cmd.value));
      }
    }
    if (ranAny) {
      setTimeout(() => {
        this.publishPcMediaState({
          found: MusicStage.state.found,
          playing: MusicStage.state.playing,
          track: MusicStage.state.track,
          artist: MusicStage.state.artist,
          album: MusicStage.state.album,
          positionMs: MusicStage.getEstimatedPositionMs(),
          durationMs: MusicStage.state.durationMs,
          volume: MusicStage.state.volume,
          muted: MusicStage.state.muted,
        }, true);
      }, 450);
    }
  },

  async syncCloudState(forcePush = false) {
    const config = this.readConfig();
    if (!config.cloudUrl) return;
    const needsV32Push = localStorage.getItem('ls_cloud_v32_migrated') !== '1';
    const dirty = localStorage.getItem('ls_cloud_dirty') === '1';
    const shouldPush = forcePush || dirty || needsV32Push;
    const sinceParam = (!shouldPush && this._lastCloudUpdatedAt > 0) ? `?since=${this._lastCloudUpdatedAt}` : '';
    const response = shouldPush
      ? await this.cloudRequest('/api/sync', {
          method: 'POST',
          body: this.cloudSnapshot(),
        })
      : await this.cloudRequest(`/api/state${sinceParam}`);
    if (response && response.unchanged === true) {
      if (Number(response.updatedAt) > 0) this._lastCloudUpdatedAt = Number(response.updatedAt);
      return;
    }
    if (shouldPush && needsV32Push) {
      localStorage.setItem('ls_cloud_v32_migrated', '1');
    }
    const snapshot = response.snapshot || response;
    if (Number(response?.updatedAt || snapshot?.updatedAt) > 0) {
      this._lastCloudUpdatedAt = Number(response.updatedAt || snapshot.updatedAt);
    }
    if (Array.isArray(snapshot?.remoteMediaQueue) && snapshot.remoteMediaQueue.length) {
      this.executeRemoteMediaCommands(snapshot.remoteMediaQueue);
    }
    if (Array.isArray(snapshot?.quickDrops) && typeof QuickDropModule !== 'undefined') {
      QuickDropModule.onCloudDrops(snapshot.quickDrops);
    }
    await this.applyCloudSnapshot(snapshot);
  },

  scheduleCloudSync() {
    if (!this.readConfig().cloudUrl || this.suppressCloudSync) return;
    if (this.cloudSyncTimer) clearTimeout(this.cloudSyncTimer);
    this.cloudSyncTimer = setTimeout(() => {
      this.cloudSyncTimer = null;
      this.syncCloudState(true)
        .then(() => this.setStatus('Dữ liệu lịch/task/môn học đã đồng bộ an toàn lên Worker.'))
        .catch((error) => this.setStatus(error.message || 'Không thể đồng bộ dữ liệu lên Worker.'));
    }, 800);
  },

  startCloudRefresh() {
    if (this.cloudRefreshTimer) clearInterval(this.cloudRefreshTimer);
    this.cloudRefreshTimer = setInterval(() => {
      this.syncCloudState(false)
        .catch((error) => this.setStatus(error.message || 'Không thể tải dữ liệu mới từ Worker.'));
    }, CLOUD_REFRESH_INTERVAL_MS);
  },

  async saveSettings() {
    const config = this.readConfig();
    const enteredToken = document.getElementById('telegram-bot-token').value.trim();
    const token = enteredToken || config.token;
    const chatId = document.getElementById('telegram-chat-id').value.trim();
    const cloudUrlInput = document.getElementById('telegram-cloud-url').value.trim();
    const enteredCloudSecret = document.getElementById('telegram-cloud-key').value.trim();
    const cloudConsent = document.getElementById('telegram-cloud-consent').checked;
    if (cloudUrlInput) {
      if (!cloudConsent) {
        this.setStatus('Cần đồng ý đồng bộ dữ liệu lên Worker trước khi bật chế độ 24/7.');
        return;
      }
      if ((token || chatId) && !/^[1-9]\d{0,18}$/.test(chatId)) {
        this.setStatus('Chat ID phải là số dương của cuộc trò chuyện riêng.');
        return;
      }
      if (!window.electronAPI || typeof window.electronAPI.setCloudSyncSecret !== 'function') {
        this.setStatus('Không tìm thấy kho khóa bảo mật của Windows.');
        return;
      }

      let workerConfigured = false;
      let settingsPersisted = false;
      try {
        const cloudUrl = this.normalizeCloudUrl(cloudUrlInput);
        const cloudSecret = enteredCloudSecret || await this.cloudSyncSecret();
        await window.electronAPI.setCloudSyncSecret(cloudSecret);
        const snapshot = this.cloudSnapshot();
        if (token) {
          await this.cloudRequest('/api/configure', {
            method: 'POST',
            body: { botToken: token, chatId, snapshot },
          }, cloudUrl, cloudSecret);
        } else {
          await this.cloudRequest('/api/sync', {
            method: 'POST',
            body: snapshot,
          }, cloudUrl, cloudSecret);
        }
        workerConfigured = true;
        await window.electronAPI.setTelegramCloudSettings({
          cloudUrl,
          chatId,
          consent: true,
        });
        settingsPersisted = true;
        localStorage.setItem(this.cloudUrlKey, cloudUrl);
        localStorage.setItem(this.chatIdKey, chatId);
        localStorage.setItem(this.cloudConsentKey, '1');
        localStorage.removeItem(this.tokenKey);
        localStorage.removeItem(this.updateIdKey);
        await window.electronAPI.configureTelegram('', '');
        document.getElementById('telegram-bot-token').value = '';
        document.getElementById('telegram-cloud-key').value = '';
        await this.syncCloudState(false);
        this.startCloudRefresh();
        this.setStatus('Sora đã kết nối Worker 24/7; dữ liệu cần thiết đã đồng bộ.');
        showToast('🤖', 'Đã bật Sora 24/7', 'Lịch, task và môn học đã đồng bộ; ghi chú vẫn ở riêng trên máy.', 'success');
        return;
      } catch (error) {
        const detail = error.message || 'Không thể cấu hình Worker 24/7.';
        this.setStatus(workerConfigured && !settingsPersisted
          ? `Worker đã nhận cấu hình nhưng app chưa lưu được cài đặt trên máy: ${detail}`
          : detail);
        return;
      }
    }
    if (config.cloudUrl) {
      this.setStatus('Đang dùng chế độ Worker. Hãy giữ Worker URL hoặc ngắt kết nối cloud trước khi chuyển chế độ.');
      return;
    }
    if (!token || !chatId) {
      this.setStatus('Cần nhập Bot Token và Chat ID.');
      return;
    }
    if (!/^[1-9]\d{0,18}$/.test(chatId)) {
      this.setStatus('Chat ID phải là số dương của cuộc trò chuyện riêng.');
      return;
    }
    if (!window.electronAPI || typeof window.electronAPI.configureTelegram !== 'function') {
      this.setStatus('Không tìm thấy kết nối với ứng dụng desktop.');
      return;
    }

    try {
      localStorage.setItem(this.tokenKey, token);
      localStorage.setItem(this.chatIdKey, chatId);
      if (enteredToken && enteredToken !== config.token) {
        localStorage.removeItem(this.updateIdKey);
      }
      await window.electronAPI.configureTelegram(token, chatId);
      document.getElementById('telegram-bot-token').value = '';
      this.setStatus('Đã lưu. Đang kết nối Telegram Bot...');
      showToast('🤖', 'Đã lưu Telegram Bot', 'Bot đang kết nối với Telegram.', 'success');
    } catch (error) {
      this.setStatus(error.message || 'Không thể lưu cài đặt Telegram.');
    }
  },

  async disconnect() {
    if (!window.electronAPI || typeof window.electronAPI.configureTelegram !== 'function') {
      this.setStatus('Không tìm thấy kết nối với ứng dụng desktop.');
      return;
    }
    try {
      const config = this.readConfig();
      if (config.cloudUrl) {
        if (!window.confirm('Ngắt Worker sẽ xóa bản lịch/task/môn học đã đồng bộ trên cloud và tắt bot 24/7. Dữ liệu trên máy vẫn được giữ. Tiếp tục?')) {
          return;
        }
        await this.cloudRequest('/api/disconnect', { method: 'POST' });
        if (typeof window.electronAPI.deleteCloudSyncSecret === 'function') {
          await window.electronAPI.deleteCloudSyncSecret();
        }
        if (typeof window.electronAPI.deleteTelegramCloudSettings === 'function') {
          await window.electronAPI.deleteTelegramCloudSettings();
        }
        if (this.cloudRefreshTimer) clearInterval(this.cloudRefreshTimer);
        this.cloudRefreshTimer = null;
        localStorage.removeItem(this.cloudUrlKey);
        localStorage.removeItem(this.cloudConsentKey);
        localStorage.removeItem('ls_cloud_dirty');
        localStorage.removeItem('ls_cloud_tombstones');
      }
      await window.electronAPI.configureTelegram('', '');
      localStorage.removeItem(this.tokenKey);
      localStorage.removeItem(this.chatIdKey);
      document.getElementById('telegram-bot-token').value = '';
      document.getElementById('telegram-chat-id').value = '';
      this.setStatus('Đã ngắt kết nối Telegram Bot.');
      showToast('🤖', 'Đã ngắt kết nối', 'Token đã được xóa khỏi thiết bị.', 'success');
    } catch (error) {
      this.setStatus(error.message || 'Không thể ngắt kết nối Telegram.');
    }
  },

  async sendReminder(text) {
    const config = this.readConfig();
    if (config.cloudUrl) {
      try {
        await this.cloudRequest('/api/send', {
          method: 'POST',
          body: { text },
        });
        return true;
      } catch (error) {
        this.setStatus('Không gửi được lời nhắc Telegram qua Worker.');
        return false;
      }
    }
    if (
      !config.token ||
      !config.chatId ||
      !window.electronAPI ||
      typeof window.electronAPI.sendTelegramMessage !== 'function'
    ) return false;
    try {
      await window.electronAPI.sendTelegramMessage(text);
      return true;
    } catch (error) {
      this.setStatus('Không gửi được lời nhắc Telegram.');
      return false;
    }
  },

  buildEveningDigest(now = new Date()) {
    const today = fmtDate(now);
    const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const events = getEventsForDate(today)
      .filter((event) => event.end <= currentTime)
      .sort((a, b) => a.start.localeCompare(b.start));
    const completedTasks = State.tasks.filter((task) => {
      const completedAt = Number(task.completedAt);
      return task.done && Number.isFinite(completedAt) && fmtDate(new Date(completedAt)) === today;
    });
    if (!events.length && !completedTasks.length) return '';

    const persona = globalThis.SoraPersona;
    const lines = [persona ? persona.eveningIntro() : 'Sora đâyy, mình tổng kết một ngày của anh nè 🌙'];
    if (completedTasks.length) {
      lines.push('', `✅ Hôm nay anh đã làm xong ${completedTasks.length} việc:`);
      completedTasks.slice(0, 12).forEach((task) => lines.push(`• ${task.text}`));
      if (completedTasks.length > 12) lines.push(`… và ${completedTasks.length - 12} việc khác.`);
    }
    if (events.length) {
      lines.push('', `📅 Có ${events.length} lịch đã hoàn thành hôm nay:`);
      events.slice(0, 12).forEach((event) => {
        const location = event.location ? ` · ${event.location}` : '';
        lines.push(`• ${event.start}–${event.end} ${event.title}${location}`);
      });
      if (events.length > 12) lines.push(`… và ${events.length - 12} lịch khác.`);
    }
    lines.push('', persona ? persona.eveningClosing() : 'Hôm nay anh vất vả rồi! Tắt máy nghỉ ngơi sớm thôi nha. Chúc anh ngủ ngon 🌙💜');
    const message = lines.join('\n');
    return message.length > 3800 ? `${message.slice(0, 3780)}\n… Nội dung đã được rút gọn.` : message;
  },

  limitTelegramMessage(lines) {
    const message = lines.join('\n');
    return message.length > 3800 ? `${message.slice(0, 3780)}\n… Nội dung đã được rút gọn.` : message;
  },

  eventStatus(event, today, now) {
    const start = new Date(`${today}T${event.start}:00`);
    const end = new Date(`${today}T${event.end}:00`);
    if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) return '';
    if (now < start) {
      const minutes = Math.ceil((start.getTime() - now.getTime()) / 60000);
      if (minutes < 60) return `còn ${minutes} phút`;
      const hours = Math.floor(minutes / 60);
      const remainder = minutes % 60;
      return remainder ? `còn ${hours} giờ ${remainder} phút` : `còn ${hours} giờ`;
    }
    return now < end ? 'đang diễn ra' : 'đã qua';
  },

  buildMidnightDigest(now = new Date()) {
    const today = fmtDate(now);
    const yesterdayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    const yesterday = fmtDate(yesterdayDate);
    const yesterdayEvents = getEventsForDate(yesterday)
      .sort((a, b) => a.start.localeCompare(b.start));
    const yesterdayTasks = State.tasks.filter((task) => {
      const completedAt = Number(task.completedAt);
      return task.done && Number.isFinite(completedAt) && fmtDate(new Date(completedAt)) === yesterday;
    });
    const todayEvents = getEventsForDate(today)
      .sort((a, b) => a.start.localeCompare(b.start));

    if (!yesterdayEvents.length && !yesterdayTasks.length && !todayEvents.length) return '';

    const persona = globalThis.SoraPersona;
    const lines = [persona ? persona.midnightIntro() : 'Sora đâyy. Qua 12 giờ đêm rồi, tổng kết lại ngày vừa xong với xem trước lịch ngày mới nha 🌙'];
    if (yesterdayTasks.length) {
      lines.push('', `✅ Ngày vừa qua anh đã làm xong ${yesterdayTasks.length} việc:`);
      yesterdayTasks.slice(0, 12).forEach((task) => lines.push(`• ${task.text}`));
      if (yesterdayTasks.length > 12) lines.push(`… và ${yesterdayTasks.length - 12} việc khác.`);
    }
    if (yesterdayEvents.length) {
      lines.push('', `📅 Có ${yesterdayEvents.length} lịch đã hoàn thành ngày vừa qua:`);
      yesterdayEvents.slice(0, 12).forEach((event) => {
        const location = event.location ? ` · ${event.location}` : '';
        lines.push(`• ${event.start}–${event.end} ${event.title}${location}`);
      });
      if (yesterdayEvents.length > 12) lines.push(`… và ${yesterdayEvents.length - 12} lịch khác.`);
    }
    if (todayEvents.length) {
      lines.push('', `🗓️ Lịch ngày mới (${this.formatVietnameseDate(now)}) — ${todayEvents.length} lịch:`);
      todayEvents.slice(0, 12).forEach((event) => {
        const location = event.location ? ` · ${event.location}` : '';
        lines.push(`• ${event.start}–${event.end} ${event.title}${location}`);
      });
      if (todayEvents.length > 12) lines.push(`… và ${todayEvents.length - 12} lịch khác.`);
    } else {
      lines.push('', `🗓️ Ngày mới (${this.formatVietnameseDate(now)}) chưa có lịch cố định nào.`);
    }
    lines.push('', persona ? persona.midnightClosing(todayEvents.length > 0) : 'Chúc anh ngủ ngon 🌙');
    return this.limitTelegramMessage(lines);
  },

  findSubjectForEvent(event) {
    const subjects = Array.isArray(State.subjects) ? State.subjects : [];
    if (globalThis.SoraNaturalLanguage && typeof globalThis.SoraNaturalLanguage.findSubjectForRecord === 'function') {
      return globalThis.SoraNaturalLanguage.findSubjectForRecord(event, subjects);
    }
    if (event.subjectId) {
      const byId = subjects.find((subject) => subject.id === event.subjectId);
      if (byId) return byId;
    }
    const code = (event.subjectCode || '').toLowerCase();
    const name = (event.subjectName || '').toLowerCase();
    const title = (event.title || event.text || '').toLowerCase();
    return subjects.find((subject) => {
      const subjectName = (subject.name || '').toLowerCase();
      const subjectCode = (subject.code || '').toLowerCase();
      return (
        (code && subjectCode === code) ||
        (name && subjectName === name) ||
        (subjectName && title.includes(subjectName)) ||
        (subjectCode && title.includes(subjectCode))
      );
    });
  },

  formatVietnameseDate(date) {
    const weekdays = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
    return `${weekdays[date.getDay()]}, ngày ${date.getDate()} tháng ${date.getMonth() + 1}`;
  },

  buildAgendaMessage(now, events, tasks) {
    const today = fmtDate(now);
    const persona = globalThis.SoraPersona;
    const summary = [
      events.length ? `${events.length} lịch` : '',
      tasks.length ? `${tasks.length} việc cần làm` : '',
    ].filter(Boolean).join(' và ');
    const intro = persona
      ? persona.agendaIntro(this.formatVietnameseDate(now), summary)
      : [
          `Sora đâyy, hôm nay là ${this.formatVietnameseDate(now)} nè 🌸`,
          summary ? `Hôm nay anh có ${summary} đó, nhớ sắp xếp thời gian nha!` : 'Hôm nay anh rảnh rang luôn, chưa có lịch hay việc nào gấp hết á ✨',
        ];
    const lines = [
      ...intro,
      '',
      `📅 Lịch trong ngày (${events.length}):`,
    ];
    if (events.length) {
      events.slice(0, 12).forEach((event) => {
        const location = event.location ? ` · ${event.location.replace(/\s+/g, ' ').trim()}` : '';
        const status = this.eventStatus(event, today, now);
        const detail = status ? ` · ${status}` : '';
        const name = event.title.length > 180 ? `${event.title.slice(0, 177)}…` : event.title;
        lines.push(`• ${event.start}–${event.end} ${name}${location}${detail}`);
      });
      if (events.length > 12) lines.push(`… và ${events.length - 12} lịch khác.`);
    } else {
      lines.push('• Hôm nay không có lịch nào cả.');
    }

    lines.push('', `📌 Việc cần xử lý (${tasks.length}):`);
    if (tasks.length) {
      tasks.slice(0, 12).forEach((task) => {
        const dueLabel = task.dueDate
          ? ` — ${task.dueDate < today ? `quá hạn ${task.dueDate}` : task.dueDate === today ? 'hạn hôm nay' : `hạn ${task.dueDate}`}`
          : '';
        const subject = (Array.isArray(State.subjects) ? State.subjects : [])
          .find((item) => item.id === task.subjectId);
        const subjectLabel = subject ? ` · ${subject.name}` : '';
        const text = task.text.length > 180 ? `${task.text.slice(0, 177)}…` : task.text;
        lines.push(`• ${text}${dueLabel}${subjectLabel}`);
      });
      if (tasks.length > 12) lines.push(`… và ${tasks.length - 12} việc khác.`);
    } else {
      lines.push('• Chưa có việc nào cần xử lý.');
    }
    const soonExams = (globalThis.SoraNaturalLanguage && typeof globalThis.SoraNaturalLanguage.collectUpcomingExams === 'function')
      ? globalThis.SoraNaturalLanguage.collectUpcomingExams(State.events || [], today, 7)
      : [];
    if (soonExams.length) {
      lines.push('', `🎯 Radar kỳ thi (7 ngày tới — ${soonExams.length} môn):`);
      soonExams.slice(0, 4).forEach((exam) => {
        const countdown = persona ? persona.formatExamCountdown(exam.daysLeft) : `còn ${exam.daysLeft} ngày`;
        const loc = exam.location ? ` · ${exam.location}` : '';
        const dateText = persona ? persona.formatDisplayDate(exam.date) : exam.date;
        lines.push(`• ${exam.title} — ${countdown} (${dateText} ${exam.start}${loc})`);
      });
    }
    lines.push('', persona ? persona.agendaClosing(Boolean(events.length || tasks.length || soonExams.length)) : 'Cố lên nha anh 💜');
    return this.limitTelegramMessage(lines);
  },

  buildCourseResourcesMessage(events, tasks = []) {
    const courses = [];
    const seen = new Set();
    [...events, ...tasks].forEach((record) => {
      const subject = this.findSubjectForEvent(record);
      if (!subject) return;
      const key = `subject:${subject.id}`;
      if (seen.has(key)) return;
      seen.add(key);
      courses.push(subject);
    });
    if (!courses.length) return '';

    const persona = globalThis.SoraPersona;
    const lines = [persona ? persona.resourcesIntro() : 'Đây là những tài nguyên có thể sử dụng trong ngày hôm nay nè 📚', ''];
    courses.slice(0, 10).forEach((subject) => {
      const code = subject.code ? ` (${subject.code})` : '';
      lines.push(`• ${subject.name}${code}`);
      const links = Array.isArray(subject.links)
        ? subject.links.filter(
            (link) =>
              link &&
              typeof link.url === 'string' &&
              /^https?:\/\/\S+$/i.test(link.url.trim())
          )
        : [];
      if (!links.length) {
        lines.push('  • Chưa có link tài liệu trong Tủ Môn Học.');
      } else {
        links.slice(0, 8).forEach((link) => {
          const label = (typeof link.label === 'string' ? link.label : 'Tài liệu')
            .replace(/\s+/g, ' ')
            .trim();
          lines.push(`  • ${label}: ${link.url.trim()}`);
        });
        if (links.length > 8) lines.push(`  • … và ${links.length - 8} link khác.`);
      }
    });
    if (courses.length > 10) lines.push(`… và ${courses.length - 10} môn khác.`);
    return this.limitTelegramMessage(lines);
  },

  buildTodayMessages(now = new Date(), includeAllTasks = true) {
    const today = fmtDate(now);
    const events = getEventsForDate(today).sort((a, b) => a.start.localeCompare(b.start));
    const pending = State.tasks.filter((task) => !task.done);
    const filteredTasks = includeAllTasks
      ? pending
      : pending.filter((task) => task.dueDate && task.dueDate <= today);
    const tasks = globalThis.SoraNaturalLanguage && typeof globalThis.SoraNaturalLanguage.sortPendingTasks === 'function'
      ? globalThis.SoraNaturalLanguage.sortPendingTasks(filteredTasks, today)
      : filteredTasks;
    if (!events.length && !tasks.length) return [];
    const agenda = this.buildAgendaMessage(now, events, tasks);
    const resources = this.buildCourseResourcesMessage(events, tasks);
    return [agenda, resources].filter(Boolean);
  },

  buildMorningDigest(now = new Date()) {
    return this.buildTodayMessages(now, true);
  },

  async sendScheduledDigest(storageKey, date, message) {
    const messages = (Array.isArray(message) ? message : [message]).filter(Boolean);
    if (!messages.length) return;
    const sentKey = `${storageKey}:${date}`;
    if (this.dailyDigestSent.has(sentKey)) return;
    try {
      if (localStorage.getItem(storageKey) === date || this.dailyDigestInFlight.has(storageKey)) return;
    } catch (error) {
      this.setStatus('Không thể kiểm tra lịch sử bản tin Telegram.');
      return;
    }
    this.dailyDigestInFlight.add(storageKey);
    try {
      if (!(await this.sendReminder(messages[0]))) return;
      this.dailyDigestSent.add(sentKey);
      localStorage.setItem(storageKey, date);
      for (const extra of messages.slice(1)) {
        await this.sendReminder(extra);
      }
    } catch (error) {
      this.setStatus('Không thể lưu trạng thái bản tin Telegram.');
    } finally {
      this.dailyDigestInFlight.delete(storageKey);
    }
  },

  async checkDailyDigests(now = new Date()) {
    const config = this.readConfig();
    if (config.cloudUrl) return;
    if (!config.token || !config.chatId) return;

    const date = fmtDate(now);
    const minuteOfDay = now.getHours() * 60 + now.getMinutes();
    if (minuteOfDay >= 0 && minuteOfDay < 90) {
      await this.sendScheduledDigest(
        `ls_telegram_evening_digest_${config.chatId}`,
        date,
        this.buildMidnightDigest(now)
      );
    }
    if (minuteOfDay >= 5 * 60 + 30 && minuteOfDay < 7 * 60 + 30) {
      await this.sendScheduledDigest(
        `ls_telegram_morning_digest_${config.chatId}`,
        date,
        this.buildMorningDigest(now)
      );
    }
  },

  todayMessage(now = new Date()) {
    return this.buildTodayMessages(now, true);
  },

  addDaysToDateKey(dateStr, deltaDays) {
    const date = new Date(`${dateStr}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + deltaDays);
    return date.toISOString().slice(0, 10);
  },

  dateLabelFromKey(dateStr) {
    const date = new Date(`${dateStr}T00:00:00Z`);
    const weekdays = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
    return `${weekdays[date.getUTCDay()]}, ngày ${date.getUTCDate()} tháng ${date.getUTCMonth() + 1}`;
  },

  pickSuggestedSubject(today) {
    const subjects = Array.isArray(State.subjects) ? State.subjects : [];
    if (!subjects.length || !globalThis.SoraNaturalLanguage) return null;
    const pending = globalThis.SoraNaturalLanguage.sortPendingTasks(
      (State.tasks || []).filter((task) => !task.done),
      today
    );
    for (const task of pending) {
      const matched = globalThis.SoraNaturalLanguage.findSubjectForRecord(task, subjects);
      if (matched) {
        const reason = task.dueDate
          ? (task.dueDate < today ? 'có việc quá hạn' : task.dueDate === today ? 'hạn hôm nay' : `hạn ${globalThis.SoraPersona.formatDisplayDate(task.dueDate)}`)
          : 'đang có bài cần làm';
        return { name: matched.name, reason };
      }
    }
    return null;
  },

  buildDateAgendaMessage(targetDate, now = new Date()) {
    const today = fmtDate(now);
    const isTomorrow = targetDate === this.addDaysToDateKey(today, 1);
    const events = getEventsForDate(targetDate).sort((a, b) => a.start.localeCompare(b.start));
    const tasks = globalThis.SoraNaturalLanguage.sortPendingTasks(
      (State.tasks || []).filter((task) => !task.done && task.dueDate === targetDate),
      today
    );
    const summary = [
      events.length ? `${events.length} lịch` : '',
      tasks.length ? `${tasks.length} việc tới hạn` : '',
    ].filter(Boolean).join(' và ');
    const lines = [
      ...globalThis.SoraPersona.dateAgendaIntro(this.dateLabelFromKey(targetDate), summary, { isTomorrow }),
    ];
    if (events.length) {
      lines.push('', `📅 Lịch (${events.length}):`);
      events.slice(0, 12).forEach((event) => {
        const location = event.location ? ` · ${event.location}` : '';
        lines.push(`• ${event.start}–${event.end} ${event.title}${location}`);
      });
      if (events.length > 12) lines.push(`… và ${events.length - 12} lịch khác.`);
    }
    if (tasks.length) {
      lines.push('', `📌 Việc tới hạn (${tasks.length}):`);
      tasks.slice(0, 12).forEach((task) => lines.push(`• ${task.text}`));
      if (tasks.length > 12) lines.push(`… và ${tasks.length - 12} việc khác.`);
    }
    return this.limitTelegramMessage(lines);
  },

  buildWeekMessage(now = new Date(), offsetDays = 0) {
    const today = fmtDate(now);
    const startDate = this.addDaysToDateKey(today, offsetDays);
    const endDate = this.addDaysToDateKey(startDate, 6);
    const dayBlocks = [];
    let totalEvents = 0;

    for (let i = 0; i < 7; i += 1) {
      const dStr = this.addDaysToDateKey(startDate, i);
      const events = getEventsForDate(dStr).sort((a, b) => a.start.localeCompare(b.start));
      if (!events.length) continue;
      totalEvents += events.length;
      dayBlocks.push(`📅 ${this.dateLabelFromKey(dStr)}:`);
      events.slice(0, 6).forEach((event) => {
        const location = event.location ? ` · ${event.location}` : '';
        dayBlocks.push(`• ${event.start}–${event.end} ${event.title}${location}`);
      });
      if (events.length > 6) dayBlocks.push(`• … và ${events.length - 6} lịch khác.`);
    }

    const rangeLabel = `${globalThis.SoraPersona.formatDisplayDate(startDate)} – ${globalThis.SoraPersona.formatDisplayDate(endDate)}`;
    const lines = [...globalThis.SoraPersona.weekIntro(rangeLabel, totalEvents)];
    if (dayBlocks.length) lines.push('', ...dayBlocks);
    return this.limitTelegramMessage(lines);
  },

  buildNextEventMessage(now = new Date()) {
    const today = fmtDate(now);
    const events = getEventsForDate(today).sort((a, b) => a.start.localeCompare(b.start));
    for (const event of events) {
      const start = new Date(`${today}T${event.start}:00`);
      const end = new Date(`${today}T${event.end}:00`);
      if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) continue;
      if (now >= start && now < end) {
        return globalThis.SoraPersona.nextEventReply(event, 0, { ongoing: true });
      }
      if (now < start) {
        const minsLeft = Math.max(1, Math.ceil((start.getTime() - now.getTime()) / 60000));
        return globalThis.SoraPersona.nextEventReply(event, minsLeft, { ongoing: false });
      }
    }
    return globalThis.SoraPersona.nextEventReply(null, 0);
  },

  buildFreeSlotsMessage(targetDate, now = new Date()) {
    const today = fmtDate(now);
    const nowMinutes = now.getHours() * 60 + now.getMinutes();
    const slots = globalThis.SoraNaturalLanguage.findFreeSlotsForDate({
      dateStr: targetDate,
      events: getEventsForDate(targetDate),
      todayStr: today,
      nowMinutes,
      slotLen: 60,
    });
    const label = targetDate === today
      ? 'hôm nay'
      : targetDate === this.addDaysToDateKey(today, 1)
        ? 'ngày mai'
        : this.dateLabelFromKey(targetDate);
    return globalThis.SoraPersona.freeSlotsReply(label, slots, this.pickSuggestedSubject(today));
  },

  buildSubjectLinksMessage(query) {
    const subjects = Array.isArray(State.subjects) ? State.subjects : [];
    const matched = globalThis.SoraNaturalLanguage.findSubjectForRecord({ title: query }, subjects)
      || subjects.find((subject) => {
        const needle = this.foldForMatch(query);
        if (!needle) return false;
        const name = this.foldForMatch(subject && subject.name);
        const code = this.foldForMatch(subject && subject.code);
        return (name && (name.includes(needle) || needle.includes(name)))
          || (code && (code.includes(needle) || needle.includes(code)));
      });
    if (!matched) return globalThis.SoraPersona.subjectNotFoundForLinks(query);
    return globalThis.SoraPersona.subjectLinksReply(matched);
  },

  buildDeadlinesMessage(now = new Date()) {
    const today = fmtDate(now);
    const pending = globalThis.SoraNaturalLanguage.sortPendingTasks(
      (State.tasks || []).filter((task) => !task.done),
      today
    );
    return this.limitTelegramMessage([globalThis.SoraPersona.deadlinesReply(pending, today)]);
  },

  deleteMatchingExams({ mode = 'all', query = '', date = '' }) {
    const exams = (State.events || []).filter((ev) => globalThis.SoraNaturalLanguage.isExamEvent(ev));
    if (!exams.length) return 0;
    let toRemove = [];
    if (mode === 'all' || mode === 'old') {
      toRemove = exams;
    } else {
      const needle = this.foldForMatch(query);
      toRemove = exams.filter((ev) => {
        if (date && ev.date !== date) return false;
        if (!needle) return Boolean(date);
        const hay = this.foldForMatch(`${ev.title || ''} ${ev.subjectCode || ''} ${ev.subjectName || ''} ${ev.location || ''}`);
        return hay.includes(needle);
      });
    }
    if (!toRemove.length) return 0;
    const removeIds = new Set(toRemove.map((ev) => ev.id));
    State.events = State.events.filter((ev) => !removeIds.has(ev.id));
    saveToStorage();
    renderCalendar();
    renderMiniCal();
    updateWorkload();
    updateUpcoming();
    return removeIds.size;
  },

  buildExamRadarMessage(now = new Date()) {
    const today = fmtDate(now);
    const exams = globalThis.SoraNaturalLanguage.collectUpcomingExams(State.events || [], today);
    return this.limitTelegramMessage([globalThis.SoraPersona.examRadarReply(exams)]);
  },

  getPendingNotes() {
    return Array.isArray(State.notes)
      ? State.notes.filter(
          (note) => note && typeof note.id === 'string' && typeof note.text === 'string' && !note.processed
        )
      : [];
  },

  findSubject(name) {
    const query = (name || '').trim().toLowerCase();
    return query
      ? State.subjects.find(
          (subject) =>
            subject &&
            (((subject.name || '').toLowerCase() === query) ||
              ((subject.code || '').toLowerCase() === query))
        )
      : null;
  },

  notesMessage(pageArgument = '') {
    const persona = globalThis.SoraPersona;
    const notes = this.getPendingNotes();
    if (!notes.length) return persona.validationError('notesEmpty');
    const pageText = (pageArgument || '').trim();
    if (pageText && !/^\d+$/.test(pageText)) return persona.validationError('notesUsage');
    const page = pageText ? Number(pageText) : 1;
    if (!Number.isSafeInteger(page) || page < 1) return persona.validationError('notesUsage');
    const start = (page - 1) * 10;
    const visibleNotes = notes.slice(start, start + 10);
    if (!visibleNotes.length) return persona.validationError('notesPageMissing');
    const lines = [`📝 Ghi chú em đang giữ cho anh (${notes.length}) · Trang ${page}:`];
    visibleNotes.forEach((note, index) => {
      const text = note.text.replace(/\s+/g, ' ').trim();
      lines.push(`${start + index + 1}. ${text.length > 180 ? `${text.slice(0, 177)}…` : text}`);
    });
    if (start + 10 < notes.length) lines.push(`… còn nữa ở trang ${page + 1} nha anh!`);
    return lines.join('\n');
  },

  parseTaskFromNoteInput(argument) {
    const raw = (argument || '').trim();
    const separator = raw.indexOf('|');
    const main = (separator < 0 ? raw : raw.slice(0, separator)).trim();
    const subjectName = separator < 0 ? '' : raw.slice(separator + 1).trim();
    const fields = main ? main.split(/\s+/) : [];
    if (!/^\d+$/.test(fields[0] || '') || fields.length > 2 || (separator >= 0 && !subjectName)) {
      return { error: 'format' };
    }
    const noteNumber = Number(fields[0]);
    if (!Number.isSafeInteger(noteNumber) || noteNumber < 1) return { error: 'format' };
    const dueDate = fields[1] ? this.parseEventDate(fields[1]) : '';
    if (fields[1] && !dueDate) return { error: 'date' };
    return { noteNumber, dueDate, subjectName };
  },

  parseEventFromNoteInput(argument) {
    const raw = (argument || '').trim();
    const separator = raw.indexOf('|');
    const main = (separator < 0 ? raw : raw.slice(0, separator)).trim();
    const subjectName = separator < 0 ? '' : raw.slice(separator + 1).trim();
    const fields = main ? main.split(/\s+/) : [];
    if (
      fields.length < 5 ||
      !/^\d+$/.test(fields[0] || '') ||
      (separator >= 0 && !subjectName)
    ) return { error: 'format' };
    const noteNumber = Number(fields[0]);
    if (!Number.isSafeInteger(noteNumber) || noteNumber < 1) return { error: 'format' };
    const date = this.parseEventDate(fields[1]);
    if (!date) return { error: 'date' };
    const start = this.parseEventTime(fields[2]);
    const end = this.parseEventTime(fields[3]);
    if (!start || !end) return { error: 'time' };
    if (start >= end) return { error: 'order' };
    const location = fields.slice(4).join(' ').trim();
    if (!location || location.length > 100) return { error: 'location' };
    return { noteNumber, date, start, end, location, subjectName };
  },

  parseEventDate(value) {
    let year;
    let month;
    let day;
    let inferredYear = false;
    const now = new Date();
    const isoDate = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (isoDate) {
      year = Number(isoDate[1]);
      month = Number(isoDate[2]);
      day = Number(isoDate[3]);
    } else {
      const localDate = value.match(/^(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}))?$/);
      if (!localDate) return null;
      day = Number(localDate[1]);
      month = Number(localDate[2]);
      if (localDate[3]) {
        year = Number(localDate[3]);
      } else {
        year = now.getFullYear();
        inferredYear = true;
      }
    }

    let date = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    let dateValue = new Date(`${date}T00:00:00`);
    if (!Number.isFinite(dateValue.getTime()) || fmtDate(dateValue) !== date) return null;
    if (inferredYear) {
      const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const daysBehind = Math.round((todayMidnight.getTime() - dateValue.getTime()) / 86400000);
      if (daysBehind > 60) {
        year += 1;
        date = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        dateValue = new Date(`${date}T00:00:00`);
        if (!Number.isFinite(dateValue.getTime()) || fmtDate(dateValue) !== date) return null;
      }
    }
    return date;
  },

  parseEventTime(value) {
    const match = value.match(/^(\d{1,2})(?:[:gh](\d{2}))?$/i);
    if (!match) return null;
    const hour = Number(match[1]);
    const minute = Number(match[2] || 0);
    if (hour > 23 || minute > 59) return null;
    return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  },

  parseEventInput(argument) {
    const match = (argument || '').trim().match(/^(\S+)\s+(\S+)\s+(\S+)\s+(.+)$/);
    if (!match) return { error: 'format' };

    const date = this.parseEventDate(match[1]);
    if (!date) return { error: 'date' };
    const start = this.parseEventTime(match[2]);
    const end = this.parseEventTime(match[3]);
    if (!start || !end) return { error: 'time' };
    if (start >= end) return { error: 'order' };

    const details = match[4];
    const separator = details.indexOf('|');
    if (separator < 0) return { error: 'location' };
    const title = details.slice(0, separator).trim();
    const location = details.slice(separator + 1).trim();
    if (!title) return { error: 'title' };
    if (!location) return { error: 'location' };
    if (title.length > 250 || location.length > 100) return { error: 'length' };

    return { date, start, end, title, location };
  },

  parseNaturalMessage(text) {
    return globalThis.SoraNaturalLanguage.parseNaturalMessage(text, {
      today: fmtDate(new Date()),
      parseDate: (value) => this.parseEventDate(value),
      parseTime: (value) => this.parseEventTime(value),
    });
  },

  foldForMatch(value) {
    return String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase()
      .trim();
  },

  matchPendingTasks(pending, query) {
    const needle = this.foldForMatch(query);
    if (!needle) return [];
    const indexed = pending.map((task, index) => ({
      task,
      ordinal: index + 1,
      folded: this.foldForMatch(task.text),
    }));
    const exact = indexed.filter((item) => item.folded === needle);
    if (exact.length) return exact;
    return indexed.filter((item) => item.folded.includes(needle) || (item.folded.length >= 3 && needle.includes(item.folded)));
  },

  shouldMergePending(followUp) {
    return followUp.intent === 'fallback'
      || followUp.intent === 'help'
      || (followUp.intent === 'event' && Array.isArray(followUp.needs) && followUp.needs.length > 0);
  },

  async handleCommand(payload) {
    if (!payload || !Number.isSafeInteger(payload.updateId)) return;
    const lastUpdateId = Number(localStorage.getItem(this.updateIdKey) || '-1');
    if (payload.updateId <= lastUpdateId) return;

    const persona = globalThis.SoraPersona;
    let messageText = (payload.argument || '').trim();
    let cancelledPendingRequest = false;
    if (payload.command !== 'message') {
      this.pendingNaturalRequest = null;
    } else if (this.pendingNaturalRequest) {
      const pending = this.pendingNaturalRequest;
      this.pendingNaturalRequest = null;
      if (pending.expiresAt > Date.now()) {
        if (/^(?:hủy|huy|thôi|thoi|bỏ qua|bo qua)[.! ]*$/i.test(messageText)) {
          cancelledPendingRequest = true;
        } else if (this.shouldMergePending(this.parseNaturalMessage(messageText))) {
          messageText = `${pending.text} ${messageText}`.trim();
        }
      }
    }

    let response;
    if (payload.command === 'help') {
      response = persona.greeting({ cloudMode: false });
    } else if (payload.command === 'today') {
      response = this.todayMessage();
      if (!response || !response.length) response = persona.emptyAgenda();
    } else if (payload.command === 'add') {
      const text = (payload.argument || '').trim();
      if (!text) {
        response = persona.validationError('addUsage');
      } else if (text.length > 1000) {
        response = persona.validationError('noteLength');
      } else {
        addNote(text);
        response = persona.noteSaved(text, payload.updateId);
      }
    } else if (payload.command === 'notes') {
      response = this.notesMessage(payload.argument);
    } else if (payload.command === 'taskfromnote') {
      const parsed = this.parseTaskFromNoteInput(payload.argument);
      if (parsed.error) {
        response = parsed.error === 'date'
          ? persona.validationError('dueDate')
          : persona.validationError('taskFromNoteUsage');
      } else {
        const note = this.getPendingNotes()[parsed.noteNumber - 1];
        const subject = parsed.subjectName ? this.findSubject(parsed.subjectName) : null;
        if (!note) {
          response = persona.validationError('noteNotFound');
        } else if (parsed.subjectName && !subject) {
          response = persona.validationError('subjectNotFound');
        } else {
          State.tasks.push({
            id: uid(),
            text: note.text,
            done: false,
            diff: 0,
            dueDate: parsed.dueDate,
            subjectId: subject ? subject.id : '',
            createdAt: Date.now(),
            sourceNoteId: note.id,
          });
          markNoteProcessed(note.id, 'task');
          saveToStorage();
          renderTasks();
          response = persona.noteToTask(note.text);
        }
      }
    } else if (payload.command === 'task') {
      const text = (payload.argument || '').trim();
      if (!text) {
        response = persona.validationError('taskUsage');
      } else if (text.length > 250) {
        response = persona.validationError('taskLength');
      } else {
        const task = { id: uid(), text, done: false, diff: 0, dueDate: '', subjectId: '', createdAt: Date.now() };
        State.tasks.push(task);
        saveToStorage();
        renderTasks();
        response = persona.taskAdded(task, payload.updateId);
      }
    } else if (payload.command === 'eventfromnote') {
      const parsed = this.parseEventFromNoteInput(payload.argument);
      if (parsed.error) {
        const errorKey = {
          format: 'eventFromNoteUsage',
          date: 'date',
          time: 'time',
          order: 'order',
          location: 'location',
        }[parsed.error] || 'eventFromNoteUsage';
        response = persona.validationError(errorKey);
      } else {
        const note = this.getPendingNotes()[parsed.noteNumber - 1];
        const subject = parsed.subjectName ? this.findSubject(parsed.subjectName) : null;
        if (!note) {
          response = persona.validationError('noteNotFound');
        } else if (note.text.length > 250) {
          response = persona.validationError('noteTitleLength');
        } else if (parsed.subjectName && !subject) {
          response = persona.validationError('subjectNotFound');
        } else {
          const newEvent = {
            id: uid(),
            title: note.text,
            date: parsed.date,
            start: parsed.start,
            end: parsed.end,
            color: 'ev-teal',
            category: 'event',
            recur: 'none',
            interval: 1,
            until: '',
            location: parsed.location,
            diff: 0,
            note: note.text,
            source: 'manual',
            subjectId: subject ? subject.id : '',
            subjectName: subject ? subject.name : '',
            subjectCode: subject ? (subject.code || '') : '',
            sourceNoteId: note.id,
          };
          State.events.push(newEvent);
          State.viewDate = new Date(`${parsed.date}T00:00:00`);
          State.miniCalDate = new Date(State.viewDate);
          markNoteProcessed(note.id, 'event');
          saveToStorage();
          renderCalendar();
          renderMiniCal();
          updateWorkload();
          updateUpcoming();
          response = persona.noteToEvent(newEvent, subject ? subject.name : '');
        }
      }
    } else if (payload.command === 'event') {
      const event = this.parseEventInput(payload.argument);
      if (event.error) {
        const errorKey = {
          format: 'eventUsage',
          date: 'date',
          time: 'time',
          order: 'order',
          title: 'title',
          location: 'location',
          length: 'eventLength',
        }[event.error] || 'eventUsage';
        response = persona.validationError(errorKey);
      } else {
        const sameDayEvents = typeof getEventsForDate === 'function' ? getEventsForDate(event.date) : [];
        const conflicts = globalThis.SoraNaturalLanguage
          ? globalThis.SoraNaturalLanguage.findEventConflicts(event, sameDayEvents)
          : [];
        const newEvent = {
          id: uid(),
          title: event.title,
          date: event.date,
          start: event.start,
          end: event.end,
          color: 'ev-teal',
          category: 'event',
          recur: 'none',
          interval: 1,
          until: '',
          location: event.location,
          diff: 2,
          note: '',
          source: 'manual',
        };
        State.events.push(newEvent);
        State.viewDate = new Date(`${event.date}T00:00:00`);
        State.miniCalDate = new Date(State.viewDate);
        saveToStorage();
        renderCalendar();
        renderMiniCal();
        updateWorkload();
        updateUpcoming();
        response = persona.eventAdded(newEvent, payload.updateId, conflicts);
      }
    } else if (payload.command === 'done') {
      const ordinalText = (payload.argument || '').trim();
      const pending = State.tasks.filter((task) => !task.done);
      const ordinal = /^\d+$/.test(ordinalText) ? Number(ordinalText) : 0;
      const task = ordinal > 0 ? pending[ordinal - 1] : null;
      if (!task) {
        response = persona.validationError('taskNotFound');
      } else {
        setTaskCompletion(task, true);
        saveToStorage();
        renderTasks();
        response = persona.taskDone(task, payload.updateId);
      }
    } else if (payload.command === 'message') {
      const natural = cancelledPendingRequest
        ? { intent: 'cancel' }
        : this.parseNaturalMessage(messageText);
      if (natural.intent === 'cancel') {
        response = persona.cancelled();
      } else if (natural.intent === 'note') {
        if (!natural.text) {
          if (messageText.length <= 1000) {
            this.pendingNaturalRequest = { text: messageText, expiresAt: Date.now() + 10 * 60 * 1000 };
          }
          response = persona.missingNoteText();
        } else if (natural.text.length > 1000) {
          response = persona.validationError('noteLength');
        } else {
          addNote(natural.text);
          response = persona.noteSaved(natural.text, payload.updateId);
        }
      } else if (natural.intent === 'task') {
        if (natural.error === 'date') {
          response = persona.validationError('dueDate');
        } else if (natural.error === 'length') {
          response = persona.validationError('taskLength');
        } else if (!natural.text) {
          if (messageText.length <= 1000) {
            this.pendingNaturalRequest = { text: messageText, expiresAt: Date.now() + 10 * 60 * 1000 };
          }
          response = persona.missingTaskText();
        } else {
          const task = {
            id: uid(),
            text: natural.text,
            done: false,
            diff: 0,
            dueDate: natural.dueDate,
            subjectId: '',
            createdAt: Date.now(),
          };
          State.tasks.push(task);
          saveToStorage();
          renderTasks();
          response = persona.taskAdded(task, payload.updateId);
        }
      } else if (natural.intent === 'done') {
        const pending = State.tasks.filter((task) => !task.done);
        if (natural.ordinal > 0) {
          const task = pending[natural.ordinal - 1];
          if (!task) {
            response = persona.validationError('taskNotFound');
          } else {
            setTaskCompletion(task, true);
            saveToStorage();
            renderTasks();
            response = persona.taskDone(task, payload.updateId);
          }
        } else {
          const matches = this.matchPendingTasks(pending, natural.query);
          if (matches.length === 1) {
            setTaskCompletion(matches[0].task, true);
            saveToStorage();
            renderTasks();
            response = persona.taskDone(matches[0].task, payload.updateId);
          } else if (matches.length > 1) {
            response = persona.ambiguousTasks(matches);
          } else {
            response = persona.validationError('taskNotFound');
          }
        }
      } else if (natural.intent === 'event') {
        if (natural.error === 'date') {
          response = persona.validationError('date');
        } else if (natural.error === 'time') {
          response = persona.validationError('time');
        } else if (natural.error === 'order') {
          response = persona.validationError('order');
        } else if (natural.error === 'length') {
          response = persona.validationError('eventLength');
        } else if (natural.needs.length) {
          if (messageText.length <= 1000) {
            this.pendingNaturalRequest = { text: messageText, expiresAt: Date.now() + 10 * 60 * 1000 };
          }
          const missing = natural.needs.includes('date')
            ? 'ngày'
            : natural.needs.includes('time')
              ? 'giờ bắt đầu và giờ kết thúc'
              : natural.needs.includes('endTime')
                ? 'giờ kết thúc'
                : 'tên lịch';
          response = persona.missingEventDetail(missing);
        } else {
          const sameDayEvents = typeof getEventsForDate === 'function' ? getEventsForDate(natural.date) : [];
          const conflicts = globalThis.SoraNaturalLanguage
            ? globalThis.SoraNaturalLanguage.findEventConflicts(natural, sameDayEvents)
            : [];
          const newEvent = {
            id: uid(),
            title: natural.title,
            date: natural.date,
            start: natural.start,
            end: natural.end,
            color: 'ev-teal',
            category: 'event',
            recur: natural.recur,
            interval: natural.interval,
            until: natural.until,
            location: natural.location,
            diff: 2,
            note: '',
            source: 'manual',
            ...(natural.allDay ? { allDay: true } : {}),
          };
          State.events.push(newEvent);
          State.viewDate = new Date(`${natural.date}T00:00:00`);
          State.miniCalDate = new Date(State.viewDate);
          saveToStorage();
          renderCalendar();
          renderMiniCal();
          updateWorkload();
          updateUpcoming();
          response = persona.eventAdded(newEvent, payload.updateId, conflicts);
        }
      } else if (natural.intent === 'today') {
        response = this.todayMessage();
        if (!response || !response.length) response = persona.emptyAgenda();
      } else if (natural.intent === 'scheduleDate') {
        response = this.buildDateAgendaMessage(natural.date);
      } else if (natural.intent === 'week') {
        response = this.buildWeekMessage(new Date(), natural.offsetDays || 0);
      } else if (natural.intent === 'nextEvent') {
        response = this.buildNextEventMessage(new Date());
      } else if (natural.intent === 'freeSlots') {
        response = natural.error === 'date'
          ? persona.validationError('date')
          : this.buildFreeSlotsMessage(natural.date, new Date());
      } else if (natural.intent === 'subjectLinks') {
        response = this.buildSubjectLinksMessage(natural.query);
      } else if (natural.intent === 'deadlines') {
        response = this.buildDeadlinesMessage(new Date());
      } else if (natural.intent === 'exams') {
        response = this.buildExamRadarMessage(new Date());
      } else if (natural.intent === 'deleteExams') {
        const removed = this.deleteMatchingExams(natural);
        response = persona.examsDeletedReply(removed, natural.mode);
      } else if (natural.intent === 'completedToday') {
        response = this.buildEveningDigest();
        if (!response) response = persona.emptyCompletedToday();
      } else if (natural.intent === 'help') {
        response = persona.greeting({ cloudMode: false });
      } else if (natural.intent === 'chat') {
        response = persona.chatReply(natural.topic, payload.updateId);
      } else {
        response = persona.chatReply('fallback', payload.updateId);
      }
    } else {
      response = persona.validationError('unknownCommand');
    }

    const responses = Array.isArray(response) ? response : [response];
    for (const message of responses) {
      if (message) await window.electronAPI.sendTelegramMessage(message);
    }
    localStorage.setItem(this.updateIdKey, String(payload.updateId));
  },
};

globalThis.TelegramModule = TelegramModule;
