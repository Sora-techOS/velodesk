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
  };
})();
