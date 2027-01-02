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
    onSpotifyAudioPeak: (callback) => {
      listen('spotify-audio-peak', (event) => {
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
    getSpotifySnapshot: () => invoke('get_spotify_snapshot'),
    seekSpotify: (positionMs) => invoke('seek_spotify', { positionMs: Math.max(0, Math.floor(positionMs || 0)) }),
    fetchSyncedLyrics: (payload) =>
      invoke('fetch_synced_lyrics', {
        track: (payload && payload.track) || '',
        artist: (payload && payload.artist) || '',
        album: (payload && payload.album) || '',
        durationSec: Math.max(0, Math.round((payload && payload.durationSec) || 0)),
      }),
    sendMediaKey: (action) => {
      invoke('send_media_key', { action }).catch(() => {});
    },
    setSpotifyVolume: (volume) =>
      invoke('set_spotify_volume', { volume: Math.max(0, Math.min(1, Number(volume) || 0)) }),
    toggleSpotifyMute: () => invoke('toggle_spotify_mute'),
    showNotification: (payload) => {
      const title = (payload && payload.title) || 'VeloDesk';
      const body = (payload && payload.body) || '';
      invoke('show_notification', { title, body }).catch(() => {});
    },
    copyTextNative: (text) => invoke('copy_text_native', { text: String(text || '') }),
    saveQuickDropFile: (fileName, dataBase64) =>
      invoke('save_quick_drop_file', {
        fileName: String(fileName || 'drop.bin'),
        dataBase64: String(dataBase64 || ''),
      }),
    revealFileInFolder: (path) => invoke('reveal_file_in_folder', { path: String(path || '') }),
    pushClipboardToPhone: () => invoke('push_clipboard_to_phone'),
    onQuickDropPushed: (callback) =>
      listen('quick-drop-pushed', (event) => {
        if (typeof callback === 'function') callback(event.payload);
      }),
    setExplorerContextMenu: (enabled) =>
      invoke('set_explorer_context_menu', { enabled: Boolean(enabled) }),
    getExplorerContextMenu: () => invoke('get_explorer_context_menu'),
    toggleDesktopLyrics: () => invoke('toggle_desktop_lyrics'),
    setDesktopLyricsLocked: (locked) =>
      invoke('set_desktop_lyrics_locked', { locked: Boolean(locked) }),
    getDesktopLyricsState: () => invoke('get_desktop_lyrics_state'),
    onDesktopLyricsState: (callback) =>
      listen('desktop-lyrics-state', (event) => {
        if (typeof callback === 'function') callback(event.payload);
      }),
    openExternal: (url) => {
      invoke('open_external', { url }).catch(() => {});
    },
    checkAppUpdate: () => invoke('check_app_update'),
    installAppUpdate: () => invoke('install_app_update'),
    onUpdateProgress: (callback) =>
      listen('app-update-progress', (event) => {
        if (typeof callback === 'function') callback(event.payload);
      }),
  };
})();
