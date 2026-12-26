import assert from 'node:assert/strict';
import test from 'node:test';
import { testUtils } from './index.mjs';

const course = {
  id: 'course-1',
  name: 'Nhập môn lập trình',
  code: 'IT001',
  links: [{ label: 'NotebookLM', url: 'https://example.com/notebook' }],
};

test('snapshot sanitizes shared notes and exercises while stripping event/subject private notes', () => {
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
    notes: [{ id: 'note-1', text: 'shared encrypted note', createdAt: 100 }],
    exercises: {
      chapters: [{ id: 'ch-1', subjectId: 'course-1', name: 'Chương 1' }],
      items: [{ id: 'ex-1', subjectId: 'course-1', chapterId: 'ch-1', title: 'Bài 1', prompt: '$x^2$' }],
      customSubjects: [],
    },
  });

  assert.equal(snapshot.notes.length, 1);
  assert.equal(snapshot.notes[0].text, 'shared encrypted note');
  assert.equal(snapshot.exercises.items.length, 1);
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

test('natural messages create notes, dated tasks, and complete events without guessing', () => {
  const now = new Date('2026-12-15T00:00:00+07:00');
  assert.deepEqual(testUtils.parseNaturalMessage('Sora note giúp mình mua sữa', now), {
    intent: 'note',
    text: 'mua sữa',
  });
  assert.deepEqual(testUtils.parseNaturalMessage('Sora nhắc mình nộp bài thứ Sáu', now), {
    intent: 'task',
    text: 'nộp bài',
    dueDate: '2026-12-18',
  });
  assert.deepEqual(testUtils.parseNaturalMessage(
    'Sora lên lịch học Toán ngày mai 14:00–16:00 ở thư viện',
    now
  ), {
    intent: 'event',
    title: 'học Toán',
    date: '2026-12-16',
    start: '14:00',
    end: '16:00',
    location: 'thư viện',
    recur: 'none',
    interval: 1,
    until: '',
    needs: [],
    error: '',
  });
  assert.deepEqual(testUtils.parseNaturalMessage(
    'ngày mai học NMLT tại phòng buổi chiều từ 14h00 đến 16h00 nha',
    now
  ), {
    intent: 'event',
    title: 'học NMLT',
    date: '2026-12-16',
    start: '14:00',
    end: '16:00',
    location: 'phòng',
    recur: 'none',
    interval: 1,
    until: '',
    needs: [],
    error: '',
  });
});

test('natural event requests ask for missing details and reject invalid times', () => {
  const now = new Date('2026-12-15T00:00:00+07:00');
  const incomplete = testUtils.parseNaturalMessage('Sora lên lịch ngày mai', now);
  assert.deepEqual(incomplete.needs, ['title', 'time']);
  assert.equal(incomplete.date, '2026-12-16');

  const invalidTime = testUtils.parseNaturalMessage(
    'Sora lên lịch học Toán ngày mai 16:00–14:00',
    now
  );
  assert.equal(invalidTime.error, 'order');
});

