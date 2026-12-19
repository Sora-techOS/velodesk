import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

test('desktop cloud snapshot excludes quick notes and private record metadata', () => {
  const sandbox = {
    State: {
      events: [{
        id: 'event-1',
        title: 'UIT class',
        note: 'private event note',
        date: '2026-12-15',
        start: '08:00',
        end: '10:00',
      }],
      tasks: [{ id: 'task-1', text: 'Study', sourceNoteId: 'private-note-id', done: false }],
      notes: [{ id: 'note-1', text: 'private quick note' }],
      subjects: [{
        id: 'subject-1',
        name: 'Course',
        note: 'private subject note',
        location: 'private room',
        links: [
          { label: 'course', url: 'https://example.com/course' },
          { label: 'insecure', url: 'http://example.com/course' },
        ],
      }],
    },
    URL,
    localStorage: {
      getItem: () => '[]',
    },
  };
  vm.createContext(sandbox);
  const source = fs.readFileSync('ui/js/telegram.js', 'utf8');
  vm.runInContext(`${source}\nthis.telegram = TelegramModule;`, sandbox);
  const snapshot = sandbox.telegram.cloudSnapshot();

  assert.equal('notes' in snapshot, false);
  assert.equal('note' in snapshot.events[0], false);
  assert.equal('sourceNoteId' in snapshot.tasks[0], false);
  assert.equal('note' in snapshot.subjects[0], false);
  assert.equal('location' in snapshot.subjects[0], false);
  assert.deepEqual(JSON.parse(JSON.stringify(snapshot.subjects[0].links)), [
    { label: 'course', url: 'https://example.com/course' },
  ]);
});

test('desktop refreshes cloud data every ten seconds', () => {
  const sandbox = {
    State: {},
    URL,
    localStorage: { getItem: () => null },
    setInterval: (_callback, interval) => {
      sandbox.refreshInterval = interval;
      return 1;
    },
    clearInterval: () => {},
  };
  vm.createContext(sandbox);
  const source = fs.readFileSync('ui/js/telegram.js', 'utf8');
  vm.runInContext(`${source}\nthis.telegram = TelegramModule;`, sandbox);
  sandbox.telegram.startCloudRefresh();

  assert.equal(sandbox.refreshInterval, 10_000);
});

