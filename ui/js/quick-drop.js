'use strict';

/* =====================================================
   DESKTOP QUICK DROP (ui/js/quick-drop.js)
   Encrypted PC <-> Phone clipboard & original file drop
   backed by /api/drop + native Windows Clipboard/Downloads.
   ===================================================== */
const QuickDropModule = {
  seenKey: 'ls_quick_drop_seen_ids',
  autoCopyKey: 'ls_quick_drop_autocopy',
  autoSaveKey: 'ls_quick_drop_autosave',
  items: [],
  pendingFile: null,
  initialized: false,
  savedPaths: {},

  isAutoCopy() {
    try { return localStorage.getItem(this.autoCopyKey) !== '0'; } catch { return true; }
  },

  isAutoSave() {
    try { return localStorage.getItem(this.autoSaveKey) !== '0'; } catch { return true; }
  },

  setAutoCopy(enabled) {
    try { localStorage.setItem(this.autoCopyKey, enabled ? '1' : '0'); } catch {}
  },

  setAutoSave(enabled) {
    try { localStorage.setItem(this.autoSaveKey, enabled ? '1' : '0'); } catch {}
  },

  readSeenIds() {
    try { return new Set(JSON.parse(localStorage.getItem(this.seenKey) || '[]')); } catch { return new Set(); }
  },

  saveSeenIds(set) {
    try { localStorage.setItem(this.seenKey, JSON.stringify([...set].slice(-80))); } catch {}
  },

  fmtBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  },

  setBadge(count) {
    const badge = document.getElementById('quick-drop-badge');
    if (!badge) return;
    if (count > 0) {
      badge.textContent = count > 9 ? '9+' : String(count);
      badge.hidden = false;
    } else {
      badge.hidden = true;
    }
  },

  openModal() {
    const overlay = document.getElementById('quick-drop-modal-overlay');
    if (!overlay) return;
    const ac = document.getElementById('qd-autocopy-toggle');
    const as = document.getElementById('qd-autosave-toggle');
    const em = document.getElementById('qd-explorer-menu-toggle');
    if (ac) ac.checked = this.isAutoCopy();
    if (as) as.checked = this.isAutoSave();
    if (em && window.electronAPI && typeof window.electronAPI.getExplorerContextMenu === 'function') {
      window.electronAPI.getExplorerContextMenu().then((enabled) => {
        em.checked = Boolean(enabled);
      }).catch(() => {});
    }
    this.setBadge(0);
    overlay.classList.add('open');
    this.renderList();
  },

  toggleModal() {
    const overlay = document.getElementById('quick-drop-modal-overlay');
    if (overlay && overlay.classList.contains('open')) this.closeModal();
    else this.openModal();
  },

  closeModal() {
    const overlay = document.getElementById('quick-drop-modal-overlay');
    if (overlay) overlay.classList.remove('open');
  },

  bindPasteSupport() {
    document.addEventListener('paste', (e) => {
      const overlay = document.getElementById('quick-drop-modal-overlay');
      if (!overlay || !overlay.classList.contains('open')) return;
      const items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      for (const it of items) {
        if (it.type && it.type.startsWith('image/')) {
          const f = it.getAsFile();
          if (f) {
            e.preventDefault();
            this.selectFile(f);
            break;
          }
        }
      }
    });
  },

  async setExplorerMenu(enabled) {
    if (!window.electronAPI || typeof window.electronAPI.setExplorerContextMenu !== 'function') return;
    try {
      const state = await window.electronAPI.setExplorerContextMenu(Boolean(enabled));
      if (typeof showToast === 'function') {
        showToast(
          state ? '⚡' : 'ℹ️',
          state ? 'Đã bật menu chuột phải Explorer' : 'Đã tắt menu chuột phải Explorer',
          state ? 'Chuột phải bất kỳ file nào → "Gửi sang Điện thoại (AyakaDesk)".' : 'Đã gỡ mục khỏi menu chuột phải.',
          state ? 'success' : ''
        );
      }
    } catch (err) {
      if (typeof showToast === 'function') showToast('⚠️', 'Không cập nhật được', err.message || String(err), 'warn');
    }
  },

  bindNativePushListener() {
    if (!window.electronAPI || typeof window.electronAPI.onQuickDropPushed !== 'function') return;
    window.electronAPI.onQuickDropPushed((payload) => {
      if (payload && payload.ok && typeof TelegramModule !== 'undefined' && typeof TelegramModule.cloudRequest === 'function') {
        TelegramModule.cloudRequest('/api/drop', { method: 'GET' })
          .then((res) => {
            if (Array.isArray(res && res.items)) {
              this.items = res.items;
              const seen = this.readSeenIds();
              res.items.forEach((it) => { if (it && it.id) seen.add(it.id); });
              this.saveSeenIds(seen);
              this.renderList();
            }
          })
          .catch(() => {});
      }
    });
  },

  selectFile(file) {
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      if (typeof showToast === 'function') showToast('⚠️', 'File quá lớn', 'Quick Drop hỗ trợ tối đa 25 MB mỗi file.', 'warn');
      return;
    }
    this.pendingFile = file;
    const info = document.getElementById('qd-picked-file');
    if (info) {
      info.textContent = `Đã đính kèm: ${file.name || 'clipboard.png'} (${this.fmtBytes(file.size)})`;
      info.hidden = false;
    }
  },

  clearFile() {
    this.pendingFile = null;
    const info = document.getElementById('qd-picked-file');
    if (info) { info.hidden = true; info.textContent = ''; }
  },

  arrayBufferToBase64(buf) {
    const bytes = new Uint8Array(buf);
    let bin = '';
    const step = 0x8000;
    for (let i = 0; i < bytes.length; i += step) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + step));
    }
    return btoa(bin);
  },

  async sendFromModal() {
    const txtEl = document.getElementById('qd-text-input');
    const btn = document.getElementById('qd-send-btn');
    const text = (txtEl && txtEl.value || '').trim();
    const file = this.pendingFile;
    if (!text && !file) {
      if (typeof showToast === 'function') showToast('ℹ️', 'Trống nội dung', 'Nhập chữ/link hoặc dán ảnh Ctrl+V trước nha.', '');
      return;
    }
    if (btn) btn.disabled = true;
    try {
      const body = { sender: 'pc', text };
      if (file) {
        const buf = await file.arrayBuffer();
        body.fileName = file.name || `pc_${Date.now()}.png`;
        body.mimeType = file.type || 'application/octet-stream';
        body.dataBase64 = this.arrayBufferToBase64(buf);
      }
      const res = await TelegramModule.cloudRequest('/api/drop', { method: 'POST', body });
      if (Array.isArray(res && res.items)) {
        const seen = this.readSeenIds();
        if (res.item && res.item.id) seen.add(res.item.id);
        this.saveSeenIds(seen);
        this.items = res.items;
        this.renderList();
      }
      if (Number(res && res.updatedAt) > 0) TelegramModule._lastCloudUpdatedAt = Number(res.updatedAt);
      if (txtEl) txtEl.value = '';
      this.clearFile();
      if (typeof showToast === 'function') showToast('⚡', 'Đã gửi sang Ayaka', 'Điện thoại sẽ nhận được ngay.', 'success');
    } catch (err) {
      if (typeof showToast === 'function') showToast('⚠️', 'Gửi thất bại', err.message || 'Không gửi được sang Worker.', 'warn');
    } finally {
      if (btn) btn.disabled = false;
    }
  },

  async copyText(text) {
    try {
      if (window.electronAPI && typeof window.electronAPI.copyTextNative === 'function') {
        await window.electronAPI.copyTextNative(text);
      } else {
        await navigator.clipboard.writeText(text);
      }
      if (typeof showToast === 'function') showToast('📋', 'Đã sao chép', 'Đã chép nội dung vào Clipboard Windows.', 'success');
    } catch (err) {
      if (typeof showToast === 'function') showToast('⚠️', 'Không copy được', err.message || '', 'warn');
    }
  },

  async downloadDropFile(item, silentAuto = false, applyAsWallpaper = false) {
    const config = TelegramModule.readConfig();
    if (!config.cloudUrl) return null;
    const baseUrl = TelegramModule.normalizeCloudUrl(config.cloudUrl);
    const secret = await TelegramModule.cloudSyncSecret();
    const res = await fetch(`${baseUrl}/api/drop/${encodeURIComponent(item.id)}/file`, {
      headers: { authorization: `Bearer ${secret}` },
      cache: 'no-store',
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = await res.arrayBuffer();
    if (applyAsWallpaper && typeof MusicStage !== 'undefined' && MusicStage && typeof MusicStage.setBackgroundFile === 'function') {
      const mime = item.mimeType || 'image/webp';
      const blob = new Blob([buf], { type: mime });
      blob.name = item.fileName || 'ayaka-bg.webp';
      await MusicStage.setBackgroundFile(blob);
      if (typeof showToast === 'function') {
        showToast('🖼', 'Đã đặt nền Sân khấu Nhạc', `${item.fileName || 'Ảnh từ điện thoại'} đang hiển thị trên PC.`, 'success');
      }
    }
    if (window.electronAPI && typeof window.electronAPI.saveQuickDropFile === 'function') {
      const b64 = this.arrayBufferToBase64(buf);
      const savedPath = await window.electronAPI.saveQuickDropFile(item.fileName || `drop_${item.id}.bin`, b64);
      this.savedPaths[item.id] = savedPath;
      this.renderList();
      if (!silentAuto && !applyAsWallpaper && typeof showToast === 'function') {
        showToast('💾', 'Đã lưu vào Downloads\\VeloDesk', savedPath, 'success');
      }
      return savedPath;
    }
    return null;
  },

  async deleteDrop(id) {
    try {
      const res = await TelegramModule.cloudRequest('/api/drop/delete', { method: 'POST', body: { id } });
      this.items = Array.isArray(res && res.items) ? res.items : this.items.filter((x) => x.id !== id);
      if (Number(res && res.updatedAt) > 0) TelegramModule._lastCloudUpdatedAt = Number(res.updatedAt);
      this.renderList();
    } catch (err) {
      if (typeof showToast === 'function') showToast('⚠️', 'Không xóa được', err.message || '', 'warn');
    }
  },

  async clearAll() {
    try {
      await TelegramModule.cloudRequest('/api/drop/delete', { method: 'POST', body: { all: true } });
      this.items = [];
      this.renderList();
      if (typeof showToast === 'function') showToast('✨', 'Đã dọn sạch', 'Hộp AirDrop đã trống.', 'success');
    } catch (err) {
      if (typeof showToast === 'function') showToast('⚠️', 'Không dọn được', err.message || '', 'warn');
    }
  },

  async onCloudDrops(drops) {
    if (!Array.isArray(drops)) return;
    this.items = drops;
    const seen = this.readSeenIds();
    const nowMs = Date.now();
    let newFromPhone = 0;

    for (const item of drops) {
      if (!item || !item.id || seen.has(item.id)) continue;
      seen.add(item.id);
      const isFresh = (nowMs - (Number(item.createdAt) || 0)) < 120000;
      if (item.sender === 'mobile' && (this.initialized || isFresh)) {
        newFromPhone += 1;
        if (item.hasFile && item.intent === 'pc_wallpaper') {
          this.downloadDropFile(item, true, true)
            .then(() => {
              if (window.electronAPI && typeof window.electronAPI.showNotification === 'function') {
                window.electronAPI.showNotification({
                  title: '🖼 Đã đổi nền Sân khấu Nhạc',
                  body: item.fileName || 'Ảnh HD từ Ayaka Desk',
                });
              }
            })
            .catch(() => {});
        } else if (item.hasFile && this.isAutoSave()) {
          this.downloadDropFile(item, true)
            .then((savedPath) => {
              if (window.electronAPI && typeof window.electronAPI.showNotification === 'function') {
                window.electronAPI.showNotification({
                  title: '⚡ Ảnh/file mới từ Ayaka',
                  body: `Đã lưu vào Downloads\\VeloDesk: ${item.fileName || savedPath}`,
                });
              }
              if (typeof showToast === 'function') {
                showToast('⚡', 'Nhận file từ điện thoại', `Đã lưu ${item.fileName || 'file'} vào Downloads\\VeloDesk`, 'success');
              }
            })
            .catch(() => {});
        } else if ((item.text || item.url) && this.isAutoCopy()) {
          const val = item.text || item.url;
          this.copyText(val).catch(() => {});
          if (window.electronAPI && typeof window.electronAPI.showNotification === 'function') {
            window.electronAPI.showNotification({
              title: '⚡ Đã chép vào Clipboard',
              body: val.slice(0, 120),
            });
          }
        }
      }
    }

    this.saveSeenIds(seen);
    this.initialized = true;
    const overlay = document.getElementById('quick-drop-modal-overlay');
    if (overlay && overlay.classList.contains('open')) {
      this.renderList();
    } else if (newFromPhone > 0) {
      this.setBadge(newFromPhone);
    }
  },

  renderList() {
    const host = document.getElementById('qd-items-list');
    if (!host) return;
    host.textContent = '';
    if (!this.items.length) {
      const empty = document.createElement('div');
      empty.style.cssText = 'padding:14px;text-align:center;color:var(--text-muted);font-size:0.74rem;border:1px dashed var(--border);border-radius:8px;';
      empty.textContent = 'Chưa có mục nào. Dán chữ/ảnh (Ctrl+V) để gửi thẳng sang Ayaka trên điện thoại.';
      host.appendChild(empty);
      return;
    }

    for (const item of this.items) {
      const row = document.createElement('div');
      row.style.cssText = 'padding:9px 11px;border-radius:9px;border:1px solid var(--border);background:var(--bg-card);display:flex;flex-direction:column;gap:6px;';

      const head = document.createElement('div');
      head.style.cssText = 'display:flex;justify-content:space-between;font-size:0.68rem;color:var(--text-soft);';
      const who = document.createElement('strong');
      who.textContent = item.sender === 'mobile' ? '📱 Từ điện thoại (Ayaka)' : '💻 Từ máy tính';
      const time = document.createElement('span');
      const hhmm = new Date(item.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
      time.textContent = item.hasFile ? `${this.fmtBytes(item.byteSize)} · ${hhmm}` : hhmm;
      head.append(who, time);

      const content = document.createElement('div');
      content.style.cssText = 'font-size:0.76rem;color:var(--text-main);white-space:pre-wrap;word-break:break-word;';
      content.textContent = item.hasFile
        ? `${item.fileName}${item.text ? `\n${item.text}` : ''}`
        : (item.text || item.url || '');

      const actions = document.createElement('div');
      actions.style.cssText = 'display:flex;flex-wrap:wrap;gap:6px;';

      if (item.text || item.url) {
        const cp = document.createElement('button');
        cp.type = 'button';
        cp.className = 'cal-action-btn';
        cp.textContent = '📋 Copy';
        cp.onclick = () => this.copyText(item.text || item.url);
        actions.appendChild(cp);
      }
      if (item.url) {
        const op = document.createElement('button');
        op.type = 'button';
        op.className = 'cal-action-btn';
        op.textContent = '↗ Mở link';
        op.onclick = () => window.electronAPI?.openExternal?.(item.url);
        actions.appendChild(op);
      }
      if (item.hasFile) {
        const isMedia = item.kind === 'image' || /^(image|video)\//i.test(item.mimeType || '');
        if (isMedia) {
          const wp = document.createElement('button');
          wp.type = 'button';
          wp.className = 'cal-action-btn';
          wp.textContent = '🖼 Đặt nền Nhạc';
          wp.onclick = () => this.downloadDropFile(item, true, true);
          actions.appendChild(wp);
        }
        const savedPath = this.savedPaths[item.id];
        const dl = document.createElement('button');
        dl.type = 'button';
        dl.className = 'cal-action-btn';
        dl.textContent = savedPath ? '💾 Lưu lại' : '💾 Lưu Downloads\\VeloDesk';
        dl.onclick = () => this.downloadDropFile(item, false);
        actions.appendChild(dl);
        if (savedPath) {
          const rev = document.createElement('button');
          rev.type = 'button';
          rev.className = 'cal-action-btn';
          rev.textContent = '📂 Mở thư mục';
          rev.onclick = () => window.electronAPI?.revealFileInFolder?.(savedPath);
          actions.appendChild(rev);
        }
      }
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'cal-action-btn';
      del.style.color = 'var(--accent-danger)';
      del.textContent = 'Xóa';
      del.onclick = () => this.deleteDrop(item.id);
      actions.appendChild(del);

      row.append(head, content, actions);
      host.appendChild(row);
    }
  },
};

QuickDropModule.bindPasteSupport();
QuickDropModule.bindNativePushListener();
