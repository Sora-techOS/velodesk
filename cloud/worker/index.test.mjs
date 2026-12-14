import assert from 'node:assert/strict';
import test from 'node:test';
import { testUtils } from './index.mjs';

const course = {
  id: 'course-1',
  name: 'Nhập môn lập trình',
  code: 'IT001',
  links: [{ label: 'NotebookLM', url: 'https://example.com/notebook' }],
};

test('snapshot strips notes and event private notes before cloud storage', () => {
  const snapshot = testUtils.sanitizeSnapshot({
    events: [{
      id: 'event-1',
      title: 'Đi ngủ',
      date: '2026-12-15',
      note: 'private event note',
      source: 'manual',
    }],
    tasks: [{ id: 'task-1', text: 'Nộp bài', privateField: 'not copied' }],
    subjects: [{ ...course, note: 'private course note', location: 'private location' }],
    notes: [{ id: 'note-1', text: 'do not upload' }],
  });

  assert.equal('notes' in snapshot, false);
  assert.equal('note' in snapshot.events[0], false);
  assert.equal('privateField' in snapshot.tasks[0], false);
  assert.equal('note' in snapshot.subjects[0], false);
  assert.equal('location' in snapshot.subjects[0], false);
});

test('snapshot rejects oversized or malformed collections', () => {
  assert.throws(() => testUtils.sanitizeSnapshot({ events: 'not-an-array' }));
  assert.throws(() => testUtils.sanitizeSnapshot({ tasks: Array(1001).fill({ id: 'x' }) }));
  assert.throws(() => testUtils.sanitizeSnapshot({ subjects: [{ name: 'missing id' }] }));
});

test('snapshot retains only safe http and https resource links', () => {
  const [subject] = testUtils.cleanSubjects([{
    ...course,
    links: [
      { label: 'NotebookLM', url: 'https://example.com/notebook' },
      { label: 'local file', url: 'file:///private.txt' },
      { label: 'script', url: 'javascript:alert(1)' },
    ],
  }]);

  assert.deepEqual(subject.links, [{ label: 'NotebookLM', url: 'https://example.com/notebook' }]);
});

test('merge prefers newer records and applies deletion tombstones', () => {
  const merged = testUtils.mergeSnapshots({
    events: [{ id: 'e1', title: 'old', updatedAt: 10 }, { id: 'e2', title: 'delete', updatedAt: 10 }],
    tasks: [{ id: 't1', text: 'cloud task', updatedAt: 20 }],
    subjects: [],
    tombstones: [],
  }, {
    events: [{ id: 'e1', title: 'new', updatedAt: 11 }, { id: 'e2', title: 'stale', updatedAt: 9 }],
    tasks: [{ id: 't1', text: 'stale local task', updatedAt: 19 }],
    subjects: [],
    tombstones: [{ type: 'events', id: 'e2', updatedAt: 12 }],
  });

  assert.deepEqual(merged.events, [{ id: 'e1', title: 'new', updatedAt: 11 }]);
  assert.deepEqual(merged.tasks, [{ id: 't1', text: 'cloud task', updatedAt: 20 }]);
});

test('only allowlisted HTTPS origins and authorization secrets pass checks', () => {
  assert.equal(testUtils.constantTimeEqual('same-secret', 'same-secret'), true);
  assert.equal(testUtils.constantTimeEqual('same-secret', 'other-secret'), false);
  assert.equal(testUtils.constantTimeEqual('short', 'longer'), false);
});

test('encrypted cloud payload does not contain readable schedule or bot data', async () => {
  const state = {
    botToken: '123456:secret_bot_token',
    chatId: '123456789',
    events: [{ title: 'Private class location: A101' }],
  };
  const key = Buffer.alloc(32, 42).toString('base64');
  const sealed = await testUtils.encryptPayload(state, { DATA_ENCRYPTION_KEY: key });

  assert.equal(sealed.ciphertext.includes('Private class location'), false);
  assert.equal(sealed.ciphertext.includes('secret_bot_token'), false);
  assert.deepEqual(await testUtils.decryptPayload(sealed, { DATA_ENCRYPTION_KEY: key }), state);
  await assert.rejects(() => testUtils.decryptPayload(sealed, {
    DATA_ENCRYPTION_KEY: Buffer.alloc(32, 43).toString('base64'),
  }));
});

test('cloud event command keeps Vietnamese date and time input formats', () => {
  const now = new Date('2026-12-15T00:00:00+07:00');
  assert.deepEqual(testUtils.parseEventInput(
    '14/12 22g30 23h00 Ôn bài | Thư viện',
    now
  ), {
    date: '2026-12-14',
    start: '22:30',
    end: '23:00',
    title: 'Ôn bài',
    location: 'Thư viện',
  });
  assert.equal(testUtils.parseEventTime('22:30'), '22:30');
  assert.equal(testUtils.parseEventDate('31/02/2026', now), null);
});

test('today messages greet in Vietnamese and only list matched course resources', () => {
  const state = {
    events: [
      {
        id: 'class',
        date: '2026-12-15',
        title: 'IT001 - Nhập môn lập trình',
        start: '08:00',
        end: '10:00',
        source: 'ics',
        subjectCode: 'IT001',
        subjectName: course.name,
        location: 'A101',
      },
      {
        id: 'personal',
        date: '2026-12-15',
        title: 'Đi ngủ',
        start: '22:00',
        end: '22:30',
        category: 'school',
        source: 'manual',
      },
    ],
    tasks: [{ id: 'task', text: 'Ôn bài', dueDate: '2026-12-15', done: false }],
    subjects: [course],
  };
  const now = new Date('2026-12-15T00:00:00+07:00');
  const messages = testUtils.buildTodayMessages(now, state);

  assert.equal(messages.length, 2);
  assert.match(messages[0], /Sora đâyy, hôm nay là Thứ Ba, ngày 15 tháng 12/);
  assert.match(messages[0], /Đi ngủ/);
  assert.match(messages[1], /Đây là những tài nguyên có thể sử dụng trong ngày hôm nay/);
  assert.match(messages[1], /NotebookLM: https:\/\/example\.com\/notebook/);
  assert.doesNotMatch(messages[1], /Đi ngủ/);
});

