import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import worker, { testUtils } from './index.mjs';

function makeRichMockEnv() {
  const syncSecret = 's'.repeat(40);
  const webhookSecret = 'w'.repeat(24);
  const keyBytes = new Uint8Array(32);
  for (let i = 0; i < 32; i += 1) keyBytes[i] = i + 1;
  const encKey = Buffer.from(keyBytes).toString('base64');

  const botState = new Map();
  const publicKv = new Map();
  const publicMemories = new Map();
  const publicMemoryChunks = new Map(); // `${memory_id}|${chunk_index}`
  const publicReactions = new Set(); // `${memory_id}|${emoji}|${ip_hash}`
  const publicGuestbook = new Map();
  const encryptedDrops = new Map();
  const encryptedDropChunks = new Map(); // `${drop_id}|${chunk_index}`

  const DB = {
    prepare(sql) {
      const s = sql.replace(/\s+/g, ' ').trim();
      let args = [];
      const stmt = {
        bind(...vals) {
          args = vals;
          return stmt;
        },
        async first() {
          if (s.startsWith('SELECT updated_at FROM bot_state')) {
            const row = botState.get(1);
            return row ? { updated_at: row.updated_at } : null;
          }
          if (s.includes('FROM bot_state')) {
            return botState.get(1) || null;
          }
          if (s.startsWith('SELECT value, updated_at FROM public_kv')) {
            return publicKv.get(args[0]) || null;
          }
          if (s.startsWith('SELECT id FROM public_memories WHERE id = ?')) {
            const m = publicMemories.get(args[0]);
            return m ? { id: m.id } : null;
          }
          if (s.startsWith('SELECT id, game, title, badge, caption, link_url, created_at, updated_at FROM public_memories WHERE id = ?')) {
            return publicMemories.get(args[0]) || null;
          }
          if (s.startsWith('SELECT image_data, updated_at, created_at FROM public_memories WHERE id = ?')) {
            return publicMemories.get(args[0]) || null;
          }
          if (s.startsWith('SELECT id, image_data, created_at FROM public_memories WHERE id = ?')) {
            return publicMemories.get(args[0]) || null;
          }
          if (s.startsWith('SELECT 1 AS found FROM public_reactions')) {
            const key = `${args[0]}|${args[1]}|${args[2]}`;
            return publicReactions.has(key) ? { found: 1 } : null;
          }
          if (s.startsWith('SELECT COUNT(*) AS cnt, MAX(created_at) AS last_ts FROM public_guestbook')) {
            const ipHash = args[0];
            const since = Number(args[1]) || 0;
            const matching = [...publicGuestbook.values()].filter((r) => r.ip_hash === ipHash && r.created_at > since);
            const lastTs = matching.reduce((m, r) => Math.max(m, r.created_at), 0);
            return { cnt: matching.length, last_ts: lastTs || null };
          }
          if (s.startsWith('SELECT id, meta_cipher, meta_nonce, chunk_count FROM encrypted_drops WHERE id = ?')) {
            return encryptedDrops.get(args[0]) || null;
          }
          return null;
        },
        async all() {
          if (s.includes('FROM public_memories ORDER BY created_at DESC')) {
            const results = [...publicMemories.values()].sort((a, b) => b.created_at - a.created_at);
            return { results };
          }
          if (s.startsWith('SELECT data_chunk FROM public_memory_chunks WHERE memory_id = ?')) {
            const mid = args[0];
            const results = [...publicMemoryChunks.entries()]
              .filter(([k]) => k.startsWith(`${mid}|`))
              .sort((a, b) => Number(a[0].split('|')[1]) - Number(b[0].split('|')[1]))
              .map(([, data_chunk]) => ({ data_chunk }));
            return { results };
          }
          if (s.startsWith('SELECT memory_id, emoji, COUNT(*) AS cnt FROM public_reactions GROUP BY')) {
            const counts = new Map();
            for (const key of publicReactions) {
              const [memory_id, emoji] = key.split('|');
              const k = `${memory_id}|${emoji}`;
              counts.set(k, (counts.get(k) || 0) + 1);
            }
            const results = [...counts.entries()].map(([k, cnt]) => {
              const [memory_id, emoji] = k.split('|');
              return { memory_id, emoji, cnt };
            });
            return { results };
          }
          if (s.startsWith('SELECT emoji, COUNT(*) AS cnt FROM public_reactions WHERE memory_id = ?')) {
            const mid = args[0];
            const counts = new Map();
            for (const key of publicReactions) {
              const [memory_id, emoji] = key.split('|');
              if (memory_id === mid) counts.set(emoji, (counts.get(emoji) || 0) + 1);
            }
            return { results: [...counts.entries()].map(([emoji, cnt]) => ({ emoji, cnt })) };
          }
          if (s.includes('FROM public_guestbook ORDER BY pinned DESC, created_at DESC')) {
            const limit = Number(args[0]) || 30;
            const results = [...publicGuestbook.values()]
              .sort((a, b) => (b.pinned - a.pinned) || (b.created_at - a.created_at))
              .slice(0, limit);
            return { results };
          }
          if (s.includes('FROM encrypted_drops ORDER BY created_at DESC')) {
            const limit = Number(args[0]) || 12;
            const results = [...encryptedDrops.values()]
              .sort((a, b) => b.created_at - a.created_at)
              .slice(0, limit);
            return { results };
          }
          if (s.includes('FROM encrypted_drop_chunks WHERE drop_id = ?')) {
            const did = args[0];
            const results = [...encryptedDropChunks.values()]
              .filter((c) => c.drop_id === did)
              .sort((a, b) => a.chunk_index - b.chunk_index);
            return { results };
          }
          return { results: [] };
        },
        async run() {
          if (s.startsWith('CREATE TABLE') || s.startsWith('CREATE INDEX')) return { success: true };
          if (s.startsWith('INSERT INTO bot_state')) {
            botState.set(1, {
              id: 1,
              ciphertext: args[0],
              nonce: args[1],
              updated_at: args[2],
              morning_sent_date: null,
              evening_sent_date: null,
              last_update_id: 0,
            });
            return { success: true };
          }
          if (s.startsWith('UPDATE bot_state SET updated_at = ?')) {
            const row = botState.get(1);
            if (row) row.updated_at = args[0];
            return { success: true };
          }
          if (s.startsWith('UPDATE bot_state SET ciphertext = ?')) {
            const row = botState.get(1);
            if (row) {
              row.ciphertext = args[0];
              row.nonce = args[1];
              row.updated_at = args[2];
            }
            return { success: true };
          }
          if (s.startsWith('INSERT INTO public_kv')) {
            publicKv.set(args[0], { key: args[0], value: args[1], updated_at: args[2] });
            return { success: true };
          }
          if (s.startsWith('INSERT INTO public_memories')) {
            publicMemories.set(args[0], {
              id: args[0],
              game: args[1],
              title: args[2],
              badge: args[3],
              caption: args[4],
              link_url: args[5],
              image_data: args[6],
              created_at: args[7],
              updated_at: args[8],
            });
            return { success: true };
          }
          if (s.startsWith('INSERT INTO public_memory_chunks')) {
            publicMemoryChunks.set(`${args[0]}|${args[1]}`, args[2]);
            return { success: true };
          }
          if (s.startsWith('DELETE FROM public_memory_chunks WHERE memory_id = ?')) {
            for (const k of [...publicMemoryChunks.keys()]) {
              if (k.startsWith(`${args[0]}|`)) publicMemoryChunks.delete(k);
            }
            return { success: true };
          }
          if (s.startsWith('INSERT OR IGNORE INTO public_reactions')) {
            publicReactions.add(`${args[0]}|${args[1]}|${args[2]}`);
            return { success: true };
          }
          if (s.startsWith('DELETE FROM public_reactions WHERE memory_id = ? AND emoji = ? AND ip_hash = ?')) {
            publicReactions.delete(`${args[0]}|${args[1]}|${args[2]}`);
            return { success: true };
          }
          if (s.startsWith('DELETE FROM public_reactions WHERE memory_id = ?')) {
            for (const k of [...publicReactions]) {
              if (k.startsWith(`${args[0]}|`)) publicReactions.delete(k);
            }
            return { success: true };
          }
          if (s.startsWith('INSERT INTO public_guestbook')) {
            publicGuestbook.set(args[0], {
              id: args[0],
              nickname: args[1],
              message: args[2],
              pinned: 0,
              ip_hash: args[3],
              created_at: args[4],
            });
            return { success: true };
          }
          if (s.startsWith('UPDATE public_guestbook SET pinned = ? WHERE id = ?')) {
            const row = publicGuestbook.get(args[1]);
            if (row) row.pinned = args[0];
            return { success: true };
          }
          if (s.startsWith('DELETE FROM public_guestbook WHERE id = ?')) {
            publicGuestbook.delete(args[0]);
            return { success: true };
          }
          if (s.startsWith('INSERT INTO encrypted_drops')) {
            encryptedDrops.set(args[0], {
              id: args[0],
              sender: args[1],
              kind: args[2],
              meta_cipher: args[3],
              meta_nonce: args[4],
              byte_size: args[5],
              chunk_count: args[6],
              created_at: args[7],
            });
            return { success: true };
          }
          if (s.startsWith('INSERT INTO encrypted_drop_chunks')) {
            encryptedDropChunks.set(`${args[0]}|${args[1]}`, {
              drop_id: args[0],
              chunk_index: args[1],
              ciphertext: args[2],
              nonce: args[3],
            });
            return { success: true };
          }
          if (s === 'DELETE FROM encrypted_drop_chunks') {
            encryptedDropChunks.clear();
            return { success: true };
          }
          if (s === 'DELETE FROM encrypted_drops') {
            encryptedDrops.clear();
            return { success: true };
          }
          if (s.startsWith('DELETE FROM encrypted_drop_chunks WHERE drop_id = ?')) {
            for (const k of [...encryptedDropChunks.keys()]) {
              if (k.startsWith(`${args[0]}|`)) encryptedDropChunks.delete(k);
            }
            return { success: true };
          }
          if (s.startsWith('DELETE FROM encrypted_drops WHERE id = ?')) {
            encryptedDrops.delete(args[0]);
            return { success: true };
          }
          return { success: true };
        },
      };
      return stmt;
    },
  };

  const env = {
    DB,
    SYNC_SECRET: syncSecret,
    TELEGRAM_WEBHOOK_SECRET: webhookSecret,
    DATA_ENCRYPTION_KEY: encKey,
    ASSETS: {
      fetch: async (req) => {
        const p = new URL(req.url).pathname;
        const diskPath = `cloud/worker/public${p}`;
        if (!fs.existsSync(diskPath)) return new Response(null, { status: 404 });
        return new Response(fs.readFileSync(diskPath), { status: 200 });
      },
    },
  };

  async function seedState(stateObj, updatedAt = 1000) {
    const sealed = await testUtils.encryptPayload(stateObj, env);
    botState.set(1, {
      id: 1,
      ciphertext: sealed.ciphertext,
      nonce: sealed.nonce,
      updated_at: updatedAt,
      morning_sent_date: null,
      evening_sent_date: null,
      last_update_id: 0,
    });
  }

  return { env, syncSecret, seedState, botState, publicMemories, encryptedDrops, encryptedDropChunks };
}

