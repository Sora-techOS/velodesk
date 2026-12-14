const MAX_REQUEST_BYTES = 256 * 1024;
const MAX_EVENTS = 5000;
const MAX_TASKS = 1000;
const MAX_SUBJECTS = 500;
const TIME_ZONE = 'Asia/Ho_Chi_Minh';
const enc = new TextEncoder();
const dec = new TextDecoder();

function jsonResponse(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...headers,
    },
  });
}

function statusPageResponse() {
  const html = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#10111b">
  <meta name="description" content="Trạng thái VeloDesk Cloud và Telegram Bot — hoạt động trên Cloudflare Worker.">
  <meta property="og:title" content="VeloDesk Cloud — Sora is online">
  <meta property="og:description" content="Xem trạng thái dịch vụ VeloDesk Cloud 24/7.">
  <meta property="og:type" content="website">
  <title>VeloDesk Cloud</title>
  <style>
    :root{color-scheme:dark;font-family:Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;background:#10111b;color:#f5f4fb}
    *{box-sizing:border-box}
    body{margin:0;min-height:100vh;background:radial-gradient(ellipse at 18% 0%,#30214d 0,transparent 42%),radial-gradient(ellipse at 100% 80%,#173b43 0,transparent 36%),#10111b}
    main{width:min(920px,calc(100% - 32px));margin:0 auto;padding:36px 0 24px}
    header{display:flex;align-items:center;gap:11px;color:#c9c6d8;font-size:14px;letter-spacing:.04em}
    .mark{display:grid;place-items:center;width:34px;height:34px;border:1px solid #55466d;border-radius:11px;background:#211a31;color:#c5a5ff;font-size:18px;font-weight:800}
    .hero{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(230px,.8fr);align-items:center;gap:14px;overflow:hidden;margin-top:24px;padding:clamp(28px,6vw,58px);border:1px solid #ffffff18;border-radius:26px;background:linear-gradient(135deg,#191824eF,#171b23eF);box-shadow:0 24px 80px #0005}
    .hero-copy{position:relative;z-index:1}
    .eyebrow{color:#c49bff;font-size:11px;font-weight:750;letter-spacing:.18em;text-transform:uppercase}
    h1{max-width:680px;margin:17px 0 14px;font-size:clamp(38px,7vw,68px);line-height:1.04;letter-spacing:-.055em}
    h1 span{color:#c49bff}
    .intro{max-width:600px;color:#a8a5b6;font-size:16px;line-height:1.7}
    .status{display:inline-flex;align-items:center;gap:10px;margin-top:24px;padding:10px 14px;border:1px solid #3c876758;border-radius:999px;background:#164a353d;color:#a7f1c7;font-size:13px;font-weight:650}
    .dot{width:8px;height:8px;border-radius:50%;background:#55e49a;box-shadow:0 0 14px #55e49a}
    .actions{display:flex;flex-wrap:wrap;gap:11px;margin-top:26px}
    a{color:inherit;text-decoration:none}
    .button{display:inline-flex;align-items:center;justify-content:center;min-height:44px;padding:0 17px;border-radius:12px;background:#bd91ff;color:#17111f;font-size:13px;font-weight:750}
    .button.secondary{border:1px solid #ffffff20;background:#ffffff08;color:#d9d4e7}
    .visual{position:relative;display:grid;place-items:center;min-height:290px}
    .visual:before{position:absolute;width:78%;aspect-ratio:1;border-radius:50%;background:radial-gradient(circle,#d3a7ff35 0,#73d7d222 48%,transparent 72%);content:""}
    .visual svg{position:relative;width:min(100%,310px);height:auto;overflow:visible;filter:drop-shadow(0 25px 32px #0006)}
    .visual-note{position:absolute;right:0;bottom:7%;display:flex;align-items:center;gap:8px;padding:10px 13px;border:1px solid #ffffff1a;border-radius:999px;background:#171822d9;color:#d8d3e5;font-size:11px}
    .visual-note .dot{width:7px;height:7px}
    .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-top:14px}
    article{min-height:138px;padding:20px;border:1px solid #ffffff12;border-radius:18px;background:#171822a8}
    article small{color:#a998c7;font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase}
    article h2{margin:13px 0 6px;font-size:16px}
    article p{margin:0;color:#9694a5;font-size:12px;line-height:1.6}
    footer{display:flex;justify-content:space-between;gap:12px;margin-top:22px;color:#777687;font-size:11px}
    footer a{color:#bda0ee}
    @media(max-width:700px){main{padding-top:20px}.hero{grid-template-columns:1fr;gap:0;border-radius:20px}.visual{grid-row:1;min-height:220px}.hero-copy{grid-row:2}.visual svg{width:230px}.visual-note{right:4%;bottom:4%}.grid{grid-template-columns:1fr}article{min-height:auto}footer{flex-direction:column}}
  </style>
</head>
<body>
  <main>
    <header><span class="mark">V</span><strong>VeloDesk</strong><span>/ Cloud</span></header>
    <section class="hero">
      <div class="hero-copy">
        <div class="eyebrow">Study, in sync</div>
        <h1>Lịch học của bạn,<br><span>luôn sẵn sàng.</span></h1>
        <p class="intro">VeloDesk Cloud kết nối Telegram Bot với lịch học và công việc của bạn — kể cả khi máy tính đang tắt.</p>
        <div class="status"><span class="dot"></span>Worker đang hoạt động</div>
        <div class="actions">
          <a class="button" href="https://github.com/Sora-techOS/velodesk/releases/latest">Tải VeloDesk mới nhất</a>
          <a class="button secondary" href="/">Làm mới trạng thái</a>
        </div>
      </div>
      <div class="visual">
        <svg viewBox="0 0 320 320" role="img" aria-labelledby="mascot-title">
          <title id="mascot-title">Minh họa gốc linh vật mây của VeloDesk</title>
          <defs>
            <linearGradient id="cloud" x1="0" x2="1" y1="0" y2="1">
              <stop offset="0" stop-color="#fff5ff"/>
              <stop offset=".55" stop-color="#d9c4ff"/>
              <stop offset="1" stop-color="#9ee9e1"/>
            </linearGradient>
            <linearGradient id="halo" x1="0" x2="1">
              <stop offset="0" stop-color="#efb8ff"/>
              <stop offset="1" stop-color="#8ce5dc"/>
            </linearGradient>
          </defs>
          <circle cx="160" cy="151" r="112" fill="#ffffff08" stroke="url(#halo)" stroke-opacity=".55" stroke-width="1.5"/>
          <circle cx="160" cy="151" r="94" fill="#caa5ff0b" stroke="#ffffff16"/>
          <path d="m75 71 5 12 12 5-12 5-5 12-5-12-12-5 12-5zM247 91l4 9 9 4-9 4-4 9-4-9-9-4 9-4zM237 221l3 7 7 3-7 3-3 7-3-7-7-3 7-3z" fill="#fff0b8"/>
          <ellipse cx="160" cy="250" rx="72" ry="13" fill="#05060c" opacity=".3"/>
          <path d="M90 208c-22 0-40-18-40-40 0-21 17-38 38-40 5-34 34-60 70-60 29 0 54 17 65 42 27-1 49 21 49 48 0 28-22 50-50 50H90z" fill="url(#cloud)" stroke="#fff" stroke-opacity=".72" stroke-width="3"/>
          <path d="M106 204c7 12 18 19 31 22m78-1c13-4 22-12 28-23" fill="none" stroke="#8c77bd" stroke-opacity=".35" stroke-width="4" stroke-linecap="round"/>
          <ellipse cx="129" cy="157" rx="5" ry="8" fill="#443858"/>
          <ellipse cx="190" cy="157" rx="5" ry="8" fill="#443858"/>
          <path d="M146 176c8 10 20 10 28 0" fill="none" stroke="#6b4c79" stroke-width="3" stroke-linecap="round"/>
          <ellipse cx="111" cy="173" rx="10" ry="5" fill="#f3a5bd" opacity=".72"/>
          <ellipse cx="208" cy="173" rx="10" ry="5" fill="#f3a5bd" opacity=".72"/>
          <path d="M105 118c9-22 28-36 50-39" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="5" stroke-linecap="round"/>
        </svg>
        <div class="visual-note"><span class="dot"></span>Sora · cloud buddy</div>
      </div>
    </section>
    <section class="grid" aria-label="Thông tin dịch vụ">
      <article><small>01 / Cloud</small><h2>Chạy 24/7</h2><p>Bot được xử lý trên Cloudflare Worker, không cần giữ ứng dụng desktop mở.</p></article>
      <article><small>02 / Sync</small><h2>Lịch và task</h2><p>Lịch học, task, tên môn và liên kết HTTPS được đồng bộ để bot trả lời.</p></article>
      <article><small>03 / Privacy</small><h2>Ghi chú ở riêng</h2><p>Ghi chú cá nhân và lịch sử chat không được tải lên Worker.</p></article>
    </section>
    <footer><span>VeloDesk Cloud · v2.3.3</span><span>API status: <a href="/health?format=json">/health</a></span></footer>
  </main>
</body>
</html>`;
  return new Response(html, {
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
    },
  });
}

function constantTimeEqual(left, right) {
  if (typeof left !== 'string' || typeof right !== 'string' || left.length !== right.length) {
    return false;
  }
  let mismatch = 0;
  for (let i = 0; i < left.length; i += 1) {
    mismatch |= left.charCodeAt(i) ^ right.charCodeAt(i);
  }
  return mismatch === 0;
}

function base64ToBytes(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) {
    throw new Error('Invalid encryption key.');
  }
  const binary = atob(value);
  const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
  if (bytes.length !== 32) throw new Error('Invalid encryption key.');
  return bytes;
}

function bytesToBase64(value) {
  let binary = '';
  value.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary);
}

async function getEncryptionKey(env) {
  if (!env.DATA_ENCRYPTION_KEY) throw new Error('Encryption is not configured.');
  return crypto.subtle.importKey(
    'raw',
    base64ToBytes(env.DATA_ENCRYPTION_KEY),
    { name: 'AES-GCM' },
    false,
    ['encrypt', 'decrypt']
  );
}

async function encryptPayload(payload, env) {
  const key = await getEncryptionKey(env);
  const nonce = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: nonce, additionalData: enc.encode('velodesk-state-v1') },
    key,
    enc.encode(JSON.stringify(payload))
  );
  return { ciphertext: bytesToBase64(new Uint8Array(ciphertext)), nonce: bytesToBase64(nonce) };
}

async function decryptPayload(row, env) {
  const key = await getEncryptionKey(env);
  const plaintext = await crypto.subtle.decrypt(
    {
      name: 'AES-GCM',
      iv: Uint8Array.from(atob(row.nonce), (char) => char.charCodeAt(0)),
      additionalData: enc.encode('velodesk-state-v1'),
    },
    key,
    Uint8Array.from(atob(row.ciphertext), (char) => char.charCodeAt(0))
  );
  return JSON.parse(dec.decode(plaintext));
}

function cleanString(value, maxLength) {
  return typeof value === 'string' ? value.slice(0, maxLength) : '';
}

function cleanId(value) {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value) ? value : '';
}

function cleanEvents(events) {
  if (!Array.isArray(events) || events.length > MAX_EVENTS) throw new Error('Invalid events.');
  return events.map((event) => {
    if (!event || typeof event !== 'object') throw new Error('Invalid event.');
    const id = cleanId(event.id);
    if (!id) throw new Error('Invalid event id.');
    return {
      id,
      date: cleanString(event.date, 10),
      title: cleanString(event.title, 250),
      start: cleanString(event.start, 5),
      end: cleanString(event.end, 5),
      category: cleanString(event.category, 32),
      source: cleanString(event.source, 32),
      color: cleanString(event.color, 32),
      location: cleanString(event.location, 200),
      subjectId: cleanString(event.subjectId, 128),
      subjectName: cleanString(event.subjectName, 200),
      subjectCode: cleanString(event.subjectCode, 64),
      recur: cleanString(event.recur, 16),
      interval: Math.max(1, Math.min(365, Number(event.interval) || 1)),
      until: cleanString(event.until, 10),
      diff: Number.isFinite(Number(event.diff)) ? Number(event.diff) : 0,
      updatedAt: Number.isFinite(Number(event.updatedAt)) ? Number(event.updatedAt) : 0,
    };
  });
}

function cleanTasks(tasks) {
  if (!Array.isArray(tasks) || tasks.length > MAX_TASKS) throw new Error('Invalid tasks.');
  return tasks.map((task) => {
    if (!task || typeof task !== 'object') throw new Error('Invalid task.');
    const id = cleanId(task.id);
    if (!id) throw new Error('Invalid task id.');
    return {
      id,
      text: cleanString(task.text, 500),
      done: task.done === true,
      dueDate: cleanString(task.dueDate, 10),
      subjectId: cleanString(task.subjectId, 128),
      diff: Number.isFinite(Number(task.diff)) ? Number(task.diff) : 0,
      createdAt: Number.isFinite(Number(task.createdAt)) ? Number(task.createdAt) : 0,
      completedAt: task.completedAt != null && Number.isFinite(Number(task.completedAt))
        ? Number(task.completedAt)
        : null,
      updatedAt: Number.isFinite(Number(task.updatedAt)) ? Number(task.updatedAt) : 0,
    };
  });
}

function cleanSubjects(subjects) {
  if (!Array.isArray(subjects) || subjects.length > MAX_SUBJECTS) throw new Error('Invalid subjects.');
  return subjects.map((subject) => {
    if (!subject || typeof subject !== 'object') throw new Error('Invalid subject.');
    const id = cleanId(subject.id);
    if (!id) throw new Error('Invalid subject id.');
    const links = Array.isArray(subject.links)
      ? subject.links.slice(0, 20).flatMap((link) => {
          if (!link || typeof link.url !== 'string') return [];
          try {
            const url = new URL(link.url);
            if (url.protocol !== 'https:') return [];
            return [{ label: cleanString(link.label, 80), url: url.href.slice(0, 2000) }];
          } catch {
            return [];
          }
        })
      : [];
    return {
      id,
      name: cleanString(subject.name, 200),
      code: cleanString(subject.code, 64),
      links,
      updatedAt: Number.isFinite(Number(subject.updatedAt)) ? Number(subject.updatedAt) : 0,
    };
  });
}

function sanitizeSnapshot(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new Error('Invalid state.');
  }
  return {
    events: cleanEvents(input.events || []),
    tasks: cleanTasks(input.tasks || []),
    subjects: cleanSubjects(input.subjects || []),
    tombstones: cleanTombstones(input.tombstones || []),
  };
}

function cleanTombstones(value) {
  if (!Array.isArray(value) || value.length > 10000) throw new Error('Invalid tombstones.');
  return value.flatMap((item) => {
    if (!item || !['events', 'tasks', 'subjects'].includes(item.type)) return [];
    const id = cleanId(item.id);
    const updatedAt = Number(item.updatedAt);
    return id && Number.isFinite(updatedAt) ? [{ type: item.type, id, updatedAt }] : [];
  });
}

function mergeRecords(current, incoming, tombstones, type) {
  const records = new Map(current.map((record) => [record.id, record]));
  for (const record of incoming) {
    const old = records.get(record.id);
    if (!old || (record.updatedAt || 0) >= (old.updatedAt || 0)) records.set(record.id, record);
  }
  const deletions = tombstones.filter((item) => item.type === type);
  for (const deletion of deletions) {
    const old = records.get(deletion.id);
    if (old && deletion.updatedAt >= (old.updatedAt || 0)) records.delete(deletion.id);
  }
  return [...records.values()];
}

function mergeSnapshots(current, incoming) {
  const tombstones = [...(current.tombstones || [])];
  const known = new Set(tombstones.map((item) => `${item.type}:${item.id}:${item.updatedAt}`));
  for (const item of incoming.tombstones) {
    const key = `${item.type}:${item.id}:${item.updatedAt}`;
    if (!known.has(key)) {
      known.add(key);
      tombstones.push(item);
    }
  }
  const deletionByKey = new Map();
  for (const item of tombstones) {
    const key = `${item.type}:${item.id}`;
    if (!deletionByKey.has(key) || deletionByKey.get(key).updatedAt < item.updatedAt) {
      deletionByKey.set(key, item);
    }
  }
  const latestTombstones = [...deletionByKey.values()];
  return {
    events: mergeRecords(current.events || [], incoming.events, latestTombstones, 'events'),
    tasks: mergeRecords(current.tasks || [], incoming.tasks, latestTombstones, 'tasks'),
    subjects: mergeRecords(current.subjects || [], incoming.subjects, latestTombstones, 'subjects'),
    tombstones: latestTombstones,
  };
}

async function readJson(request) {
  const length = Number(request.headers.get('content-length') || 0);
  if (length > MAX_REQUEST_BYTES) throw new Error('Request too large.');
  const text = await request.text();
  if (text.length > MAX_REQUEST_BYTES) throw new Error('Request too large.');
  return JSON.parse(text);
}

function corsHeaders(request) {
  const origin = request.headers.get('origin') || '';
  const allowed = new Set(['tauri://localhost', 'http://tauri.localhost', 'https://tauri.localhost']);
  const headers = { vary: 'Origin' };
  if (allowed.has(origin)) {
    headers['access-control-allow-origin'] = origin;
    headers['access-control-allow-methods'] = 'GET, POST, DELETE, OPTIONS';
    headers['access-control-allow-headers'] = 'Authorization, Content-Type';
    headers['access-control-max-age'] = '600';
  }
  return headers;
}

function requireHttps(request) {
  return new URL(request.url).protocol === 'https:';
}

async function getStoredRow(env) {
  return env.DB.prepare(
    'SELECT ciphertext, nonce, updated_at, morning_sent_date, evening_sent_date, last_update_id FROM bot_state WHERE id = 1'
  ).first();
}

async function loadState(env) {
  const row = await getStoredRow(env);
  if (!row) return { row: null, state: null };
  const state = await decryptPayload(row, env);
  return { row, state };
}

function authorizedSync(request, env) {
  const authorization = request.headers.get('authorization') || '';
  const provided = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  return constantTimeEqual(provided, env.SYNC_SECRET);
}

async function telegramCall(token, method, body) {
  const response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!response.ok) return false;
  const result = await response.json();
  return result.ok === true;
}

function localDateParts(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    weekday: 'long',
  }).formatToParts(now);
  return Object.fromEntries(parts.map((part) => [part.type, part.value]));
}

function dateKey(parts) {
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function dateLabel(parts) {
  const weekdays = {
    Sunday: 'Chủ nhật',
    Monday: 'Thứ Hai',
    Tuesday: 'Thứ Ba',
    Wednesday: 'Thứ Tư',
    Thursday: 'Thứ Năm',
    Friday: 'Thứ Sáu',
    Saturday: 'Thứ Bảy',
  };
  return `${weekdays[parts.weekday]}, ngày ${Number(parts.day)} tháng ${Number(parts.month)}`;
}

function isEventOnDate(event, targetDate) {
  if (event.until && targetDate > event.until) return false;
  if (event.date === targetDate) return true;
  if (!event.recur || event.recur === 'none' || !event.date) return false;
  const start = new Date(`${event.date}T00:00:00Z`);
  const target = new Date(`${targetDate}T00:00:00Z`);
  if (!Number.isFinite(start.getTime()) || target < start) return false;
  const interval = Math.max(1, Number(event.interval) || 1);
  const dayDiff = Math.floor((target - start) / 86400000);
  if (event.recur === 'daily') return dayDiff % interval === 0;
  if (event.recur === 'weekly') {
    return start.getUTCDay() === target.getUTCDay() && Math.floor(dayDiff / 7) % interval === 0;
  }
  if (event.recur === 'monthly') {
    const monthDiff = (target.getUTCFullYear() - start.getUTCFullYear()) * 12
      + target.getUTCMonth() - start.getUTCMonth();
    return start.getUTCDate() === target.getUTCDate() && monthDiff % interval === 0;
  }
  if (event.recur === 'yearly') {
    return start.getUTCDate() === target.getUTCDate() && start.getUTCMonth() === target.getUTCMonth();
  }
  return false;
}

function eventStatus(event, today, now) {
  const start = new Date(`${today}T${event.start}:00+07:00`);
  const end = new Date(`${today}T${event.end}:00+07:00`);
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime())) return '';
  if (now < start) {
    const minutes = Math.ceil((start.getTime() - now.getTime()) / 60000);
    if (minutes < 60) return `còn ${minutes} phút`;
    const hours = Math.floor(minutes / 60);
    const remainder = minutes % 60;
    return remainder ? `còn ${hours} giờ ${remainder} phút` : `còn ${hours} giờ`;
  }
  return now < end ? 'đang diễn ra' : 'đã qua';
}

function buildAgendaMessage(now, state, includeAllTasks) {
  const parts = localDateParts(now);
  const today = dateKey(parts);
  const events = (state.events || [])
    .filter((event) => isEventOnDate(event, today))
    .sort((a, b) => a.start.localeCompare(b.start));
  const tasks = (state.tasks || [])
    .filter((task) => !task.done)
    .filter((task) => includeAllTasks || (task.dueDate && task.dueDate <= today));
  if (!includeAllTasks) {
    tasks.sort((a, b) => (a.dueDate || '9999-99-99').localeCompare(b.dueDate || '9999-99-99'));
  }
  if (!includeAllTasks && !events.length && !tasks.length) return '';

  const summary = [
    events.length ? `${events.length} lịch` : '',
    tasks.length ? `${tasks.length} việc cần làm` : '',
  ].filter(Boolean).join(' và ');
  const lines = [
    `Sora đâyy, hôm nay là ${dateLabel(parts)}.`,
    summary ? `Hôm nay anh có ${summary}.` : 'Hôm nay chưa có lịch hay việc cần làm.',
    '',
    `📅 Lịch trong ngày (${events.length}):`,
  ];
  if (events.length) {
    events.slice(0, 12).forEach((event) => {
      const location = event.location ? ` · ${event.location}` : '';
      const status = eventStatus(event, today, now);
      const detail = status ? ` · ${status}` : '';
      lines.push(`• ${event.start}–${event.end} ${event.title}${location}${detail}`);
    });
    if (events.length > 12) lines.push(`… và ${events.length - 12} lịch khác.`);
  } else {
    lines.push('• Không có lịch trong ngày.');
  }

  lines.push('', `📌 Việc cần xử lý (${tasks.length}):`);
  if (tasks.length) {
    tasks.slice(0, 12).forEach((task) => {
      const due = task.dueDate ? ` — ${task.dueDate < today ? `quá hạn ${task.dueDate}` : `hạn ${task.dueDate}`}` : '';
      lines.push(`• ${task.text}${due}`);
    });
    if (tasks.length > 12) lines.push(`… và ${tasks.length - 12} việc khác.`);
  } else {
    lines.push('• Không có task cần xử lý.');
  }
  return limitMessage(lines);
}

function findSubject(event, subjects) {
  return subjects.find((subject) => (
    (event.subjectId && subject.id === event.subjectId)
    || (event.subjectCode && subject.code && event.subjectCode.toLowerCase() === subject.code.toLowerCase())
    || (event.subjectName && subject.name && event.subjectName.toLowerCase() === subject.name.toLowerCase())
    || (subject.name && event.title.toLowerCase().includes(subject.name.toLowerCase()))
    || (subject.code && event.title.toLowerCase().includes(subject.code.toLowerCase()))
  ));
}

function buildResourcesMessage(state, now) {
  const parts = localDateParts(now);
  const today = dateKey(parts);
  const courses = new Map();
  for (const event of state.events || []) {
    if (!isEventOnDate(event, today)) continue;
    const subject = findSubject(event, state.subjects || []);
    if (subject && !courses.has(subject.id)) courses.set(subject.id, subject);
  }
  if (!courses.size) return '';
  const lines = ['Đây là những tài nguyên có thể sử dụng trong ngày hôm nay:', ''];
  [...courses.values()].slice(0, 10).forEach((subject) => {
    lines.push(`• ${subject.name}${subject.code ? ` (${subject.code})` : ''}`);
    const links = (subject.links || []).filter((link) => /^https?:\/\//i.test(link.url));
    if (!links.length) {
      lines.push('  • Chưa có link tài liệu trong Tủ Môn Học.');
      return;
    }
    links.slice(0, 8).forEach((link) => {
      lines.push(`  • ${link.label || 'Tài liệu'}: ${link.url}`);
    });
    if (links.length > 8) lines.push(`  • … và ${links.length - 8} link khác.`);
  });
  return limitMessage(lines);
}

function limitMessage(lines) {
  const message = lines.join('\n');
  return message.length > 3800 ? `${message.slice(0, 3780)}\n… Nội dung đã được rút gọn.` : message;
}

function buildTodayMessages(now, state, includeAllTasks = true) {
  const agenda = buildAgendaMessage(now, state, includeAllTasks);
  if (!agenda) return [];
  const resources = buildResourcesMessage(state, now);
  return [agenda, resources].filter(Boolean);
}

function buildEveningDigest(now, state) {
  const parts = localDateParts(now);
  const today = dateKey(parts);
  const currentTime = `${parts.hour}:${parts.minute}`;
  const events = (state.events || [])
    .filter((event) => isEventOnDate(event, today) && event.end <= currentTime)
    .sort((a, b) => a.start.localeCompare(b.start));
  const tasks = (state.tasks || []).filter((task) => {
    const completedAt = Number(task.completedAt);
    return task.done && Number.isFinite(completedAt)
      && dateKey(localDateParts(new Date(completedAt))) === today;
  });
  if (!events.length && !tasks.length) return '';
  const lines = ['Sora đâyy, tổng kết hôm nay nè 🌙'];
  if (tasks.length) {
    lines.push('', `✅ Hôm nay anh đã làm xong ${tasks.length} việc:`);
    tasks.slice(0, 12).forEach((task) => lines.push(`• ${task.text}`));
    if (tasks.length > 12) lines.push(`… và ${tasks.length - 12} việc khác.`);
  }
  if (events.length) {
    lines.push('', `📅 Có ${events.length} lịch đã hoàn thành hôm nay:`);
    events.slice(0, 12).forEach((event) => {
      lines.push(`• ${event.start}–${event.end} ${event.title}${event.location ? ` · ${event.location}` : ''}`);
    });
    if (events.length > 12) lines.push(`… và ${events.length - 12} lịch khác.`);
  }
  lines.push('', 'Chúc anh ngủ ngon 🌙');
  return limitMessage(lines);
}

function parseCommand(text) {
  if (typeof text !== 'string' || !text.startsWith('/')) return null;
  const [head, ...rest] = text.trim().split(/\s+/);
  const command = head.split('@')[0].toLowerCase();
  return { command, argument: rest.join(' ') };
}

function parseEventDate(value, now = new Date()) {
  let year;
  let month;
  let day;
  const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) {
    year = Number(iso[1]);
    month = Number(iso[2]);
    day = Number(iso[3]);
  } else {
    const local = value.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/);
    if (!local) return null;
    day = Number(local[1]);
    month = Number(local[2]);
    year = local[3] ? Number(local[3]) : Number(localDateParts(now).year);
  }
  const date = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const parsed = new Date(`${date}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date ? date : null;
}

function parseEventTime(value) {
  const match = value.match(/^(\d{1,2})(?:[:gh](\d{2}))?$/i);
  if (!match) return null;
  const hour = Number(match[1]);
  const minute = Number(match[2] || 0);
  if (hour > 23 || minute > 59) return null;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function parseEventInput(argument, now = new Date()) {
  const match = argument.trim().match(/^(\S+)\s+(\S+)\s+(\S+)\s+(.+)$/);
  if (!match) return { error: 'format' };
  const date = parseEventDate(match[1], now);
  if (!date) return { error: 'date' };
  const start = parseEventTime(match[2]);
  const end = parseEventTime(match[3]);
  if (!start || !end) return { error: 'time' };
  if (start >= end) return { error: 'order' };
  const separator = match[4].indexOf('|');
  if (separator < 0) return { error: 'location' };
  const title = match[4].slice(0, separator).trim();
  const location = match[4].slice(separator + 1).trim();
  if (!title) return { error: 'title' };
  if (!location) return { error: 'location' };
  if (title.length > 250 || location.length > 100) return { error: 'length' };
  return { date, start, end, title, location };
}

function helpMessage() {
  return [
    'Em là Sora, đây là những lệnh cần thiết <3.',
    '/today — Xem lịch, việc và tài liệu theo môn hôm nay',
    '/task <tên task> — Thêm việc cần làm',
    '/done <số thứ tự> — Hoàn thành một việc chưa xong',
    '/event <ngày> <giờ bắt đầu> <giờ kết thúc> <tên> | <địa điểm>',
    '/add, /notes và chuyển ghi chú không khả dụng trong chế độ cloud để giữ ghi chú riêng trên máy.',
    '🌙 Sora gửi bản tin đầu ngày lúc 05:30 và tổng kết cuối ngày lúc 23:00.',
  ].join('\n');
}

async function sendMessage(token, chatId, text) {
  if (!text) return false;
  return telegramCall(token, 'sendMessage', { chat_id: chatId, text });
}

async function saveWebhookUpdate(env, state, updateId) {
  const sealed = await encryptPayload(state, env);
  await env.DB.prepare(
    'UPDATE bot_state SET ciphertext = ?, nonce = ?, updated_at = ?, last_update_id = ? WHERE id = 1'
  ).bind(sealed.ciphertext, sealed.nonce, Date.now(), updateId).run();
}

async function saveSnapshot(env, snapshot, currentState) {
  const clean = sanitizeSnapshot(snapshot);
  const merged = mergeSnapshots(currentState, clean);
  const sealed = await encryptPayload({ ...currentState, ...merged }, env);
  await env.DB.prepare(
    'UPDATE bot_state SET ciphertext = ?, nonce = ?, updated_at = ? WHERE id = 1'
  ).bind(sealed.ciphertext, sealed.nonce, Date.now()).run();
  return merged;
}

async function handleAuthorizedUpdate(update, row, state, env) {
  if (!update || !Number.isSafeInteger(update.update_id)) return;
  const message = update.message;
  if (!message || message.chat?.type !== 'private' || String(message.chat.id) !== state.chatId) return;
  if (update.update_id <= Number(row.last_update_id || 0)) return;
  const parsed = parseCommand(message.text);
  if (!parsed) return;

  let response = [];
  const now = Date.now();
  if (parsed.command === '/start' || parsed.command === '/help') {
    response = [helpMessage()];
  } else if (parsed.command === '/today') {
    response = buildTodayMessages(new Date(), state, true);
    if (!response.length) response = ['Hôm nay chưa có lịch hay việc nào để báo anh.'];
  } else if (parsed.command === '/task') {
    const text = parsed.argument.trim();
    if (!text || text.length > 250) {
      response = ['Cú pháp: /task <tên task> (tối đa 250 ký tự).'];
    } else {
      const task = {
        id: crypto.randomUUID(),
        text,
        done: false,
        diff: 0,
        dueDate: '',
        subjectId: '',
        createdAt: now,
        updatedAt: now,
      };
      state.tasks.push(task);
      response = [`✅ Đã thêm task: ${text}`];
    }
  } else if (parsed.command === '/done') {
    const pending = state.tasks.filter((task) => !task.done);
    const ordinal = /^\d+$/.test(parsed.argument.trim()) ? Number(parsed.argument.trim()) : 0;
    const task = ordinal > 0 ? pending[ordinal - 1] : null;
    if (!task) {
      response = ['Không tìm thấy việc đó. Dùng /today để xem số thứ tự, rồi /done <số>.'];
    } else {
      task.done = true;
      task.completedAt = now;
      task.updatedAt = now;
      response = [`✅ Đã hoàn thành: ${task.text}`];
    }
  } else if (parsed.command === '/event') {
    const event = parseEventInput(parsed.argument);
    if (event.error) {
      const errors = {
        format: 'Cú pháp: /event <ngày> <giờ bắt đầu> <giờ kết thúc> <tên> | <địa điểm>.',
        date: 'Ngày không hợp lệ. Dùng DD/MM, DD/MM/YYYY hoặc YYYY-MM-DD.',
        time: 'Giờ không hợp lệ. Dùng 22g30, 22h30 hoặc 22:30.',
        order: 'Giờ bắt đầu phải trước giờ kết thúc.',
        title: 'Cần nhập tên sự kiện.',
        location: 'Cần nhập địa điểm sau dấu |.',
        length: 'Tên sự kiện tối đa 250 ký tự, địa điểm tối đa 100 ký tự.',
      };
      response = [errors[event.error]];
    } else {
      state.events.push({
        ...event,
        id: crypto.randomUUID(),
        color: 'ev-teal',
        category: 'event',
        diff: 0,
        source: 'manual',
        recur: 'none',
        interval: 1,
        until: '',
        updatedAt: now,
      });
      response = [`✅ Đã thêm lịch: ${event.date} · ${event.start}–${event.end} ${event.title} · ${event.location}`];
    }
  } else {
    response = ['Lệnh ghi chú không khả dụng trong chế độ cloud để giữ ghi chú riêng trên máy. Anh có thể quản lý ghi chú trực tiếp trong VeloDesk.'];
  }

  await saveWebhookUpdate(env, state, update.update_id);
  for (const text of response) {
    if (!(await sendMessage(state.botToken, state.chatId, text))) {
      throw new Error('Telegram send failed.');
    }
  }
}

async function handleWebhook(request, env) {
  if (!constantTimeEqual(
    request.headers.get('x-telegram-bot-api-secret-token') || '',
    env.TELEGRAM_WEBHOOK_SECRET
  )) {
    return new Response(null, { status: 401 });
  }
  let update;
  try {
    update = await readJson(request);
  } catch {
    return new Response(null, { status: 400 });
  }
  const { row, state } = await loadState(env);
  if (!row || !state?.botToken || !state?.chatId) return new Response(null, { status: 200 });
  try {
    await handleAuthorizedUpdate(update, row, state, env);
  } catch {
    return new Response(null, { status: 503 });
  }
  return new Response(null, { status: 200 });
}

async function handleApi(request, env, cors) {
  if (!requireHttps(request) && new URL(request.url).hostname !== 'localhost') {
    return jsonResponse({ error: 'HTTPS required.' }, 400, cors);
  }
  if (!authorizedSync(request, env)) return jsonResponse({ error: 'Unauthorized.' }, 401, cors);
  if (
    typeof env.SYNC_SECRET !== 'string'
    || env.SYNC_SECRET.length < 32
    || typeof env.TELEGRAM_WEBHOOK_SECRET !== 'string'
    || !/^[A-Za-z0-9_-]{1,256}$/.test(env.TELEGRAM_WEBHOOK_SECRET)
  ) {
    return jsonResponse({ error: 'Worker secrets are not configured safely.' }, 503, cors);
  }
  try {
    await getEncryptionKey(env);
  } catch {
    return jsonResponse({ error: 'Worker encryption is not configured.' }, 503, cors);
  }
  const path = new URL(request.url).pathname;

  if (path === '/api/configure' && request.method === 'POST') {
    let input;
    try {
      input = await readJson(request);
    } catch {
      return jsonResponse({ error: 'Invalid request.' }, 400, cors);
    }
    if (
      typeof input.botToken !== 'string'
      || !/^[0-9]{5,15}:[A-Za-z0-9_-]{20,}$/.test(input.botToken)
      || typeof input.chatId !== 'string'
      || !/^[1-9]\d{0,18}$/.test(input.chatId)
    ) {
      return jsonResponse({ error: 'Invalid bot configuration.' }, 400, cors);
    }
    let snapshot;
    try {
      snapshot = sanitizeSnapshot(input.snapshot || {});
    } catch {
      return jsonResponse({ error: 'Invalid data snapshot.' }, 400, cors);
    }
    if (!(await telegramCall(input.botToken, 'getMe', {}))) {
      return jsonResponse({ error: 'Telegram rejected the bot token.' }, 400, cors);
    }
    const payload = {
      botToken: input.botToken,
      chatId: input.chatId,
      ...snapshot,
    };
    const sealed = await encryptPayload(payload, env);
    await env.DB.prepare(
      `INSERT INTO bot_state (id, ciphertext, nonce, updated_at, morning_sent_date, evening_sent_date, last_update_id)
       VALUES (1, ?, ?, ?, NULL, NULL, 0)
       ON CONFLICT(id) DO UPDATE SET ciphertext = excluded.ciphertext, nonce = excluded.nonce,
       updated_at = excluded.updated_at, morning_sent_date = NULL, evening_sent_date = NULL, last_update_id = 0`
    ).bind(sealed.ciphertext, sealed.nonce, Date.now()).run();
    const webhookUrl = `${new URL(request.url).origin}/telegram/webhook`;
    const webhookSet = await telegramCall(input.botToken, 'setWebhook', {
      url: webhookUrl,
      secret_token: env.TELEGRAM_WEBHOOK_SECRET,
      allowed_updates: ['message'],
      max_connections: 1,
      drop_pending_updates: true,
    });
    if (!webhookSet) return jsonResponse({ error: 'Could not configure Telegram webhook; save again to retry.' }, 502, cors);
    return jsonResponse({ ok: true }, 200, cors);
  }

  if (path === '/api/sync' && request.method === 'POST') {
    let snapshot;
    try {
      snapshot = await readJson(request);
      const { row, state } = await loadState(env);
      if (!row || !state) return jsonResponse({ error: 'Cloud bot is not configured.' }, 409, cors);
      const merged = await saveSnapshot(env, snapshot, state);
      return jsonResponse({ ok: true, snapshot: merged }, 200, cors);
    } catch {
      return jsonResponse({ error: 'Could not sync data.' }, 400, cors);
    }
  }

  if (path === '/api/state' && request.method === 'GET') {
    const { state } = await loadState(env);
    if (!state) return jsonResponse({ error: 'Cloud bot is not configured.' }, 404, cors);
    return jsonResponse({
      events: state.events || [],
      tasks: state.tasks || [],
      subjects: state.subjects || [],
      tombstones: state.tombstones || [],
    }, 200, cors);
  }

  if (path === '/api/send' && request.method === 'POST') {
    let input;
    try {
      input = await readJson(request);
    } catch {
      return jsonResponse({ error: 'Invalid message.' }, 400, cors);
    }
    if (typeof input.text !== 'string' || !input.text.trim() || input.text.length > 4096) {
      return jsonResponse({ error: 'Message length must be between 1 and 4096 characters.' }, 400, cors);
    }
    const { state } = await loadState(env);
    if (!state?.botToken || !state?.chatId) {
      return jsonResponse({ error: 'Cloud bot is not configured.' }, 409, cors);
    }
    const sent = await sendMessage(state.botToken, state.chatId, input.text.trim());
    if (!sent) return jsonResponse({ error: 'Telegram could not send the message.' }, 502, cors);
    return jsonResponse({ ok: true }, 200, cors);
  }

  if (path === '/api/disconnect' && request.method === 'POST') {
    const { state } = await loadState(env);
    if (
      state?.botToken
      && !(await telegramCall(state.botToken, 'deleteWebhook', { drop_pending_updates: true }))
    ) {
      return jsonResponse({ error: 'Telegram webhook could not be removed; cloud data was kept.' }, 502, cors);
    }
    await env.DB.prepare('DELETE FROM bot_state WHERE id = 1').run();
    return jsonResponse({ ok: true }, 200, cors);
  }
  return jsonResponse({ error: 'Not found.' }, 404, cors);
}

async function handleRequest(request, env) {
  const url = new URL(request.url);
  if (request.method === 'OPTIONS' && url.pathname.startsWith('/api/')) {
    return new Response(null, { status: 204, headers: corsHeaders(request) });
  }
  if (url.pathname === '/' && request.method === 'GET') {
    return statusPageResponse();
  }
  if (url.pathname === '/health' && request.method === 'GET') {
    if (
      url.searchParams.get('format') !== 'json'
      && (request.headers.get('accept') || '').toLowerCase().includes('text/html')
    ) {
      return statusPageResponse();
    }
    return jsonResponse({ ok: true });
  }
  if (url.pathname === '/telegram/webhook' && request.method === 'POST') {
    return handleWebhook(request, env);
  }
  if (url.pathname.startsWith('/api/')) {
    return handleApi(request, env, corsHeaders(request));
  }
  return new Response(null, { status: 404 });
}

async function sendDigest(env, kind, now) {
  const row = await getStoredRow(env);
  if (!row) return;
  const parts = localDateParts(now);
  const today = dateKey(parts);
  const sentColumn = kind === 'morning' ? 'morning_sent_date' : 'evening_sent_date';
  if (row[sentColumn] === today) return;
  const state = await decryptPayload(row, env);
  const minute = Number(parts.hour) * 60 + Number(parts.minute);
  let messages;
  if (kind === 'morning') {
    if (minute < 330 || minute >= 450) return;
    messages = buildTodayMessages(now, state, false);
  } else {
    if (minute < 1380 || minute >= 1440) return;
    const message = buildEveningDigest(now, state);
    messages = message ? [message] : [];
  }
  if (!messages.length) return;
  for (const message of messages) {
    if (!(await sendMessage(state.botToken, state.chatId, message))) return;
  }
  await env.DB.prepare(`UPDATE bot_state SET ${sentColumn} = ? WHERE id = 1`)
    .bind(today).run();
}

export async function runScheduled(env, now = new Date()) {
  const parts = localDateParts(now);
  const minute = Number(parts.hour) * 60 + Number(parts.minute);
  if (minute >= 330 && minute < 450) await sendDigest(env, 'morning', now);
  if (minute >= 1380 && minute < 1440) await sendDigest(env, 'evening', now);
}

export const testUtils = {
  buildAgendaMessage,
  buildEveningDigest,
  buildResourcesMessage,
  buildTodayMessages,
  cleanEvents,
  cleanSubjects,
  cleanTasks,
  constantTimeEqual,
  decryptPayload,
  encryptPayload,
  localDateParts,
  mergeSnapshots,
  parseCommand,
  parseEventInput,
  parseEventDate,
  parseEventTime,
  sanitizeSnapshot,
  helpMessage,
};

export default {
  async fetch(request, env) {
    try {
      return await handleRequest(request, env);
    } catch {
      return jsonResponse({ error: 'Request could not be processed.' }, 500);
    }
  },
  async scheduled(_event, env, context) {
    context.waitUntil(runScheduled(env));
  },
};