test('cloud help explains private-note commands are unavailable in cloud mode', () => {
  assert.match(testUtils.helpMessage(), /\/task <tên task>/);
  assert.match(testUtils.helpMessage(), /không khả dụng trong chế độ cloud/);
});

test('health responses cannot be cached', async () => {
  const { default: worker } = await import('./index.mjs');
  const response = await worker.fetch(new Request('https://worker.example/health'), {});

  assert.equal(response.headers.get('cache-control'), 'no-store');
});

test('browser health requests show the landing page while API checks stay JSON', async () => {
  const { default: worker } = await import('./index.mjs');
  const rootResponse = await worker.fetch(new Request('https://worker.example/'), {});
  const rootHtml = await rootResponse.text();
  assert.equal(rootResponse.status, 200);
  assert.match(rootResponse.headers.get('content-security-policy'), /img-src 'self'/);
  assert.match(rootHtml, /<link rel="icon" type="image\/jpeg" href="\/images\/sora-honda-favicon\.jpg">/);
  assert.match(rootHtml, /Sora Honda · Cloud 24\/7/);
  assert.match(rootHtml, /Sora đang hoạt động/);
  assert.match(rootHtml, /\/images\/sora-honda-main\.jpg/);
  assert.match(rootHtml, /\/images\/sora-honda-detail-01\.jpg/);
  assert.match(rootHtml, /\/images\/sora-honda-detail-02\.jpg/);
  assert.match(rootHtml, /\/images\/sora-honda-detail-03\.jpg/);
  assert.match(rootHtml, /\/images\/sora-honda-detail-04\.jpg/);
  assert.match(rootHtml, /class="status-avatar"/);
  assert.match(rootHtml, /class="button-avatar"/);
  assert.match(rootHtml, /class="sticker sticker-cloud"/);
  assert.match(rootHtml, /class="sticker sticker-sync"/);
  assert.match(rootHtml, /class="sticker sticker-privacy"/);
  assert.equal((rootHtml.match(/class="photo photo-main"/g) || []).length, 1);
  assert.match(rootHtml, /photo-main\{isolation:isolate;width:100%;height:100%;aspect-ratio:auto/);
  assert.match(rootHtml, /photo-main img\{width:100%;height:100%;object-fit:contain/);
  assert.match(rootHtml, /photo-main\{isolation:isolate;width:100%;height:100%;aspect-ratio:auto;border:1px solid #0000000d;background:linear-gradient\(145deg,#fff1e8,#ffe3ec\)/);
  assert.match(rootHtml, /photo-main img\{width:100%;height:100%;object-fit:contain;object-position:center;mix-blend-mode:multiply\}/);
  assert.match(rootHtml, /sticker-sync\{--sticker-angle:-7deg;top:10px;right:10px/);
  assert.match(rootHtml, /animation:slow-float 6s ease-in-out infinite/);
  assert.match(rootHtml, /@keyframes sticker-wiggle/);
  assert.match(rootHtml, /translateY\(-4px\)/);
  assert.match(rootHtml, /prefers-reduced-motion:reduce/);

  const browserResponse = await worker.fetch(new Request('https://worker.example/health', {
    headers: { accept: 'text/html' },
  }), {});
  const html = await browserResponse.text();

  assert.equal(browserResponse.status, 200);
  assert.match(browserResponse.headers.get('content-type'), /text\/html/);
  assert.equal(browserResponse.headers.get('cache-control'), 'no-store');
  assert.match(html, /VeloDesk Cloud/);
  assert.match(html, /Sora đang hoạt động/);

  const apiResponse = await worker.fetch(new Request('https://worker.example/health', {
    headers: { accept: 'application\/json' },
  }), {});
  assert.deepEqual(await apiResponse.json(), { ok: true });
});

test('image requests are served by the Worker static assets binding', async () => {
  const { default: worker } = await import('./index.mjs');
  const imageRequest = new Request('https://worker.example/images/sora-honda-main.jpg');
  const response = await worker.fetch(imageRequest, {
    ASSETS: {
      fetch: async (request) => {
        assert.equal(request.url, imageRequest.url);
        return new Response('image data', { headers: { 'content-type': 'image/jpeg' } });
      },
    },
  });

  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-type'), 'image/jpeg');
  assert.equal(await response.text(), 'image data');
});

test('evening report includes completed tasks and finished events with Sora voice', () => {
  const now = new Date('2026-12-15T23:00:00+07:00');
  const state = {
    events: [{
      id: 'class',
      date: '2026-12-15',
      title: 'Nhập môn lập trình',
      start: '08:00',
      end: '10:00',
      location: 'A101',
    }],
    tasks: [{ id: 'task', text: 'Ôn bài', done: true, completedAt: now.getTime() - 60000 }],
    subjects: [],
  };
  const digest = testUtils.buildEveningDigest(now, state);

  assert.match(digest, /Hôm nay anh đã làm xong 1 việc/);
  assert.match(digest, /Có 1 lịch đã hoàn thành hôm nay/);
  assert.match(digest, /Chúc anh ngủ ngon/);
});
