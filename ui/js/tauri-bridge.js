'use strict';

/* =====================================================
   TAURI v2 BRIDGE (ui/js/tauri-bridge.js)
   Exposes window.electronAPI-compatible interface backed by Tauri v2
   ===================================================== */
(function initTauriBridge() {
  if (!window.__TAURI__ || !window.__TAURI__.core) return;
  const { invoke } = window.__TAURI__.core;
  const { listen } = window.__TAURI__.event;

  window.electronAPI = {
    onSpotifyUpdate: (callback) => {
      listen('spotify-update', (event) => {
        if (typeof callback === 'function') callback(event.payload);
      });
    },
    onTelegramCommand: (callback) =>
      listen('telegram-command', (event) => {
        if (typeof callback === 'function') return callback(event.payload);
      }),
    onTelegramStatus: (callback) =>
      listen('telegram-status', (event) => {
        if (typeof callback === 'function') callback(event.payload);
      }),
    configureTelegram: (botToken, allowedChatId) =>
      invoke('configure_telegram', { botToken, allowedChatId }),
    sendTelegramMessage: (text) => invoke('send_telegram_message', { text }),
    getCloudSyncSecret: () => invoke('get_cloud_sync_secret'),
    setCloudSyncSecret: (secret) => invoke('set_cloud_sync_secret', { secret }),
    deleteCloudSyncSecret: () => invoke('delete_cloud_sync_secret'),
    getTelegramCloudSettings: () => invoke('get_telegram_cloud_settings'),
    setTelegramCloudSettings: (settings) =>
      invoke('set_telegram_cloud_settings', { settings }),
    deleteTelegramCloudSettings: () => invoke('delete_telegram_cloud_settings'),
    sendMediaKey: (action) => {
      invoke('send_media_key', { action }).catch(() => {});
    },
    showNotification: (payload) => {
      const title = (payload && payload.title) || 'VeloDesk';
      const body = (payload && payload.body) || '';
      invoke('show_notification', { title, body }).catch(() => {});
    },
    openExternal: (url) => {
      invoke('open_external', { url }).catch(() => {});
    },
    setMiniMode: (flag) => {
      invoke('set_mini_mode', { flag: Boolean(flag) }).catch(() => {});
    },
    checkAppUpdate: () => invoke('check_app_update'),
    installAppUpdate: () => invoke('install_app_update'),
    onUpdateProgress: (callback) =>
      listen('app-update-progress', (event) => {
        if (typeof callback === 'function') callback(event.payload);
      }),
  };
})();