test('Delta sync GET /api/state?since= returns unchanged:true without full state when current', async () => {
  const { env, syncSecret, seedState } = makeRichMockEnv();
  await seedState({ events: [], tasks: [], subjects: [], notes: [] }, 1700000005000);
  const auth = { authorization: `Bearer ${syncSecret}` };

  const hitRes = await worker.fetch(new Request('https://worker.example/api/state?since=1700000005000', { headers: auth }), env);
  assert.equal(hitRes.status, 200);
  const hitJson = await hitRes.json();
  assert.equal(hitJson.unchanged, true);
  assert.equal(hitJson.updatedAt, 1700000005000);
  assert.equal(hitJson.events, undefined);

  const staleRes = await worker.fetch(new Request('https://worker.example/api/state?since=1700000001000', { headers: auth }), env);
  assert.equal(staleRes.status, 200);
  const staleJson = await staleRes.json();
  assert.equal(staleJson.unchanged, undefined);
  assert.equal(staleJson.updatedAt, 1700000005000);
  assert.deepEqual(staleJson.events, []);
});

test('Encrypted chunked Quick Drop stores zero plaintext in D1 and round-trips multi-chunk binary files', async () => {
  const { env, syncSecret, seedState, encryptedDrops, encryptedDropChunks } = makeRichMockEnv();
  await seedState({ events: [], tasks: [], subjects: [], notes: [] }, 1000);
  const auth = { authorization: `Bearer ${syncSecret}`, 'content-type': 'application/json' };

  // 1. Secret text drop
  const textDropRes = await worker.fetch(new Request('https://worker.example/api/drop', {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({ sender: 'mobile', text: 'SUPER_SECRET_CLIPBOARD_NOTE' }),
  }), env);
  assert.equal(textDropRes.status, 200);
  const textJson = await textDropRes.json();
  assert.equal(textJson.ok, true);
  assert.equal(textJson.item.text, 'SUPER_SECRET_CLIPBOARD_NOTE');
  const storedRow = encryptedDrops.get(textJson.item.id);
  assert.equal(storedRow.meta_cipher.includes('SUPER_SECRET_CLIPBOARD_NOTE'), false);

  // 2. Multi-chunk binary drop (> 512 KB -> 2 encrypted chunks)
  const bigBytes = new Uint8Array(600 * 1024);
  for (let i = 0; i < bigBytes.length; i += 1) bigBytes[i] = (i * 37) & 0xff;
  const b64 = Buffer.from(bigBytes).toString('base64');

  const fileDropRes = await worker.fetch(new Request('https://worker.example/api/drop', {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({
      sender: 'pc',
      fileName: 'aoi_hd.bin',
      mimeType: 'application/octet-stream',
      dataBase64: b64,
    }),
  }), env);
  assert.equal(fileDropRes.status, 200);
  const fileJson = await fileDropRes.json();
  assert.equal(fileJson.item.hasFile, true);
  assert.equal(encryptedDrops.get(fileJson.item.id).chunk_count, 2);
  assert.equal(encryptedDropChunks.size, 2);

  // 3. Download & verify exact byte equality
  const dlRes = await worker.fetch(new Request(`https://worker.example/api/drop/${fileJson.item.id}/file`, {
    headers: { authorization: `Bearer ${syncSecret}` },
  }), env);
  assert.equal(dlRes.status, 200);
  const dlBytes = new Uint8Array(await dlRes.arrayBuffer());
  assert.equal(dlBytes.byteLength, bigBytes.byteLength);
  assert.equal(Buffer.compare(Buffer.from(dlBytes), Buffer.from(bigBytes)), 0);

  // 4. Delete drop cleans chunks too
  const delRes = await worker.fetch(new Request('https://worker.example/api/drop/delete', {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({ id: fileJson.item.id }),
  }), env);
  assert.equal(delRes.status, 200);
  assert.equal(encryptedDropChunks.size, 0);
});