test('desktop Sora greets without slash commands and saves natural notes and building classes', async () => {
  const sent = [];
  const addedNotes = [];
  const storage = new Map();
  const sandbox = {
    State: { events: [], tasks: [], notes: [], subjects: [] },
    URL,
    Date,
    localStorage: {
      getItem: (key) => (storage.has(key) ? storage.get(key) : null),
      setItem: (key, value) => storage.set(key, String(value)),
    },
    fmtDate: (date) => {
      const y = date.getFullYear();
      const m = String(date.getMonth() + 1).padStart(2, '0');
      const d = String(date.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    },
    uid: () => `id-${sent.length + addedNotes.length + 1}`,
    addNote: (text) => addedNotes.push(text),
    saveToStorage: () => {},
    renderCalendar: () => {},
    renderMiniCal: () => {},
    renderTasks: () => {},
    updateWorkload: () => {},
    updateUpcoming: () => {},
    window: {
      electronAPI: {
        sendTelegramMessage: async (text) => { sent.push(text); },
      },
    },
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  for (const file of ['ui/js/natural-language.js', 'ui/js/sora-persona.js', 'ui/js/telegram.js']) {
    vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox);
  }
  vm.runInContext('this.telegram = TelegramModule;', sandbox);

  await sandbox.telegram.handleCommand({ updateId: 1, command: 'help', argument: '' });
  await sandbox.telegram.handleCommand({
    updateId: 2,
    command: 'message',
    argument: 'note lại cho tao cái này: học lại struct',
  });
  await sandbox.telegram.handleCommand({
    updateId: 3,
    command: 'message',
    argument: 'Sora thêm lịch học NMLT ở tòa E ngày 16/12/2026 8h đến 10h',
  });

  assert.match(sent[0], /Sora đâyy/);
  assert.doesNotMatch(sent[0], /\/(?:today|task|done|event|add|notes)\b/);

  assert.deepEqual(addedNotes, ['học lại struct']);
  assert.match(sent[1], /học lại struct/);
  assert.doesNotMatch(sent[1], /\/notes/);

  assert.equal(sandbox.State.events.length, 1);
  assert.equal(sandbox.State.events[0].title, 'học NMLT');
  assert.equal(sandbox.State.events[0].location, 'tòa E');
  assert.match(sent[2], /học NMLT/);
  assert.match(sent[2], /tòa E/);
});

test('saveToStorage triggers cloud sync on local edits and respects suppressCloudSync', () => {
  const storage = new Map([['ls_telegram_cloud_url', 'https://velodesk-bot.velodesk-sora.workers.dev']]);
  let scheduledCount = 0;
  const sandbox = {
    URL,
    Date,
    localStorage: {
      getItem: (key) => (storage.has(key) ? storage.get(key) : null),
      setItem: (key, value) => storage.set(key, String(value)),
      removeItem: (key) => storage.delete(key),
    },
    window: {},
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync('ui/js/telegram.js', 'utf8'), sandbox);
  vm.runInContext(fs.readFileSync('ui/js/storage.js', 'utf8'), sandbox);
  sandbox.globalThis.TelegramModule.scheduleCloudSync = () => { scheduledCount += 1; };

  vm.runInContext(`
    State.tasks.push({ id: 't1', text: 'Ôn bài', done: false });
    saveToStorage();
  `, sandbox);
  assert.equal(scheduledCount, 1);
  assert.equal(storage.get('ls_cloud_dirty'), '1');

  storage.delete('ls_cloud_dirty');
  sandbox.globalThis.TelegramModule.suppressCloudSync = true;
  vm.runInContext('saveToStorage();', sandbox);
  assert.equal(scheduledCount, 1);
  assert.equal(storage.has('ls_cloud_dirty'), false);
});

test('cloud initialization keeps auto-refresh active even if startup sync fails offline', async () => {
  const storage = new Map([
    ['ls_telegram_cloud_url', 'https://velodesk-bot.velodesk-sora.workers.dev'],
    ['ls_telegram_cloud_consent', '1'],
  ]);
  let intervalMs = 0;
  const sandbox = {
    State: { events: [], tasks: [], notes: [], subjects: [] },
    URL,
    localStorage: {
      getItem: (key) => (storage.has(key) ? storage.get(key) : null),
      setItem: (key, value) => storage.set(key, String(value)),
    },
    document: { getElementById: () => null },
    setInterval: (_fn, ms) => { intervalMs = ms; return 42; },
    clearInterval: () => {},
    window: {
      electronAPI: {
        getTelegramCloudSettings: async () => ({
          cloudUrl: 'https://velodesk-bot.velodesk-sora.workers.dev',
          chatId: '123456',
          consent: true,
        }),
        setTelegramCloudSettings: async () => {},
        onTelegramStatus: async () => {},
        onTelegramCommand: async () => {},
        configureTelegram: async () => {},
        getCloudSyncSecret: async () => { throw new Error('offline'); },
      },
    },
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync('ui/js/telegram.js', 'utf8'), sandbox);
  await sandbox.globalThis.TelegramModule.initialize();
  assert.equal(intervalMs, 10_000);
});

test('desktop Sora answers subject links, detects conflicts, prioritizes acronym subjects, and formats MiniMode timer', async () => {
  const sent = [];
  const storage = new Map();
  const sandbox = {
    State: {
      events: [
        {
          id: 'ev-1',
          title: 'Nhập môn lập trình',
          date: '2026-12-16',
          start: '08:00',
          end: '10:00',
          location: 'Tòa E',
          source: 'ics',
        },
      ],
      tasks: [
        { id: 't-1', text: 'NMLT học lại vòng lặp', done: false, dueDate: '2026-12-17', diff: 5 },
      ],
      notes: [],
      subjects: [
        {
          id: 's-1',
          name: 'Nhập môn lập trình',
          code: 'IT001',
          links: [{ label: 'Courses UIT', url: 'https://courses.uit.edu.vn/course/search.php?q=IT001' }],
        },
      ],
    },
    URL,
    Date,
    localStorage: {
      getItem: (key) => (storage.has(key) ? storage.get(key) : null),
      setItem: (key, value) => storage.set(key, String(value)),
    },
    fmtDate: (date) => {
      const y = date.getFullYear();
      const m = String(date.getMonth() + 1).padStart(2, '0');
      const d = String(date.getDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    },
    getEventsForDate: (dateStr) => sandbox.State.events.filter((e) => e.date === dateStr),
    uid: () => `id-${sent.length + 1}`,
    saveToStorage: () => {},
    renderCalendar: () => {},
    renderMiniCal: () => {},
    renderTasks: () => {},
    updateWorkload: () => {},
    updateUpcoming: () => {},
    document: {
      body: { classList: { add: () => {}, remove: () => {} } },
      getElementById: () => null,
    },
    setInterval: () => 1,
    clearInterval: () => {},
    window: {
      electronAPI: {
        sendTelegramMessage: async (text) => { sent.push(text); },
        setMiniMode: () => {},
      },
    },
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  for (const file of [
    'ui/js/natural-language.js',
    'ui/js/sora-persona.js',
    'ui/js/telegram.js',
    'ui/js/ics-parser.js',
    'ui/js/minimode.js',
  ]) {
    vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox);
  }
  vm.runInContext('this.telegram = TelegramModule; this.ics = IcsParser; this.mini = MiniMode;', sandbox);

  await sandbox.telegram.handleCommand({
    updateId: 1,
    command: 'message',
    argument: 'Lấy link môn NMLT giúp anh',
  });
  await sandbox.telegram.handleCommand({
    updateId: 2,
    command: 'message',
    argument: 'Sora thêm lịch tự học ngày 16/12/2026 9h-11h ở thư viện',
  });

  assert.match(sent[0], /Nhập môn lập trình/);
  assert.match(sent[0], /courses\.uit\.edu\.vn/);
  assert.match(sent[1], /trùng với 08:00–10:00 Nhập môn lập trình/);

  const prioritized = sandbox.ics.getPrioritizedSubjects('2026-12-16');
  assert.equal(prioritized[0].name, 'Nhập môn lập trình');
  assert.ok(prioritized[0].score >= 90);

  assert.equal(sandbox.mini.formatElapsed(65_000), '01:05');
  assert.equal(sandbox.mini.formatElapsed(3_661_000), '1:01:01');

  const in5Days = sandbox.fmtDate(new Date(Date.now() + 5 * 86400000));
  sandbox.State.events.push({
    id: 'exam-1',
    title: 'Thi IT001 - Nhập môn lập trình',
    date: in5Days,
    start: '07:30',
    end: '09:00',
    location: 'E3.4',
    category: 'exam',
    source: 'photo',
  });
  await sandbox.telegram.handleCommand({
    updateId: 3,
    command: 'message',
    argument: 'Lịch thi sắp tới có gì vậy em?',
  });
  assert.match(sent[2], /Radar kỳ thi/);
  assert.match(sent[2], /Thi IT001/);
  assert.match(sent[2], /E3\.4/);
});

test('desktop applyCloudSnapshot pulls pendingNotes into local Notes and acks them while keeping local notes off cloudSnapshot', async () => {
  const acked = [];
  let renderedNotes = 0;
  const storage = new Map();
  const sandbox = {
    State: {
      events: [],
      tasks: [],
      notes: [{ id: 'local-private-1', text: 'Ghi chú riêng trên máy', createdAt: 100, processed: false }],
      subjects: [],
    },
    URL,
    localStorage: {
      getItem: (key) => (storage.has(key) ? storage.get(key) : null),
      setItem: (key, value) => storage.set(key, String(value)),
      removeItem: (key) => storage.delete(key),
    },
    saveToStorage: () => {},
    renderCalendar: () => {},
    renderMiniCal: () => {},
    renderTasks: () => {},
    renderNotes: () => { renderedNotes += 1; },
    SubjectsModule: { render: () => {} },
    updateWorkload: () => {},
    updateUpcoming: () => {},
    showToast: () => {},
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync('ui/js/telegram.js', 'utf8'), sandbox);
  vm.runInContext('this.telegram = TelegramModule;', sandbox);
  sandbox.telegram.cloudRequest = async (path, options) => {
    acked.push({ path, body: options.body });
    return { ok: true };
  };

  await sandbox.telegram.applyCloudSnapshot({
    events: [],
    tasks: [],
    subjects: [],
    tombstones: [],
    pendingNotes: [{ id: 'relay-1', text: 'Slide công thức tích phân', createdAt: 200 }],
  });

  assert.equal(sandbox.State.notes.length, 2);
  assert.equal(sandbox.State.notes[0].id, 'relay-1');
  assert.equal(sandbox.State.notes[0].text, 'Slide công thức tích phân');
  assert.equal(renderedNotes, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(acked)), [{ path: '/api/notes/ack', body: { ids: ['relay-1'] } }]);
  assert.equal('notes' in sandbox.telegram.cloudSnapshot(), false);
});

test('3-tier KaTeX ExerciseBank manages subjects, chapters, exercises, safe math rendering, and backup persistence', () => {
  const storage = new Map();
  let mathRenderCalls = 0;
  const sandbox = {
    URL,
    Date,
    Set,
    Map,
    localStorage: {
      getItem: (key) => (storage.has(key) ? storage.get(key) : null),
      setItem: (key, value) => storage.set(key, String(value)),
      removeItem: (key) => storage.delete(key),
    },
    document: {
      getElementById: () => null,
      querySelectorAll: () => [],
      createElement: () => ({ textContent: '', innerHTML: '' }),
    },
    SubjectsModule: {
      buildDefaultLinks: (name, code) => [{ label: 'Courses UIT', url: `https://courses.uit.edu.vn/course/search.php?q=${code || name}` }],
      render: () => {},
    },
    renderMathInElement: (el, opts) => {
      mathRenderCalls += 1;
      el._renderedWith = opts;
    },
    window: {},
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  for (const file of ['ui/js/storage.js', 'ui/js/exercises.js', 'ui/js/telegram.js']) {
    vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox);
  }
  vm.runInContext('this.bank = ExerciseBank; this.telegram = TelegramModule;', sandbox);

  // Tier 1: Subject
  const subj = sandbox.bank.addSubject('Giải tích', 'MA006');
  assert.ok(subj && subj.id);
  assert.equal(sandbox.bank.getSubjects().length, 1);

  // Tier 2: Chapter
  const ch1 = sandbox.bank.addChapter(subj.id, 'Chương 1: Giới hạn');
  const ch2 = sandbox.bank.addChapter(subj.id, 'Chương 2: Tích phân');
  assert.equal(sandbox.bank.getChapters(subj.id).length, 2);

  // Tier 3: Exercises with KaTeX
  const ex1 = sandbox.bank.saveExerciseData({
    subjectId: subj.id,
    chapterId: ch1.id,
    title: 'Giới hạn cơ bản',
    prompt: 'Tính $\\lim_{x \\to 0} \\frac{\\sin x}{x}$',
    solution: '$$L = 1$$',
    diff: 3,
    status: 'todo',
  });
  const ex2 = sandbox.bank.saveExerciseData({
    subjectId: subj.id,
    chapterId: ch2.id,
    title: 'Tích phân lượng giác',
    prompt: '$$\\int_0^{\\pi/2} \\sin^2 x\\,dx$$',
    solution: '$$\\frac{\\pi}{4}$$',
    diff: 4,
    status: 'review',
  });
  assert.ok(ex1 && ex2);

  // Cycle status todo -> review -> done
  assert.equal(sandbox.bank.cycleStatus(ex1.id), 'review');
  assert.equal(sandbox.bank.cycleStatus(ex1.id), 'done');

  // Search & filter across tiers
  const foundMath = sandbox.bank.getFilteredExercises({ subjectId: subj.id, chapterId: '__all__', status: 'all', query: 'sin^2' });
  assert.equal(foundMath.length, 1);
  assert.equal(foundMath[0].id, ex2.id);

  const doneOnly = sandbox.bank.getFilteredExercises({ subjectId: subj.id, chapterId: '__all__', status: 'done', query: '' });
  assert.equal(doneOnly.length, 1);
  assert.equal(doneOnly[0].id, ex1.id);

  // Safe KaTeX rendering uses textContent (no raw HTML execution) and trust:false
  const fakeEl = { textContent: '' };
  sandbox.bank.renderMathInto(fakeEl, '<img src=x onerror=alert(1)> $x < 2$');
  assert.equal(fakeEl.textContent, '<img src=x onerror=alert(1)> $x < 2$');
  assert.equal(mathRenderCalls, 1);
  assert.equal(fakeEl._renderedWith.trust, false);

  // Persisted to localStorage and excluded from cloudSnapshot
  const savedBank = JSON.parse(storage.get('ls_exercises'));
  assert.equal(savedBank.chapters.length, 2);
  assert.equal(savedBank.items.length, 2);
  assert.equal('exercises' in sandbox.telegram.cloudSnapshot(), false);

  // Deleting Tier 2 chapter removes its Tier 3 exercises cleanly
  sandbox.bank.deleteChapter(ch1.id);
  assert.equal(sandbox.bank.getChapters(subj.id).length, 1);
  assert.equal(sandbox.bank.ensureBank().items.length, 1);
});

test('UI removes all start-study / review-now buttons and bundles offline KaTeX assets', () => {
  const html = fs.readFileSync('ui/index.html', 'utf8');
  const subjectsJs = fs.readFileSync('ui/js/subjects.js', 'utf8');

  assert.doesNotMatch(html, /Bắt đầu học|Ôn ngay|subj-start-btn|exam-study-btn|modal-start-study-btn|startStudyFromModal/);
  assert.doesNotMatch(subjectsJs, /Bắt đầu học|Ôn ngay|subj-start-btn|startStudy/);

  assert.equal(fs.existsSync('ui/vendor/katex/katex.min.css'), true);
  assert.equal(fs.existsSync('ui/vendor/katex/katex.min.js'), true);
  assert.equal(fs.existsSync('ui/vendor/katex/contrib/auto-render.min.js'), true);
  assert.ok(fs.readdirSync('ui/vendor/katex/fonts').filter((f) => f.endsWith('.woff2')).length >= 15);
});

test('desktop cloud snapshot preserves allDay flag on events', () => {
  const sandbox = {
    State: {
      events: [{
        id: 'allday-1',
        title: 'Đăng kí học phần kì 2',
        date: '2027-01-13',
        start: '07:00',
        end: '22:00',
        allDay: true,
      }],
      tasks: [],
      notes: [],
      subjects: [],
    },
    URL,
    localStorage: {
      getItem: () => '[]',
    },
  };
  vm.createContext(sandbox);
  const source = fs.readFileSync('ui/js/telegram.js', 'utf8');
  vm.runInContext(`${source}\nthis.telegram = TelegramModule;`, sandbox);
  const snapshot = sandbox.telegram.cloudSnapshot();

  assert.equal(snapshot.events[0].allDay, true);
});
