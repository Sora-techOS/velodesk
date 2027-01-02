import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import worker, { testUtils } from './index.mjs';
import {
  base64UrlEncode,
  buildVapidAuthHeader,
  decryptWebPushPayload,
  encryptWebPushPayload,
  generateVapidKeys,
  isValidPushSubscription,
  sendWebPushNotification,
} from './web-push.mjs';

function makeInMemoryEnv(initialState = {}, extra = {}) {
  const key = Buffer.alloc(32, 61).toString('base64');
  const syncSecret = 'mobile-pwa-test-sync-secret-at-least-32-chars';
  const storedRow = {
    id: 1,
    ciphertext: '',
    nonce: '',
    morning_sent_date: null,
    evening_sent_date: null,
    last_update_id: 0,
  };

  const env = {
    DATA_ENCRYPTION_KEY: key,
    SYNC_SECRET: syncSecret,
    TELEGRAM_WEBHOOK_SECRET: 'webhook-secret-mobile-pwa-test',
    DB: {
      prepare: (sql) => ({
        first: async () => (storedRow.ciphertext ? storedRow : null),
        bind: (...args) => ({
          run: async () => {
            if (sql.includes('SET ciphertext = ?')) {
              storedRow.ciphertext = args[0];
              storedRow.nonce = args[1];
              if (sql.includes('last_update_id = ?')) storedRow.last_update_id = args[3];
            } else if (sql.includes('morning_sent_date = ?')) {
              storedRow.morning_sent_date = args[0];
            } else if (sql.includes('evening_sent_date = ?')) {
              storedRow.evening_sent_date = args[0];
            }
          },
        }),
      }),
    },
    ...extra,
  };

  const seed = async () => {
    const sealed = await testUtils.encryptPayload({
      botToken: '123456:secret_bot_token_mobile',
      chatId: '987654321',
      events: [],
      tasks: [],
      subjects: [],
      notes: [],
      exercises: { chapters: [], items: [], customSubjects: [] },
      tombstones: [],
      pendingNotes: [],
      chatMemory: [],
      ayakaChatMemory: [],
      pushSubscriptions: [],
      ...initialState,
    }, env);
    storedRow.ciphertext = sealed.ciphertext;
    storedRow.nonce = sealed.nonce;
  };

  const readState = () => testUtils.decryptPayload(storedRow, env);
  return { env, syncSecret, storedRow, seed, readState };
}

test('Sora and Ayaka personas contain zero technical leaks and Ayaka hands off cleanly to Sora', () => {
  const soraSrc = fs.readFileSync('ui/js/sora-persona.js', 'utf8');
  const ayakaSrc = fs.readFileSync('ui/js/ayaka-persona.js', 'utf8');
  const pwaAyakaSrc = fs.readFileSync('cloud/worker/public/app/ayaka-persona.js', 'utf8');
  const nluSrc = fs.readFileSync('ui/js/natural-language.js', 'utf8');
  const pwaNluSrc = fs.readFileSync('cloud/worker/public/app/natural-language.js', 'utf8');

  assert.equal(ayakaSrc, pwaAyakaSrc, 'PWA copy of ayaka-persona.js must stay identical to ui/js/ayaka-persona.js');
  assert.equal(nluSrc, pwaNluSrc, 'PWA copy of natural-language.js must stay identical to ui/js/natural-language.js');

  const forbidden = /hộp thư mã hóa|xóa khỏi cloud|\bWorker\b|trong 10 phút/i;
  assert.doesNotMatch(soraSrc, forbidden);
  assert.doesNotMatch(ayakaSrc, forbidden);

  const ayaka = globalThis.AyakaPersona;
  const noteReply = ayaka.noteSaved('Ôn chương 4 Giải tích', 0);
  assert.match(noteReply, /Tớ|tớ/);
  assert.match(noteReply, /cậu/);
  assert.match(noteReply, /Sora/);
  assert.doesNotMatch(noteReply, /\banh\b|\bem\b/i);

  const evReply = ayaka.eventAdded({ title: 'Học NMLT', date: '2026-12-27', start: '08:00', end: '10:00', location: 'Tòa E' }, 0);
  assert.match(evReply, /Sora/);
  assert.match(evReply, /cậu/);

  const delReply = ayaka.examsDeletedReply(2, 'all');
  assert.match(delReply, /Sora/);
  assert.match(delReply, /2 lịch thi/);
});