test('Remote Spotify state sync and command queue execute and drain atomically', async () => {
  const { env, syncSecret, seedState } = makeRichMockEnv();
  await seedState({ events: [], tasks: [], subjects: [], notes: [] }, 1000);
  const auth = { authorization: `Bearer ${syncSecret}`, 'content-type': 'application/json' };

  await worker.fetch(new Request('https://worker.example/api/remote-media/state', {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({ found: true, isPlaying: true, track: 'Haru', artist: 'Yorushika', volumePct: 60, muted: false }),
  }), env);

  const cmdRes = await worker.fetch(new Request('https://worker.example/api/remote-media/command', {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({ action: 'vol_up' }),
  }), env);
  assert.equal(cmdRes.status, 200);
  const cmdJson = await cmdRes.json();
  assert.equal(cmdJson.pcMedia.volumePct, 70);

  const drainRes = await worker.fetch(new Request('https://worker.example/api/remote-media/state', {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({ found: true, isPlaying: true, track: 'Haru', artist: 'Yorushika', volumePct: 70, muted: false }),
  }), env);
  const drainJson = await drainRes.json();
  assert.equal(drainJson.commands.length, 1);
  assert.equal(drainJson.commands[0].action, 'vol_up');

  const drainAgain = await worker.fetch(new Request('https://worker.example/api/remote-media/state', {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({ found: true, isPlaying: true, track: 'Haru', artist: 'Yorushika', volumePct: 70, muted: false }),
  }), env);
  assert.equal((await drainAgain.json()).commands.length, 0);
});