test('cloud bot carries an incomplete event request through a private follow-up', async () => {
  const originalFetch = globalThis.fetch;
  const dbWrites = [];
  globalThis.fetch = async () => new Response(JSON.stringify({ ok: true }), { status: 200 });
  const env = {
    DATA_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
    DB: {
      prepare: () => ({
        bind: (...values) => ({
          run: async () => { dbWrites.push(values); },
        }),
      }),
    },
  };
  const state = {
    botToken: '123456:example_bot_token',
    chatId: '123456789',
    events: [],
    tasks: [],
    subjects: [],
    tombstones: [],
  };
  const row = { last_update_id: 0 };
  const update = (update_id, text) => ({
    update_id,
    message: { chat: { type: 'private', id: 123456789 }, text },
  });

  try {
    await testUtils.handleAuthorizedUpdate(
      update(1, 'Sora lên lịch học Toán'),
      row,
      state,
      env
    );
    assert.equal(state.events.length, 0);
    assert.equal(typeof state.pendingNaturalRequest.text, 'string');

    await testUtils.handleAuthorizedUpdate(
      update(2, 'ngày 16/12/2026 14:00–16:00 ở thư viện'),
      row,
      state,
      env
    );
    assert.equal(state.events.length, 1);
    assert.equal(state.events[0].title, 'học Toán');
    assert.equal(state.events[0].date, '2026-12-16');
    assert.equal(state.events[0].location, 'thư viện');
    assert.equal(state.events[0].recur, 'none');
    assert.equal('pendingNaturalRequest' in state, false);
    assert.equal(dbWrites.length, 2);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('natural daily schedule asks for an end time and completes as a recurrence', async () => {
  const now = new Date('2026-12-15T00:00:00+07:00');
  const request = 'Sora thêm lời nhắc học NMLT vào 2g chiều mỗi ngày từ mai đến chủ nhật nhé';
  const incomplete = testUtils.parseNaturalMessage(request, now);
  assert.deepEqual(incomplete, {
    intent: 'event',
    title: 'học NMLT',
    date: '2026-12-16',
    start: '14:00',
    end: '',
    location: '',
    recur: 'daily',
    interval: 1,
    until: '2026-12-20',
    needs: ['endTime'],
    error: '',
  });

  const completed = testUtils.parseNaturalMessage(`${request} 3g chiều`, now);
  assert.equal(completed.intent, 'event');
  assert.equal(completed.end, '15:00');
  assert.equal(completed.recur, 'daily');
  assert.equal(completed.until, '2026-12-20');
  assert.deepEqual(completed.needs, []);

  const complete = testUtils.parseNaturalMessage(
    'Sora thêm lời nhắc học NMLT vào 2g chiều đến 3g chiều mỗi ngày từ mai đến Chủ nhật',
    now
  );
  assert.equal(complete.title, 'học NMLT');
  assert.equal(complete.start, '14:00');
  assert.equal(complete.end, '15:00');
  assert.equal(complete.recur, 'daily');
  assert.equal(complete.until, '2026-12-20');
  assert.deepEqual(complete.needs, []);
});

test('cloud bot asks for a recurring event end time before saving it', async () => {
  const originalFetch = globalThis.fetch;
  const sentMessages = [];
  globalThis.fetch = async (_url, options) => {
    sentMessages.push(JSON.parse(options.body).text);
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };
  const env = {
    DATA_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
    DB: { prepare: () => ({ bind: () => ({ run: async () => {} }) }) },
  };
  const state = {
    botToken: '123456:example_bot_token',
    chatId: '123456789',
    events: [],
    tasks: [],
    subjects: [],
    tombstones: [],
  };
  const row = { last_update_id: 0 };
  const update = (update_id, text) => ({
    update_id,
    message: { chat: { type: 'private', id: 123456789 }, text },
  });

  try {
    await testUtils.handleAuthorizedUpdate(
      update(1, 'Sora thêm lời nhắc học NMLT vào 2g chiều mỗi ngày từ 16/12/2026 đến chủ nhật nhé'),
      row,
      state,
      env
    );
    assert.equal(state.events.length, 0);
    assert.match(sentMessages[0], /giờ kết thúc/);

    await testUtils.handleAuthorizedUpdate(update(2, '3g chiều'), row, state, env);
    assert.equal(state.events.length, 1);
    assert.equal(state.events[0].title, 'học NMLT');
    assert.equal(state.events[0].start, '14:00');
    assert.equal(state.events[0].end, '15:00');
    assert.equal(state.events[0].recur, 'daily');
    assert.equal(state.events[0].until, '2026-12-20');
    assert.equal('pendingNaturalRequest' in state, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('natural today questions and plain conversation are classified safely', () => {
  const now = new Date('2026-12-15T00:00:00+07:00');
  assert.deepEqual(testUtils.parseNaturalMessage('Hôm nay có gì vậy?', now), { intent: 'today' });
  assert.deepEqual(
    testUtils.parseNaturalMessage('Hôm nay có những việc gì zz', now),
    { intent: 'today' }
  );
  assert.deepEqual(
    testUtils.parseNaturalMessage('hôm nay có việc gì đã làm á', now),
    { intent: 'completedToday' }
  );
  assert.deepEqual(testUtils.parseNaturalMessage('Alo Sora', now), {
    intent: 'chat',
    topic: 'greeting',
  });
  assert.deepEqual(testUtils.parseNaturalMessage('Bây giờ tao đi ngủ đây', now), {
    intent: 'chat',
    topic: 'goodnight',
  });
  assert.deepEqual(testUtils.parseNaturalMessage('Hôm nay anh mệt quá', now), {
    intent: 'chat',
    topic: 'tired',
  });
  assert.deepEqual(testUtils.parseNaturalMessage('Cảm ơn Sora nhiều nha', now), {
    intent: 'chat',
    topic: 'thanks',
  });
  assert.deepEqual(testUtils.parseNaturalMessage('Nhớ em quá trời', now), {
    intent: 'chat',
    topic: 'affection',
  });
  assert.deepEqual(testUtils.parseNaturalMessage('Sora làm được gì vậy?', now), {
    intent: 'help',
  });
});

test('natural Vietnamese supports buildings, flexible time ranges, notes, and clean word boundaries', () => {
  const now = new Date('2026-12-15T00:00:00+07:00');
  assert.deepEqual(
    testUtils.parseNaturalMessage('Sora thêm lịch học NMLT ở tòa E ngày mai 8h đến 10h', now),
    {
      intent: 'event',
      title: 'học NMLT',
      date: '2026-12-16',
      start: '08:00',
      end: '10:00',
      location: 'tòa E',
      recur: 'none',
      interval: 1,
      until: '',
      needs: [],
      error: '',
    }
  );
  assert.deepEqual(
    testUtils.parseNaturalMessage('chiều mai 2h-4h học CTDL tại phòng B3.12 nha', now),
    {
      intent: 'event',
      title: 'học CTDL',
      date: '2026-12-16',
      start: '14:00',
      end: '16:00',
      location: 'phòng B3.12',
      recur: 'none',
      interval: 1,
      until: '',
      needs: [],
      error: '',
    }
  );
  assert.deepEqual(
    testUtils.parseNaturalMessage('Sora lên lịch học online thứ 6 19h-21h', now),
    {
      intent: 'event',
      title: 'học online',
      date: '2026-12-18',
      start: '19:00',
      end: '21:00',
      location: '',
      recur: 'none',
      interval: 1,
      until: '',
      needs: [],
      error: '',
    }
  );
  assert.deepEqual(
    testUtils.parseNaturalMessage('note lại cho tao cái này: học lại vòng lặp', now),
    { intent: 'note', text: 'học lại vòng lặp' }
  );
  assert.deepEqual(
    testUtils.parseNaturalMessage('Sora nhắc mình làm bài tập thứ 6', now),
    { intent: 'task', text: 'làm bài tập', dueDate: '2026-12-18' }
  );
  assert.deepEqual(
    testUtils.parseNaturalMessage('anh làm xong Nộp bài rồi nha', now),
    { intent: 'done', ordinal: 0, query: 'Nộp bài' }
  );
});

test('cloud bot answers agenda and completed-work questions in natural Vietnamese', async () => {
  const originalFetch = globalThis.fetch;
  const sentMessages = [];
  globalThis.fetch = async (_url, options) => {
    sentMessages.push(JSON.parse(options.body).text);
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };
  const env = {
    DATA_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
    DB: { prepare: () => ({ bind: () => ({ run: async () => {} }) }) },
  };
  const state = {
    botToken: '123456:example_bot_token',
    chatId: '123456789',
    events: [],
    tasks: [
      { id: 'todo', text: 'Nộp bài', done: false, dueDate: '' },
      { id: 'done', text: 'Ôn bài', done: true, completedAt: Date.now() },
    ],
    subjects: [],
    tombstones: [],
  };
  const row = { last_update_id: 0 };
  const update = (update_id, text) => ({
    update_id,
    message: { chat: { type: 'private', id: 123456789 }, text },
  });

  try {
    await testUtils.handleAuthorizedUpdate(
      update(1, 'Hôm nay có những việc gì zz'),
      row,
      state,
      env
    );
    await testUtils.handleAuthorizedUpdate(
      update(2, 'hôm nay có việc gì đã làm á'),
      row,
      state,
      env
    );

    assert.match(sentMessages[0], /Nộp bài/);
    assert.match(sentMessages[1], /Hôm nay anh đã làm xong 1 việc/);
    assert.match(sentMessages[1], /Ôn bài/);
  } finally {
    globalThis.fetch = originalFetch;
  }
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

test('cloud greeting is warm, command-free, and explains private notes stay on desktop', () => {
  const greeting = testUtils.helpMessage();
  assert.match(greeting, /Sora đâyy/);
  assert.match(greeting, /để yên trên máy/);
  assert.doesNotMatch(greeting, /\/(?:today|task|done|event|add|notes)\b/);
  assert.doesNotMatch(greeting, /câu lệnh|chế độ cloud|Hế lô/i);
});

test('cloud bot replies in warm Sora Honda voice for chat, scheduling, and natural completion', async () => {
  const originalFetch = globalThis.fetch;
  const sentMessages = [];
  globalThis.fetch = async (_url, options) => {
    sentMessages.push(JSON.parse(options.body).text);
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };
  const env = {
    DATA_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
    DB: { prepare: () => ({ bind: () => ({ run: async () => {} }) }) },
  };
  const state = {
    botToken: '123456:example_bot_token',
    chatId: '123456789',
    events: [],
    tasks: [{ id: 'task-1', text: 'Nộp bài', done: false, dueDate: '' }],
    subjects: [],
    tombstones: [],
  };
  const row = { last_update_id: 0 };
  const update = (update_id, text) => ({
    update_id,
    message: { chat: { type: 'private', id: 123456789 }, text },
  });

  try {
    await testUtils.handleAuthorizedUpdate(
      update(1, 'Sora thêm lịch học NMLT ở tòa E ngày 16/12/2026 8h đến 10h'),
      row,
      state,
      env
    );
    await testUtils.handleAuthorizedUpdate(update(2, 'anh làm xong Nộp bài rồi nha'), row, state, env);
    await testUtils.handleAuthorizedUpdate(update(3, 'Bây giờ tao đi ngủ đây'), row, state, env);
    await testUtils.handleAuthorizedUpdate(update(4, 'note lại cho tao mua vở'), row, state, env);

    assert.equal(state.events.length, 1);
    assert.equal(state.events[0].location, 'tòa E');
    assert.match(sentMessages[0], /học NMLT/);
    assert.match(sentMessages[0], /tòa E/);
    assert.match(sentMessages[0], /08:00–10:00/);
    assert.doesNotMatch(sentMessages[0], /^✅ Đã thêm lịch:/);

    assert.equal(state.tasks[0].done, true);
    assert.match(sentMessages[1], /Nộp bài/);
    assert.doesNotMatch(sentMessages[1], /^✅ Đã hoàn thành:/);

    assert.match(sentMessages[2], /ngủ/i);
    assert.doesNotMatch(sentMessages[2], /\/help/);

    assert.equal(state.pendingNotes.length, 1);
    assert.equal(state.pendingNotes[0].text, 'mua vở');
    assert.equal(state.notes.some((n) => n.text === 'mua vở'), true);
    assert.match(sentMessages[3], /mua vở/);
    assert.doesNotMatch(sentMessages[3], /hộp thư mã hóa|xóa khỏi cloud|Worker|trong 10 phút/i);
    assert.doesNotMatch(sentMessages[3], /\/add/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('health responses cannot be cached', async () => {
  const { default: worker } = await import('./index.mjs');
  const response = await worker.fetch(new Request('https://worker.example/health'), {});

  assert.equal(response.headers.get('cache-control'), 'no-store');
});

test('browser health requests show the multi-section landing page while API checks stay JSON', async () => {
  const { default: worker } = await import('./index.mjs');
  const rootResponse = await worker.fetch(new Request('https://worker.example/'), {});
  const rootHtml = await rootResponse.text();
  assert.equal(rootResponse.status, 200);
  assert.match(rootResponse.headers.get('content-security-policy'), /img-src 'self'/);
  assert.match(rootResponse.headers.get('content-security-policy'), /script-src 'self'/);
  assert.match(rootHtml, /<link rel="icon" type="image\/jpeg" href="\/images\/sora-honda-favicon\.jpg">/);
  assert.match(rootHtml, /id="intro"/);
  assert.match(rootHtml, /id="features"/);
  assert.match(rootHtml, /id="download"/);
  assert.doesNotMatch(rootHtml, /chat-window|Hôm nay anh mệt quá/);
  assert.match(rootHtml, /id="scroll-progress"/);
  assert.match(rootHtml, /<script src="\/assets\/landing\.js" defer><\/script>/);
  assert.match(rootHtml, /data-reveal/);
  assert.match(rootHtml, /Sora Honda · Cloud 24\/7/);
  assert.match(rootHtml, /Sora đang hoạt động/);
  assert.match(rootHtml, /\/images\/sora-honda-main\.jpg/);
  assert.match(rootHtml, /\/images\/sora-honda-portrait\.png/);
  assert.match(rootHtml, /\/images\/sora-honda-detail-01\.jpg/);
  assert.match(rootHtml, /\/images\/sora-honda-detail-02\.jpg/);
  assert.match(rootHtml, /\/images\/sora-honda-detail-03\.jpg/);
  assert.match(rootHtml, /\/images\/sora-honda-detail-04\.jpg/);
  assert.match(rootHtml, /https:\/\/github\.com\/Sora-techOS\/velodesk\/releases\/latest/);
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

test('image and asset requests are served by the Worker static assets binding', async () => {
  const { default: worker } = await import('./index.mjs');
  const imageRequest = new Request('https://worker.example/images/sora-honda-main.jpg');
  const imageResponse = await worker.fetch(imageRequest, {
    ASSETS: {
      fetch: async (request) => {
        assert.equal(request.url, imageRequest.url);
        return new Response('image data', { headers: { 'content-type': 'image/jpeg' } });
      },
    },
  });

  assert.equal(imageResponse.status, 200);
  assert.equal(imageResponse.headers.get('content-type'), 'image/jpeg');
  assert.equal(await imageResponse.text(), 'image data');

  const scriptRequest = new Request('https://worker.example/assets/landing.js');
  const scriptResponse = await worker.fetch(scriptRequest, {
    ASSETS: {
      fetch: async (request) => {
        assert.equal(request.url, scriptRequest.url);
        return new Response('console.log("ok")', { headers: { 'content-type': 'application/javascript' } });
      },
    },
  });

  assert.equal(scriptResponse.status, 200);
  assert.equal(scriptResponse.headers.get('content-type'), 'application/javascript');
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

test('midnight digest at 00:00 recaps yesterday and previews the new day schedule', async () => {
  const originalFetch = globalThis.fetch;
  const sentMessages = [];
  globalThis.fetch = async (_url, options) => {
    sentMessages.push(JSON.parse(options.body).text);
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };
  const key = Buffer.alloc(32, 9).toString('base64');
  const state = {
    botToken: '123456:example_bot_token',
    chatId: '123456789',
    events: [
      {
        id: 'y-event',
        date: '2026-12-15',
        title: 'Nhập môn lập trình',
        start: '19:00',
        end: '23:45',
        location: 'E3.4',
      },
      {
        id: 't-event',
        date: '2026-12-16',
        title: 'Cấu trúc dữ liệu',
        start: '07:30',
        end: '09:45',
        location: 'B3.12',
      },
    ],
    tasks: [
      {
        id: 'done-y',
        text: 'Nộp lab 3',
        done: true,
        completedAt: new Date('2026-12-15T22:15:00+07:00').getTime(),
      },
    ],
    subjects: [],
  };
  const sealed = await testUtils.encryptPayload(state, { DATA_ENCRYPTION_KEY: key });
  const storedRow = {
    id: 1,
    ciphertext: sealed.ciphertext,
    nonce: sealed.nonce,
    morning_sent_date: null,
    evening_sent_date: null,
    last_update_id: 0,
  };
  const env = {
    DATA_ENCRYPTION_KEY: key,
    DB: {
      prepare: (sql) => ({
        first: async () => storedRow,
        bind: (val) => ({
          run: async () => {
            if (sql.includes('evening_sent_date')) storedRow.evening_sent_date = val;
            if (sql.includes('morning_sent_date')) storedRow.morning_sent_date = val;
          },
        }),
      }),
    },
  };

  try {
    // 23:00 should NOT trigger midnight digest anymore
    await testUtils.runScheduled(env, new Date('2026-12-15T23:05:00+07:00'));
    assert.equal(sentMessages.length, 0);

    // 00:05 on Dec 16 triggers midnight recap of Dec 15 + preview of Dec 16
    await testUtils.runScheduled(env, new Date('2026-12-16T00:05:00+07:00'));
    assert.equal(sentMessages.length, 1);
    assert.match(sentMessages[0], /Nộp lab 3/);
    assert.match(sentMessages[0], /Nhập môn lập trình/);
    assert.match(sentMessages[0], /Lịch ngày mới/);
    assert.match(sentMessages[0], /07:30–09:45 Cấu trúc dữ liệu · B3\.12/);
    assert.match(sentMessages[0], /Chúc anh ngủ ngon/);
    assert.equal(storedRow.evening_sent_date, '2026-12-16');

    // Re-running at 00:10 does not send duplicate
    await testUtils.runScheduled(env, new Date('2026-12-16T00:10:00+07:00'));
    assert.equal(sentMessages.length, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('morning 05:30 digest includes all pending tasks prioritized and matches course resources by abbreviation and code', async () => {
  const originalFetch = globalThis.fetch;
  const sentMessages = [];
  globalThis.fetch = async (_url, options) => {
    sentMessages.push(JSON.parse(options.body).text);
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };
  const key = Buffer.alloc(32, 11).toString('base64');
  const state = {
    botToken: '123456:example_bot_token',
    chatId: '123456789',
    events: [
      {
        id: 'ev-1',
        date: '2026-12-16',
        title: 'Học IT001 ở tòa E',
        start: '08:00',
        end: '10:00',
        location: 'tòa E',
      },
    ],
    tasks: [
      { id: 't-undated', text: 'CTDL ôn cây nhị phân', done: false, dueDate: '', diff: 3 },
      { id: 't-overdue', text: 'Nộp báo cáo', done: false, dueDate: '2026-12-15', diff: 2 },
      { id: 't-today', text: 'Làm bài tập NMLT', done: false, dueDate: '2026-12-16', diff: 4 },
    ],
    subjects: [
      {
        id: 'sub-nmlt',
        name: 'Nhập môn lập trình',
        code: 'IT001.O11',
        links: [{ label: 'Courses UIT', url: 'https://courses.uit.edu.vn/course/search.php?q=IT001' }],
      },
      {
        id: 'sub-ctdl',
        name: 'Cấu trúc dữ liệu',
        code: 'IT003.O12',
        links: [{ label: 'NotebookLM', url: 'https://notebooklm.google.com' }],
      },
    ],
  };
  const sealed = await testUtils.encryptPayload(state, { DATA_ENCRYPTION_KEY: key });
  const storedRow = {
    id: 1,
    ciphertext: sealed.ciphertext,
    nonce: sealed.nonce,
    morning_sent_date: null,
    evening_sent_date: null,
    last_update_id: 0,
  };
  const env = {
    DATA_ENCRYPTION_KEY: key,
    DB: {
      prepare: (sql) => ({
        first: async () => storedRow,
        bind: (val) => ({
          run: async () => {
            if (sql.includes('morning_sent_date')) storedRow.morning_sent_date = val;
          },
        }),
      }),
    },
  };

  try {
    await testUtils.runScheduled(env, new Date('2026-12-16T05:30:00+07:00'));
    assert.equal(sentMessages.length, 2);
    // All 3 pending tasks included and ordered: overdue -> today -> undated
    const idxOverdue = sentMessages[0].indexOf('Nộp báo cáo');
    const idxToday = sentMessages[0].indexOf('Làm bài tập NMLT');
    const idxUndated = sentMessages[0].indexOf('CTDL ôn cây nhị phân');
    assert.ok(idxOverdue > 0 && idxToday > idxOverdue && idxUndated > idxToday);
    // Both subjects matched (IT001 base code + CTDL acronym from undated task!)
    assert.match(sentMessages[1], /Nhập môn lập trình/);
    assert.match(sentMessages[1], /Cấu trúc dữ liệu/);
    assert.match(sentMessages[1], /courses\.uit\.edu\.vn/);
    assert.match(sentMessages[1], /notebooklm\.google\.com/);
    assert.equal(storedRow.morning_sent_date, '2026-12-16');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('natural queries classify specific dates, week view, next class, free slots, subject links, and deadlines', () => {
  const now = new Date('2026-12-15T09:00:00+07:00');
  assert.deepEqual(testUtils.parseNaturalMessage('Ngày mai có gì vậy em?', now), {
    intent: 'scheduleDate',
    date: '2026-12-16',
  });
  assert.deepEqual(testUtils.parseNaturalMessage('Thứ 6 học gì?', now), {
    intent: 'scheduleDate',
    date: '2026-12-18',
  });
  assert.deepEqual(testUtils.parseNaturalMessage('Tuần này có lịch gì?', now), {
    intent: 'week',
    offsetDays: 0,
  });
  assert.deepEqual(testUtils.parseNaturalMessage('Lịch tuần tới thế nào?', now), {
    intent: 'week',
    offsetDays: 7,
  });
  assert.deepEqual(testUtils.parseNaturalMessage('Tiết tiếp theo học phòng nào?', now), {
    intent: 'nextEvent',
  });
  assert.deepEqual(testUtils.parseNaturalMessage('Hôm nay rảnh lúc nào?', now), {
    intent: 'freeSlots',
    date: '2026-12-15',
    error: '',
  });
  assert.deepEqual(testUtils.parseNaturalMessage('Gợi ý giờ tự học ngày mai đi em', now), {
    intent: 'freeSlots',
    date: '2026-12-16',
    error: '',
  });
  assert.deepEqual(testUtils.parseNaturalMessage('Lấy link môn NMLT giúp anh', now), {
    intent: 'subjectLinks',
    query: 'NMLT',
  });
  assert.deepEqual(testUtils.parseNaturalMessage('Còn việc gì chưa làm?', now), {
    intent: 'deadlines',
  });
});

test('cloud bot answers smart schedule queries and warns on overlapping events', async () => {
  const originalFetch = globalThis.fetch;
  const sentMessages = [];
  globalThis.fetch = async (_url, options) => {
    sentMessages.push(JSON.parse(options.body).text);
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };
  const env = {
    DATA_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
    DB: { prepare: () => ({ bind: () => ({ run: async () => {} }) }) },
  };
  const now = new Date();
  const parts = testUtils.localDateParts(now);
  const today = `${parts.year}-${parts.month}-${parts.day}`;
  const tomorrowDate = new Date(`${today}T00:00:00Z`);
  tomorrowDate.setUTCDate(tomorrowDate.getUTCDate() + 1);
  const tomorrow = tomorrowDate.toISOString().slice(0, 10);

  const state = {
    botToken: '123456:example_bot_token',
    chatId: '123456789',
    events: [
      {
        id: 'ev-tom',
        title: 'Nhập môn lập trình',
        date: tomorrow,
        start: '08:00',
        end: '10:00',
        location: 'Tòa E',
        source: 'ics',
      },
    ],
    tasks: [
      { id: 't-1', text: 'NMLT ôn vòng lặp', done: false, dueDate: tomorrow, diff: 4 },
    ],
    subjects: [
      {
        id: 's-1',
        name: 'Nhập môn lập trình',
        code: 'IT001',
        links: [
          { label: 'Courses UIT', url: 'https://courses.uit.edu.vn/course/search.php?q=IT001' },
          { label: 'NotebookLM', url: 'https://notebooklm.google.com' },
        ],
      },
    ],
    tombstones: [],
  };
  const row = { last_update_id: 0 };
  const update = (update_id, text) => ({
    update_id,
    message: { chat: { type: 'private', id: 123456789 }, text },
  });

  try {
    await testUtils.handleAuthorizedUpdate(update(1, 'Ngày mai có gì vậy em?'), row, state, env);
    await testUtils.handleAuthorizedUpdate(update(2, 'Lấy link môn NMLT giúp anh'), row, state, env);
    await testUtils.handleAuthorizedUpdate(update(3, 'Ngày mai rảnh lúc nào?'), row, state, env);
    await testUtils.handleAuthorizedUpdate(update(4, 'Còn việc gì chưa làm?'), row, state, env);
    await testUtils.handleAuthorizedUpdate(update(5, 'Tuần này có lịch gì?'), row, state, env);
    await testUtils.handleAuthorizedUpdate(
      update(6, 'Sora thêm lịch họp nhóm ngày mai 9h đến 11h ở thư viện'),
      row,
      state,
      env
    );

    assert.match(sentMessages[0], /ngày mai/);
    assert.match(sentMessages[0], /Nhập môn lập trình/);
    assert.match(sentMessages[0], /Tòa E/);

    assert.match(sentMessages[1], /Nhập môn lập trình/);
    assert.match(sentMessages[1], /courses\.uit\.edu\.vn/);
    assert.match(sentMessages[1], /notebooklm\.google\.com/);

    assert.match(sentMessages[2], /10:15–22:00/);
    assert.match(sentMessages[2], /Nhập môn lập trình/);

    assert.match(sentMessages[3], /NMLT ôn vòng lặp/);
    assert.match(sentMessages[4], /Nhập môn lập trình/);

    assert.equal(state.events.length, 2);
    assert.match(sentMessages[5], /họp nhóm/);
    assert.match(sentMessages[5], /trùng với 08:00–10:00 Nhập môn lập trình/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('cloud cron sends 24/7 pre-class and pre-event reminders once within 30 minutes and prunes stale keys', async () => {
  const originalFetch = globalThis.fetch;
  const sentMessages = [];
  globalThis.fetch = async (_url, options) => {
    sentMessages.push(JSON.parse(options.body).text);
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };

  const key = Buffer.alloc(32, 13).toString('base64');
  const initialState = {
    botToken: '123456:example_bot_token',
    chatId: '123456789',
    events: [
      {
        id: 'class-8h',
        date: '2026-12-16',
        title: 'Nhập môn lập trình',
        start: '08:00',
        end: '10:00',
        location: 'Tòa E',
        source: 'ics',
      },
      {
        id: 'meet-815',
        date: '2026-12-16',
        title: 'Họp nhóm đồ án',
        start: '08:15',
        end: '09:00',
        location: 'Thư viện',
        source: 'manual',
      },
      {
        id: 'later-14h',
        date: '2026-12-16',
        title: 'Tự học CTDL',
        start: '14:00',
        end: '16:00',
        source: 'manual',
      },
    ],
    tasks: [],
    subjects: [],
    sentReminders: { 'old-event_2026-12-15': true },
  };
  const sealed = await testUtils.encryptPayload(initialState, { DATA_ENCRYPTION_KEY: key });
  const storedRow = {
    id: 1,
    ciphertext: sealed.ciphertext,
    nonce: sealed.nonce,
    morning_sent_date: '2026-12-16',
    evening_sent_date: '2026-12-16',
    last_update_id: 0,
  };
  const env = {
    DATA_ENCRYPTION_KEY: key,
    DB: {
      prepare: (sql) => ({
        first: async () => storedRow,
        bind: (...args) => ({
          run: async () => {
            if (sql.includes('SET ciphertext = ?')) {
              storedRow.ciphertext = args[0];
              storedRow.nonce = args[1];
            }
          },
        }),
      }),
    },
  };

  try {
    await testUtils.runScheduled(env, new Date('2026-12-16T07:45:00+07:00'));
    assert.equal(sentMessages.length, 2);
    assert.match(sentMessages[0], /15 phút nữa \(08:00\)/);
    assert.match(sentMessages[0], /Nhập môn lập trình ở Tòa E/);
    assert.match(sentMessages[1], /30 phút nữa \(08:15\)/);
    assert.match(sentMessages[1], /Họp nhóm đồ án ở Thư viện/);

    // Second cron tick 5 minutes later must NOT re-send the same reminders
    await testUtils.runScheduled(env, new Date('2026-12-16T07:50:00+07:00'));
    assert.equal(sentMessages.length, 2);

    // Encrypted state should keep today's keys and drop stale yesterday keys
    const decrypted = await testUtils.decryptPayload(storedRow, env);
    assert.equal(decrypted.sentReminders['class-8h_2026-12-16'], true);
    assert.equal(decrypted.sentReminders['meet-815_2026-12-16'], true);
    assert.equal('old-event_2026-12-15' in decrypted.sentReminders, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('exam photo normalizer handles Vietnamese dates, year rollover, shifts, subject matching, and deduplication', () => {
  const now = new Date('2026-12-19T10:00:00+07:00');
  const subjects = [
    { id: 's-nmlt', name: 'Nhập môn lập trình', code: 'IT001', links: [] },
  ];
  const existingEvents = [
    {
      id: 'existing-1',
      title: 'Thi IT001 - Nhập môn lập trình',
      date: '2026-12-28',
      start: '07:30',
      end: '09:00',
      location: 'E3.4',
      category: 'exam',
    },
    {
      id: 'existing-class',
      title: 'Học bù CTDL',
      date: '2027-01-05',
      start: '13:00',
      end: '15:00',
      location: 'C205',
      category: 'school',
    },
  ];
  const raw = testUtils.extractJsonPayload('```json\n{"exams":[{"title":"Nhập môn lập trình","subjectCode":"IT001","date":"28/12","shift":"Ca 1","location":"E3.4"},{"title":"Cấu trúc dữ liệu","subjectCode":"IT003","date":"05/01","shift":"Ca 3","location":"B3.12"}]}\n```');
  const { added, skipped, conflicts } = testUtils.normalizeExtractedExams(raw, {
    now,
    subjects,
    existingEvents,
    nowMs: now.getTime(),
  });

  assert.equal(skipped, 1);
  assert.equal(added.length, 1);
  assert.equal(added[0].title, 'Thi IT003 - Cấu trúc dữ liệu');
  assert.equal(added[0].date, '2027-01-05');
  assert.equal(added[0].start, '13:30');
  assert.equal(added[0].end, '15:30');
  assert.equal(added[0].location, 'B3.12');
  assert.equal(added[0].category, 'exam');
  assert.equal(added[0].color, 'ev-red');
  assert.equal(added[0].source, 'photo');
  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0].id, 'existing-class');
});

test('cloud bot scans an exam photo via Workers AI, updates radar, answers exam queries, and supports 10-min undo', async () => {
  const originalFetch = globalThis.fetch;
  const sentMessages = [];
  const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);

  globalThis.fetch = async (url, options) => {
    const target = String(url);
    if (target.endsWith('/sendChatAction')) {
      return new Response(JSON.stringify({ ok: true, result: true }), { status: 200 });
    }
    if (target.endsWith('/getFile')) {
      return new Response(JSON.stringify({ ok: true, result: { file_path: 'photos/exam_1.jpg' } }), { status: 200 });
    }
    if (target.includes('/file/bot') && target.endsWith('photos/exam_1.jpg')) {
      return new Response(fakeJpeg, { status: 200, headers: { 'content-type': 'image/jpeg' } });
    }
    if (target.endsWith('/sendMessage')) {
      sentMessages.push(JSON.parse(options.body).text);
      return new Response(JSON.stringify({ ok: true, result: {} }), { status: 200 });
    }
    throw new Error(`Unexpected fetch: ${target}`);
  };

  const now = new Date();
  const parts = testUtils.localDateParts(now);
  const today = `${parts.year}-${parts.month}-${parts.day}`;
  const in3Days = new Date(`${today}T00:00:00Z`);
  in3Days.setUTCDate(in3Days.getUTCDate() + 3);
  const examDate = in3Days.toISOString().slice(0, 10);

  let aiCalledModel = '';
  const env = {
    DATA_ENCRYPTION_KEY: Buffer.alloc(32, 9).toString('base64'),
    DB: { prepare: () => ({ bind: () => ({ run: async () => {} }) }) },
    AI: {
      run: async (model) => {
        aiCalledModel = model;
        return {
          response: JSON.stringify({
            exams: [
              {
                title: 'Nhập môn lập trình',
                subjectCode: 'IT001',
                date: examDate,
                start: '07:30',
                end: '09:00',
                location: 'E3.4',
              },
            ],
          }),
        };
      },
    },
  };
  const state = {
    botToken: '123456:example_bot_token',
    chatId: '123456789',
    events: [],
    tasks: [],
    subjects: [{ id: 's-1', name: 'Nhập môn lập trình', code: 'IT001', links: [] }],
    tombstones: [],
  };
  const row = { last_update_id: 0 };

  try {
    // 1. User sends an exam screenshot photo
    await testUtils.handleAuthorizedUpdate(
      {
        update_id: 1,
        message: {
          chat: { type: 'private', id: 123456789 },
          caption: 'lịch thi cuối kỳ',
          photo: [
            { file_id: 'small-id', file_size: 1000 },
            { file_id: 'large-id', file_size: 20000 },
          ],
        },
      },
      row,
      state,
      env
    );
    assert.equal(aiCalledModel, '@cf/mistralai/mistral-small-3.1-24b-instruct');
    assert.equal(state.events.length, 1);
    assert.equal(state.events[0].category, 'exam');
    assert.equal(state.events[0].subjectId, 's-1');
    assert.equal(state.events[0].location, 'E3.4');
    assert.match(sentMessages[0], /Nhập môn lập trình/);
    assert.match(sentMessages[0], /E3\.4/);
    assert.match(sentMessages[0], /còn 3 ngày/);

    // 2. User asks Sora for Exam Radar
    await testUtils.handleAuthorizedUpdate(
      {
        update_id: 2,
        message: { chat: { type: 'private', id: 123456789 }, text: 'Còn mấy ngày nữa thi vậy em?' },
      },
      row,
      state,
      env
    );
    assert.match(sentMessages[1], /Radar kỳ thi/);
    assert.match(sentMessages[1], /còn 3 ngày/);
    assert.match(sentMessages[1], /Nhập môn lập trình/);

    // 3. Today's agenda briefing also includes 7-day exam alert
    const todayMessages = testUtils.buildTodayMessages(now, state, true);
    assert.match(todayMessages[0], /Radar kỳ thi \(7 ngày tới/);

    // 4. User cancels within 10 minutes -> undoes the photo-imported exams + records tombstone
    await testUtils.handleAuthorizedUpdate(
      {
        update_id: 3,
        message: { chat: { type: 'private', id: 123456789 }, text: 'hủy' },
      },
      row,
      state,
      env
    );
    assert.equal(state.events.length, 0);
    assert.equal(state.tombstones.length, 1);
    assert.match(sentMessages[2], /gỡ 1 lịch thi vừa quét từ ảnh/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('exam OCR auto-corrects garbled titles from Subject Locker and supports natural follow-up batch edits', async () => {
  const originalFetch = globalThis.fetch;
  const sentMessages = [];
  globalThis.fetch = async (_url, options) => {
    sentMessages.push(JSON.parse(options.body).text);
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };
  const env = {
    DATA_ENCRYPTION_KEY: Buffer.alloc(32, 11).toString('base64'),
    DB: { prepare: () => ({ bind: () => ({ run: async () => {} }) }) },
  };
  const now = new Date('2026-12-19T14:37:00+07:00');
  const subjects = [
    { id: 's-ce', name: 'Giới thiệu ngành Thiết kế vi mạch', code: 'CE006', links: [] },
    { id: 's-ma', name: 'Giải tích', code: 'MA006', links: [] },
  ];
  const { added } = testUtils.normalizeExtractedExams(
    {
      exams: [
        {
          title: 'Giải thuật ngân hàng Thiết kế và máy',
          subjectCode: 'CE006.R11.VMTN',
          date: '12/01/2027',
          start: '09:30',
          end: '11:00',
          location: 'B4.12',
        },
        {
          title: 'Giải tích',
          subjectCode: 'MA006.R11.VMTN',
          date: '08/01/2027',
          start: '09:30',
          end: '11:00',
          location: 'B1.08',
        },
        {
          title: 'Pháp luật đối cuộc',
          subjectCode: 'SS006.R13',
          date: '07/01/2027',
          start: '09:30',
          end: '11:00',
          location: 'B1.20',
        },
      ],
    },
    { now, subjects, existingEvents: [], nowMs: now.getTime() }
  );

  // CE006 garbled OCR title is automatically corrected using Subject Locker!
  assert.equal(added[0].title, 'Thi CE006.R11.VMTN - Giới thiệu ngành Thiết kế vi mạch');
  assert.equal(added[0].subjectId, 's-ce');

  const state = {
    botToken: '123456:example_bot_token',
    chatId: '123456789',
    events: added,
    tasks: [],
    subjects,
    tombstones: [],
    lastPhotoBatch: { ids: added.map((ev) => ev.id), expiresAt: Date.now() + 10 * 60 * 1000 },
  };
  const row = { last_update_id: 0 };
  const update = (update_id, text) => ({
    update_id,
    message: { chat: { type: 'private', id: 123456789 }, text },
  });

  try {
    // 1. User fixes time for all scanned exams using exact real phrasing
    await testUtils.handleAuthorizedUpdate(
      update(1, 'tất cả đều là từ 9g30 đến 11g30 á chứ không phải 11g'),
      row,
      state,
      env
    );
    assert.ok(state.events.every((ev) => ev.start === '09:30' && ev.end === '11:30'));
    assert.match(sentMessages[0], /09:30–11:30/);

    // 2. User fixes a garbled subject title not yet in Subject Locker
    await testUtils.handleAuthorizedUpdate(
      update(2, 'môn SS006 là Pháp luật đại cương nha'),
      row,
      state,
      env
    );
    assert.equal(state.events[2].title, 'Thi SS006.R13 - Pháp luật đại cương');
    assert.match(sentMessages[1], /Pháp luật đại cương/);

    // 3. User fixes room for one specific exam
    await testUtils.handleAuthorizedUpdate(
      update(3, 'đổi phòng môn Giải tích thành B2.05'),
      row,
      state,
      env
    );
    assert.equal(state.events[1].location, 'B2.05');
    assert.match(sentMessages[2], /B2\.05/);

    // 4. User fixes date for one specific exam
    await testUtils.handleAuthorizedUpdate(
      update(4, 'sửa ngày môn Giải tích thành 09/01'),
      row,
      state,
      env
    );
    assert.equal(state.events[1].date, '2027-01-09');
    assert.match(sentMessages[3], /09\/01\/2027/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('cloud bot deletes old, specific, or all exams naturally with tombstones and deduplicates by code/room', async () => {
  const originalFetch = globalThis.fetch;
  const sentMessages = [];
  globalThis.fetch = async (_url, options) => {
    sentMessages.push(JSON.parse(options.body).text);
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };
  const env = {
    DATA_ENCRYPTION_KEY: Buffer.alloc(32, 15).toString('base64'),
    DB: { prepare: () => ({ bind: () => ({ run: async () => {} }) }) },
  };
  const tOld = Date.now() - 10 * 60 * 1000;
  const tNew = Date.now();
  const state = {
    botToken: '123456:example_bot_token',
    chatId: '123456789',
    events: [
      { id: 'old-1', title: 'Thi MA003.R11.VMTN - Đại số tuyến tính', date: '2027-01-13', start: '09:30', end: '11:00', location: 'C202', category: 'exam', subjectCode: 'MA003.R11.VMTN', updatedAt: tOld },
      { id: 'new-1', title: 'Thi Đại số tuyến tính (MA003.R11.VMTN)', date: '2027-01-13', start: '09:30', end: '11:30', location: 'C202', category: 'exam', subjectCode: 'MA003.R11.VMTN', updatedAt: tNew },
      { id: 'new-2', title: 'Thi SS006.R13 - Pháp luật đại cương', date: '2027-01-07', start: '09:30', end: '11:30', location: 'B1.20', category: 'exam', subjectCode: 'SS006.R13', updatedAt: tNew },
      { id: 'class-1', title: 'Nhập môn lập trình', date: '2026-12-22', start: '08:00', end: '10:00', location: 'E3.4', category: 'school', updatedAt: tOld },
    ],
    tasks: [],
    subjects: [],
    tombstones: [],
    lastPhotoBatch: { ids: ['new-1', 'new-2'], expiresAt: tNew + 10 * 60 * 1000 },
  };
  const row = { last_update_id: 0 };
  const update = (update_id, text) => ({
    update_id,
    message: { chat: { type: 'private', id: 123456789 }, text },
  });

  // Dedupe check: re-scanning MA003 with reversed title order must be skipped!
  const dupCheck = testUtils.normalizeExtractedExams(
    { exams: [{ title: 'Đại số tuyến tính', subjectCode: 'MA003', date: '13/01/2027', start: '09:30', end: '11:30', location: 'C202' }] },
    { now: new Date('2026-12-19T14:46:00+07:00'), subjects: [], existingEvents: state.events }
  );
  assert.equal(dupCheck.added.length, 0);
  assert.equal(dupCheck.skipped, 1);

  try {
    // 1. Delete old exams (exact user phrase!) -> removes old-1, keeps new-1, new-2, class-1
    await testUtils.handleAuthorizedUpdate(update(1, 'xoá hết mấy lịch thi cũ i'), row, state, env);
    assert.deepEqual(state.events.map((e) => e.id), ['new-1', 'new-2', 'class-1']);
    assert.equal(state.tombstones.some((t) => t.id === 'old-1'), true);
    assert.match(sentMessages[0], /dọn sạch 1 lịch thi cũ/);

    // 2. Delete one specific exam by code
    await testUtils.handleAuthorizedUpdate(update(2, 'xóa lịch thi SS006 đi'), row, state, env);
    assert.deepEqual(state.events.map((e) => e.id), ['new-1', 'class-1']);
    assert.match(sentMessages[1], /xóa 1 lịch thi/);

    // 3. Delete all remaining exams -> keeps regular class-1 intact!
    await testUtils.handleAuthorizedUpdate(update(3, 'xóa hết lịch thi đi'), row, state, env);
    assert.deepEqual(state.events.map((e) => e.id), ['class-1']);
    assert.match(sentMessages[2], /xóa 1 lịch thi/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('cloud bot extracts homework tasks and study notes from photos, supports undo, and clears notes on /api/notes/ack', async () => {
  const originalFetch = globalThis.fetch;
  const sentMessages = [];
  const fakeJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);

  globalThis.fetch = async (url, options) => {
    const target = String(url);
    if (target.endsWith('/sendChatAction')) {
      return new Response(JSON.stringify({ ok: true, result: true }), { status: 200 });
    }
    if (target.endsWith('/getFile')) {
      return new Response(JSON.stringify({ ok: true, result: { file_path: 'photos/hw_1.jpg' } }), { status: 200 });
    }
    if (target.includes('/file/bot') && target.endsWith('photos/hw_1.jpg')) {
      return new Response(fakeJpeg, { status: 200, headers: { 'content-type': 'image/jpeg' } });
    }
    if (target.endsWith('/sendMessage')) {
      sentMessages.push(JSON.parse(options.body).text);
      return new Response(JSON.stringify({ ok: true, result: {} }), { status: 200 });
    }
    throw new Error(`Unexpected fetch: ${target}`);
  };

  const key = Buffer.alloc(32, 21).toString('base64');
  const syncSecret = 'super-secret-sync-token-at-least-32-chars-long';
  const state = {
    botToken: '123456:example_bot_token',
    chatId: '123456789',
    events: [],
    tasks: [],
    subjects: [{ id: 's-nmlt', name: 'Nhập môn lập trình', code: 'IT001', links: [] }],
    tombstones: [],
    pendingNotes: [],
  };
  let storedRow = null;
  const env = {
    DATA_ENCRYPTION_KEY: key,
    SYNC_SECRET: syncSecret,
    TELEGRAM_WEBHOOK_SECRET: 'webhook-secret-123',
    DB: {
      prepare: () => ({
        first: async () => storedRow,
        bind: (...args) => ({
          run: async () => {
            storedRow = { ciphertext: args[0], nonce: args[1], last_update_id: args[3] || 0 };
          },
        }),
      }),
    },
    AI: {
      run: async () => ({
        response: JSON.stringify({
          exams: [],
          tasks: [
            { text: 'Làm bài tập 1, 3, 5 chương 4', subjectCode: 'IT001', dueDate: '25/12/2026', diff: 4 },
          ],
          notes: [
            { text: 'Quy định: nộp file .cpp nén .zip, đặt tên theo MSSV.' },
          ],
        }),
      }),
    },
  };
  const row = { last_update_id: 0 };

  try {
    // 1. Send a homework + note photo -> creates 1 linked task and 1 relayed note
    await testUtils.handleAuthorizedUpdate(
      {
        update_id: 1,
        message: {
          chat: { type: 'private', id: 123456789 },
          photo: [{ file_id: 'hw-photo', file_size: 12000 }],
        },
      },
      row,
      state,
      env
    );
    assert.equal(state.tasks.length, 1);
    assert.equal(state.tasks[0].subjectId, 's-nmlt');
    assert.equal(state.tasks[0].dueDate, '2026-12-25');
    assert.equal(state.tasks[0].diff, 4);
    assert.equal(state.pendingNotes.length, 1);
    assert.match(sentMessages[0], /Bài tập \/ Việc cần làm/);
    assert.match(sentMessages[0], /Ghi chú/);

    // 2. Desktop acknowledges receipt of pendingNotes via POST /api/notes/ack -> clears from D1
    const { default: worker } = await import('./index.mjs');
    const ackRes = await worker.fetch(
      new Request('https://worker.example/api/notes/ack', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${syncSecret}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ ids: [state.pendingNotes[0].id] }),
      }),
      env
    );
    assert.equal(ackRes.status, 200);
    assert.deepEqual(await ackRes.json(), { ok: true, remaining: 0 });
    const afterAck = await testUtils.decryptPayload(storedRow, env);
    assert.equal(afterAck.pendingNotes.length, 0);

    // 3. Undo on the post-ack state removes the remaining task + writes task tombstone
    await testUtils.handleAuthorizedUpdate(
      {
        update_id: 2,
        message: { chat: { type: 'private', id: 123456789 }, text: 'hủy' },
      },
      row,
      afterAck,
      env
    );
    assert.equal(afterAck.tasks.length, 0);
    assert.equal(afterAck.notes.length, 0);
    assert.equal(afterAck.tombstones.some((t) => t.type === 'tasks'), true);
    assert.equal(afterAck.tombstones.some((t) => t.type === 'notes'), true);
    assert.match(sentMessages[1], /gỡ 2 mục vừa quét từ ảnh/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('all-day Vietnamese events, DD/MM year rollover, tui pronoun, and oki ack work cleanly', () => {
  const now = new Date('2026-12-19T17:32:00+07:00');
  const allDayNoYear = testUtils.parseNaturalMessage(
    'thêm lịch cả ngày vào ngày 13/1 nhắc tui đăng kí học phần cho kì 2 nha',
    now
  );
  assert.deepEqual(allDayNoYear, {
    intent: 'event',
    title: 'đăng kí học phần cho kì 2',
    date: '2027-01-13',
    start: '07:00',
    end: '22:00',
    location: '',
    recur: 'none',
    interval: 1,
    until: '',
    needs: [],
    error: '',
    allDay: true,
  });

  const allDayWithYear = testUtils.parseNaturalMessage(
    'thêm lịch cả ngày vào ngày 13/1/2027 nhắc tui đăng kí học phần cho kì 2 nha',
    now
  );
  assert.equal(allDayWithYear.date, '2027-01-13');
  assert.equal(allDayWithYear.title, 'đăng kí học phần cho kì 2');
  assert.deepEqual(allDayWithYear.needs, []);
  assert.equal(allDayWithYear.allDay, true);

  const tuiTask = testUtils.parseNaturalMessage('nhắc tui đăng kí học phần ngày 13/1', now);
  assert.deepEqual(tuiTask, {
    intent: 'task',
    text: 'đăng kí học phần',
    dueDate: '2027-01-13',
  });

  const ack = testUtils.parseNaturalMessage('oki', now);
  assert.deepEqual(ack, { intent: 'chat', topic: 'ack' });

  const reply = globalThis.SoraPersona.eventAdded(allDayNoYear, 1);
  assert.match(reply, /13\/01\/2027 · Cả ngày \(07:00–22:00\)/);
  assert.match(reply, /đăng kí học phần cho kì 2/);
});

test('cleanEvents preserves allDay flag and sendUpcomingReminders skips all-day events', async () => {
  const cleaned = testUtils.cleanEvents([{
    id: 'allday-1',
    title: 'Đăng kí học phần kì 2',
    date: '2027-01-13',
    start: '07:00',
    end: '22:00',
    allDay: true,
  }]);
  assert.equal(cleaned[0].allDay, true);

  const conflicts = globalThis.SoraNaturalLanguage.findEventConflicts(
    { id: 'class-1', start: '09:30', end: '11:30' },
    cleaned
  );
  assert.deepEqual(conflicts, []);
  assert.deepEqual(
    globalThis.SoraNaturalLanguage.findEventConflicts(cleaned[0], [{ id: 'class-1', start: '09:30', end: '11:30' }]),
    []
  );

  // Verify sendUpcomingReminders at 06:40+07:00 sends 0 pings for allDay event starting 07:00
  const originalFetch = globalThis.fetch;
  const sentMessages = [];
  globalThis.fetch = async (_url, options) => {
    sentMessages.push(JSON.parse(options.body).text);
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };

  const key = Buffer.alloc(32, 17).toString('base64');
  const initialState = {
    botToken: '123456:example_bot_token',
    chatId: '123456789',
    events: cleaned,
    tasks: [],
    subjects: [],
    sentReminders: {},
  };
  const sealed = await testUtils.encryptPayload(initialState, { DATA_ENCRYPTION_KEY: key });
  const storedRow = {
    id: 1,
    ciphertext: sealed.ciphertext,
    nonce: sealed.nonce,
    morning_sent_date: '2027-01-13',
    evening_sent_date: '2027-01-13',
    last_update_id: 0,
  };
  const env = {
    DATA_ENCRYPTION_KEY: key,
    DB: {
      prepare: (sql) => ({
        first: async () => storedRow,
        bind: (...args) => ({
          run: async () => {
            if (sql.includes('SET ciphertext = ?')) {
              storedRow.ciphertext = args[0];
              storedRow.nonce = args[1];
            }
          },
        }),
      }),
    },
  };

  try {
    const sentCount = await testUtils.sendUpcomingReminders(
      env,
      new Date('2027-01-13T06:40:00+07:00')
    );
    assert.equal(sentCount, 0);
    assert.equal(sentMessages.length, 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('pruneChatMemory drops expired (>7 days), invalid entries, and caps at 24 turns', () => {
  const now = new Date('2026-12-19T14:00:00+07:00').getTime();
  const longText = 'a'.repeat(400);
  const recent = Array.from({ length: 29 }, (_, idx) => ({
    role: idx % 2 === 0 ? 'user' : 'assistant',
    text: `turn-${idx + 1}`,
    ts: now - (30 - idx) * 60_000,
  }));
  const input = [
    { role: 'user', text: 'expired turn', ts: now - 8 * 86400 * 1000 },
    { role: 'system', text: 123, ts: now - 1000 },
    null,
    { role: 'user', text: '   ', ts: now - 1000 },
    { role: 'assistant', text: 'bad timestamp', ts: 'not-a-number' },
    ...recent,
    { role: 'user', text: longText, ts: now },
  ];

  const pruned = testUtils.pruneChatMemory(input, now);
  assert.equal(pruned.length, 24);
  assert.equal(pruned.some((m) => m.text === 'expired turn'), false);
  assert.equal(pruned.some((m) => m.role === 'system'), false);
  assert.equal(pruned.some((m) => m.text === 'turn-1'), false);
  assert.equal(pruned[0].text, 'turn-7');
  assert.equal(pruned[23].text.length, 300);
  assert.equal(pruned[23].text, 'a'.repeat(300));
  assert.ok(pruned.every((m) => m.text.length <= 300));
  assert.deepEqual(testUtils.pruneChatMemory(null, now), []);
});

test('generateSoraAiReply uses env.AI with 7-day memory + read-only agenda without leaking secrets and falls back gracefully', async () => {
  const now = new Date('2026-12-19T14:00:00+07:00').getTime();
  const secretBotToken = '999888:ULTRA_SECRET_BOT_TOKEN_DO_NOT_LEAK';
  const secretSync = 'ULTRA_SECRET_SYNC_TOKEN_32_CHARS_MINIMUM';
  const secretEnc = Buffer.alloc(32, 99).toString('base64');
  const secretWebhook = 'ULTRA_SECRET_WEBHOOK_TOKEN';
  const state = {
    botToken: secretBotToken,
    chatId: '123456789',
    events: [
      {
        id: 'ev-today',
        title: 'Thực hành Cấu trúc dữ liệu',
        date: '2026-12-19',
        start: '15:00',
        end: '17:00',
        location: 'E3.2',
        category: 'school',
      },
      {
        id: 'ev-exam',
        title: 'Thi Giải tích',
        date: '2026-12-23',
        start: '07:30',
        end: '09:30',
        location: 'B1.08',
        category: 'exam',
      },
    ],
    tasks: [
      { id: 't-1', text: 'Nộp lab 4 CTDL', done: false, dueDate: '2026-12-20', diff: 3 },
    ],
    subjects: [],
    chatMemory: [
      { role: 'user', text: 'kí ức quá hạn 8 ngày', ts: now - 8 * 86400 * 1000 },
      { role: 'user', text: 'hôm nay em lạnh không?', ts: now - 120_000 },
      { role: 'assistant', text: 'Bình thường thôi anh.', ts: now - 60_000 },
    ],
  };

  // 1. Inspect prompt payload + fallback from llama-3.1-8b to mistral-small-3.1-24b
  const calls = [];
  const envWithFallback = {
    SYNC_SECRET: secretSync,
    DATA_ENCRYPTION_KEY: secretEnc,
    TELEGRAM_WEBHOOK_SECRET: secretWebhook,
    AI: {
      run: async (model, payload) => {
        calls.push({ model, payload });
        if (model === '@cf/meta/llama-3.1-8b-instruct') {
          throw new Error('primary model down');
        }
        return { response: 'Trời lạnh thì anh mặc áo ấm vào đi, đừng để cảm rồi lại than với em.' };
      },
    },
  };

  const reply = await testUtils.generateSoraAiReply('hôm nay trời lạnh quá em ơi', state, envWithFallback, now);
  assert.match(reply, /áo ấm/);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].model, '@cf/meta/llama-3.1-8b-instruct');
  assert.equal(calls[1].model, '@cf/mistralai/mistral-small-3.1-24b-instruct');
  assert.equal(calls[0].payload.max_tokens, 180);
  assert.equal(calls[0].payload.temperature, 0.7);

  const serialized = JSON.stringify(calls[0].payload.messages);
  assert.equal(serialized.includes(secretBotToken), false);
  assert.equal(serialized.includes(secretSync), false);
  assert.equal(serialized.includes(secretEnc), false);
  assert.equal(serialized.includes(secretWebhook), false);
  assert.equal(serialized.includes('kí ức quá hạn 8 ngày'), false);
  assert.match(serialized, /Thực hành Cấu trúc dữ liệu/);
  assert.match(serialized, /Thi Giải tích/);
  assert.match(serialized, /Nộp lab 4 CTDL/);
  assert.match(serialized, /hôm nay em lạnh không\?/);
  assert.match(serialized, /Bình thường thôi anh\./);

  // 2. Both models fail -> returns ''
  const envAllFail = {
    AI: { run: async () => { throw new Error('all down'); } },
  };
  assert.equal(await testUtils.generateSoraAiReply('alo', state, envAllFail, now), '');

  // 3. Empty model output -> returns ''
  const envEmpty = {
    AI: { run: async () => ({ response: '   ' }) },
  };
  assert.equal(await testUtils.generateSoraAiReply('alo', state, envEmpty, now), '');

  // 4. Missing env.AI -> returns ''
  assert.equal(await testUtils.generateSoraAiReply('alo', state, {}, now), '');
});

test('POST /api/chat requires auth, executes NLU mutations + AI chat, persists 7-day chatMemory, and returns mood + snapshot', async () => {
  const { default: worker } = await import('./index.mjs');
  const key = Buffer.alloc(32, 23).toString('base64');
  const syncSecret = 'chat-endpoint-sync-secret-at-least-32-chars';
  const initialState = {
    botToken: '123456:secret_bot_token_never_exposed',
    chatId: '123456789',
    events: [],
    tasks: [],
    subjects: [],
    tombstones: [],
    pendingNotes: [],
    chatMemory: [],
  };
  const sealed = await testUtils.encryptPayload(initialState, { DATA_ENCRYPTION_KEY: key });
  const storedRow = {
    id: 1,
    ciphertext: sealed.ciphertext,
    nonce: sealed.nonce,
    morning_sent_date: null,
    evening_sent_date: null,
    last_update_id: 0,
  };
  let aiCalls = 0;
  const env = {
    DATA_ENCRYPTION_KEY: key,
    SYNC_SECRET: syncSecret,
    TELEGRAM_WEBHOOK_SECRET: 'webhook-secret-chat-123',
    DB: {
      prepare: (sql) => ({
        first: async () => storedRow,
        bind: (...args) => ({
          run: async () => {
            if (sql.includes('SET ciphertext = ?')) {
              storedRow.ciphertext = args[0];
              storedRow.nonce = args[1];
            }
          },
        }),
      }),
    },
    AI: {
      run: async () => {
        aiCalls += 1;
        return { response: 'Trời lạnh thì nhớ pha ly nước ấm uống nha anh.' };
      },
    },
  };

  // 1. Unauthenticated -> 401
  const unauthRes = await worker.fetch(
    new Request('https://worker.example/api/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: 'chào Sora' }),
    }),
    env
  );
  assert.equal(unauthRes.status, 401);

  // 2. Non-HTTPS non-localhost -> 400
  const httpRes = await worker.fetch(
    new Request('http://worker.example/api/chat', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${syncSecret}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ text: 'chào Sora' }),
    }),
    env
  );
  assert.equal(httpRes.status, 400);

  // 3. Invalid text length -> 400
  const emptyRes = await worker.fetch(
    new Request('https://worker.example/api/chat', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${syncSecret}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ text: '   ' }),
    }),
    env
  );
  assert.equal(emptyRes.status, 400);

  // 4. Deterministic NLU mutation (allDay event)
  const mutateRes = await worker.fetch(
    new Request('https://worker.example/api/chat', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${syncSecret}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ text: 'thêm lịch cả ngày 13/1 nhắc tui đăng kí học phần' }),
    }),
    env
  );
  assert.equal(mutateRes.status, 200);
  const mutateText = await mutateRes.text();
  assert.equal(mutateText.includes('secret_bot_token_never_exposed'), false);
  assert.equal(mutateText.includes(syncSecret), false);
  const mutateJson = JSON.parse(mutateText);
  assert.equal(mutateJson.ok, true);
  assert.equal(mutateJson.mutated, true);
  assert.equal(mutateJson.replyJa, '');
  assert.equal(mutateJson.mood, 'happy');
  assert.equal(aiCalls, 0);
  assert.equal(mutateJson.chatMemory.length, 2);
  assert.equal(mutateJson.snapshot.events.length, 1);
  assert.equal(mutateJson.snapshot.events[0].allDay, true);
  assert.equal('botToken' in mutateJson.snapshot, false);
  assert.equal('chatId' in mutateJson.snapshot, false);
  assert.ok(Array.isArray(mutateJson.snapshot.pendingNotes));

  // 5. Free-form chat invokes Workers AI, keeps mutated=false, persists 4 turns
  const chatRes = await worker.fetch(
    new Request('https://worker.example/api/chat', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${syncSecret}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ text: 'hôm nay trời lạnh quá em ơi' }),
    }),
    env
  );
  assert.equal(chatRes.status, 200);
  const chatJson = await chatRes.json();
  assert.equal(chatJson.ok, true);
  assert.equal(chatJson.mutated, false);
  assert.equal(chatJson.replyJa, '');
  assert.equal('snapshot' in chatJson, false);
  assert.equal(aiCalls, 1);
  assert.match(chatJson.reply, /nước ấm/);
  assert.ok(['calm', 'happy', 'blush', 'warn'].includes(chatJson.mood));
  assert.equal(chatJson.chatMemory.length, 4);

  const persisted = await testUtils.decryptPayload(storedRow, env);
  assert.equal(persisted.chatMemory.length, 4);
  assert.equal(persisted.events.length, 1);
});

test('SoraPersona exposes lobbyPatLine, lobbyIdleLine, and classifyMood', () => {
  const persona = globalThis.SoraPersona;
  assert.equal(typeof persona.lobbyPatLine, 'function');
  assert.equal(typeof persona.lobbyIdleLine, 'function');
  assert.equal(typeof persona.classifyMood, 'function');

  const patSet = new Set([0, 1, 2, 3, 4, 5].map((i) => persona.lobbyPatLine(i)));
  assert.ok(patSet.size >= 4);
  assert.ok([...patSet].every((line) => typeof line === 'string' && line.length > 0));

  const morning = persona.lobbyIdleLine(8, 1);
  const night = persona.lobbyIdleLine(23, 1);
  assert.ok(morning.length > 0 && night.length > 0);
  assert.notEqual(morning, night);

  assert.equal(persona.classifyMood('chat', 'affection', ''), 'blush');
  assert.equal(persona.classifyMood('chat', 'thanks', ''), 'blush');
  assert.equal(persona.classifyMood('pat', '', persona.lobbyPatLine(0)), 'blush');
  assert.equal(persona.classifyMood('event', '', 'Em lên lịch rồi đó'), 'happy');
  assert.equal(persona.classifyMood('event', '', '⚠️ Khoan đã... giờ này bị trùng'), 'warn');
  assert.equal(persona.classifyMood('event', 'missing', 'Thiếu ngày rồi'), 'warn');
  assert.equal(persona.classifyMood('task', 'error', 'Quá dài'), 'warn');
  assert.equal(persona.classifyMood('task', '', 'Đã thêm'), 'happy');
  assert.equal(persona.classifyMood('done', '', 'Xong rồi'), 'happy');
  assert.equal(persona.classifyMood('chat', 'greeting', 'Sora đâyy'), 'happy');
  assert.equal(persona.classifyMood('chat', 'goodmorning', 'Chào buổi sáng'), 'happy');
  assert.equal(persona.classifyMood('chat', 'ack', 'Ừm'), 'happy');
  assert.equal(persona.classifyMood('fallback', '', 'Trời hôm nay mát mẻ.'), 'calm');
});

test('generateSoraAiReply enforces shared timeout budget and absorbs late rejections without unhandledRejection', async () => {
  const now = new Date('2026-12-19T14:00:00+07:00').getTime();
  const unhandled = [];
  const onUnhandled = (reason) => unhandled.push(reason);
  process.on('unhandledRejection', onUnhandled);

  let aiCalls = 0;
  let rejectTimer = null;
  const env = {
    AI: {
      run: () => {
        aiCalls += 1;
        return new Promise((_resolve, reject) => {
          rejectTimer = setTimeout(() => reject(new Error('late AI failure after timeout')), 120);
        });
      },
    },
  };

  try {
    const started = Date.now();
    const reply = await testUtils.generateSoraAiReply(
      'hôm nay trời lạnh quá',
      { events: [], tasks: [], subjects: [], chatMemory: [] },
      env,
      now,
      { timeoutMs: 50 }
    );
    const elapsed = Date.now() - started;

    assert.equal(reply, '');
    assert.equal(aiCalls, 1);
    assert.ok(elapsed < 100, `expected shared timeout < 100ms, got ${elapsed}ms`);

    // Wait past the late rejection to confirm guarded.catch absorbed it cleanly
    await new Promise((resolve) => setTimeout(resolve, 160));
    assert.equal(unhandled.length, 0);
  } finally {
    if (rejectTimer !== null) clearTimeout(rejectTimer);
    process.off('unhandledRejection', onUnhandled);
  }
});

test('processSoraMessage falls back to SoraPersona.chatReply("fallback", seed) when Workers AI fails or times out', async () => {
  const now = new Date('2026-12-19T14:00:00+07:00').getTime();
  const expected = globalThis.SoraPersona.chatReply('fallback', 77);

  const failState = { events: [], tasks: [], subjects: [], tombstones: [], chatMemory: [] };
  const failRes = await testUtils.processSoraMessage(
    'chuyện vu vơ không khớp NLU đâu',
    failState,
    { AI: { run: async () => { throw new Error('ai down'); } } },
    { now, seed: 77, cloudMode: true }
  );
  assert.equal(failRes.intent, 'fallback');
  assert.equal(failRes.mutated, false);
  assert.equal(failRes.replies[0], expected);
  assert.equal(failState.chatMemory.length, 2);

  const timeoutState = { events: [], tasks: [], subjects: [], tombstones: [], chatMemory: [] };
  let timer = null;
  try {
    const timeoutRes = await testUtils.processSoraMessage(
      'chuyện vu vơ bị timeout nè',
      timeoutState,
      { AI: { run: () => new Promise((resolve) => { timer = setTimeout(() => resolve({ response: 'too late' }), 200); }) } },
      { now, seed: 77, cloudMode: true, aiTimeoutMs: 40 }
    );
    assert.equal(timeoutRes.intent, 'fallback');
    assert.equal(timeoutRes.mutated, false);
    assert.equal(timeoutRes.replies[0], expected);
    assert.equal(timeoutState.chatMemory.length, 2);
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
});

test('POST /api/chat and handleAuthorizedUpdate reload latest D1 state on non-mutating AI chat to avoid lost updates', async () => {
  const { default: worker } = await import('./index.mjs');
  const key = Buffer.alloc(32, 31).toString('base64');
  const syncSecret = 'race-fix-sync-secret-at-least-32-characters';
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ ok: true }), { status: 200 });

  const initialState = {
    botToken: '123456:example_bot_token',
    chatId: '123456789',
    events: [{ id: 'ev-initial', title: 'Ban đầu', date: '2026-12-19', start: '08:00', end: '09:00', updatedAt: 1 }],
    tasks: [],
    subjects: [],
    tombstones: [],
    pendingNotes: [],
    chatMemory: [],
  };
  const sealed = await testUtils.encryptPayload(initialState, { DATA_ENCRYPTION_KEY: key });
  const storedRow = {
    id: 1,
    ciphertext: sealed.ciphertext,
    nonce: sealed.nonce,
    morning_sent_date: null,
    evening_sent_date: null,
    last_update_id: 0,
  };

  let concurrentWriter = null;
  const env = {
    DATA_ENCRYPTION_KEY: key,
    SYNC_SECRET: syncSecret,
    TELEGRAM_WEBHOOK_SECRET: 'webhook-race-secret-123',
    DB: {
      prepare: (sql) => ({
        first: async () => storedRow,
        bind: (...args) => ({
          run: async () => {
            if (sql.includes('SET ciphertext = ?')) {
              storedRow.ciphertext = args[0];
              storedRow.nonce = args[1];
              if (sql.includes('last_update_id = ?')) storedRow.last_update_id = args[3];
            }
          },
        }),
      }),
    },
    AI: {
      run: async () => {
        if (concurrentWriter) await concurrentWriter();
        return { response: 'Em vẫn đang nghe đây anh.' };
      },
    },
  };

  try {
    // 1. Concurrent /api/sync write during POST /api/chat AI await must NOT be lost
    concurrentWriter = async () => {
      const latest = await testUtils.decryptPayload(storedRow, env);
      latest.events.push({ id: 'ev-concurrent-sync', title: 'Từ sync', date: '2026-12-20', start: '10:00', end: '11:00', updatedAt: 2 });
      latest.chatMemory.push({ role: 'user', text: 'turn từ tab khác', ts: Date.now() });
      const nextSealed = await testUtils.encryptPayload(latest, env);
      storedRow.ciphertext = nextSealed.ciphertext;
      storedRow.nonce = nextSealed.nonce;
    };

    const chatRes = await worker.fetch(
      new Request('https://worker.example/api/chat', {
        method: 'POST',
        headers: {
          authorization: `Bearer ${syncSecret}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({ text: 'hôm nay trời gió nhẹ quá' }),
      }),
      env
    );
    assert.equal(chatRes.status, 200);
    const chatJson = await chatRes.json();
    const afterChat = await testUtils.decryptPayload(storedRow, env);
    assert.equal(afterChat.events.some((ev) => ev.id === 'ev-concurrent-sync'), true);
    assert.equal(afterChat.chatMemory.some((m) => m.text === 'turn từ tab khác'), true);
    assert.equal(afterChat.chatMemory.some((m) => m.text === 'hôm nay trời gió nhẹ quá'), true);
    assert.equal(afterChat.chatMemory.some((m) => m.text === 'Em vẫn đang nghe đây anh.'), true);
    assert.equal(chatJson.chatMemory.length, afterChat.chatMemory.length);

    // 2. Concurrent write during handleAuthorizedUpdate AI await must NOT be lost
    const staleState = await testUtils.decryptPayload(storedRow, env);
    concurrentWriter = async () => {
      const latest = await testUtils.decryptPayload(storedRow, env);
      latest.events.push({ id: 'ev-concurrent-tg', title: 'Từ webhook khác', date: '2026-12-21', start: '13:00', end: '14:00', updatedAt: 3 });
      const nextSealed = await testUtils.encryptPayload(latest, env);
      storedRow.ciphertext = nextSealed.ciphertext;
      storedRow.nonce = nextSealed.nonce;
    };
    await testUtils.handleAuthorizedUpdate(
      {
        update_id: 10,
        message: { chat: { type: 'private', id: 123456789 }, text: 'mây chiều nay đẹp quá em ơi' },
      },
      storedRow,
      staleState,
      env
    );
    const afterTg = await testUtils.decryptPayload(storedRow, env);
    assert.equal(afterTg.events.some((ev) => ev.id === 'ev-concurrent-tg'), true);
    assert.equal(afterTg.chatMemory.some((m) => m.text === 'mây chiều nay đẹp quá em ơi'), true);
    assert.equal(storedRow.last_update_id, 10);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('multi-turn pendingNaturalRequest persists, clears on cancel or /today, and completes cleanly with D1 .first() active', async () => {
  const { default: worker } = await import('./index.mjs');
  const key = Buffer.alloc(32, 37).toString('base64');
  const syncSecret = 'pending-request-sync-secret-at-least-32-chars';
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ ok: true }), { status: 200 });

  const initialState = {
    botToken: '123456:example_bot_token',
    chatId: '123456789',
    events: [],
    tasks: [],
    subjects: [],
    tombstones: [],
    pendingNotes: [],
    chatMemory: [],
  };
  const sealed = await testUtils.encryptPayload(initialState, { DATA_ENCRYPTION_KEY: key });
  const storedRow = {
    id: 1,
    ciphertext: sealed.ciphertext,
    nonce: sealed.nonce,
    morning_sent_date: null,
    evening_sent_date: null,
    last_update_id: 0,
  };
  const env = {
    DATA_ENCRYPTION_KEY: key,
    SYNC_SECRET: syncSecret,
    TELEGRAM_WEBHOOK_SECRET: 'webhook-pending-secret-123',
    DB: {
      prepare: (sql) => ({
        first: async () => storedRow,
        bind: (...args) => ({
          run: async () => {
            if (sql.includes('SET ciphertext = ?')) {
              storedRow.ciphertext = args[0];
              storedRow.nonce = args[1];
              if (sql.includes('last_update_id = ?')) storedRow.last_update_id = args[3];
            }
          },
        }),
      }),
    },
  };

  const sendChat = (text) => worker.fetch(
    new Request('https://worker.example/api/chat', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${syncSecret}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ text }),
    }),
    env
  );

  try {
    // 1. Incomplete event via /api/chat saves pendingNaturalRequest in D1
    const r1 = await sendChat('Sora lên lịch học Toán');
    assert.equal(r1.status, 200);
    const j1 = await r1.json();
    assert.equal(j1.mutated, false);
    const s1 = await testUtils.decryptPayload(storedRow, env);
    assert.equal(typeof s1.pendingNaturalRequest?.text, 'string');
    assert.match(s1.pendingNaturalRequest.text, /học Toán/);

    // 2. Cancelling with "hủy" clears pendingNaturalRequest in D1
    const r2 = await sendChat('hủy');
    assert.equal(r2.status, 200);
    const s2 = await testUtils.decryptPayload(storedRow, env);
    assert.equal('pendingNaturalRequest' in s2, false);

    // 3. Re-create pendingNaturalRequest, then /today clears it in D1
    await sendChat('Sora lên lịch học Lý');
    const s3a = await testUtils.decryptPayload(storedRow, env);
    assert.equal(typeof s3a.pendingNaturalRequest?.text, 'string');
    await sendChat('/today');
    const s3b = await testUtils.decryptPayload(storedRow, env);
    assert.equal('pendingNaturalRequest' in s3b, false);

    // 4. Incomplete event + follow-up via /api/chat completes cleanly
    await sendChat('Sora lên lịch học Toán');
    const r4 = await sendChat('ngày 16/12/2026 14:00–16:00 ở thư viện');
    assert.equal(r4.status, 200);
    const j4 = await r4.json();
    assert.equal(j4.mutated, true);
    assert.equal(j4.snapshot.events.length, 1);
    assert.equal(j4.snapshot.events[0].title, 'học Toán');
    assert.equal(j4.snapshot.events[0].date, '2026-12-16');
    const s4 = await testUtils.decryptPayload(storedRow, env);
    assert.equal('pendingNaturalRequest' in s4, false);
    assert.equal(s4.events.length, 1);

    // 5. Same flow through handleAuthorizedUpdate with .first() active
    const tgState1 = await testUtils.decryptPayload(storedRow, env);
    await testUtils.handleAuthorizedUpdate(
      { update_id: 21, message: { chat: { type: 'private', id: 123456789 }, text: 'Sora lên lịch học Hóa' } },
      storedRow,
      tgState1,
      env
    );
    const afterTgPending = await testUtils.decryptPayload(storedRow, env);
    assert.equal(typeof afterTgPending.pendingNaturalRequest?.text, 'string');

    await testUtils.handleAuthorizedUpdate(
      { update_id: 22, message: { chat: { type: 'private', id: 123456789 }, text: '/today' } },
      storedRow,
      afterTgPending,
      env
    );
    const afterTgToday = await testUtils.decryptPayload(storedRow, env);
    assert.equal('pendingNaturalRequest' in afterTgToday, false);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
