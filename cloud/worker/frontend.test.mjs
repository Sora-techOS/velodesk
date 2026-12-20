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

function createFakeEl(tag = 'div') {
  const listeners = new Map();
  const children = [];
  let innerHtml = '';
  const el = {
    tagName: tag.toUpperCase(),
    className: '',
    textContent: '',
    title: '',
    type: '',
    style: { cssText: '' },
    dataset: {},
    disabled: false,
    checked: false,
    value: '',
    children,
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, []);
      listeners.get(type).push(fn);
    },
    click(ev = { stopPropagation() {} }) {
      for (const fn of listeners.get('click') || []) fn(ev);
    },
    appendChild(child) {
      children.push(child);
      return child;
    },
    get innerHTML() {
      return innerHtml;
    },
    set innerHTML(val) {
      innerHtml = String(val);
      if (val === '') children.length = 0;
    },
    querySelector(selector) {
      if (selector === '.subj-ex-btn') {
        const match = innerHtml.match(/<button[^>]*class="[^"]*subj-ex-btn[^"]*"[^>]*>([\s\S]*?)<\/button>/);
        if (!match) return null;
        if (!el._exBtn) el._exBtn = createFakeEl('button');
        el._exBtn.className = 'subj-link-btn subj-ex-btn';
        el._exBtn.textContent = match[1];
        return el._exBtn;
      }
      if (selector === '.subj-edit-btn') {
        if (!el._editBtn) el._editBtn = createFakeEl('button');
        return el._editBtn;
      }
      if (selector === '.subj-del-btn') {
        if (!el._delBtn) el._delBtn = createFakeEl('button');
        return el._delBtn;
      }
      return null;
    },
    querySelectorAll(selector) {
      if (selector === '.subj-link-btn' || selector === '.subj-link-btn[data-url]' || selector === '.subj-link-btn:not(.subj-ex-btn)') {
        if (!el._linkBtns) {
          el._linkBtns = [];
          const re = /<button([^>]*)class="([^"]*subj-link-btn[^"]*)"([^>]*)>([\s\S]*?)<\/button>/g;
          let m;
          while ((m = re.exec(innerHtml)) !== null) {
            const attrs = `${m[1]} ${m[3]}`;
            const cls = m[2];
            const urlMatch = attrs.match(/data-url="([^"]*)"/);
            const isExBtn = cls.includes('subj-ex-btn');
            if (selector === '.subj-link-btn[data-url]' && !urlMatch) continue;
            if (selector === '.subj-link-btn:not(.subj-ex-btn)' && isExBtn) continue;
            const btn = createFakeEl('button');
            btn.className = cls;
            btn.textContent = m[4];
            if (urlMatch) btn.dataset.url = urlMatch[1];
            el._linkBtns.push(btn);
          }
        }
        return el._linkBtns;
      }
      return [];
    },
  };
  return el;
}

function extractInlineFunction(html, name) {
  const marker = `function ${name}(`;
  const start = html.indexOf(marker);
  assert.notEqual(start, -1, `Expected inline function ${name} in ui/index.html`);
  let i = html.indexOf('{', start);
  assert.notEqual(i, -1, `Expected body for function ${name}`);
  let depth = 0;
  let quote = '';
  let escaped = false;
  for (; i < html.length; i += 1) {
    const ch = html[i];
    if (quote) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === quote) {
        quote = '';
      }
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      quote = ch;
      continue;
    }
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return html.slice(start, i + 1);
    }
  }
  throw new Error(`Unclosed function ${name}`);
}