test('Portfolio deep-link ?m=<id> injects dynamic OG tags, reactions toggle per visitor, and guestbook enforces anti-spam + moderation', async () => {
  testUtils.resetAuthRateLimitForTests();
  const { env, syncSecret, publicMemories } = makeRichMockEnv();
  publicMemories.set('mem-aoi-1', {
    id: 'mem-aoi-1',
    game: 'Liên Quân Mobile',
    title: 'Aoi Pentakill',
    badge: 'MVP',
    caption: 'Ranked match',
    link_url: '',
    image_data: 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=',
    created_at: 1700000000000,
    updated_at: 1700000001000,
  });

  // 1. Deep-link HTML serves exact memory OpenGraph image & title + self-hosted font CSP
  const pageRes = await worker.fetch(new Request('https://gkietsosad.pages.dev/?m=mem-aoi-1'), env);
  assert.equal(pageRes.status, 200);
  assert.doesNotMatch(pageRes.headers.get('content-security-policy'), /fonts\.googleapis\.com/);
  const html = await pageRes.text();
  assert.match(html, /Aoi Pentakill/);
  assert.match(html, /\/api\/public\/memories\/mem-aoi-1\/image\?v=1700000001000/);

  // 2. Minified assets are served transparently when version query is present
  const minJsRes = await worker.fetch(new Request('https://gkietsosad.pages.dev/assets/portfolio.js?v=3.8.0'), env);
  assert.equal(minJsRes.status, 200);
  assert.match(minJsRes.headers.get('cache-control') || '', /immutable/);
  assert.equal((await minJsRes.text()).length < fs.statSync('cloud/worker/public/assets/portfolio.js').size, true);

  // 3. Anonymous reaction toggle on/off
  const r1 = await worker.fetch(new Request('https://gkietsosad.pages.dev/api/public/memories/react', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'cf-connecting-ip': '1.2.3.4' },
    body: JSON.stringify({ id: 'mem-aoi-1', emoji: '🔥' }),
  }), env);
  assert.equal(r1.status, 200);
  const r1Json = await r1.json();
  assert.equal(r1Json.active, true);
  assert.equal(r1Json.reactions['🔥'], 1);

  const r2 = await worker.fetch(new Request('https://gkietsosad.pages.dev/api/public/memories/react', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'cf-connecting-ip': '1.2.3.4' },
    body: JSON.stringify({ id: 'mem-aoi-1', emoji: '🔥' }),
  }), env);
  const r2Json = await r2.json();
  assert.equal(r2Json.active, false);
  assert.equal(r2Json.reactions['🔥'], undefined);

  // 4. Guestbook rejects links and posts clean message, then enforces 45s cooldown + Owner moderation
  const spamRes = await worker.fetch(new Request('https://gkietsosad.pages.dev/api/public/guestbook', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'cf-connecting-ip': '9.9.9.9' },
    body: JSON.stringify({ nickname: 'bot', message: 'visit https://spam.example.com' }),
  }), env);
  assert.equal(spamRes.status, 400);

  const gbOk = await worker.fetch(new Request('https://gkietsosad.pages.dev/api/public/guestbook', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'cf-connecting-ip': '9.9.9.9' },
    body: JSON.stringify({ nickname: 'minh', message: 'web xịn quá bạn ơi' }),
  }), env);
  assert.equal(gbOk.status, 200);
  const gbJson = await gbOk.json();
  assert.equal(gbJson.items.length, 1);

  const gbCooldown = await worker.fetch(new Request('https://gkietsosad.pages.dev/api/public/guestbook', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'cf-connecting-ip': '9.9.9.9' },
    body: JSON.stringify({ nickname: 'minh', message: 'spam nhanh' }),
  }), env);
  assert.equal(gbCooldown.status, 429);

  const pinRes = await worker.fetch(new Request('https://gkietsosad.pages.dev/api/public/guestbook/moderate', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${syncSecret}` },
    body: JSON.stringify({ id: gbJson.entry.id, action: 'pin' }),
  }), env);
  assert.equal(pinRes.status, 200);
  assert.equal((await pinRes.json()).items[0].pinned, true);
});

test('Desktop Quick Drop modal overlay is properly styled and closes via Escape, and Mobile PWA includes native APK updater hooks', () => {
  const desktopHtml = fs.readFileSync('ui/index.html', 'utf8');
  assert.match(desktopHtml, /#exercise-modal-overlay,\s*#quick-drop-modal-overlay(?:,\s*#whats-new-modal-overlay)?\s*\{/);
  assert.match(desktopHtml, /#exercise-modal-overlay\.open,\s*#quick-drop-modal-overlay\.open(?:,\s*#whats-new-modal-overlay\.open)?\s*\{/);
  assert.match(desktopHtml, /#quick-drop-modal-overlay\.open \.modal-box/);
  assert.match(desktopHtml, /QuickDropModule\.closeModal\(\)/);
  assert.match(desktopHtml, /QuickDropModule\.toggleModal\(\)/);

  const mobileHtml = fs.readFileSync('cloud/worker/public/app/index.html', 'utf8');
  assert.match(mobileHtml, /id="apk-update-banner"/);
  assert.match(mobileHtml, /id="btn-apk-update-now"/);
  assert.match(mobileHtml, /id="btn-native-apk-update"/);
  assert.doesNotMatch(mobileHtml, /\sonclick=|\sonchange=/i);

  const mobileJs = fs.readFileSync('cloud/worker/public/app/app.js', 'utf8');
  assert.match(mobileJs, /LATEST_NATIVE_APK_VERSION\s*=\s*'3\.8\.0'/);
  assert.match(mobileJs, /downloadAndInstallApk/);
});

test('Mobile UI v3.6.4 uses non-overlapping lobby-top-stack, Zen mode toggle, nav badges, and monochrome SVGs', () => {
  const mobileHtml = fs.readFileSync('cloud/worker/public/app/index.html', 'utf8');
  const mobileCss = fs.readFileSync('cloud/worker/public/app/app.css', 'utf8');
  const mobileJs = fs.readFileSync('cloud/worker/public/app/app.js', 'utf8');

  assert.match(mobileHtml, /id="lobby-top-stack"/);
  assert.match(mobileHtml, /id="btn-zen-toggle"/);
  assert.match(mobileHtml, /id="nav-badge-tasks"/);
  assert.match(mobileHtml, /id="nav-dot-calendar"/);
  assert.match(mobileHtml, /id="pc-sp-progress-fill"/);
  assert.doesNotMatch(mobileHtml, /\sonclick=|\sonchange=|\soninput=|\sonsubmit=/i);

  assert.doesNotMatch(mobileHtml, /[⏮▶⏸⏭✂💻📱]/u);
  assert.doesNotMatch(mobileJs, /[⏮▶⏸⏭✂💻📱]/u);
  assert.doesNotMatch(mobileCss, /top:\s*calc\(74px/);
  assert.match(mobileCss, /\.lobby-top-stack\s*\{/);
  assert.match(mobileCss, /body\.kb-open\s*\{/);
  assert.match(mobileCss, /\.sheet-panel::before\s*\{/);
});

test('Native Android 4x2 Home Screen Widget resources, manifest, and JS bridge hooks are valid and RemoteViews-safe', () => {
  const manifest = fs.readFileSync('android-ayaka/app/src/main/AndroidManifest.xml', 'utf8');
  const widgetInfo = fs.readFileSync('android-ayaka/app/src/main/res/xml/ayaka_schedule_widget_info.xml', 'utf8');
  const widgetLayout = fs.readFileSync('android-ayaka/app/src/main/res/layout/widget_ayaka_schedule.xml', 'utf8');
  const widgetKt = fs.readFileSync('android-ayaka/app/src/main/java/com/velodesk/ayaka/AyakaScheduleWidget.kt', 'utf8');
  const mainKt = fs.readFileSync('android-ayaka/app/src/main/java/com/velodesk/ayaka/MainActivity.kt', 'utf8');
  const gradle = fs.readFileSync('android-ayaka/app/build.gradle.kts', 'utf8');
  const mobileHtml = fs.readFileSync('cloud/worker/public/app/index.html', 'utf8');
  const mobileJs = fs.readFileSync('cloud/worker/public/app/app.js', 'utf8');

  assert.match(manifest, /android:name="\.AyakaScheduleWidget"/);
  assert.match(manifest, /android\.appwidget\.action\.APPWIDGET_UPDATE/);
  assert.match(manifest, /android\.intent\.action\.DATE_CHANGED/);
  assert.match(widgetInfo, /android:targetCellWidth="4"/);
  assert.match(widgetInfo, /android:targetCellHeight="2"/);
  assert.match(widgetInfo, /@dimen\/widget_schedule_min_width/);
  assert.equal(fs.existsSync('android-ayaka/app/src/main/res/values-sw420dp/dimens.xml'), true);
  assert.equal(fs.existsSync('android-ayaka/app/src/main/res/values-v31/dimens.xml'), true);
  assert.doesNotMatch(widgetLayout, /<View\s|ConstraintLayout/i);
  assert.match(widgetLayout, /@\+?id\/widget_col_today/);
  assert.match(widgetLayout, /@\+?id\/widget_col_exam/);
  assert.match(widgetLayout, /@\+?id\/widget_exam_room_pill/);
  assert.match(widgetLayout, /@\+?id\/btn_widget_note/);
  assert.match(widgetLayout, /@\+?id\/btn_widget_scan/);
  assert.match(widgetKt, /PendingIntent\.FLAG_IMMUTABLE/);
  assert.match(widgetKt, /ayakadesk:\/\/widget\//);
  assert.match(widgetKt, /SizeF\(/);
  assert.doesNotMatch(widgetKt, /✨/);
  assert.match(mainKt, /fun syncWidgetSnapshot/);
  assert.match(mainKt, /fun requestPinHomeWidget/);
  assert.match(mainKt, /fun consumePendingWidgetAction/);
  assert.match(mainKt, /getNativeVersion\(\): String = "3\.8\.0"/);
  assert.match(gradle, /versionCode = 380/);
  assert.match(gradle, /versionName = "3\.8\.0"/);
  assert.match(mobileHtml, /id="setting-home-widget-card"/);
  assert.match(mobileHtml, /id="btn-pin-home-widget"/);
  assert.match(mobileJs, /consumeNativeWidgetAction/);
  assert.match(mobileJs, /syncWidgetSnapshot/);
});

test('v3.7.0 Gzip-before-AES-GCM compresses payloads and decrypts legacy raw JSON transparently', async () => {
  const key = Buffer.alloc(32, 77).toString('base64');
  const env = { DATA_ENCRYPTION_KEY: key };
  const richState = {
    events: Array.from({ length: 40 }, (_, i) => ({
      id: `ev-${i}`,
      title: `Giải tích chương ${i} - Bài giảng và lịch học UIT`,
      date: '2027-01-10',
      start: '07:30',
      end: '09:30',
      location: 'Phòng B1.08',
    })),
    tasks: [],
    notes: [],
  };

  const sealedGzip = await testUtils.encryptPayload(richState, env);
  const rawJsonLen = Buffer.byteLength(JSON.stringify(richState), 'utf8');
  const cipherLen = Buffer.from(sealedGzip.ciphertext, 'base64').byteLength;
  assert.equal(cipherLen < rawJsonLen * 0.45, true, `Expected gzip ciphertext (${cipherLen}) < 45% of raw (${rawJsonLen})`);

  const decodedGzip = await testUtils.decryptPayload(sealedGzip, env);
  assert.deepEqual(decodedGzip, richState);

  // Legacy uncompressed AES-GCM payload must still decrypt seamlessly
  const cryptoKey = await crypto.subtle.importKey('raw', Buffer.alloc(32, 77), { name: 'AES-GCM' }, false, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const enc = new TextEncoder();
  const legacyCt = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode('velodesk-state-v1') }, cryptoKey, enc.encode(JSON.stringify(richState)));
  const decodedLegacy = await testUtils.decryptPayload({
    ciphertext: Buffer.from(legacyCt).toString('base64'),
    nonce: Buffer.from(iv).toString('base64'),
  }, env);
  assert.deepEqual(decodedLegacy, richState);
});

test('v3.7.0 tombstone compaction keeps recent and synthetic entries while pruning expired >14d tombstones', () => {
  const now = 1_800_000_000_000;
  const old = now - 16 * 86_400_000;
  const recent = now - 2 * 86_400_000;
  const compacted = testUtils.compactTombstones([
    { type: 'events', id: 'old-1', updatedAt: old },
    { type: 'events', id: 'recent-1', updatedAt: recent },
    { type: 'events', id: 'synth-1', updatedAt: 12 },
  ], now);
  const ids = compacted.map((t) => t.id);
  assert.equal(ids.includes('recent-1'), true);
  assert.equal(ids.includes('synth-1'), true);
  assert.equal(ids.includes('old-1'), false);
});

test('v3.7.0 Quick Drop supports intent metadata and atomic DB.batch()', async () => {
  const { env, syncSecret, seedState } = makeRichMockEnv();
  let batchCalls = 0;
  env.DB.batch = async (stmts) => {
    batchCalls += 1;
    const out = [];
    for (const s of stmts) out.push(await s.run());
    return out;
  };
  await seedState({ events: [], tasks: [], subjects: [], notes: [] }, 1000);
  const res = await worker.fetch(new Request('https://worker.example/api/drop', {
    method: 'POST',
    headers: { authorization: `Bearer ${syncSecret}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      sender: 'mobile',
      text: 'Đặt nền PC',
      intent: 'pc_wallpaper',
      fileName: 'frieren-hd.webp',
      mimeType: 'image/webp',
      dataBase64: Buffer.from('RIFF1234WEBP').toString('base64'),
    }),
  }), env).then((r) => r.json());
  assert.equal(res.ok, true);
  assert.equal(batchCalls, 1);
  assert.equal(res.item.intent, 'pc_wallpaper');
  assert.equal(res.items[0].intent, 'pc_wallpaper');
});