test('POST /api/chat isolates 7-day AI memories for Sora vs Ayaka while injecting 1-line cross-device context', async () => {
  const capturedPrompts = [];
  const { env, syncSecret, seed, readState } = makeInMemoryEnv({}, {
    AI: {
      run: async (_model, payload) => {
        capturedPrompts.push(payload.messages);
        const sys = payload.messages[0].content;
        if (sys.includes('Ayaka Sakurai')) {
          return { response: 'Tớ nghe cậu nói rồi nè, cố lên nha cậu!' };
        }
        return { response: 'Em nghe rồi anh, đừng quên nghỉ mắt nha.' };
      },
    },
  });
  await seed();

  const postChat = (body) => worker.fetch(
    new Request('https://worker.example/api/chat', {
      method: 'POST',
      headers: { authorization: `Bearer ${syncSecret}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
    env
  ).then((r) => r.json());

  // 1. Ayaka notes something on phone -> creates shared note + sets handoff from Ayaka
  const ayakaNote = await postChat({ text: 'note lại mua bút highlight màu xanh', persona: 'ayaka' });
  assert.equal(ayakaNote.ok, true);
  assert.equal(ayakaNote.persona, 'ayaka');
  assert.equal(ayakaNote.mutated, true);
  assert.match(ayakaNote.reply, /Sora/);
  assert.equal(ayakaNote.snapshot.notes.length, 1);

  // 2. Sora chats on PC -> sees 1-line cross-device context from Ayaka, does NOT see Ayaka's chat turns
  const soraChat = await postChat({ text: 'chiều nay trời âm u ghê em ơi', persona: 'sora' });
  assert.equal(soraChat.ok, true);
  assert.equal(soraChat.persona, 'sora');
  assert.match(soraChat.crossContext, /Ayaka trên điện thoại vừa gửi qua/);
  assert.equal(capturedPrompts.length, 1);
  assert.match(capturedPrompts[0][0].content, /Ayaka trên điện thoại vừa gửi qua/);
  assert.equal(
    capturedPrompts[0].some((m) => m.role !== 'system' && m.content.includes('mua bút highlight')),
    false,
    'Sora chat history must remain strictly separate from Ayaka chat history'
  );

  // 3. Sora adds a task on PC -> flips cross-device handoff to Sora
  const soraTask = await postChat({ text: 'Sora nhắc anh nộp lab 5 thứ 6', persona: 'sora' });
  assert.equal(soraTask.mutated, true);

  // 4. Ayaka chats on phone -> sees 1-line cross-device context from Sora, keeps her own separate history
  const ayakaChat = await postChat({ text: 'trời hôm nay mát ghê cậu nhỉ', persona: 'ayaka' });
  assert.equal(ayakaChat.ok, true);
  assert.match(ayakaChat.crossContext, /Sora ở bàn máy tính vừa cập nhật/);
  assert.equal(capturedPrompts.length, 2);
  assert.match(capturedPrompts[1][0].content, /Sora ở bàn máy tính vừa cập nhật/);
  assert.equal(
    capturedPrompts[1].some((m) => m.role !== 'system' && m.content.includes('trời âm u ghê')),
    false,
    'Ayaka chat history must never mix with Sora chat turns'
  );

  const persisted = await readState();
  assert.equal(persisted.chatMemory.length, 4);
  assert.equal(persisted.ayakaChatMemory.length, 4);
  assert.equal(persisted.notes.length, 1);
  assert.equal(persisted.tasks.length, 1);
});

test('POST /api/photo returns numbered items (1, 2, 3...) and supports multi-field chat edits, partial single-item removal, and direct card edits', async () => {
  const { env, syncSecret, seed, readState } = makeInMemoryEnv({
    subjects: [{ id: 'sub-ma', name: 'Giải tích', code: 'MA006', links: [] }],
  }, {
    AI: {
      run: async () => ({
        response: JSON.stringify({
          exams: [
            { title: 'Giải tích', subjectCode: 'MA006', date: '2027-01-08', start: '09:30', end: '11:00', location: 'B1.08' },
          ],
          tasks: [
            { text: 'Làm bài tập chương 3', subjectCode: 'MA006', dueDate: '2026-12-28', diff: 3 },
          ],
          notes: [
            { text: 'Công thức tích phân $\\int_0^1 x^2 dx = \\frac{1}{3}$' },
          ],
        }),
      }),
    },
  });
  await seed();

  const fakeImg = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]).toString('base64')}`;

  // 1. Scan photo via POST /api/photo
  const scanRes = await worker.fetch(
    new Request('https://worker.example/api/photo', {
      method: 'POST',
      headers: { authorization: `Bearer ${syncSecret}`, 'content-type': 'application/json' },
      body: JSON.stringify({ imageDataUrl: fakeImg, caption: 'lịch thi và bài tập', persona: 'ayaka' }),
    }),
    env
  );
  assert.equal(scanRes.status, 200);
  const scanJson = await scanRes.json();
  assert.equal(scanJson.ok, true);
  assert.equal(scanJson.batch.items.length, 3);
  assert.deepEqual(scanJson.batch.items.map((i) => [i.index, i.kind]), [
    [1, 'event'],
    [2, 'task'],
    [3, 'note'],
  ]);
  assert.match(scanJson.reply, /1\./);
  assert.match(scanJson.reply, /2\./);
  assert.match(scanJson.reply, /3\./);
  assert.match(scanJson.reply, /Sora/);

  const postChat = (text) => worker.fetch(
    new Request('https://worker.example/api/chat', {
      method: 'POST',
      headers: { authorization: `Bearer ${syncSecret}`, 'content-type': 'application/json' },
      body: JSON.stringify({ text, persona: 'ayaka' }),
    }),
    env
  ).then((r) => r.json());

  // 2. Multi-field edit on event #1 in ONE sentence (date + time range + room!)
  const editEv = await postChat('sửa mục 1 ngày 12/01 từ 13h30 đến 15h30 phòng B2.05');
  assert.equal(editEv.mutated, true);
  let state = await readState();
  assert.equal(state.events[0].date, '2027-01-12');
  assert.equal(state.events[0].start, '13:30');
  assert.equal(state.events[0].end, '15:30');
  assert.equal(state.events[0].location, 'B2.05');

  // 3. Multi-field edit on task #2 (dueDate + diff stars) + note #3 edit in ONE multi-clause sentence!
  const editMulti = await postChat('sửa mục 2 hạn 30/12 độ khó 5 sao; sửa mục 3 thành Nộp file PDF đặt tên MSSV');
  assert.equal(editMulti.mutated, true);
  state = await readState();
  assert.match(state.tasks[0].dueDate, /^202[67]-12-30$/);
  assert.equal(state.tasks[0].diff, 5);
  assert.equal(state.notes[0].text, 'Nộp file PDF đặt tên MSSV');

  // 4. Remove ONLY item #2 by ordinal (items #1 and #3 MUST remain!)
  const removeTwo = await postChat('bỏ mục 2 đi');
  assert.equal(removeTwo.mutated, true);
  state = await readState();
  assert.equal(state.events.length, 1);
  assert.equal(state.tasks.length, 0);
  assert.equal(state.notes.length, 1);
  assert.equal(state.tombstones.some((t) => t.type === 'tasks'), true);

  // 5. Direct card tap-edit via POST /api/photo/item on note #3
  const noteId = state.notes[0].id;
  const tapEdit = await worker.fetch(
    new Request('https://worker.example/api/photo/item', {
      method: 'POST',
      headers: { authorization: `Bearer ${syncSecret}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        action: 'update',
        kind: 'note',
        id: noteId,
        patch: { text: 'Ghi chú đã chạm sửa trực tiếp' },
        persona: 'ayaka',
      }),
    }),
    env
  ).then((r) => r.json());
  assert.equal(tapEdit.ok, true);
  state = await readState();
  assert.equal(state.notes[0].text, 'Ghi chú đã chạm sửa trực tiếp');

  // 6. Direct card tap-delete via POST /api/photo/item on note #3
  const tapDel = await worker.fetch(
    new Request('https://worker.example/api/photo/item', {
      method: 'POST',
      headers: { authorization: `Bearer ${syncSecret}`, 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'delete', kind: 'note', id: noteId, persona: 'ayaka' }),
    }),
    env
  ).then((r) => r.json());
  assert.equal(tapDel.ok, true);
  state = await readState();
  assert.equal(state.notes.length, 0);
  assert.equal(state.events.length, 1);
});

test('Web Push VAPID + RFC 8291 aes128gcm round-trips cleanly and Cron delivers push with optional Telegram toggle', async () => {
  const vapid = await generateVapidKeys();
  const subscriberKeys = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits']
  );
  const uaPublic = new Uint8Array(await crypto.subtle.exportKey('raw', subscriberKeys.publicKey));
  const authSecret = crypto.getRandomValues(new Uint8Array(16));
  const subscription = {
    endpoint: 'https://fcm.googleapis.com/fcm/send/test-device-1',
    keys: {
      p256dh: base64UrlEncode(uaPublic),
      auth: base64UrlEncode(authSecret),
    },
  };
  assert.equal(isValidPushSubscription(subscription), true);

  // 1. Verify RFC 8292 VAPID JWT & RFC 8291 aes128gcm encrypt/decrypt round-trip
  const authHeader = await buildVapidAuthHeader({
    endpoint: subscription.endpoint,
    publicKey: vapid.publicKey,
    privateKey: vapid.privateKey,
  });
  assert.match(authHeader, /^vapid t=[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+, k=/);
  const jwtPart = authHeader.match(/^vapid t=([^,]+)/)[1];
  const jwtPayload = JSON.parse(Buffer.from(jwtPart.split('.')[1], 'base64url').toString('utf8'));
  assert.equal(jwtPayload.sub, 'https://velodesk-bot.velodesk-sora.workers.dev');
  assert.doesNotMatch(jwtPayload.sub, /\.local\b/i);

  const encryptedBody = await encryptWebPushPayload({ title: 'Ayaka', body: 'Sắp tới tiết Giải tích!' }, subscription);
  const decrypted = JSON.parse(await decryptWebPushPayload(encryptedBody, subscriberKeys.privateKey, uaPublic, authSecret));
  assert.deepEqual(decrypted, { title: 'Ayaka', body: 'Sắp tới tiết Giải tích!' });

  // 2. End-to-end subscription, prefs toggle (Telegram OFF, Web Push ON), and Cron 30m reminder delivery
  const pushCalls = [];
  const telegramCalls = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, options) => {
    const target = String(url);
    if (target.startsWith('https://fcm.googleapis.com/')) {
      pushCalls.push({ url: target, headers: options.headers, body: options.body });
      if (target.includes('expired-device')) return new Response(null, { status: 410 });
      return new Response(null, { status: 201 });
    }
    if (target.includes('api.telegram.org')) {
      telegramCalls.push(JSON.parse(options.body));
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    }
    throw new Error(`Unexpected fetch: ${target}`);
  };

  try {
    const { env, syncSecret, seed, readState } = makeInMemoryEnv({
      events: [
        {
          id: 'ev-8h',
          title: 'Giải tích',
          date: '2026-12-27',
          start: '08:00',
          end: '10:00',
          location: 'B2.05',
          source: 'ics',
        },
      ],
    }, {
      VAPID_PUBLIC_KEY: vapid.publicKey,
      VAPID_PRIVATE_KEY: vapid.privateKey,
    });
    await seed();

    // Subscribe Android device + an expired stale device
    const subRes = await worker.fetch(
      new Request('https://worker.example/api/push/subscribe', {
        method: 'POST',
        headers: { authorization: `Bearer ${syncSecret}`, 'content-type': 'application/json' },
        body: JSON.stringify({ subscription, deviceLabel: 'iQOO Z11' }),
      }),
      env
    );
    assert.equal(subRes.status, 200);

    await worker.fetch(
      new Request('https://worker.example/api/push/subscribe', {
        method: 'POST',
        headers: { authorization: `Bearer ${syncSecret}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          subscription: { ...subscription, endpoint: 'https://fcm.googleapis.com/fcm/send/expired-device' },
          deviceLabel: 'Old phone',
        }),
      }),
      env
    );

    // Turn Telegram Bot notifications OFF while keeping Web Push ON
    const prefRes = await worker.fetch(
      new Request('https://worker.example/api/push/prefs', {
        method: 'POST',
        headers: { authorization: `Bearer ${syncSecret}`, 'content-type': 'application/json' },
        body: JSON.stringify({ telegramEnabled: false, webPushEnabled: true }),
      }),
      env
    );
    assert.equal(prefRes.status, 200);

    // Run Cron at 07:40 (20 mins before 08:00 class) -> fires Web Push ONLY, skips Telegram, prunes 410 device!
    await testUtils.runScheduled(env, new Date('2026-12-27T07:40:00+07:00'));
    assert.equal(telegramCalls.length, 0, 'Telegram must stay silent when telegramEnabled is false');
    assert.equal(pushCalls.length, 2);

    const pushPayload = JSON.parse(await decryptWebPushPayload(
      pushCalls[0].body,
      subscriberKeys.privateKey,
      uaPublic,
      authSecret
    ));
    assert.match(pushPayload.title, /Giải tích/);
    assert.match(pushPayload.body, /20 phút/);
    assert.match(pushPayload.body, /cậu/);

    const afterState = await readState();
    assert.equal(afterState.pushSubscriptions.length, 1, '410 Gone subscription must be auto-pruned');
    assert.equal(afterState.pushSubscriptions[0].endpoint, subscription.endpoint);

    // Run 05:30 morning digest on next day with BOTH channels ON -> fires both Web Push & Telegram!
    await worker.fetch(
      new Request('https://worker.example/api/push/prefs', {
        method: 'POST',
        headers: { authorization: `Bearer ${syncSecret}`, 'content-type': 'application/json' },
        body: JSON.stringify({ telegramEnabled: true, webPushEnabled: true }),
      }),
      env
    );
    await testUtils.runScheduled(env, new Date('2026-12-27T05:35:00+07:00'));
    assert.equal(telegramCalls.length, 1);
    assert.equal(pushCalls.length, 3);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('Worker serves Mobile PWA routes (/app, /manifest.webmanifest, /sw.js) with strict CSP and offline assets', async () => {
  const mockAssets = {
    fetch: async (req) => {
      const p = new URL(req.url).pathname;
      const diskPath = `cloud/worker/public${p}`;
      if (!fs.existsSync(diskPath)) return new Response(null, { status: 404 });
      return new Response(fs.readFileSync(diskPath), { status: 200 });
    },
  };

  const appRes = await worker.fetch(new Request('https://worker.example/app'), { ASSETS: mockAssets });
  assert.equal(appRes.status, 200);
  assert.match(appRes.headers.get('content-security-policy'), /script-src 'self'/);
  const html = await appRes.text();
  assert.match(html, /manifest\.webmanifest/);
  assert.match(html, /ayaka-persona\.js/);
  assert.match(html, /katex\.min\.js/);
  assert.match(html, /id="btn-check-pwa-update"/);
  assert.match(html, /#090a0c/);
  assert.doesNotMatch(html, /\sonclick=|\sonchange=|\soninput=|\sonsubmit=/i, 'PWA HTML must have zero inline event handlers under strict CSP');

  const appJsRes = await worker.fetch(new Request('https://worker.example/app/app.js'), { ASSETS: mockAssets });
  assert.equal(appJsRes.status, 200);
  assert.match(appJsRes.headers.get('cache-control') || '', /no-cache/);

  const manifestRes = await worker.fetch(new Request('https://worker.example/manifest.webmanifest'), { ASSETS: mockAssets });
  assert.equal(manifestRes.status, 200);
  assert.match(manifestRes.headers.get('content-type'), /application\/manifest\+json/);
  const manifest = await manifestRes.json();
  assert.equal(manifest.start_url, '/app');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.icons.length, 4);
  assert.equal(manifest.share_target.action, '/app/share-target');
  assert.equal(manifest.share_target.method, 'POST');

  const swRes = await worker.fetch(new Request('https://worker.example/sw.js'), { ASSETS: mockAssets });
  assert.equal(swRes.status, 200);
  assert.equal(swRes.headers.get('service-worker-allowed'), '/');
  assert.match(swRes.headers.get('cache-control') || '', /no-store/);
  const swText = await swRes.text();
  assert.match(swText, /velodesk-ayaka-pwa-v3\.8\.0/);
  assert.match(swText, /SKIP_WAITING/);
  assert.match(swText, /addEventListener\('push'/);
  assert.match(swText, /addEventListener\('notificationclick'/);

  // Verify Ayaka portrait frames, icons, and offline KaTeX bundle exist
  for (const rel of [
    'cloud/worker/public/images/ayaka-selfie.jpg',
    'cloud/worker/public/images/ayaka-classroom.jpg',
    'cloud/worker/public/images/ayaka-cat.jpg',
    'cloud/worker/public/images/ayaka-icon-192.png',
    'cloud/worker/public/images/ayaka-icon-512.png',
    'cloud/worker/public/vendor/katex/katex.min.css',
    'cloud/worker/public/vendor/katex/katex.min.js',
    'cloud/worker/public/vendor/katex/contrib/auto-render.min.js',
  ]) {
    assert.equal(fs.existsSync(rel), true, `Missing PWA asset: ${rel}`);
  }
});

test('deleteNote removes matching notes instead of adding, and findEvent/AI context returns exact upcoming non-exam event dates', async () => {
  const capturedSys = [];
  const { env, syncSecret, seed, readState } = makeInMemoryEnv({
    events: [
      {
        id: 'ev-pldc',
        title: 'Thi Pháp luật đại cương',
        date: '2027-01-07',
        start: '09:30',
        end: '11:30',
        location: 'B1.20',
        category: 'exam',
        updatedAt: 100,
      },
      {
        id: 'ev-dkhp',
        title: 'đăng kí học phần cho kì 2',
        date: '2027-01-13',
        start: '07:00',
        end: '22:00',
        location: '',
        category: 'event',
        allDay: true,
        updatedAt: 200,
      },
    ],
    notes: [
      { id: 'n-pldc', text: 'thuyết trình pldc', createdAt: 100, processed: false, updatedAt: 100 },
      { id: 'n-keep', text: 'mua sách giải tích', createdAt: 200, processed: false, updatedAt: 200 },
    ],
  }, {
    AI: {
      run: async (_model, payload) => {
        capturedSys.push(payload.messages[0].content);
        return { response: 'Tớ thấy trên lịch cậu có đăng kí học phần ngày 13/01/2027 đó!' };
      },
    },
  });
  await seed();

  const postChat = (text) => worker.fetch(
    new Request('https://worker.example/api/chat', {
      method: 'POST',
      headers: { authorization: `Bearer ${syncSecret}`, 'content-type': 'application/json' },
      body: JSON.stringify({ text, persona: 'ayaka' }),
    }),
    env
  ).then((r) => r.json());

  // 1. "bỏ note thuyết trình pldc" MUST delete matching note (NEVER add a duplicate note!)
  const delRes = await postChat('bỏ note thuyết trình pldc');
  assert.equal(delRes.ok, true);
  assert.equal(delRes.mutated, true);
  assert.match(delRes.reply, /bỏ ghi chú/i);
  assert.match(delRes.reply, /thuyết trình pldc/i);
  const afterDel = await readState();
  assert.deepEqual(afterDel.notes.map((n) => n.id), ['n-keep']);
  assert.equal(afterDel.tombstones.some((t) => t.type === 'notes' && t.id === 'n-pldc'), true);

  // 2. "mình cần đăng kí học phần vào ngày nào" MUST return exact 13/01/2027 deterministically (ZERO hallucination!)
  const lookupRes = await postChat('mình cần đăng kí học phần vào ngày nào');
  assert.equal(lookupRes.ok, true);
  assert.equal(lookupRes.mutated, false);
  assert.match(lookupRes.reply, /13\/01\/2027/);
  assert.match(lookupRes.reply, /đăng kí học phần cho kì 2/i);
  assert.doesNotMatch(lookupRes.reply, /07\/01\/2027|Pháp luật đại cương/);
  assert.equal(capturedSys.length, 0, 'Deterministic findEvent lookup should not need LLM');

  // 3. Free-form AI chat about future plans ALSO receives upcoming non-exam events (13/01/2027) in system context
  await postChat('tháng 1 tới có chuyện gì cần lưu ý không cậu ơi');
  assert.equal(capturedSys.length, 1);
  assert.match(capturedSys[0], /13\/01\/2027/);
  assert.match(capturedSys[0], /đăng kí học phần cho kì 2/);
});

test('Cloud Upscaler encrypts HF token, proxies ZeroGPU with /file= rewrite, falls back cleanly, and keeps /app CSP strict', async () => {
  assert.equal(testUtils.resolveUpscaleModel('enhance', 2), '2xNomosUni_esrgan_multijpg');
  assert.equal(testUtils.resolveUpscaleModel('enhance', 4), '4xNomosUniDAT2_multijpg_ldl');
  assert.equal(testUtils.resolveUpscaleModel('enhance', 1), '1xDeJPG_realplksr_otf');
  assert.equal(testUtils.resolveUpscaleModel('ultramix', 2), '2xNomosUni_esrgan_multijpg');
  assert.equal(testUtils.resolveUpscaleModel('ultramix', 4), '4xNomos2_otf_esrgan');
  assert.equal(testUtils.resolveUpscaleModel('nature', 2), '4xNature_realplksr_dysample');
  assert.equal(testUtils.resolveUpscaleModel('dejpg', 2), '1xDeJPG_realplksr_otf');

  const html = fs.readFileSync('cloud/worker/public/app/index.html', 'utf8');
  assert.match(html, /id="upscale-sheet"/);
  assert.match(html, /id="chip-open-upscale"/);
  assert.match(html, /id="btn-run-upscale"/);
  assert.match(html, /id="upscale-strength-slider"[^>]*value="95"/);
  assert.doesNotMatch(html, /id="upscale-presets"/, 'Multi-preset picker must be removed in unified Polish mode');
  assert.doesNotMatch(html, /id="upscale-scales"/, 'Manual 2x/4x picker must be removed in unified Polish mode');
  assert.doesNotMatch(html, /\sonclick=|\sonchange=|\soninput=|\sonsubmit=/i);

  const { env, syncSecret, seed, readState } = makeInMemoryEnv();
  await seed();
  const fakeToken = 'hf_TestValidToken1234567890abcdef';

  // 1. Save HF token encrypted in D1, masked in /api/state, preserved across /api/sync
  const tokRes = await worker.fetch(
    new Request('https://worker.example/api/upscale/token', {
      method: 'POST',
      headers: { authorization: `Bearer ${syncSecret}`, 'content-type': 'application/json' },
      body: JSON.stringify({ hfToken: fakeToken }),
    }),
    env
  ).then((r) => r.json());
  assert.equal(tokRes.ok, true);
  assert.equal(tokRes.hfTokenConfigured, true);

  await worker.fetch(
    new Request('https://worker.example/api/sync', {
      method: 'POST',
      headers: { authorization: `Bearer ${syncSecret}`, 'content-type': 'application/json' },
      body: JSON.stringify({ source: 'mobile', events: [], tasks: [], subjects: [], notes: [], tombstones: [] }),
    }),
    env
  );
  const stateSnap = await worker.fetch(
    new Request('https://worker.example/api/state?persona=ayaka', {
      headers: { authorization: `Bearer ${syncSecret}` },
    }),
    env
  ).then((r) => r.json());
  assert.equal(stateSnap.hfTokenConfigured, true);
  assert.equal(JSON.stringify(stateSnap).includes(fakeToken), false, 'Raw HF token must never leak in /api/state');
  assert.equal((await readState()).hfToken, fakeToken);

  // 2. Primary ZeroGPU proxy sends Bearer token, parses SSE, and rewrites buggy /call/up/file= URL to /file=
  const fakePngBytes = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(400, 7)]);
  const seenCalls = [];
  let forcePrimaryFail = false;
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts = {}) => {
    const u = String(url);
    seenCalls.push({ url: u, auth: opts.headers && opts.headers.authorization, body: opts.body });
    if (u.startsWith('https://phips-upscaler.hf.space/')) {
      if (forcePrimaryFail) return new Response('Space busy', { status: 503 });
      if (u.endsWith('/upload')) return Response.json(['/tmp/gradio/in123/game.png']);
      if (u.endsWith('/call/upscale_image')) return Response.json({ event_id: 'evt-1' });
      if (u.endsWith('/call/upscale_image/evt-1')) {
        const sse = [
          'event: complete',
          'data: [[], {"path":"/tmp/gradio/out999/hd.png","url":"https://phips-upscaler.hf.space/call/up/file=/tmp/gradio/out999/hd.png"}]',
        ].join('\n');
        return new Response(sse, { status: 200, headers: { 'content-type': 'text/event-stream' } });
      }
      if (u === 'https://phips-upscaler.hf.space/file=/tmp/gradio/out999/hd.png') {
        return new Response(fakePngBytes, { status: 200, headers: { 'content-type': 'image/png' } });
      }
    }
    if (u.startsWith('https://nick088-real-esrgan-pytorch.hf.space/')) {
      if (u.endsWith('/upload')) return Response.json(['/tmp/gradio/fb/game.png']);
      if (u.endsWith('/call/predict')) return Response.json({ event_id: 'evt-fb' });
      if (u.endsWith('/call/predict/evt-fb')) {
        return new Response('event: complete\ndata: [{"path":"/tmp/gradio/fb/out.png"}]', { status: 200 });
      }
      if (u === 'https://nick088-real-esrgan-pytorch.hf.space/file=/tmp/gradio/fb/out.png') {
        return new Response(fakePngBytes, { status: 200, headers: { 'content-type': 'image/png' } });
      }
    }
    return new Response('unexpected', { status: 404 });
  };

  try {
    const fd = new FormData();
    fd.append('image', new Blob([Buffer.from([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' }), 'aoi.png');
    fd.append('preset', 'enhance');
    fd.append('scale', '4');

    const upRes = await worker.fetch(
      new Request('https://worker.example/api/upscale', {
        method: 'POST',
        headers: { authorization: `Bearer ${syncSecret}` },
        body: fd,
      }),
      env
    );
    assert.equal(upRes.status, 200);
    assert.equal(upRes.headers.get('content-type'), 'image/png');
    assert.equal(upRes.headers.get('x-upscale-model'), '4xNomosUniDAT2_multijpg_ldl');
    assert.equal(upRes.headers.get('x-upscale-provider'), 'phips-upscaler');
    assert.equal(seenCalls.some((c) => c.auth === `Bearer ${fakeToken}`), true);
    assert.equal(seenCalls.some((c) => c.url === 'https://phips-upscaler.hf.space/file=/tmp/gradio/out999/hd.png'), true);
    assert.equal(seenCalls.some((c) => c.url.includes('/call/up/file=')), false);

    // 3. Automatic failover to nick088-real-esrgan-pytorch when primary returns 503
    forcePrimaryFail = true;
    const fd2 = new FormData();
    fd2.append('image', new Blob([Buffer.from([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' }), 'aoi.png');
    fd2.append('preset', 'nature');
    fd2.append('scale', '2');
    const fbRes = await worker.fetch(
      new Request('https://worker.example/api/upscale', {
        method: 'POST',
        headers: { authorization: `Bearer ${syncSecret}` },
        body: fd2,
      }),
      env
    );
    assert.equal(fbRes.status, 200);
    assert.equal(fbRes.headers.get('x-upscale-provider'), 'nick088-fallback');
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('POST /api/push/test returns clear Vietnamese error messages on missing subscriptions and upstream 400', async () => {
  const vapid = await generateVapidKeys();
  const subscriberKeys = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' },
    true,
    ['deriveBits']
  );
  const uaPublic = new Uint8Array(await crypto.subtle.exportKey('raw', subscriberKeys.publicKey));
  const authSecret = crypto.getRandomValues(new Uint8Array(16));
  const subscription = {
    endpoint: 'https://fcm.googleapis.com/fcm/send/test-400',
    keys: {
      p256dh: base64UrlEncode(uaPublic),
      auth: base64UrlEncode(authSecret),
    },
  };

  const { env, syncSecret, seed } = makeInMemoryEnv({}, {
    VAPID_PUBLIC_KEY: vapid.publicKey,
    VAPID_PRIVATE_KEY: vapid.privateKey,
  });
  await seed();

  // 1. No subscriptions yet -> HTTP 400 with explicit Vietnamese error string
  const emptyRes = await worker.fetch(
    new Request('https://worker.example/api/push/test', {
      method: 'POST',
      headers: { authorization: `Bearer ${syncSecret}`, 'content-type': 'application/json' },
      body: JSON.stringify({}),
    }),
    env
  );
  assert.equal(emptyRes.status, 400);
  const emptyJson = await emptyRes.json();
  assert.equal(emptyJson.ok, false);
  assert.match(emptyJson.error, /gạt công tắc/i);

  // 2. Upstream FCM rejects with HTTP 400 -> HTTP 502 with status and upstream detail
  await worker.fetch(
    new Request('https://worker.example/api/push/subscribe', {
      method: 'POST',
      headers: { authorization: `Bearer ${syncSecret}`, 'content-type': 'application/json' },
      body: JSON.stringify({ subscription, deviceLabel: 'Android' }),
    }),
    env
  );
  const origFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response('BadVapidSub', { status: 400 });
  try {
    const upErrRes = await worker.fetch(
      new Request('https://worker.example/api/push/test', {
        method: 'POST',
        headers: { authorization: `Bearer ${syncSecret}`, 'content-type': 'application/json' },
        body: JSON.stringify({}),
      }),
      env
    );
    assert.equal(upErrRes.status, 502);
    const upErrJson = await upErrRes.json();
    assert.equal(upErrJson.ok, false);
    assert.match(upErrJson.error, /400/);
    assert.match(upErrJson.error, /BadVapidSub/);
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('Public portfolio serves live osu! stats + memories while Owner Sync Key gates profile edits, AI game detection, and gallery CRUD', async () => {
  assert.deepEqual(testUtils.decodeOsuMods(8), ['HD']);
  assert.deepEqual(testUtils.decodeOsuMods(88), ['HD', 'HR', 'DT']);
  assert.deepEqual(testUtils.decodeOsuMods(584), ['HD', 'NC']);
  assert.equal(testUtils.normalizeTelegramUrl('@gkietsosad'), 'https://t.me/gkietsosad');
  assert.equal(testUtils.normalizeTelegramUrl('https://t.me/gkiet_dev'), 'https://t.me/gkiet_dev');
  assert.equal(testUtils.normalizeTelegramUrl('javascript:alert(1)'), '');
  assert.equal(testUtils.sanitizeDiscordValue('https://discord.gg/abc123'), 'https://discord.gg/abc123');
  assert.equal(testUtils.sanitizeDiscordValue('@gkietsosad'), 'gkietsosad');
  assert.equal(testUtils.sanitizeDiscordValue('javascript:alert(1)'), '');

  const kv = new Map();
  const memories = new Map();
  const syncSecret = 's'.repeat(40);
  const mockDb = {
    prepare(sql) {
      let args = [];
      const stmt = {
        bind(...vals) { args = vals; return stmt; },
        async first() {
          if (sql.includes('FROM public_kv WHERE key = ?')) {
            return kv.get(args[0]) || null;
          }
          if (sql.includes('FROM public_memories WHERE id = ?')) {
            return memories.get(args[0]) || null;
          }
          return null;
        },
        async all() {
          if (sql.includes('FROM public_memories ORDER BY created_at DESC')) {
            const list = [...memories.values()].sort((a, b) => b.created_at - a.created_at).slice(0, Number(args[0]) || 60);
            return { results: list };
          }
          return { results: [] };
        },
        async run() {
          if (sql.startsWith('INSERT INTO public_kv')) {
            kv.set(args[0], { value: args[1], updated_at: args[2] });
          } else if (sql.startsWith('INSERT INTO public_memories')) {
            const [id, game, title, badge, caption, link_url, image_data, created_at, updated_at] = args;
            memories.set(id, { id, game, title, badge, caption, link_url, image_data, created_at, updated_at });
          } else if (sql.startsWith('DELETE FROM public_memories WHERE id = ?')) {
            memories.delete(args[0]);
          }
          return { success: true };
        },
      };
      return stmt;
    },
  };
  const env = {
    DB: mockDb,
    SYNC_SECRET: syncSecret,
    AI: {
      run: async () => ({
        response: '{"game":"Liên Quân Mobile","suggestedTitle":"Aoi · Đại chiến đỉnh cao","suggestedBadge":"tuilaKiet."}',
      }),
    },
  };

  // 1. Public GET /api/public/portfolio works without auth and leaks no private fields
  const pubRes = await worker.fetch(new Request('https://worker.example/api/public/portfolio'), env);
  assert.equal(pubRes.status, 200);
  const pubJson = await pubRes.json();
  assert.equal(pubJson.ok, true);
  assert.equal(pubJson.profile.displayName, 'gkiet');
  assert.equal(pubJson.events, undefined);
  assert.equal(pubJson.notes, undefined);

  // 2. Public GET /api/public/osu fetches & caches elainababe stats + top plays
  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes('osutrack-api.ameo.dev/update')) {
      return Response.json({ username: 'elainababe', mode: 0 });
    }
    if (u.includes('osutrack-api.ameo.dev/stats_history')) {
      return Response.json([{ pp_rank: 137586, pp_raw: 4657.86, accuracy: 97.8076, playcount: 1214, level: 70.17, count_rank_ss: 29, count_rank_s: 49, count_rank_a: 250 }]);
    }
    if (u.includes('osutrack-api.ameo.dev/hiscores')) {
      return Response.json([{ beatmap_id: 5258382, pp: 356.478, rank: 'A', mods: 8 }]);
    }
    if (u.includes('catboy.best/api/v2/b/5258382')) {
      return Response.json({ beatmapset_id: 2401111, version: "Uri's Extreme", difficulty_rating: 7.09, set: { title: 'Power of the Dragonflame', artist: 'Rhapsody' } });
    }
    return new Response('nope', { status: 404 });
  };
  try {
    const osuRes = await worker.fetch(new Request('https://worker.example/api/public/osu'), env);
    assert.equal(osuRes.status, 200);
    const osuJson = await osuRes.json();
    assert.equal(osuJson.osu.username, 'elainababe');
    assert.equal(osuJson.osu.globalRank, 137586);
    assert.equal(osuJson.osu.topPlays[0].title, 'Power of the Dragonflame');
    assert.deepEqual(osuJson.osu.topPlays[0].mods, ['HD']);
  } finally {
    globalThis.fetch = origFetch;
  }

  // 3. Unauthenticated mutations rejected with 401
  for (const p of ['/api/public/profile', '/api/public/detect-game', '/api/public/memories']) {
    const deny = await worker.fetch(new Request(`https://worker.example${p}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    }), env);
    assert.equal(deny.status, 401, `${p} must require Owner Sync Key`);
  }

  // 4. Owner updates profile, runs AI game detection, posts & deletes memory
  const authHeaders = { authorization: `Bearer ${syncSecret}`, 'content-type': 'application/json' };
  const pfRes = await worker.fetch(new Request('https://worker.example/api/public/profile', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ age: '19', discord: '@gkietsosad', telegramUrl: '@gkietsosad' }),
  }), env).then((r) => r.json());
  assert.equal(pfRes.ok, true);
  assert.equal(pfRes.profile.age, '19');
  assert.equal(pfRes.profile.discord, 'gkietsosad');
  assert.equal(pfRes.profile.telegramUrl, 'https://t.me/gkietsosad');

  const fakeImg = `data:image/png;base64,${Buffer.alloc(32, 9).toString('base64')}`;
  const detRes = await worker.fetch(new Request('https://worker.example/api/public/detect-game', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ imageDataUrl: fakeImg }),
  }), env).then((r) => r.json());
  assert.equal(detRes.game, 'Liên Quân Mobile');
  assert.equal(detRes.suggestedBadge, 'tuilaKiet.');

  const saveRes = await worker.fetch(new Request('https://worker.example/api/public/memories', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      game: 'Liên Quân Mobile',
      title: 'Aoi · Đại chiến đỉnh cao',
      badge: 'tuilaKiet.',
      caption: 'MVP trận rank cuối tuần',
      imageDataUrl: fakeImg,
    }),
  }), env).then((r) => r.json());
  assert.equal(saveRes.ok, true);
  assert.equal(saveRes.memories.length, 1);

  const delRes = await worker.fetch(new Request('https://worker.example/api/public/memories/delete', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ id: saveRes.item.id }),
  }), env).then((r) => r.json());
  assert.equal(delRes.ok, true);
  assert.equal(memories.size, 0);

  // 5. Freeform card intros & tags: verbatim without auto "IGN ·" prefix, partial saves preserve prior fields, empty clears cleanly
  const cardRes = await worker.fetch(new Request('https://worker.example/api/public/profile', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      aboutBio: 'Tự viết giới thiệu game',
      aovTitle: 'Liên Quân',
      aovKicker: 'MOBA',
      aovBio: 'Dòng 1\nDòng 2',
      aovTags: 'tuilaKiet., Aoi, Mid / Jungle, Aoi',
      aovFooter: 'Chú thích tự viết',
      osuKicker: 'Rhythm',
      osuBio: 'Tablet + KB',
      osuTags: ['HD enjoyer', '4 digit soon'],
    }),
  }), env).then((r) => r.json());
  assert.equal(cardRes.ok, true);
  assert.equal(cardRes.profile.age, '19', 'Partial update must preserve existing age');
  assert.equal(cardRes.profile.discord, 'gkietsosad', 'Partial update must preserve existing discord');
  assert.equal(cardRes.profile.telegramUrl, 'https://t.me/gkietsosad', 'Partial update must preserve existing telegramUrl');
  assert.equal(cardRes.profile.aboutBio, 'Tự viết giới thiệu game');
  assert.equal(cardRes.profile.aovBio, 'Dòng 1\nDòng 2');
  assert.deepEqual(cardRes.profile.aovTags, ['tuilaKiet.', 'Aoi', 'Mid / Jungle']);
  assert.equal(cardRes.profile.aovFooter, 'Chú thích tự viết');
  assert.equal(cardRes.profile.osuKicker, 'Rhythm');
  assert.equal(cardRes.profile.osuBio, 'Tablet + KB');
  assert.deepEqual(cardRes.profile.osuTags, ['HD enjoyer', '4 digit soon']);

  // Partial update on aboutBio preserves aovTags/aovBio, and explicit empty string clears them cleanly
  const clearRes = await worker.fetch(new Request('https://worker.example/api/public/profile', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ aboutBio: '', aovTags: '' }),
  }), env).then((r) => r.json());
  assert.equal(clearRes.ok, true);
  assert.equal(clearRes.profile.aboutBio, '');
  assert.deepEqual(clearRes.profile.aovTags, []);
  assert.equal(clearRes.profile.aovBio, 'Dòng 1\nDòng 2', 'Unspecified fields must stay intact');

  // Static HTML checks: interactive settings buttons, modals, no forced IGN/Profiles boilerplate, strict CSP
  const portfolioHtml = fs.readFileSync('cloud/worker/public/index.html', 'utf8');
  assert.match(portfolioHtml, /id="btn-aov-settings"/);
  assert.match(portfolioHtml, /id="aov-modal"/);
  assert.match(portfolioHtml, /id="btn-osu-settings"/);
  assert.match(portfolioHtml, /id="osu-modal"/);
  assert.match(portfolioHtml, /id="about-modal"/);
  assert.doesNotMatch(portfolioHtml, /IGN\s*·\s*tuilaKiet\./);
  assert.doesNotMatch(portfolioHtml, /Profiles &amp; Highlights/);
  assert.doesNotMatch(portfolioHtml, /\sonclick=|\sonchange=|\soninput=|\sonsubmit=/i);

  // 6. Phase 1-4 full verification: Binary image cache + ETag 304, Pinning & Pagination,
  //    osu! SWR + Sparkline, HEAD 200, Edge Boot Hydration, Auth Verify + 429 Rate Limit,
  //    Custom Avatar, Custom Game/Project cards, Now Playing, and JSON Backup
  testUtils.resetAuthRateLimitForTests();
  const mockAssets = {
    fetch: async (req) => {
      const p = new URL(req.url).pathname;
      const diskPath = `cloud/worker/public${p}`;
      if (!fs.existsSync(diskPath)) return new Response(null, { status: 404 });
      return new Response(fs.readFileSync(diskPath), { status: 200 });
    },
  };
  const fullEnv = { ...env, ASSETS: mockAssets };

  // 6a. Upload 2 memories -> /api/public/portfolio returns lightweight imageUrl (NO raw imageData Base64!)
  const m1 = await worker.fetch(new Request('https://worker.example/api/public/memories', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ game: 'Liên Quân Mobile', title: 'First Shot', imageDataUrl: fakeImg }),
  }), fullEnv).then((r) => r.json());
  const m2 = await worker.fetch(new Request('https://worker.example/api/public/memories', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ game: 'Valorant', title: 'Ace Clutch', imageDataUrl: fakeImg }),
  }), fullEnv).then((r) => r.json());
  assert.equal(m2.totalMemories, 2);
  assert.equal(m2.item.imageData, undefined, 'Metadata response must not inline Base64 imageData');
  assert.match(m2.item.imageUrl, /^\/api\/public\/memories\/.+\/image\?v=\d+$/);

  // Binary image endpoint serves decoded PNG bytes with immutable Cache-Control + ETag 304
  const imgUrl = `https://worker.example${m1.item.imageUrl}`;
  const imgRes = await worker.fetch(new Request(imgUrl), fullEnv);
  assert.equal(imgRes.status, 200);
  assert.equal(imgRes.headers.get('content-type'), 'image/png');
  assert.match(imgRes.headers.get('cache-control') || '', /immutable/);
  const etag = imgRes.headers.get('etag');
  assert.ok(etag);
  const imgBytes = new Uint8Array(await imgRes.arrayBuffer());
  assert.equal(imgBytes.byteLength, 32);

  const notMod = await worker.fetch(new Request(imgUrl, { headers: { 'if-none-match': etag } }), fullEnv);
  assert.equal(notMod.status, 304);

  // Pinning floats m1 above newer m2, and pagination (?limit=1&offset=0) sets hasMoreMemories=true
  const pinRes = await worker.fetch(new Request('https://worker.example/api/public/memories/pin', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ id: m1.item.id, pinned: true }),
  }), fullEnv).then((r) => r.json());
  assert.equal(pinRes.pinned, true);
  assert.equal(pinRes.memories[0].id, m1.item.id);
  assert.equal(pinRes.memories[0].pinned, true);

  const page1 = await worker.fetch(new Request('https://worker.example/api/public/portfolio?limit=1&offset=0'), fullEnv).then((r) => r.json());
  assert.equal(page1.memories.length, 1);
  assert.equal(page1.totalMemories, 2);
  assert.equal(page1.hasMoreMemories, true);

  // 6b. HEAD requests return HTTP 200 (never 404) + robots.txt & sitemap.xml
  for (const hp of ['/', '/api/public/portfolio', '/api/public/osu', '/robots.txt', '/sitemap.xml']) {
    const hRes = await worker.fetch(new Request(`https://worker.example${hp}`, { method: 'HEAD' }), fullEnv);
    assert.equal(hRes.status, 200, `HEAD ${hp} must return 200`);
  }

  // 6c. Custom Avatar, Custom Game Cards, Custom Projects, Theme Accent & Live Now Playing
  await worker.fetch(new Request('https://worker.example/api/public/avatar', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ imageDataUrl: fakeImg }),
  }), fullEnv);
  const avImg = await worker.fetch(new Request('https://worker.example/api/public/avatar/image'), fullEnv);
  assert.equal(avImg.status, 200);
  assert.equal(avImg.headers.get('content-type'), 'image/png');

  await worker.fetch(new Request('https://worker.example/api/public/profile', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({
      bioEn: 'Custom bio for OG',
      themeAccent: 'sakura',
      customGames: [{ title: 'Hollow Knight', kicker: 'Metroidvania', tags: '112%, Pantheon 5', color: '#5cc8ff' }],
      customProjects: [{ title: 'MiniCLI', kind: 'Rust', tags: 'CLI, Fast', linkUrl: 'https://example.com/cli' }],
    }),
  }), fullEnv);

  await worker.fetch(new Request('https://worker.example/api/public/now-playing', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ track: 'Harumachi Clover', artist: 'Will Stetson', isPlaying: true }),
  }), fullEnv);

  // 6d. Edge Boot Hydration on GET / injects dynamic OG tags + #boot-data JSON
  const hydratedRes = await worker.fetch(new Request('https://worker.example/'), fullEnv);
  assert.equal(hydratedRes.status, 200);
  const hydratedHtml = await hydratedRes.text();
  assert.match(hydratedHtml, /Custom bio for OG/);
  assert.match(hydratedHtml, /og-card\.png/);
  assert.match(hydratedHtml, /id="boot-data"/);
  assert.match(hydratedHtml, /Harumachi Clover/);
  assert.match(hydratedHtml, /Hollow Knight/);
  assert.match(hydratedHtml, /\/assets\/portfolio\.css\?v=3\.8\.0/);
  assert.match(hydratedHtml, /\/assets\/portfolio\.js\?v=3\.8\.0/);

  const verAssetRes = await worker.fetch(new Request('https://worker.example/assets/portfolio.js?v=3.8.0'), fullEnv);
  assert.equal(verAssetRes.status, 200);
  assert.equal(verAssetRes.headers.get('cache-control'), 'public, max-age=31536000, immutable');

  // 6e. osu! sparkline series extractor + SWR background waitUntil
  const series = testUtils.extractOsuHistorySeries([
    { pp_rank: 150000, pp_raw: 4200 },
    { pp_rank: 142000, pp_raw: 4450 },
    { pp_rank: 137586, pp_raw: 4657.86 },
  ]);
  assert.deepEqual(series.rankHistory, [150000, 142000, 137586]);
  assert.equal(series.rankDelta, 12414);
  assert.equal(series.ppDelta, 457.9);

  // Expire osu! cache timestamp and verify SWR returns cached immediately while queueing waitUntil
  const staleEntry = kv.get('osu_cache_30514999');
  kv.set('osu_cache_30514999', { value: staleEntry.value, updated_at: Date.now() - 3600 * 1000 });
  const waited = [];
  const origF2 = globalThis.fetch;
  globalThis.fetch = async () => new Promise((resolve) => setTimeout(() => resolve(new Response('slow', { status: 503 })), 50));
  try {
    const swrRes = await worker.fetch(
      new Request('https://worker.example/api/public/osu'),
      fullEnv,
      { waitUntil: (p) => waited.push(p) }
    ).then((r) => r.json());
    assert.equal(swrRes.osu.username, 'elainababe');
    assert.equal(waited.length, 1, 'Stale cache must trigger background waitUntil refresh');
    await Promise.allSettled(waited);
  } finally {
    globalThis.fetch = origF2;
  }

  // 6f. Dedicated Owner Auth Verify + Brute-Force 429 Rate Limiter + JSON Backup Export
  const okVerify = await worker.fetch(new Request('https://worker.example/api/public/auth/verify', {
    method: 'POST',
    headers: { authorization: `Bearer ${syncSecret}` },
  }), fullEnv);
  assert.equal(okVerify.status, 200);

  const backupRes = await worker.fetch(new Request('https://worker.example/api/public/backup', {
    headers: { authorization: `Bearer ${syncSecret}` },
  }), fullEnv);
  assert.equal(backupRes.status, 200);
  assert.match(backupRes.headers.get('content-disposition') || '', /gkiet-portfolio-backup/);
  const backupJson = await backupRes.json();
  assert.equal(backupJson.memories.length, 2);
  assert.equal(backupJson.memories[0].imageData, fakeImg, 'Backup export must embed raw imageData');
  assert.equal(backupJson.customAvatarDataUrl, fakeImg, 'Backup export must embed customAvatarDataUrl');
  assert.equal(backupJson.profile.themeAccent, 'sakura');

  for (let i = 0; i < 8; i += 1) {
    const bad = await worker.fetch(new Request('https://worker.example/api/public/auth/verify', {
      method: 'POST',
      headers: { authorization: 'Bearer wrong-key', 'cf-connecting-ip': '203.0.113.99' },
    }), fullEnv);
    assert.equal(bad.status, 401);
  }
  const throttled = await worker.fetch(new Request('https://worker.example/api/public/auth/verify', {
    method: 'POST',
    headers: { authorization: `Bearer ${syncSecret}`, 'cf-connecting-ip': '203.0.113.99' },
  }), fullEnv);
  assert.equal(throttled.status, 429, 'Repeated failed auth from same IP must trigger 429 cooldown');
  testUtils.resetAuthRateLimitForTests();

  // 7. Canonical single-domain redirect: .workers.dev web visits 301 -> https://gkietsosad.pages.dev
  //    while API, JSON /health, /app, and /sw.js stay 200 for Desktop sync & installed Android PWA.
  const redirRoot = await worker.fetch(new Request('https://velodesk-bot.velodesk-sora.workers.dev/'), fullEnv);
  assert.equal(redirRoot.status, 301);
  assert.equal(redirRoot.headers.get('location'), 'https://gkietsosad.pages.dev/');
  assert.equal(redirRoot.headers.get('x-robots-tag'), 'noindex');

  const redirAlias = await worker.fetch(new Request('https://gkietsosad.velodesk-sora.workers.dev/', { method: 'HEAD' }), fullEnv);
  assert.equal(redirAlias.status, 301);
  assert.equal(redirAlias.headers.get('location'), 'https://gkietsosad.pages.dev/');

  const redirHealthHtml = await worker.fetch(new Request('https://velodesk-bot.velodesk-sora.workers.dev/health', {
    headers: { accept: 'text/html' },
  }), fullEnv);
  assert.equal(redirHealthHtml.status, 301);
  assert.equal(redirHealthHtml.headers.get('location'), 'https://gkietsosad.pages.dev/');

  const healthJson = await worker.fetch(new Request('https://velodesk-bot.velodesk-sora.workers.dev/health', {
    headers: { accept: 'application/json' },
  }), fullEnv);
  assert.equal(healthJson.status, 200);
  assert.deepEqual(await healthJson.json(), { ok: true });

  for (const keepPath of ['/app', '/sw.js', '/api/public/portfolio']) {
    const keepRes = await worker.fetch(new Request(`https://velodesk-bot.velodesk-sora.workers.dev${keepPath}`), fullEnv);
    assert.equal(keepRes.status, 200, `${keepPath} must stay 200 on .workers.dev`);
  }

  const canonicalRes = await worker.fetch(new Request('https://gkietsosad.pages.dev/'), fullEnv);
  assert.equal(canonicalRes.status, 200);
  assert.match(await canonicalRes.text(), /<meta property="og:url" content="https:\/\/gkietsosad\.pages\.dev\/">/);
});

test('osu.direct fallback heals incomplete osu! top plays and env.HF_TOKEN persists across sync/chat/photo snapshots', async () => {
  const kv = new Map();
  const mockDb = {
    prepare(sql) {
      let args = [];
      const stmt = {
        bind(...vals) { args = vals; return stmt; },
        async first() {
          if (sql.includes('FROM public_kv WHERE key = ?')) return kv.get(args[0]) || null;
          return null;
        },
        async all() { return { results: [] }; },
        async run() {
          if (sql.startsWith('INSERT INTO public_kv')) kv.set(args[0], { value: args[1], updated_at: args[2] });
          return { success: true };
        },
      };
      return stmt;
    },
  };
  // Seed a broken cached osu! snapshot (Beatmap #5258382 with empty coverUrl/beatmapsetId)
  kv.set('osu_cache_30514999', {
    value: {
      userId: '30514999',
      username: 'elainababe',
      topPlays: [{ beatmapId: 5258382, beatmapsetId: 0, title: 'Beatmap #5258382', artist: '', version: '', stars: 0, pp: 356.48, rank: 'A', mods: ['HD'], coverUrl: '', previewUrl: '' }],
    },
    updated_at: Date.now(),
  });

  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes('osutrack-api.ameo.dev/update')) return Response.json({ username: 'elainababe', mode: 0 });
    if (u.includes('osutrack-api.ameo.dev/stats_history')) {
      return Response.json([{ pp_rank: 137586, pp_raw: 4657.86, accuracy: 97.81, playcount: 1214, level: 70.17, count_rank_ss: 29, count_rank_s: 49, count_rank_a: 250 }]);
    }
    if (u.includes('osutrack-api.ameo.dev/hiscores')) return Response.json([{ beatmap_id: 5258382, pp: 356.478, rank: 'A', mods: 8 }]);
    if (u.includes('catboy.best')) return new Response('timeout', { status: 504 });
    if (u.includes('osu.direct/api/v2/b/5258382')) {
      return Response.json({ id: 5258382, beatmapset_id: 2401111, version: "Uri's Extreme", difficulty_rating: 7.09 });
    }
    if (u.includes('osu.direct/api/v2/s/2401111')) {
      return Response.json({ id: 2401111, title: 'Power of the Dragonflame', artist: 'Rhapsody' });
    }
    return new Response('nope', { status: 404 });
  };

  try {
    const osuRes = await worker.fetch(new Request('https://worker.example/api/public/osu'), { DB: mockDb }).then((r) => r.json());
    assert.equal(osuRes.ok, true);
    assert.equal(osuRes.osu.topPlays[0].beatmapsetId, 2401111);
    assert.equal(osuRes.osu.topPlays[0].title, 'Power of the Dragonflame');
    assert.equal(osuRes.osu.topPlays[0].artist, 'Rhapsody');
    assert.equal(osuRes.osu.topPlays[0].coverUrl, 'https://assets.ppy.sh/beatmaps/2401111/covers/card.jpg');
    assert.equal(osuRes.osu.topPlays[0].previewUrl, 'https://b.ppy.sh/preview/2401111.mp3');
  } finally {
    globalThis.fetch = origFetch;
  }

  // Verify env.HF_TOKEN keeps hfTokenConfigured=true across /api/sync, /api/chat, /api/photo
  const { env, syncSecret, seed } = makeInMemoryEnv({}, {
    HF_TOKEN: 'hf_env_secret_token_1234567890abcd',
    AI: {
      run: async () => ({ response: JSON.stringify({ exams: [], tasks: [], notes: [{ text: 'Note OCR test' }] }) }),
    },
  });
  await seed();

  const syncRes = await worker.fetch(new Request('https://worker.example/api/sync', {
    method: 'POST',
    headers: { authorization: `Bearer ${syncSecret}`, 'content-type': 'application/json' },
    body: JSON.stringify({ source: 'mobile', events: [], tasks: [], subjects: [], notes: [], tombstones: [] }),
  }), env).then((r) => r.json());
  assert.equal(syncRes.snapshot.hfTokenConfigured, true, '/api/sync must reflect env.HF_TOKEN');

  const chatRes = await worker.fetch(new Request('https://worker.example/api/chat', {
    method: 'POST',
    headers: { authorization: `Bearer ${syncSecret}`, 'content-type': 'application/json' },
    body: JSON.stringify({ text: 'note lại mua sữa tươi', persona: 'ayaka' }),
  }), env).then((r) => r.json());
  assert.equal(chatRes.mutated, true);
  assert.equal(chatRes.snapshot.hfTokenConfigured, true, '/api/chat must reflect env.HF_TOKEN');

  const fakeImg = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]).toString('base64')}`;
  const photoRes = await worker.fetch(new Request('https://worker.example/api/photo', {
    method: 'POST',
    headers: { authorization: `Bearer ${syncSecret}`, 'content-type': 'application/json' },
    body: JSON.stringify({ imageDataUrl: fakeImg, caption: 'note', persona: 'ayaka' }),
  }), env).then((r) => r.json());
  assert.equal(photoRes.snapshot.hfTokenConfigured, true, '/api/photo must reflect env.HF_TOKEN');
});

test('Share Target Worker fallback, tilted IG game detect prompt, QHD WebP publish, and .exe/.apk release parsing work cleanly', async () => {
  const mockAssets = {
    fetch: async (req) => {
      const p = new URL(req.url).pathname;
      const diskPath = `cloud/worker/public${p}`;
      if (!fs.existsSync(diskPath)) return new Response(null, { status: 404 });
      return new Response(fs.readFileSync(diskPath), { status: 200 });
    },
  };

  // 1. GET /app/share-target redirects cleanly to /app
  const getRes = await worker.fetch(new Request('https://worker.example/app/share-target'), { ASSETS: mockAssets });
  assert.equal(getRes.status, 302);
  assert.match(getRes.headers.get('location') || '', /\/app$/);

  // 2. POST /app/share-target embeds #edge-share-boot JSON under strict CSP (with form-action 'self')
  const fd = new FormData();
  fd.append('title', 'Liên Quân IG');
  fd.append('text', 'Aoi edit nghiêng');
  fd.append('media', new File([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])], 'ig_story_aoi.png', { type: 'image/png' }));
  const postRes = await worker.fetch(new Request('https://worker.example/app/share-target', {
    method: 'POST',
    body: fd,
  }), { ASSETS: mockAssets });
  assert.equal(postRes.status, 200);
  const csp = postRes.headers.get('content-security-policy') || '';
  assert.match(csp, /form-action 'self'/);
  assert.match(csp, /script-src 'self'/);
  const html = await postRes.text();
  assert.match(html, /id="edge-share-boot"/);
  assert.match(html, /ig_story_aoi\.png/);
  assert.match(html, /id="share-action-sheet"/);
  assert.match(html, /id="portfolio-post-sheet"/);
  assert.match(html, /id="crop-sheet"/);
  assert.match(html, /id="btn-pf-open-crop"/);
  assert.match(html, /id="btn-upscale-publish"/);
  assert.match(html, /share-and-publish\.js/);
  assert.doesNotMatch(html, /\sonclick=|\sonchange=|\soninput=|\sonsubmit=/i);

  // 3. Portfolio HTML exposes Android .apk link & interactive cropper with zero inline handlers
  const portHtml = fs.readFileSync('cloud/worker/public/index.html', 'utf8');
  assert.match(portHtml, /id="velodesk-apk-link"/);
  assert.match(portHtml, /id="crop-modal"/);
  assert.match(portHtml, /id="lb-crop-btn"/);
  assert.match(portHtml, /id="btn-mem-open-crop"/);
  assert.match(portHtml, /AyakaDesk\.apk/);
  assert.doesNotMatch(portHtml, /\sonclick=|\sonchange=|\soninput=|\sonsubmit=/i);

  // 4. detect-game prompt mentions tilted / Instagram Story frames & release keeps .exe and .apk separate
  const capturedPrompts = [];
  const kv = new Map();
  const memories = new Map();
  const syncSecret = 'z'.repeat(40);
  const db = {
    prepare(sql) {
      let args = [];
      const stmt = {
        bind(...vals) { args = vals; return stmt; },
        async first() {
          if (sql.includes('FROM public_kv WHERE key = ?')) return kv.get(args[0]) || null;
          if (sql.includes('FROM public_memories WHERE id = ?')) return memories.get(args[0]) || null;
          return null;
        },
        async all() {
          if (sql.includes('FROM public_memories ORDER BY created_at DESC')) {
            return { results: [...memories.values()] };
          }
          return { results: [] };
        },
        async run() {
          if (sql.startsWith('INSERT INTO public_kv')) kv.set(args[0], { value: args[1], updated_at: args[2] });
          if (sql.startsWith('INSERT INTO public_memories')) {
            const [id, game, title, badge, caption, link_url, image_data, created_at, updated_at] = args;
            memories.set(id, { id, game, title, badge, caption, link_url, image_data, created_at, updated_at });
          }
          return { success: true };
        },
      };
      return stmt;
    },
  };
  const testEnv = {
    DB: db,
    SYNC_SECRET: syncSecret,
    AI: {
      run: async (_m, payload) => {
        capturedPrompts.push(payload.messages[0].content[0].text);
        return { response: '{"game":"Liên Quân Mobile","suggestedTitle":"Aoi · Đại chiến đỉnh cao","suggestedBadge":"tuilaKiet."}' };
      },
    },
  };

  const authHeaders = { authorization: `Bearer ${syncSecret}`, 'content-type': 'application/json' };
  const fakeWebp = `data:image/webp;base64,${Buffer.alloc(48, 5).toString('base64')}`;
  const det = await worker.fetch(new Request('https://worker.example/api/public/detect-game', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ imageDataUrl: fakeWebp }),
  }), testEnv).then((r) => r.json());
  assert.equal(det.game, 'Liên Quân Mobile');
  assert.match(capturedPrompts[0], /tilted|Instagram Story/i);

  const pub = await worker.fetch(new Request('https://worker.example/api/public/memories', {
    method: 'POST',
    headers: authHeaders,
    body: JSON.stringify({ game: 'Liên Quân Mobile', title: 'Aoi IG 2K', badge: 'tuilaKiet.', imageDataUrl: fakeWebp }),
  }), testEnv).then((r) => r.json());
  assert.equal(pub.ok, true);
  const binRes = await worker.fetch(new Request(`https://worker.example${pub.item.imageUrl}`), testEnv);
  assert.equal(binRes.status, 200);
  assert.equal(binRes.headers.get('content-type'), 'image/webp');

  const origFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url).includes('api.github.com/repos/Sora-techOS/velodesk/releases/latest')) {
      return Response.json({
        tag_name: 'v3.5.0',
        published_at: '2026-12-31T20:55:00Z',
        html_url: 'https://github.com/Sora-techOS/velodesk/releases/tag/v3.5.0',
        assets: [
          { name: 'AyakaDesk.apk', size: 3 * 1024 * 1024, browser_download_url: 'https://github.com/Sora-techOS/velodesk/releases/download/v3.5.0/AyakaDesk.apk', download_count: 1 },
          { name: 'VeloDesk_3.5.0_x64-setup.exe', size: 4718592, browser_download_url: 'https://github.com/Sora-techOS/velodesk/releases/download/v3.5.0/VeloDesk_3.5.0_x64-setup.exe', download_count: 5 },
        ],
      });
    }
    return new Response('nope', { status: 404 });
  };
  try {
    const relRes = await worker.fetch(new Request('https://worker.example/api/public/velodesk-release'), testEnv).then((r) => r.json());
    assert.equal(relRes.ok, true);
    assert.equal(relRes.release.exeName, 'VeloDesk_3.5.0_x64-setup.exe');
    assert.match(relRes.release.downloadUrl, /\.exe$/);
    assert.equal(relRes.release.apkName, 'AyakaDesk.apk');
    assert.match(relRes.release.apkDownloadUrl, /AyakaDesk\.apk$/);
    assert.equal(relRes.release.apkSizeMb, 3);
  } finally {
    globalThis.fetch = origFetch;
  }
});
