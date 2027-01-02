'use strict';

(() => {
  const SHARE_DB_NAME = 'velodesk_share_db';
  const SHARE_DB_VERSION = 1;
  const INBOX_STORE = 'inbox';
  const HANDLES_STORE = 'handles';
  const HANDLE_KEY = 'ayaka_album_dir';
  const SHARE_TTL_MS = 15 * 60 * 1000;
  const PORTFOLIO_MAX_BYTES = 4.5 * 1024 * 1024;
  const PORTFOLIO_ORIGIN = 'https://gkietsosad.pages.dev';
  const NATIVE_CHUNK_BYTES = 512 * 1024;

  const $ = (id) => document.getElementById(id);

  let host = null;
  let pendingIncoming = null;
  let publishSource = null; // { kind: 'canvas'|'file', canvas?, file?, img?, savePngBlob?, alreadySavedToVault? }
  let encodedPortfolio = null; // { dataUrl, mime, bytes, width, height }
  let cachedGameNames = ['Liên Quân Mobile', 'osu!'];
  let lastPublishedImageUrl = '';
  let batchRunning = false;
  let batchCancel = false;
  let incomingCheckInFlight = false;

  /* ---------- IndexedDB Inbox & Saved Directory Handle ---------- */
  function openDb() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      const req = indexedDB.open(SHARE_DB_NAME, SHARE_DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(INBOX_STORE)) {
          db.createObjectStore(INBOX_STORE, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(HANDLES_STORE)) {
          db.createObjectStore(HANDLES_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function dbGetInbox(id) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(INBOX_STORE, 'readonly');
      const req = tx.objectStore(INBOX_STORE).get(id);
      req.onsuccess = () => { db.close(); resolve(req.result || null); };
      req.onerror = () => { db.close(); reject(req.error); };
    });
  }

  async function dbDeleteInbox(id) {
    const db = await openDb();
    return new Promise((resolve) => {
      const tx = db.transaction(INBOX_STORE, 'readwrite');
      tx.objectStore(INBOX_STORE).delete(id);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); resolve(); };
    });
  }

  async function dbGetLatestInbox() {
    const db = await openDb();
    return new Promise((resolve) => {
      const cutoff = Date.now() - SHARE_TTL_MS;
      const items = [];
      const tx = db.transaction(INBOX_STORE, 'readwrite');
      const store = tx.objectStore(INBOX_STORE);
      const req = store.openCursor();
      req.onsuccess = () => {
        const cur = req.result;
        if (!cur) return;
        const val = cur.value;
        if (!val || (Number(val.createdAt) || 0) < cutoff) {
          cur.delete();
        } else {
          items.push(val);
        }
        cur.continue();
      };
      tx.oncomplete = () => {
        db.close();
        items.sort((a, b) => (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0));
        resolve(items[0] || null);
      };
      tx.onerror = () => { db.close(); resolve(null); };
    });
  }

  async function dbPutHandle(handle) {
    const db = await openDb();
    return new Promise((resolve) => {
      const tx = db.transaction(HANDLES_STORE, 'readwrite');
      tx.objectStore(HANDLES_STORE).put(handle, HANDLE_KEY);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); resolve(); };
    });
  }

  async function dbGetHandle() {
    const db = await openDb();
    return new Promise((resolve) => {
      const tx = db.transaction(HANDLES_STORE, 'readonly');
      const req = tx.objectStore(HANDLES_STORE).get(HANDLE_KEY);
      req.onsuccess = () => { db.close(); resolve(req.result || null); };
      req.onerror = () => { db.close(); resolve(null); };
    });
  }

  /* ---------- Utilities ---------- */
  function dataUrlToFile(dataUrl, name = 'shared.jpg', fallbackMime = 'image/jpeg') {
    const match = String(dataUrl || '').match(/^data:([^;,]+);base64,(.+)$/i);
    if (!match) return null;
    const mime = match[1].toLowerCase() || fallbackMime;
    const bin = atob(match[2]);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    return new File([bytes], name, { type: mime });
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Không đọc được ảnh.'));
      reader.readAsDataURL(blob);
    });
  }

  function canvasToBlobAsync(canvas, mime, quality) {
    return new Promise((resolve) => {
      canvas.toBlob((blob) => resolve(blob), mime, quality);
    });
  }

  function loadImgFromFile(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => resolve({ img, url });
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('Không đọc được ảnh.'));
      };
      img.src = url;
    });
  }

  function arrayBufferToBase64Chunk(bytes) {
    let bin = '';
    const step = 0x8000;
    for (let i = 0; i < bytes.length; i += step) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, Math.min(i + step, bytes.length)));
    }
    return btoa(bin);
  }

  function cleanFileStem(name, fallback = 'ayaka-hd') {
    const stem = String(name || fallback).replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48);
    return stem || fallback;
  }

  function buildTimestampSuffix() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
  }

  function hasNativeMediaVault() {
    return Boolean(window.AyakaNative && typeof window.AyakaNative.beginMediaSave === 'function');
  }

  /* ---------- Smart 64x64 HSV Image Classifier (< 25ms) ---------- */
  const SmartImageClassifier = {
    classify(file, img, sharedText = '') {
      const name = String(file?.name || '');
      const text = String(sharedText || '');

      let gameScore = 0;
      let studyScore = 0;

      if (/(?:kgvn|aov|lien\s*quan|osu|genshin|starrail|valorant|instagram|ig_|story|capcut|edit)/i.test(name)) {
        gameScore += 3;
      }
      if (/^z\d{8,}/i.test(name)) {
        studyScore += 2;
      }
      if (/\b(?:lịch|lich|thi|bài\s*tập|bai\s*tap|btvn|deadline|ca\s*[1-4]|phòng|phong|tòa|toa|note|ghi\s*chú|ghi\s*chu|giải\s*tích|đại\s*số|ltdh|uit)\b/i.test(text)) {
        studyScore += 4;
      }
      if (/\b(?:liên\s*quân|lien\s*quan|arena\s*of\s*valor|aoi|osu!|highlight|mvp|pentakill|rank|skin)\b/i.test(text)) {
        gameScore += 4;
      }

      if (img) {
        try {
          const size = 64;
          const c = document.createElement('canvas');
          c.width = size;
          c.height = size;
          const ctx = c.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(img, 0, 0, size, size);
          const data = ctx.getImageData(0, 0, size, size).data;
          const total = size * size;
          let lowSatLight = 0;
          let lowSatDark = 0;
          let highSat = 0;
          let vividMid = 0;

          for (let i = 0; i < data.length; i += 4) {
            const r = data[i] / 255;
            const g = data[i + 1] / 255;
            const b = data[i + 2] / 255;
            const max = Math.max(r, g, b);
            const min = Math.min(r, g, b);
            const d = max - min;
            const sat = max === 0 ? 0 : d / max;
            const val = max;

            if (sat < 0.14 && val > 0.72) lowSatLight += 1;
            else if (sat < 0.16 && val < 0.24) lowSatDark += 1;
            if (sat > 0.26) highSat += 1;
            if (sat > 0.42 && val > 0.25 && val < 0.96) vividMid += 1;
          }
          c.width = 0;
          c.height = 0;

          const lightRatio = lowSatLight / total;
          const darkRatio = lowSatDark / total;
          const highSatRatio = highSat / total;
          const vividRatio = vividMid / total;

          // Flat paper/portal schedule/whiteboard: mostly neutral white or neutral dark board
          if (lightRatio >= 0.56 && highSatRatio < 0.24) studyScore += 4;
          else if ((lightRatio + darkRatio) >= 0.72 && highSatRatio < 0.22) studyScore += 3;

          // Tilted IG Story game edits & raw game screens: strong gradients / hero colors
          if (highSatRatio >= 0.34) gameScore += 4;
          else if (highSatRatio >= 0.24 || vividRatio >= 0.20) gameScore += 2;
        } catch {
          // Safe fallback using text/filename score only.
        }
      }

      if (gameScore >= studyScore && gameScore > 0) {
        return { kind: 'game', badgeText: 'Nhận diện: Ảnh Game / Edit màu' };
      }
      if (studyScore > gameScore) {
        return { kind: 'study', badgeText: 'Nhận diện: Lịch thi / Bài tập' };
      }
      return { kind: 'game', badgeText: 'Ảnh chia sẻ · Chọn thao tác' };
    },
  };

  /* ---------- AyakaVaultSaver: Direct Save to Pictures/AyakaDesk ---------- */
  const AyakaVaultSaver = {
    async ensurePermission(handle) {
      if (!handle) return false;
      try {
        if (typeof handle.queryPermission === 'function') {
          const cur = await handle.queryPermission({ mode: 'readwrite' });
          if (cur === 'granted') return true;
        }
        if (typeof handle.requestPermission === 'function') {
          const next = await handle.requestPermission({ mode: 'readwrite' });
          return next === 'granted';
        }
        return true;
      } catch {
        return false;
      }
    },

    async pickNewDirectory() {
      if (!('showDirectoryPicker' in window)) {
        host?.showToast('Trình duyệt này chưa hỗ trợ chọn thư mục trực tiếp.');
        return null;
      }
      const picked = await window.showDirectoryPicker({
        id: 'ayakadesk_album',
        startIn: 'pictures',
        mode: 'readwrite',
      });
      let target = picked;
      if (picked && String(picked.name || '').toLowerCase() !== 'ayakadesk') {
        try {
          target = await picked.getDirectoryHandle('AyakaDesk', { create: true });
        } catch {
          target = picked;
        }
      }
      await dbPutHandle(target);
      host?.showToast(`Đã chọn thư mục lưu ảnh: ${target.name || 'AyakaDesk'} ✨`);
      return target;
    },

    async savePngBlobNative(blob, fileName) {
      const saveId = window.AyakaNative.beginMediaSave(fileName, blob.type || 'image/png');
      if (!saveId) throw new Error('Không khởi tạo được bộ lưu ảnh Android.');
      try {
        const bytes = new Uint8Array(await blob.arrayBuffer());
        for (let offset = 0; offset < bytes.length; offset += NATIVE_CHUNK_BYTES) {
          const slice = bytes.subarray(offset, Math.min(offset + NATIVE_CHUNK_BYTES, bytes.length));
          const b64 = arrayBufferToBase64Chunk(slice);
          const ok = window.AyakaNative.appendMediaChunk(saveId, b64);
          if (!ok) throw new Error('Ghi ảnh vào album AyakaDesk thất bại.');
        }
        const rawResult = window.AyakaNative.finishMediaSave(saveId);
        const parsed = typeof rawResult === 'string' ? JSON.parse(rawResult) : rawResult;
        if (!parsed || !parsed.ok) throw new Error((parsed && parsed.error) || 'Không lưu được vào album AyakaDesk.');
        return { mode: 'native', label: parsed.album || 'Pictures/AyakaDesk' };
      } catch (err) {
        try { window.AyakaNative.cancelMediaSave?.(saveId); } catch {}
        throw err;
      }
    },

    async savePngBlob(blob, fileName) {
      if (!blob) throw new Error('Chưa có ảnh để lưu.');

      // 1. Native Android APK MediaStore path -> Pictures/AyakaDesk (no Chrome downloads!)
      if (hasNativeMediaVault()) {
        return this.savePngBlobNative(blob, fileName);
      }

      // 2. Chrome Android 132+ File System Access API -> Pictures/AyakaDesk
      if ('showDirectoryPicker' in window) {
        try {
          let dirHandle = await dbGetHandle();
          let granted = dirHandle ? await this.ensurePermission(dirHandle) : false;
          if (!dirHandle || !granted) {
            dirHandle = await this.pickNewDirectory();
            granted = dirHandle ? await this.ensurePermission(dirHandle) : false;
          }
          if (dirHandle && granted) {
            const fh = await dirHandle.getFileHandle(fileName, { create: true });
            const writable = await fh.createWritable();
            await writable.write(blob);
            await writable.close();
            return { mode: 'fsa', label: dirHandle.name || 'AyakaDesk' };
          }
        } catch (err) {
          if (err && err.name === 'AbortError') {
            return { mode: 'cancelled', label: '' };
          }
          // Fall through cleanly to browser download if folder permission fails
        }
      }

      // 3. Legacy browser download fallback
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      return { mode: 'download', label: 'Downloads' };
    },
  };

  /* ---------- PortfolioEncoder: 2K QHD Aspect-Safe WebP + 640px AI Thumb ---------- */
  const PortfolioEncoder = {
    getSourceDims(src) {
      return {
        w: src.naturalWidth || src.videoWidth || src.width || 0,
        h: src.naturalHeight || src.videoHeight || src.height || 0,
      };
    },

    fitWithin(w, h, shortCap = 2160, longCap = 3840) {
      if (!w || !h) return { tw: 0, th: 0 };
      const isPortrait = h >= w;
      const shortSide = isPortrait ? w : h;
      const longSide = isPortrait ? h : w;
      const scale = Math.min(1, shortCap / shortSide, longCap / longSide);
      return {
        tw: Math.max(1, Math.round(w * scale)),
        th: Math.max(1, Math.round(h * scale)),
      };
    },

    async encodeForPortfolio(src) {
      const { w, h } = this.getSourceDims(src);
      let { tw, th } = this.fitWithin(w, h, 2160, 3840);
      const c = document.createElement('canvas');
      const ctx = c.getContext('2d');

      const drawAt = (dw, dh) => {
        c.width = dw;
        c.height = dh;
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.clearRect(0, 0, dw, dh);
        ctx.drawImage(src, 0, 0, dw, dh);
      };

      const qualities = [0.94, 0.89, 0.83, 0.76];
      let chosenBlob = null;
      let chosenMime = 'image/webp';

      for (let round = 0; round < 3; round += 1) {
        drawAt(tw, th);
        for (const q of qualities) {
          let blob = await canvasToBlobAsync(c, 'image/webp', q);
          let mime = 'image/webp';
          if (!blob || blob.type !== 'image/webp') {
            blob = await canvasToBlobAsync(c, 'image/jpeg', q);
            mime = 'image/jpeg';
          }
          if (blob && blob.size <= PORTFOLIO_MAX_BYTES) {
            chosenBlob = blob;
            chosenMime = mime;
            break;
          }
          if (!chosenBlob || (blob && blob.size < chosenBlob.size)) {
            chosenBlob = blob;
            chosenMime = mime;
          }
        }
        if (chosenBlob && chosenBlob.size <= PORTFOLIO_MAX_BYTES) break;
        tw = Math.max(640, Math.round(tw * 0.82));
        th = Math.max(640, Math.round(th * 0.82));
      }

      c.width = 0;
      c.height = 0;
      if (!chosenBlob) throw new Error('Không nén được ảnh để đăng web.');
      const dataUrl = await blobToDataUrl(chosenBlob);
      return {
        dataUrl,
        mime: chosenMime,
        bytes: chosenBlob.size,
        width: tw,
        height: th,
      };
    },

    async encodeDetectThumb(src) {
      const { w, h } = this.getSourceDims(src);
      const scale = Math.min(1, 640 / Math.max(w || 1, h || 1));
      const tw = Math.max(1, Math.round(w * scale));
      const th = Math.max(1, Math.round(h * scale));
      const c = document.createElement('canvas');
      c.width = tw;
      c.height = th;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(src, 0, 0, tw, th);
      const blob = await canvasToBlobAsync(c, 'image/jpeg', 0.72);
      c.width = 0;
      c.height = 0;
      if (!blob) return '';
      return blobToDataUrl(blob);
    },
  };

  /* ---------- Incoming Shares (IndexedDB, Edge Boot, Native Android) ---------- */
  async function consumeIncomingPayload() {
    const url = new URL(window.location.href);
    const shareId = url.searchParams.get('share_id') || '';

    // 1. Edge Worker fallback (#edge-share-boot)
    const edgeEl = $('edge-share-boot');
    if (edgeEl && edgeEl.textContent) {
      try {
        const raw = JSON.parse(edgeEl.textContent);
        edgeEl.remove();
        const files = [];
        for (const f of (Array.isArray(raw.files) ? raw.files : [])) {
          const fileObj = dataUrlToFile(f.dataUrl, f.name || 'shared.jpg', f.mimeType || 'image/jpeg');
          if (fileObj) files.push(fileObj);
        }
        if (files.length || raw.title || raw.text || raw.url) {
          history.replaceState(null, '', '/app' + window.location.hash);
          return { files, title: raw.title || '', text: raw.text || '', url: raw.url || '' };
        }
      } catch {
        edgeEl.remove();
      }
    }

    // 2. Native Android share bridge (ACTION_SEND / ACTION_SEND_MULTIPLE)
    if (window.AyakaNative && typeof window.AyakaNative.consumePendingShares === 'function') {
      try {
        const rawStr = window.AyakaNative.consumePendingShares();
        if (rawStr && rawStr !== 'null') {
          const raw = JSON.parse(rawStr);
          const files = [];
          for (const item of (Array.isArray(raw.files) ? raw.files : [])) {
            const res = await fetch(`${PORTFOLIO_ORIGIN}/__native_shared__/${encodeURIComponent(item.id)}`, { cache: 'no-store' });
            if (res.ok) {
              const blob = await res.blob();
              if (blob.size > 0) {
                files.push(new File([blob], item.name || 'shared.jpg', { type: item.mimeType || blob.type || 'image/jpeg' }));
              }
            }
          }
          if (files.length || raw.title || raw.text || raw.url) {
            return { files, title: raw.title || '', text: raw.text || '', url: raw.url || '' };
          }
        }
      } catch {}
    }

    // 3. Service Worker IndexedDB inbox
    if (shareId) {
      try {
        const row = await dbGetInbox(shareId);
        await dbDeleteInbox(shareId);
        history.replaceState(null, '', '/app' + window.location.hash);
        if (row) {
          const files = (Array.isArray(row.files) ? row.files : [])
            .filter((f) => f && f.blob)
            .map((f) => new File([f.blob], f.name || 'shared.jpg', { type: f.type || f.blob.type || 'image/jpeg' }));
          if (files.length || row.title || row.text || row.url) {
            return { files, title: row.title || '', text: row.text || '', url: row.url || '' };
          }
        }
      } catch {
        history.replaceState(null, '', '/app' + window.location.hash);
      }
    }

    // 4. Unconsumed share left waiting across 1-time Sync Key login
    try {
      const latest = await dbGetLatestInbox();
      if (latest) {
        await dbDeleteInbox(latest.id);
        const files = (Array.isArray(latest.files) ? latest.files : [])
          .filter((f) => f && f.blob)
          .map((f) => new File([f.blob], f.name || 'shared.jpg', { type: f.type || f.blob.type || 'image/jpeg' }));
        if (files.length || latest.title || latest.text || latest.url) {
          return { files, title: latest.title || '', text: latest.text || '', url: latest.url || '' };
        }
      }
    } catch {}

    return null;
  }

  function hasQueuedShareHint() {
    const url = new URL(window.location.href);
    if (url.searchParams.get('share_id')) return true;
    if ($('edge-share-boot')) return true;
    try {
      if (window.AyakaNative && typeof window.AyakaNative.hasPendingShares === 'function') {
        return Boolean(window.AyakaNative.hasPendingShares());
      }
    } catch {}
    return false;
  }

  function clearShareThumbUrls(items) {
    if (!Array.isArray(items)) return;
    for (const u of items) {
      try { URL.revokeObjectURL(u); } catch {}
    }
  }

  async function showShareActionSheet(payload) {
    if (pendingIncoming && pendingIncoming.thumbUrls) {
      clearShareThumbUrls(pendingIncoming.thumbUrls);
    }
    const textCombined = [payload.title, payload.text, payload.url].filter(Boolean).join(' · ').trim();
    if (!payload.files.length) {
      if (textCombined) {
        pendingIncoming = { ...payload, textCombined, thumbUrls: [], verdict: { kind: 'text', badgeText: 'Văn bản / Liên kết chia sẻ' } };
        const thumbsWrap = $('share-thumbs');
        if (thumbsWrap) thumbsWrap.textContent = '';
        const badgeEl = $('share-detect-badge');
        if (badgeEl) { badgeEl.textContent = 'Văn bản / Liên kết'; badgeEl.dataset.kind = 'study'; }
        const countEl = $('share-meta-label');
        if (countEl) countEl.textContent = textCombined;
        const primaryBtn = $('btn-share-primary');
        if (primaryBtn) { primaryBtn.textContent = 'Gửi sang Clipboard máy tính'; primaryBtn.dataset.action = 'drop-pc'; }
        const secondaryRow = $('share-secondary-row');
        if (secondaryRow) {
          secondaryRow.textContent = '';
          const noteBtn = document.createElement('button');
          noteBtn.type = 'button';
          noteBtn.className = 'pill-btn btn-xs';
          noteBtn.textContent = 'Lưu ghi chú Ayaka';
          noteBtn.addEventListener('click', () => {
            host?.closeSheet('share-action-sheet');
            host?.prefillChatInput(textCombined);
            host?.showBubble('Tớ điền sẵn rồi nè — bấm gửi để lưu ghi chú nha!', { mood: 'happy' });
          });
          secondaryRow.appendChild(noteBtn);
        }
        host?.openSheet('share-action-sheet');
      }
      return;
    }

    const thumbsWrap = $('share-thumbs');
    const thumbUrls = [];
    thumbsWrap.textContent = '';

    let firstImg = null;
    for (const f of payload.files.slice(0, 6)) {
      try {
        const { img, url } = await loadImgFromFile(f);
        thumbUrls.push(url);
        if (!firstImg) firstImg = img;
        const im = document.createElement('img');
        im.src = url;
        im.alt = f.name || 'shared';
        im.className = 'share-thumb-img';
        thumbsWrap.appendChild(im);
      } catch {}
    }

    const isMulti = payload.files.length > 1;
    const verdict = SmartImageClassifier.classify(payload.files[0], firstImg, textCombined);
    pendingIncoming = { ...payload, textCombined, thumbUrls, verdict };

    const countEl = $('share-meta-label');
    if (countEl) {
      countEl.textContent = isMulti
        ? `${payload.files.length} ảnh chia sẻ · Hợp để làm nét hàng loạt cho CapCut`
        : `${payload.files[0].name || 'Ảnh chia sẻ'}${textCombined ? `\n${textCombined}` : ''}`;
    }
    const badgeEl = $('share-detect-badge');
    if (badgeEl) {
      badgeEl.textContent = isMulti ? 'Chế độ CapCut Batch' : verdict.badgeText;
      badgeEl.dataset.kind = isMulti ? 'game' : verdict.kind;
    }

    const primaryBtn = $('btn-share-primary');
    const secondaryRow = $('share-secondary-row');
    secondaryRow.textContent = '';

    if (isMulti) {
      primaryBtn.textContent = `Làm nét & Lưu cả ${payload.files.length} ảnh vào AyakaDesk`;
      primaryBtn.dataset.action = 'batch-upscale';
      const altOcr = document.createElement('button');
      altOcr.type = 'button';
      altOcr.className = 'pill-btn btn-xs';
      altOcr.textContent = 'Quét OCR ảnh đầu';
      altOcr.addEventListener('click', () => runShareAction('ocr'));
      secondaryRow.appendChild(altOcr);
    } else if (verdict.kind === 'study') {
      primaryBtn.textContent = 'Quét Lịch thi & Bài tập (OCR)';
      primaryBtn.dataset.action = 'ocr';
      const altUp = document.createElement('button');
      altUp.type = 'button';
      altUp.className = 'pill-btn btn-xs';
      altUp.textContent = 'Làm nét HD';
      altUp.addEventListener('click', () => runShareAction('upscale'));
      const altPub = document.createElement('button');
      altPub.type = 'button';
      altPub.className = 'pill-btn btn-xs';
      altPub.textContent = 'Đăng Web';
      altPub.addEventListener('click', () => runShareAction('publish'));
      secondaryRow.append(altUp, altPub);
    } else {
      primaryBtn.textContent = 'Làm nét HD ngay (UltraMix 2x)';
      primaryBtn.dataset.action = 'upscale';
      const altPub = document.createElement('button');
      altPub.type = 'button';
      altPub.className = 'pill-btn btn-xs';
      altPub.textContent = 'Đăng luôn lên Web';
      altPub.addEventListener('click', () => runShareAction('publish'));
      const altOcr = document.createElement('button');
      altOcr.type = 'button';
      altOcr.className = 'pill-btn btn-xs';
      altOcr.textContent = 'Quét OCR';
      altOcr.addEventListener('click', () => runShareAction('ocr'));
      secondaryRow.append(altPub, altOcr);
    }
    const dropPcBtn = document.createElement('button');
    dropPcBtn.type = 'button';
    dropPcBtn.className = 'pill-btn btn-xs';
    dropPcBtn.textContent = 'Gửi gốc sang PC';
    dropPcBtn.addEventListener('click', () => runShareAction('drop-pc'));
    secondaryRow.appendChild(dropPcBtn);

    if (!isMulti && verdict.kind === 'game') {
      const wpBtn = document.createElement('button');
      wpBtn.type = 'button';
      wpBtn.className = 'pill-btn btn-xs';
      wpBtn.textContent = 'Đặt nền Nhạc PC';
      wpBtn.addEventListener('click', () => runShareAction('pc-wallpaper'));
      secondaryRow.appendChild(wpBtn);
    }

    host?.openSheet('share-action-sheet');
  }

  async function runShareAction(action) {
    if (!pendingIncoming) return;
    const data = pendingIncoming;
    host?.closeSheet('share-action-sheet');

    if (action === 'drop-pc' || action === 'pc-wallpaper') {
      try {
        if (window.AyakaQuickDrop && typeof window.AyakaQuickDrop.sendToPc === 'function') {
          await window.AyakaQuickDrop.sendToPc({
            text: action === 'pc-wallpaper' ? 'Đặt làm nền Sân khấu Nhạc PC' : (data.textCombined || ''),
            url: data.url || '',
            file: data.files && data.files[0] ? data.files[0] : null,
            intent: action === 'pc-wallpaper' ? 'pc_wallpaper' : '',
          });
        }
      } catch (err) {
        host?.showToast(err.message || 'Gửi sang PC thất bại.');
      }
      return;
    }
    if (!data.files || !data.files.length) return;

    if (action === 'batch-upscale') {
      host?.openUpscaleWithFiles(data.files, { autoBatch: true });
      return;
    }
    if (action === 'ocr') {
      host?.openOcrWithFile(data.files[0], data.textCombined || '');
      return;
    }
    if (action === 'publish') {
      await openPublisherFromFile(data.files[0]);
      return;
    }
    host?.openUpscaleWithFiles(data.files, { autoBatch: false });
  }

  /* ---------- Portfolio Publisher Sheet ---------- */
  function renderGameChips() {
    const hostEl = $('pf-post-game-chips');
    if (!hostEl) return;
    hostEl.textContent = '';
    const unique = [...new Set(['Liên Quân Mobile', 'osu!', ...cachedGameNames])].slice(0, 8);
    for (const name of unique) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'math-chip';
      btn.textContent = name;
      btn.addEventListener('click', () => {
        $('pf-post-game').value = name;
      });
      hostEl.appendChild(btn);
    }
  }

  async function fetchGameChips() {
    try {
      const res = await fetch(`${host.getApiBase()}/api/public/portfolio?limit=1`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      const names = [];
      if (Array.isArray(data?.profile?.customGames)) {
        for (const g of data.profile.customGames) {
          if (g && g.title) names.push(g.title);
        }
      }
      if (data?.gameCounts && typeof data.gameCounts === 'object') {
        for (const k of Object.keys(data.gameCounts)) names.push(k);
      }
      cachedGameNames = [...new Set(['Liên Quân Mobile', 'osu!', ...names])];
      renderGameChips();
    } catch {}
  }

  async function openPublisherFromSource(sourceObj, { sourceCanvas, alreadySaved = false, defaultCaption = '' } = {}) {
    // Snapshot full-resolution canvas copy so MobileCropper can re-crop anytime without degrading quality
    const { w: sw, h: sh } = PortfolioEncoder.getSourceDims(sourceCanvas);
    let rawCanvas = null;
    if (sw > 0 && sh > 0) {
      rawCanvas = document.createElement('canvas');
      rawCanvas.width = sw;
      rawCanvas.height = sh;
      rawCanvas.getContext('2d').drawImage(sourceCanvas, 0, 0, sw, sh);
    }
    publishSource = { ...sourceObj, rawSourceCanvas: rawCanvas, alreadySavedToVault: alreadySaved, isCropped: false };
    encodedPortfolio = null;
    lastPublishedImageUrl = '';

    $('pf-post-error').hidden = true;
    $('pf-post-result').hidden = true;
    $('pf-post-submit').disabled = true;
    $('pf-post-submit').textContent = 'Đang chuẩn bị ảnh...';
    $('pf-post-game').value = '';
    $('pf-post-title').value = '';
    $('pf-post-badge').value = '';
    $('pf-post-caption').value = defaultCaption;
    $('pf-post-pinned').checked = false;
    $('pf-also-save-vault').checked = Boolean(!alreadySaved && sourceObj.savePngBlob);
    $('pf-also-save-wrap').hidden = !sourceObj.savePngBlob;
    $('pf-post-size-badge').textContent = 'Đang nén WebP 2K...';
    $('pf-post-detect-status').textContent = 'AI đang nhận diện game & tướng...';
    $('pf-post-detect-status').hidden = false;
    if ($('btn-pf-reset-crop')) $('btn-pf-reset-crop').hidden = true;
    renderGameChips();
    host?.openSheet('portfolio-post-sheet');

    // Run 3 steps in parallel: 2K WebP encode, 640px AI detect, and custom game chips refresh
    const encodeJob = PortfolioEncoder.encodeForPortfolio(sourceCanvas)
      .then((enc) => {
        encodedPortfolio = enc;
        $('pf-post-preview').src = enc.dataUrl;
        const kb = (enc.bytes / 1024).toFixed(0);
        $('pf-post-size-badge').textContent = `${enc.width}×${enc.height} · ${kb} KB (${enc.mime === 'image/webp' ? 'WebP' : 'JPEG'})`;
        $('pf-post-submit').disabled = false;
        $('pf-post-submit').textContent = 'Đăng ngay lên trang cá nhân';
      })
      .catch((err) => {
        $('pf-post-error').textContent = err.message || 'Không nén được ảnh.';
        $('pf-post-error').hidden = false;
      });

    const detectJob = PortfolioEncoder.encodeDetectThumb(sourceCanvas)
      .then(async (thumbUrl) => {
        if (!thumbUrl) return;
        const det = await host.apiRequest('/api/public/detect-game', {
          method: 'POST',
          body: { imageDataUrl: thumbUrl },
        });
        if (det && det.game) {
          if (!$('pf-post-game').value.trim()) $('pf-post-game').value = det.game;
          $('pf-post-detect-status').textContent = `Đã nhận diện: ${det.game}`;
        } else {
          $('pf-post-detect-status').textContent = 'Chọn tên game bên dưới hoặc tự gõ nha.';
        }
        if (det && det.suggestedTitle && !$('pf-post-title').value.trim()) {
          $('pf-post-title').value = det.suggestedTitle;
        }
        if (det && det.suggestedBadge && !$('pf-post-badge').value.trim()) {
          $('pf-post-badge').value = det.suggestedBadge;
        }
      })
      .catch(() => {
        $('pf-post-detect-status').hidden = true;
      });

    await Promise.allSettled([encodeJob, detectJob, fetchGameChips()]);
  }

  async function openPublisherFromCanvas(canvas, fileName, { alreadySaved = false, savePngBlob = null } = {}) {
    if (!canvas || !canvas.width || !canvas.height) {
      host?.showToast('Chưa có ảnh đã làm nét để đăng.');
      return;
    }
    await openPublisherFromSource(
      { kind: 'canvas', fileName: fileName || 'ayaka-hd.png', savePngBlob },
      { sourceCanvas: canvas, alreadySaved }
    );
  }

  async function openPublisherFromFile(file) {
    if (!file) return;
    let loaded = null;
    try {
      loaded = await loadImgFromFile(file);
      await openPublisherFromSource(
        { kind: 'file', fileName: file.name || 'game.png', savePngBlob: async () => file },
        { sourceCanvas: loaded.img, alreadySaved: true }
      );
    } finally {
      if (loaded && loaded.url) {
        setTimeout(() => URL.revokeObjectURL(loaded.url), 1500);
      }
    }
  }

  async function submitPortfolioPost(e) {
    e.preventDefault();
    if (!encodedPortfolio) return;
    const errEl = $('pf-post-error');
    const btn = $('pf-post-submit');
    errEl.hidden = true;

    const game = $('pf-post-game').value.trim();
    const title = $('pf-post-title').value.trim();
    if (!game || !title) {
      errEl.textContent = 'Nhập tên game và tiêu đề kỷ niệm trước nha.';
      errEl.hidden = false;
      return;
    }

    btn.disabled = true;
    btn.textContent = 'Đang đăng lên Web...';
    try {
      if ($('pf-also-save-vault').checked && publishSource && publishSource.savePngBlob) {
        const pngBlob = await publishSource.savePngBlob();
        if (pngBlob) {
          const outName = `${cleanFileStem(publishSource.fileName)}-${buildTimestampSuffix()}-HD.png`;
          await AyakaVaultSaver.savePngBlob(pngBlob, outName).catch(() => {});
        }
      }

      const res = await host.apiRequest('/api/public/memories', {
        method: 'POST',
        body: {
          game,
          title,
          badge: $('pf-post-badge').value.trim(),
          caption: $('pf-post-caption').value.trim(),
          pinned: $('pf-post-pinned').checked,
          imageDataUrl: encodedPortfolio.dataUrl,
        },
      });

      const relImg = res?.item?.imageUrl || '';
      const memId = res?.item?.id || '';
      lastPublishedImageUrl = memId
        ? `${PORTFOLIO_ORIGIN}/?m=${encodeURIComponent(memId)}`
        : (relImg ? `${PORTFOLIO_ORIGIN}${relImg}` : `${PORTFOLIO_ORIGIN}/#games`);
      $('pf-post-result').hidden = false;
      btn.textContent = 'Đã đăng ✓';
      host?.showToast(`Đã đăng "${title}" vào mục ${game} ✨`);
      host?.showBubble(`Tớ đăng tấm "${title}" lên mục ${game} trên gkietsosad.pages.dev rồi nè!`, { mood: 'happy' });
    } catch (err) {
      errEl.textContent = err.message || 'Chưa đăng được lên trang cá nhân.';
      errEl.hidden = false;
      btn.disabled = false;
      btn.textContent = 'Đăng ngay lên trang cá nhân';
    }
  }

  /* ---------- CapCut Multi-Photo Batch Upscaler ---------- */
  async function runCapCutBatch(files) {
    if (!files || !files.length || batchRunning) return;
    batchRunning = true;
    batchCancel = false;

    const box = $('upscale-batch-box');
    const prog = $('upscale-batch-progress');
    const grid = $('upscale-batch-results');
    const stopBtn = $('btn-batch-cancel');
    box.hidden = false;
    stopBtn.hidden = false;
    grid.textContent = '';

    let doneCount = 0;
    const total = files.length;

    for (let i = 0; i < total; i += 1) {
      if (batchCancel) {
        prog.textContent = `Đã dừng · Hoàn tất ${doneCount}/${total} ảnh.`;
        break;
      }
      const file = files[i];
      prog.textContent = `Đang làm nét ảnh ${i + 1}/${total} (${file.name || 'image'})...`;
      try {
        const result = await host.upscaleSingleFileToCanvas(file);
        const pngBlob = await canvasToBlobAsync(result.canvas, 'image/png');
        const outName = `${cleanFileStem(file.name)}-${result.preset}-${buildTimestampSuffix()}-HD.png`;
        const saveInfo = await AyakaVaultSaver.savePngBlob(pngBlob, outName);
        doneCount += 1;

        const thumbCanvas = document.createElement('canvas');
        const r = Math.min(1, 280 / Math.max(result.canvas.width, result.canvas.height));
        thumbCanvas.width = Math.max(1, Math.round(result.canvas.width * r));
        thumbCanvas.height = Math.max(1, Math.round(result.canvas.height * r));
        thumbCanvas.getContext('2d').drawImage(result.canvas, 0, 0, thumbCanvas.width, thumbCanvas.height);
        const thumbUrl = thumbCanvas.toDataURL('image/jpeg', 0.8);
        thumbCanvas.width = 0;

        // Snapshot crisp 2K canvas copy for optional 1-tap publish after batch completes
        const pubCopy = document.createElement('canvas');
        const fit = PortfolioEncoder.fitWithin(result.canvas.width, result.canvas.height, 1440, 2560);
        pubCopy.width = fit.tw;
        pubCopy.height = fit.th;
        const pCtx = pubCopy.getContext('2d');
        pCtx.imageSmoothingEnabled = true;
        pCtx.imageSmoothingQuality = 'high';
        pCtx.drawImage(result.canvas, 0, 0, fit.tw, fit.th);

        const card = document.createElement('div');
        card.className = 'batch-item-card';
        const im = document.createElement('img');
        im.src = thumbUrl;
        im.alt = outName;
        const cap = document.createElement('small');
        cap.textContent = saveInfo.mode === 'cancelled' ? 'Đã bỏ lưu' : `${result.canvas.width}×${result.canvas.height}`;
        const pubBtn = document.createElement('button');
        pubBtn.type = 'button';
        pubBtn.className = 'mini-btn';
        pubBtn.textContent = 'Đăng Web';
        pubBtn.addEventListener('click', () => {
          openPublisherFromCanvas(pubCopy, outName, { alreadySaved: saveInfo.mode !== 'cancelled' });
        });
        card.append(im, cap, pubBtn);
        grid.appendChild(card);

        prog.textContent = `Đã lưu ${doneCount}/${total} ảnh vào album AyakaDesk ✨`;
      } catch (err) {
        const errCard = document.createElement('div');
        errCard.className = 'batch-item-card is-error';
        errCard.textContent = `Lỗi ảnh ${i + 1}: ${err.message || 'Thất bại'}`;
        grid.appendChild(errCard);
      }
    }

    stopBtn.hidden = true;
    batchRunning = false;
    if (doneCount > 0 && !batchCancel) {
      host?.showToast(`Hoàn tất ${doneCount}/${total} ảnh HD trong album AyakaDesk ✨`);
    }
  }

  /* ---------- Mobile Interactive Cropper ---------- */
  function mFitRect(imgW, imgH, ratio) {
    if (!ratio || !imgW || !imgH) return { x: 0, y: 0, w: 1, h: 1 };
    const normRatio = ratio / (imgW / imgH);
    let w = 0.94;
    let h = w / normRatio;
    if (h > 0.94) {
      h = 0.94;
      w = h * normRatio;
    }
    w = Math.min(1, Math.max(0.1, w));
    h = Math.min(1, Math.max(0.1, h));
    return { x: (1 - w) / 2, y: (1 - h) / 2, w, h };
  }

  function mApplyResize(sr, dx, dy, handle, ratio, imgW, imgH) {
    const MIN_S = 0.08;
    const { x, y, w, h } = sr;
    const right = x + w;
    const bottom = y + h;
    if (handle === 'move') {
      return { x: Math.max(0, Math.min(1 - w, x + dx)), y: Math.max(0, Math.min(1 - h, y + dy)), w, h };
    }
    if (!ratio) {
      let nx = x; let ny = y; let nr = right; let nb = bottom;
      if (handle.includes('w')) nx = Math.max(0, Math.min(right - MIN_S, x + dx));
      if (handle.includes('e')) nr = Math.min(1, Math.max(x + MIN_S, right + dx));
      if (handle.includes('n')) ny = Math.max(0, Math.min(bottom - MIN_S, y + dy));
      if (handle.includes('s')) nb = Math.min(1, Math.max(y + MIN_S, bottom + dy));
      return { x: nx, y: ny, w: nr - nx, h: nb - ny };
    }
    const normRatio = ratio / (imgW / imgH);
    const minW = Math.max(MIN_S, MIN_S * normRatio);
    let ax = x; let ay = y; let dirX = 1; let dirY = 1; let rawW = w;
    if (handle === 'se') { ax = x; ay = y; dirX = 1; dirY = 1; rawW = Math.max(w + dx, (h + dy) * normRatio); }
    else if (handle === 'sw') { ax = right; ay = y; dirX = -1; dirY = 1; rawW = Math.max(w - dx, (h + dy) * normRatio); }
    else if (handle === 'ne') { ax = x; ay = bottom; dirX = 1; dirY = -1; rawW = Math.max(w + dx, (h - dy) * normRatio); }
    else if (handle === 'nw') { ax = right; ay = bottom; dirX = -1; dirY = -1; rawW = Math.max(w - dx, (h - dy) * normRatio); }
    else if (handle === 'e') { ax = x; ay = y + h / 2; dirX = 1; dirY = 0; rawW = w + dx; }
    else if (handle === 'w') { ax = right; ay = y + h / 2; dirX = -1; dirY = 0; rawW = w - dx; }
    else if (handle === 's') { ax = x + w / 2; ay = y; dirX = 0; dirY = 1; rawW = (h + dy) * normRatio; }
    else if (handle === 'n') { ax = x + w / 2; ay = bottom; dirX = 0; dirY = -1; rawW = (h - dy) * normRatio; }
    const maxWX = dirX === 1 ? (1 - ax) : dirX === -1 ? ax : Math.min(ax, 1 - ax) * 2;
    const maxHY = dirY === 1 ? (1 - ay) : dirY === -1 ? ay : Math.min(ay, 1 - ay) * 2;
    const maxW = Math.max(0.05, Math.min(maxWX, maxHY * normRatio));
    const nw = Math.max(Math.min(minW, maxW), Math.min(maxW, rawW));
    const nh = nw / normRatio;
    const nx = dirX === 1 ? ax : dirX === -1 ? ax - nw : ax - nw / 2;
    const ny = dirY === 1 ? ay : dirY === -1 ? ay - nh : ay - nh / 2;
    return { x: Math.max(0, Math.min(1 - nw, nx)), y: Math.max(0, Math.min(1 - nh, ny)), w: nw, h: nh };
  }

  const MobileCropper = {
    ratio: 1.6,
    rect: { x: 0, y: 0, w: 1, h: 1 },
    imgW: 0,
    imgH: 0,
    previewUrl: '',
    drag: null,

    sync() {
      const box = $('m-crop-box');
      if (!box) return;
      box.style.left = `${(this.rect.x * 100).toFixed(3)}%`;
      box.style.top = `${(this.rect.y * 100).toFixed(3)}%`;
      box.style.width = `${(this.rect.w * 100).toFixed(3)}%`;
      box.style.height = `${(this.rect.h * 100).toFixed(3)}%`;
      const dim = $('m-crop-dim');
      if (dim && this.imgW && this.imgH) {
        dim.textContent = `${Math.max(1, Math.round(this.rect.w * this.imgW))} × ${Math.max(1, Math.round(this.rect.h * this.imgH))} px`;
      }
    },

    setRatio(val) {
      this.ratio = val === 'free' ? null : Number(val);
      document.querySelectorAll('#m-crop-ratios .math-chip[data-ratio]').forEach((b) => {
        const hit = this.ratio === null
          ? b.dataset.ratio === 'free'
          : Math.abs(Number(b.dataset.ratio) - this.ratio) < 0.01;
        b.classList.toggle('active', hit);
      });
      if (this.imgW && this.imgH) {
        this.rect = this.ratio === null ? { x: 0.05, y: 0.05, w: 0.9, h: 0.9 } : mFitRect(this.imgW, this.imgH, this.ratio);
        this.sync();
      }
    },

    async open() {
      if (!publishSource || !publishSource.rawSourceCanvas) return;
      const src = publishSource.rawSourceCanvas;
      const blob = await canvasToBlobAsync(src, 'image/jpeg', 0.9);
      if (!blob) return;
      if (this.previewUrl) URL.revokeObjectURL(this.previewUrl);
      this.previewUrl = URL.createObjectURL(blob);
      this.ratio = 1.6;
      this.imgW = src.width;
      this.imgH = src.height;
      document.querySelectorAll('#m-crop-ratios .math-chip[data-ratio]').forEach((b) => {
        b.classList.toggle('active', b.dataset.ratio === '1.6');
      });
      const im = $('m-crop-img');
      const ready = () => {
        this.rect = mFitRect(this.imgW, this.imgH, this.ratio);
        this.sync();
      };
      im.onload = ready;
      im.src = this.previewUrl;
      host?.openSheet('crop-sheet');
      if (im.complete && im.naturalWidth > 0) ready();
    },

    async apply() {
      if (!publishSource || !publishSource.rawSourceCanvas) return;
      const src = publishSource.rawSourceCanvas;
      const sx = Math.max(0, Math.min(src.width - 1, Math.round(this.rect.x * src.width)));
      const sy = Math.max(0, Math.min(src.height - 1, Math.round(this.rect.y * src.height)));
      const sw = Math.max(1, Math.min(src.width - sx, Math.round(this.rect.w * src.width)));
      const sh = Math.max(1, Math.min(src.height - sy, Math.round(this.rect.h * src.height)));
      const cropped = document.createElement('canvas');
      cropped.width = sw;
      cropped.height = sh;
      cropped.getContext('2d').drawImage(src, sx, sy, sw, sh, 0, 0, sw, sh);

      const enc = await PortfolioEncoder.encodeForPortfolio(cropped);
      cropped.width = 0;
      encodedPortfolio = enc;
      publishSource.isCropped = true;
      $('pf-post-preview').src = enc.dataUrl;
      $('pf-post-size-badge').textContent = `${enc.width}×${enc.height} · ${(enc.bytes / 1024).toFixed(0)} KB (${enc.mime === 'image/webp' ? 'WebP' : 'JPEG'})`;
      $('pf-post-submit').disabled = false;
      $('pf-post-submit').textContent = 'Đăng ngay lên trang cá nhân';
      if ($('btn-pf-reset-crop')) $('btn-pf-reset-crop').hidden = false;
      host?.closeSheet('crop-sheet');
      host?.showToast('Đã áp dụng khung cắt ✨');
    },
  };

  /* ---------- Event Wiring ---------- */
  function bindUiEvents() {
    $('btn-share-primary')?.addEventListener('click', () => {
      const action = $('btn-share-primary').dataset.action || 'upscale';
      runShareAction(action);
    });
    $('btn-pf-open-crop')?.addEventListener('click', () => MobileCropper.open());
    $('btn-pf-reset-crop')?.addEventListener('click', async () => {
      if (!publishSource || !publishSource.rawSourceCanvas) return;
      const enc = await PortfolioEncoder.encodeForPortfolio(publishSource.rawSourceCanvas);
      encodedPortfolio = enc;
      publishSource.isCropped = false;
      $('pf-post-preview').src = enc.dataUrl;
      $('pf-post-size-badge').textContent = `${enc.width}×${enc.height} · ${(enc.bytes / 1024).toFixed(0)} KB (${enc.mime === 'image/webp' ? 'WebP' : 'JPEG'})`;
      $('btn-pf-reset-crop').hidden = true;
      host?.showToast('Đã khôi phục ảnh gốc.');
    });
    document.querySelectorAll('#m-crop-ratios .math-chip[data-ratio]').forEach((b) => {
      b.addEventListener('click', () => MobileCropper.setRatio(b.dataset.ratio));
    });
    $('btn-m-crop-full')?.addEventListener('click', () => {
      MobileCropper.ratio = null;
      document.querySelectorAll('#m-crop-ratios .math-chip[data-ratio]').forEach((b) => {
        b.classList.toggle('active', b.dataset.ratio === 'free');
      });
      MobileCropper.rect = { x: 0, y: 0, w: 1, h: 1 };
      MobileCropper.sync();
    });
    $('btn-m-crop-apply')?.addEventListener('click', () => MobileCropper.apply());

    const mBox = $('m-crop-box');
    const mWrap = $('m-crop-canvas-wrap');
    if (mBox && mWrap) {
      mBox.addEventListener('pointerdown', (e) => {
        const hEl = e.target.closest('.m-crop-handle');
        const handle = hEl ? hEl.dataset.handle : 'move';
        e.preventDefault();
        e.stopPropagation();
        const wr = mWrap.getBoundingClientRect();
        if (!wr.width || !wr.height) return;
        MobileCropper.drag = {
          handle,
          sx: e.clientX,
          sy: e.clientY,
          ww: wr.width,
          wh: wr.height,
          sr: { ...MobileCropper.rect },
        };
        if (mBox.setPointerCapture) mBox.setPointerCapture(e.pointerId);
      });
      mBox.addEventListener('pointermove', (e) => {
        if (!MobileCropper.drag) return;
        const d = MobileCropper.drag;
        MobileCropper.rect = mApplyResize(
          d.sr,
          (e.clientX - d.sx) / d.ww,
          (e.clientY - d.sy) / d.wh,
          d.handle,
          MobileCropper.ratio,
          MobileCropper.imgW,
          MobileCropper.imgH
        );
        MobileCropper.sync();
      });
      const mEnd = () => { MobileCropper.drag = null; };
      mBox.addEventListener('pointerup', mEnd);
      mBox.addEventListener('pointercancel', mEnd);
    }

    $('btn-batch-cancel')?.addEventListener('click', () => { batchCancel = true; });
    $('portfolio-post-form')?.addEventListener('submit', submitPortfolioPost);
    $('btn-pf-open-web')?.addEventListener('click', () => {
      window.open(`${PORTFOLIO_ORIGIN}/#games`, '_blank', 'noopener,noreferrer');
    });
    $('btn-pf-copy-link')?.addEventListener('click', async () => {
      if (!lastPublishedImageUrl) return;
      try {
        await navigator.clipboard.writeText(lastPublishedImageUrl);
        host?.showToast('Đã copy link ảnh HD ✨');
      } catch {
        host?.showToast(lastPublishedImageUrl);
      }
    });
    $('btn-change-save-folder')?.addEventListener('click', () => {
      AyakaVaultSaver.pickNewDirectory().catch((err) => {
        if (err && err.name !== 'AbortError') host?.showToast(err.message || 'Không chọn được thư mục.');
      });
    });

    window.addEventListener('ayaka:native-share', () => {
      checkIncomingShare();
    });
  }

  async function checkIncomingShare() {
    if (incomingCheckInFlight || !host) return;
    if (!host.getSyncKey()) {
      const notice = $('login-share-notice');
      if (notice && hasQueuedShareHint()) notice.hidden = false;
      return;
    }
    incomingCheckInFlight = true;
    try {
      const payload = await consumeIncomingPayload();
      if (payload) await showShareActionSheet(payload);
    } finally {
      incomingCheckInFlight = false;
    }
  }

  window.AyakaSharePublish = {
    bindApp(appHost) {
      host = appHost;
      bindUiEvents();
    },
    checkIncomingShare,
    hasQueuedShareHint,
    savePngBlob: (blob, name) => AyakaVaultSaver.savePngBlob(blob, name),
    pickNewDirectory: () => AyakaVaultSaver.pickNewDirectory(),
    openPublisherFromCanvas,
    openPublisherFromFile,
    runCapCutBatch,
    hasNativeMediaVault,
    buildFileName(origName, preset) {
      return `${cleanFileStem(origName)}-${preset || 'hd'}-${buildTimestampSuffix()}-HD.png`;
    },
  };
})();