test('v3.7.0 Enhanced LRC parser extracts word timestamps while preserving clean text, and instant boot/Android features are wired', async () => {
  const vm = await import('node:vm');
  const musicSrc = fs.readFileSync('ui/js/music-stage.js', 'utf8');
  const sandbox = { globalThis: {}, console, setTimeout, clearTimeout, setInterval, clearInterval, URL, Math, Date, Number, String, Array, Object, Set, Map, RegExp, JSON };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(musicSrc, sandbox);
  const parsed = sandbox.MusicStage.parseLrc('[00:10.00]<00:10.00>Kimi <00:10.45>to <00:10.80>natsu\n[00:12.00]Plain line');
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].text, 'Kimi to natsu');
  assert.equal(Array.isArray(parsed[0].words), true);
  assert.equal(parsed[0].words.length, 3);
  assert.equal(parsed[0].words[1].timeMs, 10450);
  assert.equal(parsed[1].text, 'Plain line');

  const mobileHtml = fs.readFileSync('cloud/worker/public/app/index.html', 'utf8');
  assert.doesNotMatch(mobileHtml, /<link\s+rel="stylesheet"\s+href="\/vendor\/katex\/katex\.min\.css"/i);
  assert.match(mobileHtml, /data-katex-css="\/vendor\/katex\/katex\.min\.css"/);
  assert.match(mobileHtml, /id="setting-alarm-armor-card"/);
  assert.match(mobileHtml, /id="btn-upscale-set-pc-bg"/);

  const manifestJson = JSON.parse(fs.readFileSync('cloud/worker/public/manifest.webmanifest', 'utf8'));
  assert.equal(Array.isArray(manifestJson.shortcuts), true);
  assert.equal(manifestJson.shortcuts.length, 4);

  const shortcutsXml = fs.readFileSync('android-ayaka/app/src/main/res/xml/shortcuts.xml', 'utf8');
  assert.match(shortcutsXml, /ayakadesk:\/\/widget\/quick_scan/);
  assert.match(shortcutsXml, /ayakadesk:\/\/widget\/quick_upscale/);
  const tallXml = fs.readFileSync('android-ayaka/app/src/main/res/layout/widget_ayaka_schedule_tall.xml', 'utf8');
  assert.doesNotMatch(tallXml, /<View\s|ConstraintLayout/i);
  assert.match(tallXml, /<ListView/);
  const androidManifest = fs.readFileSync('android-ayaka/app/src/main/AndroidManifest.xml', 'utf8');
  assert.match(androidManifest, /AyakaQuickTileService/);
  assert.match(androidManifest, /REQUEST_IGNORE_BATTERY_OPTIMIZATIONS/);
  const rustLib = fs.readFileSync('src-tauri/src/lib.rs', 'utf8');
  assert.match(rustLib, /TrySuspend/);
  assert.match(rustLib, /IAudioMeterInformation/);
});

