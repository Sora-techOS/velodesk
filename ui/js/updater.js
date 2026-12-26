'use strict';

/* =====================================================
   IN-APP AUTO-UPDATER (Antigravity-style "Restart to update")
   ===================================================== */
const AppUpdater = {
  availableInfo: null,
  installing: false,
  checking: false,
  checkIntervalId: null,
  progressSubscribed: false,

  init() {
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
        showToast('✨', 'Đã là bản mới nhất', `VeloDesk v${(result && result.currentVersion) || '3.2.0'} đang ở phiên bản mới nhất.`, 'success');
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
      this.check({ manual: true });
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