test('SubjectsModule renders direct Exercise Bank shortcut with live count and invokes ExerciseBank.openForSubject', () => {
  const listEl = createFakeEl('div');
  const badgeEl = createFakeEl('span');
  const openedFor = [];
  const openedLinks = [];
  const switchedViews = [];
  let selectedSubject = '';
  let subjectsRendered = 0;

  const sandbox = {
    State: {
      now: new Date('2026-12-19T10:00:00'),
      subjects: [
        {
          id: 'subj-1',
          name: 'Giải tích',
          code: 'MA006',
          location: 'B3.12',
          links: [{ label: 'Courses UIT', url: 'https://courses.uit.edu.vn' }],
        },
        {
          id: 'subj-2',
          name: 'Lập trình C++',
          code: 'IT001',
          links: [],
        },
      ],
      exercises: {
        chapters: [],
        customSubjects: [],
        items: [
          { id: 'ex-1', subjectId: 'subj-1', title: 'Giới hạn cơ bản' },
          { id: 'ex-2', subjectId: 'subj-1', title: 'Tích phân lượng giác' },
        ],
      },
    },
    Date,
    Set,
    Map,
    localStorage: {
      getItem: () => null,
      setItem: () => {},
    },
    uid: () => `id-${Math.random().toString(36).slice(2, 8)}`,
    saveToStorage: () => {},
    switchMainView: (view) => switchedViews.push(view),
    fmtDate: (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
    escHtml: (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    document: {
      getElementById: (id) => {
        if (id === 'subject-locker-list') return listEl;
        if (id === 'subject-badge') return badgeEl;
        return null;
      },
      querySelectorAll: () => [],
      createElement: (tag) => createFakeEl(tag),
    },
    window: {
      open: (url) => openedLinks.push(url),
    },
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync('ui/js/subjects.js', 'utf8'), sandbox);
  vm.runInContext(fs.readFileSync('ui/js/exercises.js', 'utf8'), sandbox);
  vm.runInContext('this.subjects = SubjectsModule; this.bank = ExerciseBank;', sandbox);

  const origRender = sandbox.subjects.render.bind(sandbox.subjects);
  sandbox.subjects.render = () => {
    subjectsRendered += 1;
    origRender();
  };
  const origOpenForSubject = sandbox.bank.openForSubject;
  assert.equal(typeof origOpenForSubject, 'function', 'ExerciseBank.openForSubject should be defined');

  sandbox.subjects.render();
  assert.equal(listEl.children.length, 2);

  const card1 = listEl.children[0];
  assert.match(card1.innerHTML, /subj-ex-btn/);
  assert.match(card1.innerHTML, /Bài tập/);
  assert.match(card1.innerHTML, /\(2\)/);

  const card2 = listEl.children[1];
  assert.match(card2.innerHTML, /subj-ex-btn/);
  assert.match(card2.innerHTML, /Bài tập/);
  assert.doesNotMatch(card2.innerHTML, /\(0\)/);

  const realSelect = sandbox.bank.selectSubject.bind(sandbox.bank);
  sandbox.bank.openForSubject = (id) => {
    openedFor.push(id);
    return origOpenForSubject.call(sandbox.bank, id);
  };
  sandbox.bank.selectSubject = (id) => {
    selectedSubject = id;
    return realSelect(id);
  };

  sandbox.subjects.render();
  listEl.children[0].querySelector('.subj-ex-btn').click();
  assert.deepEqual(openedFor, ['subj-1']);
  assert.equal(selectedSubject, 'subj-1');
  assert.deepEqual(switchedViews, ['exercises']);
  assert.deepEqual(openedLinks, []);

  // Adding or deleting an exercise refreshes Subject Locker counts
  const rendersBefore = subjectsRendered;
  const created = sandbox.bank.saveExerciseData({
    subjectId: 'subj-1',
    title: 'Đạo hàm riêng',
    prompt: '$f_x$',
    solution: '',
  });
  assert.ok(subjectsRendered > rendersBefore);
  assert.match(listEl.children[0].innerHTML, /\(3\)/);

  const rendersBeforeDel = subjectsRendered;
  sandbox.bank.deleteExercise(created.id);
  assert.ok(subjectsRendered > rendersBeforeDel);
  assert.match(listEl.children[0].innerHTML, /\(2\)/);
});

test('index.html calendar includes all-day modal checkbox, week/day all-day strip, and workload skips allDay events', () => {
  const html = fs.readFileSync('ui/index.html', 'utf8');

  // Static structural checks
  assert.match(html, /id="ev-allday"/);
  assert.match(html, /onchange="toggleAllDayInput\(this\.checked\)"/);
  assert.match(html, /\.allday-row\s*\{[^}]*padding-right:\s*5px/);
  assert.match(html, /\.allday-pill/);
  assert.match(html, /allday-row/);
  assert.match(html, /mc-ev-chip[\s\S]{0,80}allday/);

  const elements = new Map();
  const makeEl = (id) => {
    if (!elements.has(id)) elements.set(id, createFakeEl('div'));
    return elements.get(id);
  };

  const today = new Date('2026-12-19T15:00:00');
  const allDayEv = {
    id: 'allday-1',
    title: 'Đăng kí học phần',
    date: '2026-12-19',
    start: '07:00',
    end: '22:00',
    color: 'ev-amber',
    category: 'deadline',
    allDay: true,
    diff: 0,
  };
  const timedEv = {
    id: 'timed-1',
    title: 'Giải tích',
    date: '2026-12-19',
    start: '08:00',
    end: '10:00',
    color: 'ev-purple',
    category: 'school',
    diff: 2,
  };

  const sandbox = {
    State: {
      now: today,
      viewDate: new Date('2026-12-19T15:00:00'),
      events: [allDayEv, timedEv],
      editingEventId: null,
      selectedColor: 'ev-amber',
      selectedCategory: 'deadline',
      selectedRecur: 'none',
      selectedDiff: 0,
    },
    HOUR_H: 60,
    HOURS: Array.from({ length: 24 }, (_, i) => i),
    DOW_SHORT: ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'],
    Date,
    Math,
    Number,
    Array,
    Object,
    String,
    Boolean,
    Set,
    Map,
    setTimeout: () => 0,
    uid: () => 'new-ev-1',
    fmtDate: (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
    escHtml: (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    getEventsForDate: (dStr) => sandbox.State.events.filter((e) => e.date === dStr),
    getWeekMon: (d) => {
      const r = new Date(d);
      r.setDate(d.getDate() - ((d.getDay() + 6) % 7));
      return r;
    },
    renderExamRadar: () => {},
    saveToStorage: () => {},
    closeModal: () => {},
    renderCalendar: () => {},
    renderMiniCal: () => {},
    showToast: () => {},
    openModal: (id) => { sandbox.lastOpenedEventId = id; },
    document: {
      getElementById: (id) => makeEl(id),
      createElement: (tag) => createFakeEl(tag),
      querySelectorAll: () => [],
    },
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);

  const fnNames = [
    'toggleAllDayInput',
    'mkAllDayPill',
    'mkChip',
    'renderWeekView',
    'renderDayView',
    'renderMonthView',
    'saveEvent',
    'updateUpcoming',
    'updateWorkload',
    'colorHex',
  ];
  vm.runInContext(fnNames.map((n) => extractInlineFunction(html, n)).join('\n'), sandbox);

  // 1. updateWorkload skips allDay event hours (no 15.0h bar)
  sandbox.updateWorkload();
  const workloadHtml = makeEl('workload-bars').innerHTML;
  assert.match(workloadHtml, /Giải tích/);
  assert.match(workloadHtml, /2\.0h/);
  assert.doesNotMatch(workloadHtml, /Đăng kí học phần/);
  assert.doesNotMatch(workloadHtml, /15\.0h/);

  // 2. updateUpcoming shows today's all-day event even at 15:00 with "Cả ngày"
  sandbox.updateUpcoming();
  const upcomingChildren = makeEl('upcoming-list').children;
  const allDayUpcoming = upcomingChildren.find((c) => c.innerHTML.includes('Đăng kí học phần'));
  assert.ok(allDayUpcoming, 'Today all-day event should stay visible in upcoming list');
  assert.match(allDayUpcoming.innerHTML, /Cả ngày/);
  assert.doesNotMatch(allDayUpcoming.innerHTML, /07:00–22:00/);

  // 3. renderWeekView places allDay in .allday-row and keeps hourly grid to timed events only
  const weekContainer = createFakeEl('div');
  sandbox.renderWeekView(weekContainer);
  const weekAllDayRow = weekContainer.children.find((ch) => ch.className.includes('allday-row'));
  assert.ok(weekAllDayRow, 'renderWeekView should render .allday-row when visible days have all-day events');
  const weekAllDayPills = weekAllDayRow.children.flatMap((cell) => cell.children);
  assert.equal(weekAllDayPills.length, 1);
  assert.match(weekAllDayPills[0].className, /allday-pill/);
  assert.match(weekAllDayPills[0].textContent, /Đăng kí học phần/);
  weekAllDayPills[0].click();
  assert.equal(sandbox.lastOpenedEventId, 'allday-1');

  const weekBody = weekContainer.children.find((ch) => ch.className.includes('week-body'));
  const weekGridChips = weekBody.children.flatMap((col) => col.children).filter((ch) => ch.className.includes('event-chip'));
  assert.equal(weekGridChips.length, 1);
  assert.match(weekGridChips[0].innerHTML, /Giải tích/);

  // 4. renderDayView places allDay in .allday-row and keeps hourly grid to timed events only
  const dayContainer = createFakeEl('div');
  sandbox.renderDayView(dayContainer);
  const dayAllDayRow = dayContainer.children.find((ch) => ch.className.includes('allday-row'));
  assert.ok(dayAllDayRow, 'renderDayView should render .allday-row when day has all-day events');

  // 5. toggleAllDayInput disables time inputs and saveEvent persists allDay with 07:00–22:00
  makeEl('ev-title').value = 'Nghỉ lễ';
  makeEl('ev-date').value = '2026-12-25';
  makeEl('ev-start').value = '09:00';
  makeEl('ev-end').value = '10:00';
  makeEl('ev-location').value = '';
  makeEl('ev-note').value = '';
  makeEl('ev-allday').checked = true;
  sandbox.toggleAllDayInput(true);
  assert.equal(makeEl('ev-start').disabled, true);
  assert.equal(makeEl('ev-end').disabled, true);
  sandbox.saveEvent();
  const savedAllDay = sandbox.State.events.find((e) => e.title === 'Nghỉ lễ');
  assert.ok(savedAllDay);
  assert.equal(savedAllDay.allDay, true);
  assert.equal(savedAllDay.start, '07:00');
  assert.equal(savedAllDay.end, '22:00');

  sandbox.toggleAllDayInput(false);
  assert.equal(makeEl('ev-start').disabled, false);
  assert.equal(makeEl('ev-end').disabled, false);
});

test('SoraLobby animation engine handles blink/walk/pat states and pauses cleanly on hide/visibilitychange', () => {
  let rafSeq = 1;
  const rafQueue = new Map();
  const cancelledIds = [];
  const docListeners = new Map();
  const elements = new Map();
  const getEl = (id) => {
    if (!elements.has(id)) {
      elements.set(id, {
        id,
        src: '',
        textContent: '',
        innerHTML: '',
        hidden: false,
        disabled: false,
        value: '',
        dataset: {},
        style: {},
        classList: {
          _set: new Set(),
          add(c) { this._set.add(c); },
          remove(c) { this._set.delete(c); },
          toggle(c, force) {
            if (typeof force === 'boolean') {
              if (force) this._set.add(c); else this._set.delete(c);
              return force;
            }
            if (this._set.has(c)) { this._set.delete(c); return false; }
            this._set.add(c); return true;
          },
          contains(c) { return this._set.has(c); },
        },
        addEventListener() {},
        appendChild() {},
        focus() {},
        getBoundingClientRect: () => ({ left: 0, width: 1000 }),
      });
    }
    return elements.get(id);
  };

  const sandbox = {
    URL,
    Date,
    Set,
    Map,
    Math,
    State: { now: new Date('2026-12-19T20:00:00+07:00'), events: [], tasks: [], notes: [], subjects: [] },
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    requestAnimationFrame: (cb) => { const id = rafSeq++; rafQueue.set(id, cb); return id; },
    cancelAnimationFrame: (id) => { cancelledIds.push(id); rafQueue.delete(id); },
    setTimeout: () => 1,
    clearTimeout: () => {},
    document: {
      hidden: false,
      getElementById: (id) => getEl(id),
      createElement: () => getEl(`dyn-${Math.random()}`),
      addEventListener: (ev, fn) => { docListeners.set(ev, fn); },
    },
    MiniMode: { active: false },
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  for (const file of ['ui/js/natural-language.js', 'ui/js/sora-persona.js', 'ui/js/sora-lobby.js']) {
    vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox);
  }
  vm.runInContext('this.lobby = SoraLobby;', sandbox);

  sandbox.lobby.onShow();
  assert.equal(sandbox.lobby.running, true);
  assert.ok(rafQueue.size >= 1);

  sandbox.lobby.triggerPat();
  assert.equal(sandbox.lobby.state, 'react_smile');
  assert.equal(sandbox.lobby.activeFrame, 'smile');
  assert.ok(getEl('sora-bubble-vi').textContent.length > 5);
  assert.equal(getEl('sora-speech-bubble').dataset.mood, 'blush');

  // Hide cancels animation frame
  sandbox.lobby.onHide();
  assert.equal(sandbox.lobby.running, false);
  assert.ok(cancelledIds.length >= 1);

  // Re-show then simulate tab becoming hidden via visibilitychange
  sandbox.lobby.onShow();
  assert.equal(sandbox.lobby.running, true);
  sandbox.document.hidden = true;
  docListeners.get('visibilitychange')();
  assert.equal(sandbox.lobby.running, false);

  // Restoring visibility resumes animation
  sandbox.document.hidden = false;
  docListeners.get('visibilitychange')();
  assert.equal(sandbox.lobby.running, true);
});

test('SoraLobby.sendChat uses /api/chat when cloud configured, falls back offline cleanly, and prunes local memory at 7 days', async () => {
  const storage = new Map();
  const nowMs = Date.now();
  const eightDaysAgo = nowMs - 8 * 86400 * 1000;
  storage.set('ls_sora_chat_memory', JSON.stringify([
    { role: 'user', text: 'old expired turn', ts: eightDaysAgo },
    { role: 'assistant', text: 'recent reply', ts: nowMs - 1000 },
  ]));

  const elements = new Map();
  const getEl = (id) => {
    if (!elements.has(id)) {
      elements.set(id, {
        id,
        src: '',
        textContent: '',
        innerHTML: '',
        hidden: false,
        disabled: false,
        value: '',
        dataset: {},
        style: {},
        classList: { add() {}, remove() {}, toggle() {} },
        addEventListener() {},
        focus() {},
      });
    }
    return elements.get(id);
  };

  let cloudModeShouldFail = false;
  const sandbox = {
    URL,
    Date,
    Set,
    Map,
    Math,
    State: { now: new Date('2026-12-19T17:32:00+07:00'), events: [], tasks: [], notes: [], subjects: [] },
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: (k) => storage.delete(k),
    },
    document: {
      hidden: false,
      getElementById: (id) => getEl(id),
      addEventListener: () => {},
    },
    TelegramModule: {
      readConfig: () => ({ cloudUrl: 'https://velodesk-bot.velodesk-sora.workers.dev' }),
      cloudRequest: async (path, opts) => {
        if (cloudModeShouldFail) throw new Error('network offline');
        assert.equal(path, '/api/chat');
        assert.equal(opts.method, 'POST');
        return {
          ok: true,
          reply: 'Chào anh.',
          replyJa: '',
          mood: 'happy',
          mutated: false,
          chatMemory: [
            { role: 'user', text: opts.body.text, ts: Date.now() },
            { role: 'assistant', text: 'Chào anh.', ts: Date.now() },
          ],
        };
      },
      applyCloudSnapshot: async () => {},
    },
    saveToStorage: () => {},
    renderCalendar: () => {},
    renderMiniCal: () => {},
    renderTasks: () => {},
    renderNotes: () => {},
    updateWorkload: () => {},
    updateUpcoming: () => {},
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  for (const file of ['ui/js/natural-language.js', 'ui/js/sora-persona.js', 'ui/js/sora-lobby.js']) {
    vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox);
  }
  vm.runInContext('this.lobby = SoraLobby;', sandbox);

  // 1. Cloud path succeeds
  const cloudRes = await sandbox.lobby.sendChat('hi em');
  assert.equal(cloudRes.source, 'cloud');
  assert.equal(cloudRes.reply, 'Chào anh.');
  assert.equal(cloudRes.mood, 'happy');
  assert.equal(getEl('sora-bubble-vi').textContent, 'Chào anh.');
  assert.equal(getEl('lobby-chat-input').disabled, false);

  // 2. Offline fallback executes local NLU mutation and prunes >7 day memory
  cloudModeShouldFail = true;
  storage.set('ls_sora_chat_memory', JSON.stringify([
    { role: 'user', text: 'too old', ts: Date.now() - 8 * 86400 * 1000 },
    { role: 'assistant', text: 'keep me', ts: Date.now() - 2000 },
  ]));
  const localRes = await sandbox.lobby.sendChat('thêm lịch cả ngày 13/1 nhắc tui đăng kí học phần');
  assert.equal(localRes.source, 'local');
  assert.equal(sandbox.State.events.length, 1);
  assert.equal(sandbox.State.events[0].allDay, true);
  assert.equal(sandbox.State.events[0].date, '2027-01-13');
  const savedMem = JSON.parse(storage.get('ls_sora_chat_memory'));
  assert.equal(savedMem.some((m) => m.text === 'too old'), false);
  assert.equal(savedMem.some((m) => m.text === 'keep me'), true);
  assert.equal(savedMem.some((m) => m.role === 'user' && m.text.includes('13/1')), true);
  assert.equal(getEl('lobby-chat-input').disabled, false);
});

test('SoraLobby recovers cleanly when custom chibi sprite fails to load', () => {
  const storage = new Map();
  const imgEl = {
    id: 'sora-chibi-img',
    src: '',
    dataset: {},
    style: {},
    onerror: null,
  };
  const sandbox = {
    URL,
    Date,
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: (k) => storage.delete(k),
    },
    document: {
      hidden: false,
      getElementById: (id) => (id === 'sora-chibi-img' ? imgEl : null),
      addEventListener: () => {},
    },
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync('ui/js/sora-lobby.js', 'utf8'), sandbox);
  vm.runInContext('this.lobby = SoraLobby;', sandbox);

  sandbox.lobby.setCustomSprite('data:image/png;base64,broken');
  assert.equal(storage.get('ls_chibi_custom_sprite'), 'data:image/png;base64,broken');
  assert.equal(imgEl.src, 'data:image/png;base64,broken');

  imgEl.onerror();
  assert.equal(storage.has('ls_chibi_custom_sprite'), false);
  assert.equal(imgEl.src, './images/chibi/sora-chibi-idle.png');
});

test('ui/index.html wires Sora Sanctuary Lobby view, 3-tab switcher, and body.lobby-mode backdrop hiding', () => {
  const html = fs.readFileSync('ui/index.html', 'utf8');
  assert.match(html, /id="ws-tab-lobby"/);
  assert.match(html, /id="sora-lobby-view"/);
  assert.match(html, /sora-room-night\.jpg/);
  assert.match(html, /sora-chibi-idle\.png/);
  assert.match(html, /src="\.\/js\/sora-lobby\.js"/);
  assert.match(html, /ls_v28_lobby_defaulted/);
  assert.match(html, /body\.lobby-mode #sora-art-layer/);
  assert.match(html, /document\.body\.classList\.toggle\('lobby-mode'/);
});

test('SoraLobby v2.9 2.5D NavMesh math, schedule-aware desk study occlusion, 2-zone touch, and diegetic HUD cues', () => {
  const elements = new Map();
  const getEl = (id) => {
    if (!elements.has(id)) {
      elements.set(id, {
        id,
        src: '',
        textContent: '',
        innerHTML: '',
        hidden: false,
        disabled: false,
        value: '',
        dataset: {},
        style: {},
        classList: {
          _set: new Set(),
          add(c) { this._set.add(c); },
          remove(c) { this._set.delete(c); },
          toggle(c, force) {
            if (typeof force === 'boolean') {
              if (force) this._set.add(c); else this._set.delete(c);
              return force;
            }
            if (this._set.has(c)) { this._set.delete(c); return false; }
            this._set.add(c); return true;
          },
          contains(c) { return this._set.has(c); },
        },
        addEventListener() {},
        appendChild() {},
        focus() {},
        getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }),
      });
    }
    return elements.get(id);
  };

  const sandbox = {
    URL,
    Date,
    Set,
    Map,
    Math,
    State: {
      now: new Date('2026-12-20T09:30:00+07:00'),
      events: [
        {
          id: 'allday-1',
          title: 'Đăng kí học phần kì 2',
          date: '2026-12-20',
          start: '07:00',
          end: '22:00',
          allDay: true,
          category: 'deadline',
        },
        {
          id: 'exam-soon',
          title: 'Thi Giải tích',
          date: '2026-12-22',
          start: '09:30',
          end: '11:30',
          category: 'exam',
        },
      ],
      tasks: [],
      notes: [],
      subjects: [],
      exercises: {
        items: [
          { id: 'ex-1', status: 'done' },
          { id: 'ex-2', status: 'todo' },
        ],
      },
    },
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    setTimeout: () => 1,
    clearTimeout: () => {},
    document: {
      hidden: false,
      documentElement: { getAttribute: () => 'dark' },
      getElementById: (id) => getEl(id),
      createElement: () => getEl(`dyn-${Math.random()}`),
      addEventListener: () => {},
    },
    MiniMode: { active: false },
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  for (const file of ['ui/js/natural-language.js', 'ui/js/sora-persona.js', 'ui/js/sora-lobby.js']) {
    vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox);
  }
  vm.runInContext('this.lobby = SoraLobby;', sandbox);

  const lobby = sandbox.lobby;

  // 1. Perspective scale & NavMesh pure math
  assert.equal(lobby.perspectiveScale(76), 0.86);
  assert.equal(lobby.perspectiveScale(94), 1.06);
  assert.equal(lobby.perspectiveScale(50), 0.86);
  assert.equal(lobby.perspectiveScale(120), 1.06);
  assert.equal(lobby.easeInOutSine(0), 0);
  assert.equal(lobby.easeInOutSine(1), 1);
  assert.equal(lobby.isPointInFloor(28, 83), true);
  assert.equal(lobby.isPointInFloor(58.9, 50), false);
  const clamped = lobby.clampToFloor(99, 50);
  assert.equal(clamped.y, 76);
  assert.equal(clamped.x, 48);
  const bezEnd = lobby.evalBezier({ x: 20, y: 80 }, { x: 40, y: 86 }, { x: 60, y: 82 }, 1);
  assert.equal(bezEnd.x, 60);
  assert.equal(bezEnd.y, 82);

  // 2. All-day events MUST NOT lock Sora to the study desk
  assert.equal(lobby.resolveActiveStudyEvent(sandbox.State.events, new Date('2026-12-20T09:30:00+07:00')), null);

  // 3. Timed class activates Schedule-Aware Desk Study + Chair Backrest Occluder
  const timedClass = {
    id: 'class-1',
    title: 'Nhập môn lập trình',
    date: '2026-12-20',
    start: '09:00',
    end: '11:00',
    category: 'school',
  };
  sandbox.State.events.push(timedClass);
  const active = lobby.resolveActiveStudyEvent(sandbox.State.events, new Date('2026-12-20T09:30:00+07:00'));
  assert.equal(active.id, 'class-1');

  lobby.syncScheduleBehavior(new Date('2026-12-20T09:30:00+07:00'), { immediate: true });
  assert.equal(lobby.state, 'sit_study');
  assert.equal(lobby.chairOccluderActive, true);
  assert.equal(getEl('sora-chair-occluder').hidden, false);
  assert.equal(lobby.activeFrame, 'sit-study');

  // Touching Sora while studying keeps her studying with a nudge
  const studyTouch = lobby.triggerTouch('head', 10000);
  assert.equal(studyTouch.zone, 'study');
  assert.equal(studyTouch.frame, 'sit-study');

  // When timed class ends, Sora stands up and disables the chair backrest occluder
  lobby.syncScheduleBehavior(new Date('2026-12-20T11:30:00+07:00'));
  assert.equal(lobby.chairOccluderActive, false);
  assert.equal(getEl('sora-chair-occluder').hidden, true);
  assert.equal(lobby.state, 'walk');

  // 4. 2-zone Honkai-style touch hitbox: head-pat vs body-poke vs 3x pout
  lobby.state = 'idle';
  const headRes = lobby.triggerTouch('head', 20000);
  assert.equal(headRes.frame, 'pat-bliss');
  assert.equal(lobby.state, 'react_pat');
  assert.equal(lobby.activeFrame, 'pat-bliss');

  const p1 = lobby.triggerTouch('body', 21000);
  assert.equal(p1.frame, 'flustered');
  assert.equal(p1.pout, false);
  const p2 = lobby.triggerTouch('body', 22000);
  assert.equal(p2.pout, false);
  const p3 = lobby.triggerTouch('body', 23000);
  assert.equal(p3.frame, 'flustered');
  assert.equal(p3.pout, true);
  assert.equal(lobby.mood, 'warn');

  // 5. Vision Pulse & Diegetic Wall Calendar / Bookshelf HUD cues
  lobby.triggerVisionPulse(2200);
  assert.equal(lobby.visionPulseActive, true);
  assert.equal(getEl('sora-lobby-view').classList.contains('vision-pulse'), true);
  lobby.clearVisionPulse();
  assert.equal(lobby.visionPulseActive, false);
  assert.equal(getEl('sora-lobby-view').classList.contains('vision-pulse'), false);

  lobby.refreshHud();
  assert.equal(getEl('diegetic-cal-day').textContent, '20');
  assert.equal(getEl('diegetic-cal-month').textContent, 'TH12');
  assert.equal(getEl('diegetic-cal-pin').classList.contains('urgent'), true);
  assert.equal(getEl('diegetic-allday-sticky').hidden, false);
  assert.match(getEl('diegetic-allday-sticky').textContent, /Đăng kí học phần/);
  assert.match(getEl('hs-desk-tip').textContent, /Hôm nay: 1 tiết/);
  assert.match(getEl('hs-bookshelf-tip').textContent, /1\/2 đã nắm/);
});

test('v2.9 2.5D Diegetic Dorm sprites, chair occluder asset, and 6 hotspot controls are bundled', () => {
  const requiredAssets = [
    'ui/images/lobby/sora-room-night.jpg',
    'ui/images/lobby/chair-back-cutout.png',
    'ui/images/chibi/sora-chibi-idle.png',
    'ui/images/chibi/sora-chibi-blink.png',
    'ui/images/chibi/sora-chibi-smile.png',
    'ui/images/chibi/sora-chibi-walk1.png',
    'ui/images/chibi/sora-chibi-walk2.png',
    'ui/images/chibi/sora-chibi-pat-bliss.png',
    'ui/images/chibi/sora-chibi-flustered.png',
    'ui/images/chibi/sora-chibi-sit-study.png',
  ];
  for (const asset of requiredAssets) {
    assert.equal(fs.existsSync(asset), true, `Missing required 2.5D asset: ${asset}`);
  }

  const html = fs.readFileSync('ui/index.html', 'utf8');
  for (const id of [
    'sora-stage-frame',
    'sora-window-fx',
    'sora-lamp-glow',
    'sora-chair-occluder',
    'hs-window',
    'hs-desk-lamp',
    'hs-wall-calendar',
    'hs-desk-notebook',
    'hs-study-chair',
    'hs-desk-phone',
    'hs-alarm-clock',
    'hs-bookshelf',
    'diegetic-cal-pin',
    'diegetic-allday-sticky',
    'lobby-vision-btn',
  ]) {
    assert.match(html, new RegExp(`id="${id}"`), `Missing #${id} in ui/index.html`);
  }
});

test('v3.0 SoraDormSky real-time 4-phase lighting cycle & overrides and SoraPersona 4-phase window/lamp lines', () => {
  const sandbox = { Date, Math };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync('ui/js/dorm3d/sky-lighting.js', 'utf8'), sandbox);
  vm.runInContext(fs.readFileSync('ui/js/sora-persona.js', 'utf8'), sandbox);
  vm.runInContext('this.sky = SoraDormSky; this.persona = SoraPersona;', sandbox);

  const mkTime = (h, m) => new Date(2026, 11, 20, h, m, 0);
  assert.equal(sandbox.sky.resolveTimePhase(mkTime(5, 29), 'auto'), 'night');
  assert.equal(sandbox.sky.resolveTimePhase(mkTime(5, 30), 'auto'), 'morning');
  assert.equal(sandbox.sky.resolveTimePhase(mkTime(11, 59), 'auto'), 'morning');
  assert.equal(sandbox.sky.resolveTimePhase(mkTime(12, 0), 'auto'), 'day');
  assert.equal(sandbox.sky.resolveTimePhase(mkTime(16, 29), 'auto'), 'day');
  assert.equal(sandbox.sky.resolveTimePhase(mkTime(16, 30), 'auto'), 'sunset');
  assert.equal(sandbox.sky.resolveTimePhase(mkTime(18, 29), 'auto'), 'sunset');
  assert.equal(sandbox.sky.resolveTimePhase(mkTime(18, 30), 'auto'), 'night');

  // Manual preview overrides win over system clock
  assert.equal(sandbox.sky.resolveTimePhase(mkTime(22, 0), 'morning'), 'morning');
  assert.equal(sandbox.sky.resolveTimePhase(mkTime(9, 0), 'sunset'), 'sunset');
  assert.equal(sandbox.sky.resolveTimePhase(mkTime(9, 0), 'night'), 'night');

  // Night automatically enables desk lamp; morning/day keep it off by default
  assert.equal(sandbox.sky.PHASES.night.autoLamp, true);
  assert.equal(sandbox.sky.PHASES.morning.autoLamp, false);
  assert.equal(sandbox.sky.PHASES.day.autoLamp, false);

  // Persona time-of-day window & lamp lines
  const mLine = sandbox.persona.lobbyWindowLine('morning', 1);
  const sLine = sandbox.persona.lobbyWindowLine('sunset', 1);
  const nLine = sandbox.persona.lobbyWindowLine('night', 1);
  assert.notEqual(mLine, sLine);
  assert.notEqual(sLine, nLine);
  assert.ok(sandbox.persona.lobbyLampLine(true, 1).length > 10);
  assert.ok(sandbox.persona.lobbyLampLine(false, 1).length > 10);
});

test('v3.0 SoraDormRoom A* pathfinding avoids furniture obstacles and snaps blocked clicks cleanly', () => {
  const sandbox = { Math, Number, Set, Map, Uint8Array, Float32Array };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync('ui/js/dorm3d/room.js', 'utf8'), sandbox);
  vm.runInContext('this.room = SoraDormRoom;', sandbox);

  const room = sandbox.room;
  // All standing waypoints must be walkable
  for (const id of ['WP_RUG_CENTER', 'WP_WINDOW_GAZE', 'WP_DESK_FRONT', 'WP_BOOKSHELF', 'WP_BED_EDGE']) {
    const wp = room.WAYPOINTS[id];
    assert.equal(room.isPointWalkable(wp.x, wp.z), true, `Waypoint ${id} should be walkable`);
  }

  // Points inside desk, bookshelf, and bed must be blocked
  assert.equal(room.isPointWalkable(-0.65, -1.98), false);
  assert.equal(room.isPointWalkable(1.82, -2.14), false);
  assert.equal(room.isPointWalkable(2.12, 0.94), false);

  // Clicking inside the bed snaps cleanly to nearest walkable floor point
  const snapped = room.findNearestWalkable(2.12, 0.94);
  assert.equal(room.isPointWalkable(snapped.x, snapped.z), true);

  // A* routes around the desk & chair from window to bookshelf without entering any obstacle
  const path = room.findPath(room.WAYPOINTS.WP_WINDOW_GAZE, room.WAYPOINTS.WP_BOOKSHELF);
  assert.ok(path.length >= 2, 'Path around desk/chair should have multiple waypoints');
  for (const pt of path) {
    assert.equal(room.isPointWalkable(pt.x, pt.z), true, `Path point (${pt.x}, ${pt.z}) must be walkable`);
  }
  const last = path[path.length - 1];
  assert.ok(Math.hypot(last.x - room.WAYPOINTS.WP_BOOKSHELF.x, last.z - room.WAYPOINTS.WP_BOOKSHELF.z) < 0.05);
});

