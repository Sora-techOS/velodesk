'use strict';

/* =====================================================
   IN-APP AUTO-UPDATER & WHAT'S NEW SHOWCASE (v3.7.1)
   ===================================================== */
const CURRENT_PC_VERSION = '3.8.0';
const PC_LAST_SEEN_VER_KEY = 'vd_pc_last_seen_ver';

const HAD_PRIOR_PC_SESSION = (() => {
  try {
    return Boolean(
      localStorage.getItem('vd_pc_last_seen_ver') ||
      localStorage.getItem('ls_v33_music_defaulted') ||
      localStorage.getItem('ls_ui_theme') ||
      localStorage.getItem('ls_events') ||
      localStorage.getItem('velodesk_events_v1')
    );
  } catch (_e) {
    return false;
  }
})();

function wnEscapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const WhatsNewModule = {
  activeVersion: CURRENT_PC_VERSION,
  autoShowTimer: null,

  RELEASES: [
    {
      version: '3.8.0',
      title: 'Có gì mới trên VeloDesk v3.8.0',
      badge: 'Mới nhất',
      items: [
        {
          icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="M7 14h10"/><path d="M9 10h6"/></svg>',
          title: 'Lyrics nổi xuyên chuột & Hỗ trợ SoundCloud / YouTube',
          tag: 'NHẠC',
          desc: 'Thanh lời trong suốt nổi trên mọi cửa sổ, click xuyên xuống VS Code/game; nhấn Alt+Shift+L để mở khóa kéo vị trí. Tự bắt SoundCloud & YouTube khi Spotify tạm dừng.',
          action: 'music',
          actionLabel: 'Mở Sân khấu Nhạc →',
        },
        {
          icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v4l3 2"/></svg>',
          title: 'Live Web Status trên gkietsosad.pages.dev (Nhạc + osu!)',
          tag: 'LIVE',
          desc: 'Công tắc 1 chạm trên Topbar phát thẳng tên bài hát, câu lyric đang hát và beatmap osu! đang chơi lên trang cá nhân.',
        },
        {
          icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
          title: 'Alt+Shift+D & Chuột phải file gửi ĐT (Nâng lên 25 MB)',
          tag: 'AIRDROP',
          desc: 'Copy file trong Downloads hoặc chụp ảnh màn hình rồi nhấn Alt+Shift+D, hoặc chuột phải file trong Explorer chọn "Gửi sang Điện thoại". Nâng giới hạn gấp 5 lần lên 25 MB.',
          action: 'airdrop',
          actionLabel: 'Mở hộp AirDrop →',
        },
        {
          icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/></svg>',
          title: 'Thẻ 3D Holographic & Ảnh Web 4K sắc nét',
          tag: 'GALLERY',
          desc: 'Thẻ ghim trên gkietsosad.pages.dev nghiêng ánh kim 3D theo chuột và lưu ảnh gốc 4K tới 4.8 MB không còn bị nén mờ.',
        },
      ],
    },
    {
      version: '3.7.1',
      title: 'Bảng "Có gì mới" tương tác (PC & Mobile)',
      badge: '',
      items: [
        {
          icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/></svg>',
          title: 'Bảng "Có gì mới" tương tác sau mỗi bản cập nhật',
          tag: 'MỚI',
          desc: 'Tự trượt nhẹ 1 lần duy nhất khi vừa lên bản mới; bấm huy hiệu VeloDesk v3.7.1 góc trên trái bất cứ lúc nào để xem lại hoặc kiểm tra cập nhật.',
        },
        {
          icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>',
          title: 'Lyrics ngân sáng theo nhịp nhạc thật & Karaoke từng chữ',
          tag: 'NHẠC',
          desc: 'Bắt biên độ âm thanh Spotify trực tiếp qua Windows WASAPI làm chữ sáng theo nhịp vocal, hỗ trợ nạp .lrc có timestamp từng chữ <mm:ss.xx>.',
          action: 'music',
          actionLabel: 'Mở Sân khấu Nhạc →',
        },
        {
          icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-4.4-4.4a2 2 0 0 0-2.8 0L6 18.4"/></svg>',
          title: '1 chạm đặt hình nền Nhạc PC từ Điện thoại',
          tag: 'ĐỒNG BỘ',
          desc: 'Làm nét ảnh trên AyakaDesk rồi bấm "Đặt nền Nhạc PC", máy tính tự nhận ngầm qua kênh AES-GCM và đổi nền ngay.',
          action: 'airdrop',
          actionLabel: 'Mở hộp AirDrop →',
        },
        {
          icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M13 2 3 14h7l-1 8 10-12h-7l1-8z"/></svg>',
          title: 'Ngủ đông siêu nhẹ RAM trên khay hệ thống',
          tag: 'HIỆU NĂNG',
          desc: 'Thu xuống System Tray sau 15 giây tự giải phóng ~85–90% RAM WebView2 (TrySuspend), bấm lại mở tức thì dưới 20 ms.',
          action: 'calendar',
          actionLabel: 'Xem Lịch & Kỳ thi →',
        },
      ],
    },
    {
      version: '3.7.0',
      title: 'Tối ưu Đồng bộ Gzip & Truyền tải',
      badge: '',
      items: [
        {
          icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>',
          title: 'Nén Gzip trước khi mã hóa AES-GCM',
          tag: 'CLOUD',
          desc: 'Giảm 60–80% dung lượng gói đồng bộ mà vẫn tương thích ngược 100% dữ liệu cũ.',
        },
        {
          icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>',
          title: 'Tự động dọn lịch sử xóa sau 14 ngày',
          tag: 'TỐI ƯU',
          desc: 'Giữ bộ nhớ đồng bộ luôn gọn nhẹ qua nhiều học kỳ.',
        },
      ],
    },
    {
      version: '3.6.5',
      title: 'AirDrop Riêng Tư & Delta Sync',
      badge: '',
      items: [
        {
          icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
          title: 'AirDrop Riêng Tư (PC ↔ Điện thoại)',
          tag: 'AIRDROP',
          desc: 'Dán Ctrl+V chữ, link hoặc ảnh gốc để bắn sang điện thoại; tự chép link vào Clipboard Windows.',
          action: 'airdrop',
          actionLabel: 'Mở hộp AirDrop →',
        },
        {
          icon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/></svg>',
          title: 'Delta Sync 0-Byte',
          tag: 'TỐC ĐỘ',
          desc: 'Chỉ tải dữ liệu khi lịch thực sự có thay đổi mới.',
        },
      ],
    },
  ],

  scheduleAutoShow() {
    let lastSeen = '';
    try {
      lastSeen = localStorage.getItem(PC_LAST_SEEN_VER_KEY) || '';
    } catch (_e) {
      return;
    }
    if (!HAD_PRIOR_PC_SESSION && !lastSeen) {
      try { localStorage.setItem(PC_LAST_SEEN_VER_KEY, CURRENT_PC_VERSION); } catch (_e) {}
      return;
    }
    if (lastSeen === CURRENT_PC_VERSION) return;
    if (this.autoShowTimer) clearTimeout(this.autoShowTimer);
    this.autoShowTimer = setTimeout(() => {
      this.autoShowTimer = null;
      const openOther = typeof document.querySelector === 'function'
        ? document.querySelector('#modal-overlay.open, #suggest-modal-overlay.open, #subject-modal-overlay.open, #telegram-modal-overlay.open, #note-event-modal-overlay.open, #exercise-modal-overlay.open, #quick-drop-modal-overlay.open')
        : null;
      if (openOther) return;
      try { localStorage.setItem(PC_LAST_SEEN_VER_KEY, CURRENT_PC_VERSION); } catch (_e) {}
      this.open(CURRENT_PC_VERSION);
    }, 650);
  },

  render(ver) {
    const rel = this.RELEASES.find((r) => r.version === ver) || this.RELEASES[0];
    this.activeVersion = rel.version;
    const titleEl = document.getElementById('wn-pc-title');
    if (titleEl) titleEl.textContent = rel.title;

    const tabsEl = document.getElementById('wn-pc-tabs');
    if (tabsEl) {
      tabsEl.innerHTML = this.RELEASES.map((r) => {
        const active = r.version === rel.version ? ' active' : '';
        return `<button type="button" class="wn-ver-pill${active}" onclick="WhatsNewModule.selectVersion('${wnEscapeHtml(r.version)}')">v${wnEscapeHtml(r.version)}</button>`;
      }).join('');
    }

    const cardsEl = document.getElementById('wn-pc-cards');
    if (cardsEl) {
      cardsEl.innerHTML = rel.items.map((item) => {
        const actionBtn = item.action && item.actionLabel
          ? `<button type="button" class="wn-card-action" onclick="WhatsNewModule.runAction('${wnEscapeHtml(item.action)}')">${wnEscapeHtml(item.actionLabel)}</button>`
          : '';
        return (
          `<div class="wn-card">`
          + `<div class="wn-card-ico" aria-hidden="true">${item.icon}</div>`
          + `<div class="wn-card-body">`
          + `<div class="wn-card-head">`
          + `<span class="wn-card-title">${wnEscapeHtml(item.title)}</span>`
          + `<span class="wn-card-tag">${wnEscapeHtml(item.tag)}</span>`
          + `</div>`
          + `<div class="wn-card-desc">${wnEscapeHtml(item.desc)}</div>`
          + actionBtn
          + `</div></div>`
        );
      }).join('');
    }
  },

  selectVersion(ver) {
    this.render(ver);
  },

  open(ver = CURRENT_PC_VERSION) {
    const overlay = document.getElementById('whats-new-modal-overlay');
    if (!overlay) return;
    this.render(ver);
    const checkBtn = document.getElementById('wn-pc-check-btn');
    if (checkBtn) {
      checkBtn.disabled = false;
      checkBtn.textContent = (typeof AppUpdater !== 'undefined' && AppUpdater.availableInfo)
        ? `✨ Cập nhật lên v${AppUpdater.availableInfo.version}`
        : '🔄 Kiểm tra cập nhật';
    }
    overlay.classList.add('open');
  },

  close() {
    const overlay = document.getElementById('whats-new-modal-overlay');
    if (overlay) overlay.classList.remove('open');
  },

  runAction(actionId) {
    this.close();
    if (actionId === 'music' && typeof switchMainView === 'function') {
      switchMainView('music');
    } else if (actionId === 'calendar' && typeof switchMainView === 'function') {
      switchMainView('calendar');
    } else if (actionId === 'airdrop' && typeof QuickDropModule !== 'undefined' && typeof QuickDropModule.openModal === 'function') {
      QuickDropModule.openModal();
    }
  },

  async checkUpdate() {
    if (typeof AppUpdater !== 'undefined' && AppUpdater.availableInfo) {
      this.close();
      AppUpdater.showBanner(AppUpdater.availableInfo);
      return;
    }
    const checkBtn = document.getElementById('wn-pc-check-btn');
    if (checkBtn) {
      checkBtn.disabled = true;
      checkBtn.textContent = '⏳ Đang kiểm tra...';
    }
    try {
      if (typeof AppUpdater !== 'undefined') {
        await AppUpdater.check({ manual: true });
      }
    } finally {
      if (checkBtn) {
        checkBtn.disabled = false;
        checkBtn.textContent = (typeof AppUpdater !== 'undefined' && AppUpdater.availableInfo)
          ? `✨ Cập nhật lên v${AppUpdater.availableInfo.version}`
          : '🔄 Kiểm tra cập nhật';
      }
    }
  },
};