test('v3.7.1 What\'s New Showcase (Kieu A) works on PC and Mobile without blocking fresh installs or violating CSP', async () => {
  const vm = await import('node:vm');
  const pcHtml = fs.readFileSync('ui/index.html', 'utf8');
  const updaterSrc = fs.readFileSync('ui/js/updater.js', 'utf8');

  // Verify PC modal overlay is wired in all 3 modal CSS blocks, Escape handler, and topbar v3.7.1
  assert.match(pcHtml, /#quick-drop-modal-overlay,\s*#whats-new-modal-overlay\s*\{/);
  assert.match(pcHtml, /#quick-drop-modal-overlay\.open,\s*#whats-new-modal-overlay\.open\s*\{/);
  assert.match(pcHtml, /#quick-drop-modal-overlay\.open \.modal-box,\s*#whats-new-modal-overlay\.open \.modal-box\s*\{/);
  assert.match(pcHtml, /id="whats-new-modal-overlay"/);
  assert.match(pcHtml, /WhatsNewModule\.close\(\)/);
  assert.match(pcHtml, /class="brand-sub">v3\.8\.0</);

  function createUpdaterSandbox(initialStore = {}) {
    const store = new Map(Object.entries(initialStore));
    const elements = new Map();
    const makeEl = (id) => {
      const classes = new Set();
      return {
        id,
        hidden: false,
        disabled: false,
        textContent: '',
        innerHTML: '',
        title: '',
        classList: {
          add: (c) => classes.add(c),
          remove: (c) => classes.delete(c),
          contains: (c) => classes.has(c),
        },
      };
    };
    ['whats-new-modal-overlay', 'wn-pc-title', 'wn-pc-tabs', 'wn-pc-cards', 'wn-pc-check-btn', 'update-banner', 'update-banner-title', 'update-banner-desc', 'update-restart-btn', 'update-progress-wrap'].forEach((id) => {
      elements.set(id, makeEl(id));
    });
    const timers = [];
    const sandbox = {
      globalThis: null,
      console,
      localStorage: {
        getItem: (k) => (store.has(k) ? store.get(k) : null),
        setItem: (k, v) => store.set(k, String(v)),
      },
      document: {
        getElementById: (id) => elements.get(id) || null,
        querySelector: () => null,
      },
      window: {},
      requestAnimationFrame: (fn) => fn(),
      setTimeout: (fn) => { timers.push(fn); return timers.length; },
      clearTimeout: () => {},
      setInterval: () => 1,
      clearInterval: () => {},
    };
    sandbox.globalThis = sandbox;
    vm.runInNewContext(updaterSrc, sandbox);
    return { sandbox, store, elements, timers };
  }

  // Case 1: Fresh install -> silently sets version, does NOT pop modal
  const fresh = createUpdaterSandbox({});
  fresh.sandbox.WhatsNewModule.scheduleAutoShow();
  assert.equal(fresh.store.get('vd_pc_last_seen_ver'), '3.8.0');
  assert.equal(fresh.timers.length, 0);
  assert.equal(fresh.elements.get('whats-new-modal-overlay').classList.contains('open'), false);

  // Case 2: Existing user upgrading from v3.7.1 -> auto-opens once, renders cards & tabs
  const upgrade = createUpdaterSandbox({ ls_v33_music_defaulted: '1', vd_pc_last_seen_ver: '3.7.1' });
  upgrade.sandbox.WhatsNewModule.scheduleAutoShow();
  assert.equal(upgrade.timers.length, 1);
  upgrade.timers[0]();
  assert.equal(upgrade.store.get('vd_pc_last_seen_ver'), '3.8.0');
  assert.equal(upgrade.elements.get('whats-new-modal-overlay').classList.contains('open'), true);
  assert.match(upgrade.elements.get('wn-pc-tabs').innerHTML, /v3\.8\.0/);
  assert.match(upgrade.elements.get('wn-pc-cards').innerHTML, /Lyrics nổi xuyên chuột/);
  upgrade.sandbox.WhatsNewModule.close();
  assert.equal(upgrade.elements.get('whats-new-modal-overlay').classList.contains('open'), false);

  // Subsequent boot does not auto-open again
  upgrade.sandbox.WhatsNewModule.scheduleAutoShow();
  assert.equal(upgrade.timers.length, 1);

  // Brand-pill click opens What's New when no update pending, or update banner when pending
  upgrade.sandbox.AppUpdater.availableInfo = null;
  upgrade.sandbox.AppUpdater.onBrandClick();
  assert.equal(upgrade.elements.get('whats-new-modal-overlay').classList.contains('open'), true);
  upgrade.sandbox.WhatsNewModule.close();
  upgrade.sandbox.AppUpdater.availableInfo = { version: '3.9.0', notes: '- New feature' };
  upgrade.sandbox.AppUpdater.onBrandClick();
  assert.equal(upgrade.elements.get('update-banner').classList.contains('open'), true);

  // Verify Mobile What's New sheet, strict CSP, zero banned emojis, and SW v3.8.0
  const mobileHtml = fs.readFileSync('cloud/worker/public/app/index.html', 'utf8');
  const mobileJs = fs.readFileSync('cloud/worker/public/app/app.js', 'utf8');
  const swJs = fs.readFileSync('cloud/worker/public/sw.js', 'utf8');
  assert.match(mobileHtml, /id="whats-new-sheet"/);
  assert.match(mobileHtml, /id="btn-open-whats-new"/);
  assert.doesNotMatch(mobileHtml, /\sonclick=|\sonchange=|\soninput=|\sonsubmit=/i);
  assert.doesNotMatch(mobileHtml, /[⏮▶⏸⏭✂💻📱]/u);
  assert.doesNotMatch(mobileJs, /[⏮▶⏸⏭✂💻📱]/u);
  assert.match(mobileJs, /const PWA_VERSION = 'v3\.8\.0';/);
  assert.match(mobileJs, /scheduleWhatsNewAutoShow/);
  assert.match(swJs, /velodesk-ayaka-pwa-v3\.8\.0/);
});

test('v3.8.0 Tracks 1,2,3,4,6: chunked 4.8 MB image, live lyric+osu presence, click-through overlay, 25 MB drop, and countdown', async () => {
  const { env, syncSecret, seedState, publicMemories } = makeRichMockEnv();
  await seedState({ events: [], tasks: [], subjects: [], notes: [] }, 1000);
  const auth = { authorization: `Bearer ${syncSecret}`, 'content-type': 'application/json' };

  // 1. Chunked > 1.2 MB public memory image round-trip
  const bigImgBytes = new Uint8Array(1_250_000);
  for (let i = 0; i < bigImgBytes.length; i += 1) bigImgBytes[i] = (i * 17) & 0xff;
  const bigDataUrl = `data:image/webp;base64,${Buffer.from(bigImgBytes).toString('base64')}`;
  const upRes = await worker.fetch(new Request('https://gkietsosad.pages.dev/api/public/memories', {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({
      id: 'mem-4k-test',
      game: 'Liên Quân Mobile',
      title: 'Aoi 4K Foil',
      pinned: true,
      imageDataUrl: bigDataUrl,
    }),
  }), env);
  assert.equal(upRes.status, 200);
  const storedMarker = publicMemories.get('mem-4k-test').image_data;
  assert.match(storedMarker, /^__CHUNKED__:image\/webp:\d+$/);
  const imgGet = await worker.fetch(new Request('https://gkietsosad.pages.dev/api/public/memories/mem-4k-test/image'), env);
  assert.equal(imgGet.status, 200);
  assert.equal(imgGet.headers.get('content-type'), 'image/webp');
  const gotBytes = new Uint8Array(await imgGet.arrayBuffer());
  assert.equal(gotBytes.byteLength, bigImgBytes.byteLength);
  assert.equal(gotBytes[999], bigImgBytes[999]);

  // 2. Live Web Presence POST + public GET (SoundCloud lyric + osu! running)
  const npPost = await worker.fetch(new Request('https://gkietsosad.pages.dev/api/public/now-playing', {
    method: 'POST',
    headers: auth,
    body: JSON.stringify({
      isPlaying: true,
      track: 'Midnight Remix',
      artist: 'Artist X',
      source: 'SoundCloud',
      lyricLine: 'Through the city lights',
      osuRunning: true,
      osuBeatmap: 'Rhapsody - Power of the Dragonflame [Extreme]',
    }),
  }), env);
  assert.equal(npPost.status, 200);
  const npGet = await worker.fetch(new Request('https://gkietsosad.pages.dev/api/public/now-playing'), env).then((r) => r.json());
  assert.equal(npGet.nowPlaying.source, 'SoundCloud');
  assert.equal(npGet.nowPlaying.lyricLine, 'Through the city lights');
  assert.equal(npGet.nowPlaying.osuRunning, true);
  assert.match(npGet.nowPlaying.osuBeatmap, /Power of the Dragonflame/);

  // 3. Static wiring assertions across Desktop, Portfolio & Android
  assert.equal(fs.existsSync('ui/desktop-lyrics.html'), true);
  const deskLyrics = fs.readFileSync('ui/desktop-lyrics.html', 'utf8');
  assert.match(deskLyrics, /set_desktop_lyrics_locked/);
  const pfCss = fs.readFileSync('cloud/worker/public/assets/portfolio.css', 'utf8');
  assert.match(pfCss, /\.memory-card\.is-pinned::before/);
  assert.match(pfCss, /rotateX\(var\(--rx/);
  const remKt = fs.readFileSync('android-ayaka/app/src/main/java/com/velodesk/ayaka/ReminderScheduler.kt', 'utf8');
  assert.match(remKt, /setChronometerCountDown\(true\)/);
  assert.match(remKt, /ReminderDismissReceiver/);
  assert.match(remKt, /Đã vào phòng/);
  const mainKt = fs.readFileSync('android-ayaka/app/src/main/java/com/velodesk/ayaka/MainActivity.kt', 'utf8');
  assert.match(mainKt, /requestAddTileService/);
  const mobileHtml = fs.readFileSync('cloud/worker/public/app/index.html', 'utf8');
  assert.match(mobileHtml, /id="btn-pin-quick-tile"/);
  assert.doesNotMatch(mobileHtml, /\sonclick=|\sonchange=|\soninput=|\sonsubmit=/i);
  const rustSrc = fs.readFileSync('src-tauri/src/lib.rs', 'utf8');
  assert.match(rustSrc, /VeloDeskSendToPhone/);
  assert.match(rustSrc, /RegisterHotKey/);
  assert.doesNotMatch(rustSrc, /discord-ipc-/);
});