test('v3.0 Three.js bundle constructs 3D Dorm room, sky system, and articulated Chibi Sora with 2-zone hitboxes offline', () => {
  const requiredFiles = [
    'ui/vendor/three/sora-three.min.js',
    'ui/js/dorm3d/textures.js',
    'ui/js/dorm3d/sky-lighting.js',
    'ui/js/dorm3d/character.js',
    'ui/js/dorm3d/room.js',
    'ui/js/dorm3d/engine.js',
  ];
  for (const f of requiredFiles) {
    assert.equal(fs.existsSync(f), true, `Missing v3.0 3D file: ${f}`);
  }
  for (const facePng of [
    'ui/images/chibi/faces/face-idle.png',
    'ui/images/chibi/faces/face-blink.png',
    'ui/images/chibi/faces/face-smile.png',
    'ui/images/chibi/faces/face-flustered.png',
  ]) {
    assert.equal(fs.existsSync(facePng), true, `Missing manga face decal PNG: ${facePng}`);
  }

  const html = fs.readFileSync('ui/index.html', 'utf8');
  assert.doesNotMatch(html, /unpkg\.com\/three|cdn\.jsdelivr\.net\/npm\/three|cdnjs\.cloudflare\.com\/ajax\/libs\/three/i);
  for (const id of ['sora-3d-container', 'sora-3d-canvas', 'dorm3d-speech-anchor', 'dorm3d-hover-tip', 'dorm3d-vision-pins', 'dorm-phase-pill', 'sora-bubble-action']) {
    assert.match(html, new RegExp(`id="${id}"`), `Missing #${id} in ui/index.html`);
  }

  // Construct real Three.js Scene + Room + Sky + Chibi Sora inside VM using bundled sora-three.min.js
  const noopCtx = new Proxy({}, {
    get: (_t, prop) => {
      if (prop === 'createLinearGradient' || prop === 'createRadialGradient') {
        return () => ({ addColorStop() {} });
      }
      return () => {};
    },
  });
  const sandbox = {
    window: {},
    self: {},
    navigator: { userAgent: '' },
    document: {
      createElement: () => ({ width: 512, height: 512, getContext: () => noopCtx }),
      createElementNS: () => ({}),
    },
    Date,
    Math,
    Number,
    Set,
    Map,
    Uint8Array,
    Float32Array,
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  for (const f of requiredFiles) {
    vm.runInContext(fs.readFileSync(f, 'utf8'), sandbox);
  }
  vm.runInContext(`
    const THREE = globalThis.THREE;
    const scene = new THREE.Scene();
    const grad = SoraDormTextures.createToonGradientMap(THREE);
    const room = SoraDormRoom.build(THREE, scene, grad);
    const sky = SoraDormSky.createSystem(THREE, scene, room);
    const chibi = SoraChibi3D.create(THREE, grad);
    scene.add(chibi.root);

    let headMeshes = 0;
    let bodyMeshes = 0;
    chibi.root.traverse((obj) => {
      if (obj.isMesh && obj.userData.interactable === 'sora') {
        if (obj.userData.soraZone === 'head') headMeshes += 1;
        if (obj.userData.soraZone === 'body') bodyMeshes += 1;
      }
    });

    const hasSkyDome = Boolean(scene.getObjectByName('dorm_sky_dome_360'));

    for (const mode of ['idle', 'walk', 'sit_study', 'react_pat', 'react_flustered']) {
      chibi.update(0.016, { mode, lookYaw: 0.2 });
    }
    sky.setOverride('morning');
    sky.update(0.05);
    sky.setOverride('sunset');
    sky.update(0.05);
    const lampState = sky.toggleLamp();

    this.verify3d = {
      revision: THREE.REVISION,
      hasOrbitControls: typeof THREE.OrbitControls === 'function',
      hasOutlineEffect: typeof THREE.OutlineEffect === 'function',
      hasSkyDome,
      interactables: Object.keys(room.interactableGroups).sort(),
      headMeshes,
      bodyMeshes,
      lampState,
      finalExpr: chibi.getExpression(),
    };
  `, sandbox);

  assert.equal(sandbox.verify3d.hasOrbitControls, true);
  assert.equal(sandbox.verify3d.hasOutlineEffect, true);
  assert.equal(sandbox.verify3d.hasSkyDome, true);
  assert.deepEqual(
    [...sandbox.verify3d.interactables],
    ['bookshelf', 'calendar', 'chair', 'clock', 'desk', 'device', 'lamp']
  );
  assert.ok(sandbox.verify3d.headMeshes >= 15, 'Expected sculpted Kashikaze bob hair & face meshes');
  assert.ok(sandbox.verify3d.bodyMeshes >= 25, 'Expected detailed articulated cardigan/skirt/limb meshes');
  assert.equal(sandbox.verify3d.finalExpr, 'flustered');
});

test('v3.0 Sora-Ayaka persona, compact Manga bubble summarizer, and 5-9s auto-dismiss timer', () => {
  let scheduledMs = 0;
  let scheduledCb = null;
  const bubbleClasses = new Set();
  const els = {
    'sora-speech-bubble': {
      dataset: {},
      classList: {
        add: (c) => bubbleClasses.add(c),
        remove: (c) => bubbleClasses.delete(c),
        contains: (c) => bubbleClasses.has(c),
      },
    },
    'sora-bubble-vi': { textContent: '' },
    'sora-bubble-ja': { textContent: '', hidden: true },
    'sora-bubble-action': { textContent: '', hidden: true, dataset: {} },
  };
  const sandbox = {
    Date,
    Math,
    Set,
    Map,
    setTimeout: (cb, ms) => { scheduledCb = cb; scheduledMs = ms; return 42; },
    clearTimeout: () => {},
    document: { getElementById: (id) => els[id] || null },
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync('ui/js/sora-persona.js', 'utf8'), sandbox);
  vm.runInContext(fs.readFileSync('ui/js/sora-lobby.js', 'utf8'), sandbox);
  vm.runInContext('this.persona = SoraPersona; this.lobby = SoraLobby;', sandbox);

  // 1. Persona speaks faithfully as Honda Sora (tớ) to Sakurai Ayaka (Ayaka / cậu)
  assert.match(sandbox.persona.greeting(), /Ayaka|tớ|cậu/i);
  assert.doesNotMatch(sandbox.persona.greeting(), /\banh\b|\bem\b/i);
  assert.match(sandbox.persona.lobbyPatLine(1), /Ayaka|tớ|cậu/i);
  assert.doesNotMatch(sandbox.persona.lobbyPatLine(1), /\banh\b|\bem\b/i);

  // 2. Short reply stays untouched and auto-dismisses in ~5.8s
  sandbox.lobby.showSpeech('Được thôi, Ayaka.', { summarize: true });
  assert.equal(els['sora-bubble-vi'].textContent, 'Được thôi, Ayaka.');
  assert.equal(els['sora-bubble-action'].hidden, true);
  assert.equal(bubbleClasses.has('visible'), true);
  assert.ok(scheduledMs >= 5000 && scheduledMs <= 7000);
  scheduledCb();
  assert.equal(bubbleClasses.has('visible'), false);

  // 3. Multi-line schedule reply summarizes cleanly for Manga bubble + exposes Calendar action chip
  const longAgenda = [
    'Lịch hôm nay của Ayaka đây:',
    '• 07:30–09:30 — Giải tích · 📍 B1.04',
    '• 13:30–15:30 — Nhập môn lập trình · 📍 C202',
    '• 19:00–21:00 — Hóa học · 📍 B3.12',
    '📌 Còn 4 việc chưa hoàn thành.',
  ].join('\n');
  sandbox.lobby.showSpeech(longAgenda, { summarize: true });
  assert.ok(els['sora-bubble-vi'].textContent.length <= 140);
  assert.equal(els['sora-bubble-action'].hidden, false);
  assert.equal(els['sora-bubble-action'].dataset.action, 'calendar');
  assert.ok(scheduledMs >= 7500 && scheduledMs <= 10000);
});