globalThis.WhatsNewModule = WhatsNewModule;

const AppUpdater = {
  availableInfo: null,
  installing: false,
  checking: false,
  checkIntervalId: null,
  progressSubscribed: false,

  init() {
    WhatsNewModule.scheduleAutoShow();
    if (!window.electronAPI || typeof window.electronAPI.checkAppUpdate !== 'function') return;
    if (!this.progressSubscribed && typeof window.electronAPI.onUpdateProgress === 'function') {
      this.progressSubscribed = true;
      window.electronAPI.onUpdateProgress((payload) => this.onProgress(payload));
    }
    setTimeout(() => this.check({ manual: false }), 4000);
    if (this.checkIntervalId) clearInterval(this.checkIntervalId);
    this.checkIntervalId = setInterval(() => this.check({ manual: false }), 4 * 60 * 60 * 1000);
  },

  async check({ manual = false } = {}) {
    if (!window.electronAPI || typeof window.electronAPI.checkAppUpdate !== 'function') {
      if (manual && typeof showToast === 'function') {
        showToast('ℹ️', 'Chỉ có trên Desktop', 'Tự động cập nhật hoạt động trong ứng dụng VeloDesk Desktop.', '');
      }
      return null;
    }
    if (this.checking || this.installing) return this.availableInfo;
    this.checking = true;
    try {
      const result = await window.electronAPI.checkAppUpdate();
      if (result && result.available) {
        this.availableInfo = result;
        this.showBanner(result);
        this.setBrandDot(true, result.version);
        return result;
      }
      this.availableInfo = null;
      this.setBrandDot(false);
      if (manual && typeof showToast === 'function') {
        showToast('✨', 'Đã là bản mới nhất', `VeloDesk v${(result && result.currentVersion) || CURRENT_PC_VERSION} đang ở phiên bản mới nhất.`, 'success');
      }
      return result;
    } catch (error) {
      if (manual && typeof showToast === 'function') {
        showToast('⚠️', 'Chưa kiểm tra được cập nhật', 'Không kết nối được GitHub Releases lúc này.', 'warn');
      }
      return null;
    } finally {
      this.checking = false;
    }
  },

  setBrandDot(visible, version = '') {
    const dot = document.getElementById('brand-update-dot');
    const pill = document.querySelector('.brand-pill');
    if (dot) dot.hidden = !visible;
    if (pill && visible) {
      pill.title = `Có bản cập nhật mới v${version} — Nhấn để cập nhật`;
    }
  },

  showBanner(info) {
    const banner = document.getElementById('update-banner');
    const title = document.getElementById('update-banner-title');
    const desc = document.getElementById('update-banner-desc');
    const btn = document.getElementById('update-restart-btn');
    const barWrap = document.getElementById('update-progress-wrap');
    if (!banner || !title || !desc || !btn) return;

    title.textContent = `Có bản cập nhật VeloDesk v${info.version}`;
    const firstBullet = String(info.notes || '')
      .split(/\r?\n/)
      .map((line) => line.replace(/^[-*#\s]+/, '').trim())
      .find((line) => line && !/^VeloDesk v/i.test(line) && !/^What's New/i.test(line));
    desc.textContent = firstBullet
      ? firstBullet.slice(0, 110)
      : 'Bản mới đã sẵn sàng — bấm 1 cái là tự cài rồi mở lại app nha.';

    btn.disabled = false;
    btn.textContent = '🔄 Restart to update';
    if (barWrap) barWrap.hidden = true;
    banner.hidden = false;
    requestAnimationFrame(() => banner.classList.add('open'));
  },

  dismiss() {
    if (this.installing) return;
    const banner = document.getElementById('update-banner');
    if (!banner) return;
    banner.classList.remove('open');
    setTimeout(() => { banner.hidden = true; }, 220);
  },

  onBrandClick() {
    if (this.availableInfo) {
      this.showBanner(this.availableInfo);
    } else {
      WhatsNewModule.open();
    }
  },

  onProgress(payload) {
    const btn = document.getElementById('update-restart-btn');
    const barWrap = document.getElementById('update-progress-wrap');
    const barFill = document.getElementById('update-progress-fill');
    if (!payload) return;
    if (barWrap) barWrap.hidden = false;
    const pct = Math.max(0, Math.min(100, Number(payload.percent) || 0));
    if (barFill) barFill.style.width = `${pct}%`;
    if (btn) {
      if (payload.stage === 'installing') {
        btn.textContent = '⚙️ Đang cài & khởi động lại...';
      } else {
        btn.textContent = pct > 0 ? `⬇️ Đang tải... ${pct}%` : '⬇️ Đang tải bản mới...';
      }
    }
  },

  async restartToUpdate() {
    if (this.installing || !window.electronAPI || typeof window.electronAPI.installAppUpdate !== 'function') return;
    this.installing = true;
    const btn = document.getElementById('update-restart-btn');
    const laterBtn = document.getElementById('update-later-btn');
    const barWrap = document.getElementById('update-progress-wrap');
    const barFill = document.getElementById('update-progress-fill');
    if (btn) {
      btn.disabled = true;
      btn.textContent = '⬇️ Đang chuẩn bị tải...';
    }
    if (laterBtn) laterBtn.disabled = true;
    if (barWrap) barWrap.hidden = false;
    if (barFill) barFill.style.width = '6%';
    try {
      await window.electronAPI.installAppUpdate();
    } catch (error) {
      this.installing = false;
      if (btn) {
        btn.disabled = false;
        btn.textContent = '🔄 Thử cập nhật lại';
      }
      if (laterBtn) laterBtn.disabled = false;
      if (typeof showToast === 'function') {
        showToast('⚠️', 'Lỗi cập nhật', String(error || 'Không thể cài bản cập nhật lúc này.'), 'warn');
      }
    }
  },
};

globalThis.AppUpdater = AppUpdater;
