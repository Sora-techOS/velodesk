import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

test('desktop cloud snapshot shares notes and exercises cleanly while stripping private record metadata', () => {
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
      notes: [{ id: 'note-1', text: 'shared encrypted quick note', createdAt: 100 }],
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
      exercises: {
        chapters: [{ id: 'ch-1', subjectId: 'subject-1', name: 'Chương 1' }],
        items: [{ id: 'ex-1', subjectId: 'subject-1', chapterId: 'ch-1', title: 'Bài 1', prompt: '$x^2$' }],
        customSubjects: [],
      },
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

  assert.equal(snapshot.source, 'pc');
  assert.equal(snapshot.notes.length, 1);
  assert.equal(snapshot.notes[0].text, 'shared encrypted quick note');
  assert.equal(snapshot.exercises.items.length, 1);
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
  assert.equal(sandbox.telegram.cloudSnapshot().notes.length, 2);

  // Local un-uploaded exercises must NEVER be wiped when cloud returns empty exercises without tombstones
  sandbox.State.exercises = {
    chapters: [{ id: 'ch-local', subjectId: 's1', name: 'Chương 1', updatedAt: 10 }],
    items: [{ id: 'ex-local', subjectId: 's1', chapterId: 'ch-local', title: 'Bài cũ trên PC', updatedAt: 10 }],
    customSubjects: [],
  };
  await sandbox.telegram.applyCloudSnapshot({
    events: [],
    tasks: [],
    subjects: [],
    notes: [],
    exercises: { chapters: [], items: [], customSubjects: [] },
    tombstones: [],
    pendingNotes: [],
  });
  assert.equal(sandbox.State.exercises.items.length, 1);
  assert.equal(sandbox.State.exercises.items[0].id, 'ex-local');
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

  // Persisted to localStorage and included in shared encrypted cloudSnapshot
  const savedBank = JSON.parse(storage.get('ls_exercises'));
  assert.equal(savedBank.chapters.length, 2);
  assert.equal(savedBank.items.length, 2);
  assert.equal(sandbox.telegram.cloudSnapshot().exercises.items.length, 2);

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

function makeMusicEl(tag = 'div') {
  const classes = new Set();
  const children = [];
  let _innerHTML = '';
  return {
    tagName: tag.toUpperCase(),
    textContent: '',
    get innerHTML() { return _innerHTML; },
    set innerHTML(v) {
      _innerHTML = String(v || '');
      if (_innerHTML === '') children.length = 0;
    },
    title: '',
    hidden: false,
    disabled: false,
    children,
    style: { setProperty() {} },
    classList: {
      add(...cs) { cs.forEach((c) => classes.add(c)); },
      remove(...cs) { cs.forEach((c) => classes.delete(c)); },
      toggle(c, force) {
        if (typeof force === 'boolean') {
          if (force) classes.add(c); else classes.delete(c);
          return force;
        }
        if (classes.has(c)) { classes.delete(c); return false; }
        classes.add(c); return true;
      },
      contains(c) { return classes.has(c); },
    },
    addEventListener() {},
    appendChild(child) {
      child._parentChildren = children;
      children.push(child);
      return child;
    },
    remove() {
      const parentList = this._parentChildren;
      if (parentList) {
        const i = parentList.indexOf(this);
        if (i >= 0) parentList.splice(i, 1);
      }
    },
    setAttribute(k, v) { this[k] = v; },
    getAttribute(k) { return this[k]; },
    removeAttribute(k) { delete this[k]; },
    scrollIntoView() {},
  };
}

test('MusicStage parses LRC timestamps/offsets, syncs active lyric, seeks Spotify optimistically, and forwards media transport', () => {
  const elements = new Map();
  const getEl = (id) => {
    if (!elements.has(id)) {
      elements.set(id, makeMusicEl('div'));
    }
    return elements.get(id);
  };

  let seekedTo = null;
  const mediaActions = [];
  const sandbox = {
    URL,
    Date,
    Set,
    Map,
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Promise,
    performance: { now: () => 1000 },
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    setInterval: () => 1,
    clearInterval: () => {},
    setTimeout,
    clearTimeout,
    document: {
      hidden: false,
      getElementById: (id) => getEl(id),
      createElement: (tag) => makeMusicEl(tag),
      addEventListener: () => {},
    },
    window: {
      innerWidth: 1180,
      innerHeight: 700,
      electronAPI: {
        seekSpotify: async (ms) => { seekedTo = ms; return true; },
        sendMediaKey: (action) => { mediaActions.push(action); },
        onSpotifyUpdate: () => {},
      },
    },
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync('ui/js/music-stage.js', 'utf8'), sandbox);
  vm.runInContext('this.stage = MusicStage;', sandbox);

  const stage = sandbox.stage;
  // Per LRC spec, positive [offset:+500] shifts timestamps 500ms EARLIER (baseMs - offsetMs),
  // and NetEase/ZingMP3 credit header lines are filtered out.
  const parsed = stage.parseLrc(
    '[offset:500]\n[ti:Demo]\n[00:00.50]作词 : Demo Writer\n[00:01.00]Sáng tác: Ca sĩ Demo\n[00:10.00][00:30.25]Repeat line\n[00:12.50]\n[00:18.500]Middle line\n[00:20.00]\n[00:29.50]After break'
  );
  assert.equal(parsed.length, 5);
  assert.equal(parsed[0].timeMs, 9500);
  assert.equal(parsed[1].timeMs, 18000);
  assert.equal(parsed[1].text, 'Middle line');
  assert.equal(parsed[2].timeMs, 19500);
  assert.equal(parsed[2].text, '♪', 'Instrumental gaps >=8s must be preserved');
  assert.equal(parsed[3].timeMs, 29000);
  assert.equal(parsed[4].timeMs, 29750);

  assert.equal(stage.findActiveLineIndex(parsed, 9000), -1);
  assert.equal(stage.findActiveLineIndex(parsed, 9500), 0);
  assert.equal(stage.findActiveLineIndex(parsed, 22000), 2);
  assert.equal(stage.findActiveLineIndex(parsed, 99999), 4);

  stage.state = {
    found: true,
    playing: true,
    track: 'Anytime Anywhere',
    artist: 'milet',
    album: '',
    thumbnail: '',
    basePositionMs: 12000,
    durationMs: 230000,
    anchorPerfNow: 1000,
    canSeek: true,
    volume: 1,
    muted: false,
  };
  stage.activeTrackKey = stage.normalizeKey('Anytime Anywhere', 'milet');
  stage.lyricsStatus = 'synced';
  stage.lyricsLines = parsed;
  stage.renderLyrics();

  // Synced trio renders strictly 3 lyric slots (prev, active, next)
  assert.equal(getEl('music-lyrics-list').classList.contains('trio-mode'), true);
  assert.equal(getEl('music-lyrics-list').children.length, 3);

  // Forward SMTC drift >90ms snaps immediately instead of lagging behind a 1500ms deadband
  stage.applySpotifySnapshot({
    found: true,
    playing: true,
    track: 'Anytime Anywhere',
    artist: 'milet',
    positionMs: 12350,
    durationMs: 230000,
    volume: 0.65,
    muted: false,
  });
  assert.equal(stage.state.basePositionMs, 12350);
  assert.equal(stage.state.volume, 0.65);

  stage.seekToMs(18500);
  assert.equal(seekedTo, 18500);
  assert.equal(stage.activeLineIndex, 1);
  assert.equal(getEl('music-time-cur').textContent, '00:18');
  const trioChildren = getEl('music-lyrics-list').children;
  const prevNode = trioChildren.find((n) => n.classList.contains('prev'));
  const activeNodeBefore = trioChildren.find((n) => n.classList.contains('active'));
  const nextNodeBefore = trioChildren.find((n) => n.classList.contains('next'));
  assert.equal(prevNode.textContent, 'Repeat line');
  assert.equal(activeNodeBefore.textContent, 'Middle line');
  assert.equal(nextNodeBefore.textContent, '♪');

  // Advancing +1 line reuses the exact same DOM node references for smooth CSS conveyor gliding
  stage.activeLineIndex = 2;
  stage.renderSyncedTrio();
  assert.equal(activeNodeBefore.classList.contains('prev'), true);
  assert.equal(nextNodeBefore.classList.contains('active'), true);

  stage.control('playpause');
  assert.equal(stage.state.playing, false);
  stage.control('next');
  assert.deepEqual(mediaActions, ['playpause', 'next']);
});

test('MusicStage fetches/caches LRCLIB lyrics, imports custom .lrc, cleans track names, and pauses video & timer when hidden', async () => {
  const storage = new Map();
  const elements = new Map();
  const videoEl = makeMusicEl('video');
  videoEl.hidden = false;
  videoEl.playCalls = 0;
  videoEl.pauseCalls = 0;
  videoEl.play = () => { videoEl.playCalls += 1; return Promise.resolve(); };
  videoEl.pause = () => { videoEl.pauseCalls += 1; };
  elements.set('music-bg-video', videoEl);

  const getEl = (id) => {
    if (!elements.has(id)) elements.set(id, makeMusicEl('div'));
    return elements.get(id);
  };

  let fetchCalls = 0;
  let clearedTimers = 0;
  const volCalls = [];
  let muteToggles = 0;
  const sandbox = {
    URL,
    Date,
    Set,
    Map,
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Promise,
    JSON,
    performance: { now: () => 5000 },
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
      removeItem: (k) => storage.delete(k),
    },
    setInterval: () => 42,
    clearInterval: () => { clearedTimers += 1; },
    setTimeout,
    clearTimeout,
    document: {
      hidden: false,
      getElementById: (id) => getEl(id),
      createElement: (tag) => makeMusicEl(tag),
      addEventListener: () => {},
    },
    window: {
      innerWidth: 1180,
      innerHeight: 700,
      electronAPI: {
        fetchSyncedLyrics: async () => {
          fetchCalls += 1;
          return {
            found: true,
            instrumental: false,
            syncedLyrics: '[00:05.00]First line\n[00:12.00]Second line',
            plainLyrics: '',
            trackName: 'Anytime Anywhere',
            artistName: 'milet',
            duration: 230,
            source: 'lrclib-get',
          };
        },
        sendMediaKey: () => {},
        setSpotifyVolume: async (v) => { volCalls.push(v); return v; },
        toggleSpotifyMute: async () => { muteToggles += 1; return muteToggles % 2 === 1; },
        onSpotifyUpdate: () => {},
      },
    },
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync('ui/js/music-stage.js', 'utf8'), sandbox);
  vm.runInContext('this.stage = MusicStage;', sandbox);

  const stage = sandbox.stage;
  const cleaned = stage.cleanTrackForSearch('Anytime Anywhere (From "Frieren") - 2024 Remaster', 'milet, Evan Call');
  assert.equal(cleaned.track, 'Anytime Anywhere');
  assert.equal(cleaned.artist, 'milet');

  stage.onShow();
  stage.applySpotifySnapshot({
    found: true,
    playing: true,
    track: 'Anytime Anywhere',
    artist: 'milet',
    album: '',
    thumbnail: '',
    positionMs: 6000,
    durationMs: 230000,
    canSeek: true,
  });
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(fetchCalls, 1);
  assert.equal(stage.lyricsStatus, 'synced');
  assert.equal(stage.lyricsLines.length, 2);
  assert.equal(stage.activeLineIndex, 0);
  assert.ok(videoEl.playCalls >= 1);
  assert.equal(stage.tickTimer, 42);

  // Switching to another track and back uses localStorage cache (no duplicate IPC fetch)
  stage.activeTrackKey = '';
  stage.applySpotifySnapshot({
    found: true,
    playing: true,
    track: 'Anytime Anywhere',
    artist: 'milet',
    positionMs: 6000,
    durationMs: 230000,
  });
  assert.equal(fetchCalls, 1, 'Cached lyrics must be served without extra IPC call');

  // Hiding tab pauses video and stops interval timer
  stage.onHide();
  assert.equal(stage.tickTimer, null);
  assert.ok(clearedTimers >= 1);
  assert.ok(videoEl.pauseCalls >= 1);

  // Importing custom .lrc overrides active lyrics immediately
  const ok = stage.saveCustomLrc('Anytime Anywhere', 'milet', '[00:01.00]Custom anime line');
  assert.equal(ok, true);
  assert.equal(stage.lyricsLines[0].text, 'Custom anime line');

  // Verify per-song offset persistence & default vocal lead-in
  assert.equal(stage.DEFAULT_LYRIC_LEAD_MS, 280);
  stage.adjustLyricOffset(150);
  assert.equal(storage.get('ls_music_lyric_offset_ms'), '430');
  const songOffsets = JSON.parse(storage.get('ls_song_lyric_offsets_v1'));
  assert.equal(songOffsets['anytime anywhere::milet'], 430);
  stage.resetLyricOffset();
  assert.equal(stage.lyricOffsetMs, 280);
  assert.equal(storage.has('ls_music_lyric_offset_ms'), false);

  // Verify native Spotify volume control & Zen HUD toggle
  stage.setVolumePercent(64);
  assert.equal(stage.state.volume, 0.64);
  assert.equal(volCalls.at(-1), 0.64);
  stage.toggleMute();
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(muteToggles, 1);
  assert.equal(stage.state.muted, true);
  stage.toggleZenHud(true);
  assert.equal(getEl('music-lyrics-view').classList.contains('zen-hud'), true);
  stage.toggleZenHud(false);
  assert.equal(getEl('music-lyrics-view').classList.contains('zen-hud'), false);

  // Background fit resolution keeps non-16:9 images 100% uncropped & persists user selection
  assert.equal(stage.resolveEffectiveBgFit('auto', 736, 736), 'contain');
  assert.equal(stage.resolveEffectiveBgFit('auto', 1080, 1920), 'contain');
  assert.equal(stage.resolveEffectiveBgFit('auto', 1920, 1080), 'cover');
  assert.equal(stage.resolveEffectiveBgFit('fill', 736, 736), 'fill');
  stage.setBgFitMode('fill');
  assert.equal(storage.get('ls_music_bg_fit'), 'fill');
  assert.equal(getEl('music-lyrics-view').getAttribute('data-bg-effective-fit'), 'fill');
});

test('ui/index.html removes SoraLobby and old header Spotify widget, wires MusicStage tab, and migrates legacy lobby view', () => {
  assert.equal(fs.existsSync('ui/js/sora-lobby.js'), false, 'sora-lobby.js must be deleted');
  assert.equal(fs.existsSync('ui/images/lobby'), false, 'ui/images/lobby must be deleted');
  assert.equal(fs.existsSync('ui/js/music-stage.js'), true, 'ui/js/music-stage.js must exist');
  assert.equal(fs.existsSync('ui/models'), false, 'Frieren VRM folder must be deleted');
  assert.equal(fs.existsSync('ui/vendor/three'), false, 'Three.js vendor bundle must be deleted');

  const html = fs.readFileSync('ui/index.html', 'utf8');
  assert.doesNotMatch(html, /id="spotify-widget"/);
  assert.doesNotMatch(html, /id="sora-lobby-view"/);
  assert.doesNotMatch(html, /id="ws-tab-lobby"/);
  assert.doesNotMatch(html, /sora-lobby\.js/);
  assert.match(html, /id="ws-tab-music"/);
  assert.match(html, /id="music-lyrics-view"/);
  assert.match(html, /id="music-bg-ambient-img"/);
  assert.match(html, /id="music-bg-ambient-video"/);
  assert.match(html, /data-bg-fit-opt="auto"/);
  assert.match(html, /data-bg-fit-opt="contain"/);
  assert.match(html, /data-bg-fit-opt="fill"/);
  assert.match(html, /data-bg-fit-opt="cover"/);
  assert.match(html, /id="music-player-card"/);
  assert.doesNotMatch(html, /id="music-album-art"/, 'Cover art must be removed for coverless HUD');
  assert.match(html, /id="music-vol-slider"/);
  assert.match(html, /id="music-mute-btn"/);
  assert.match(html, /id="music-zen-btn"/);
  assert.match(html, /id="music-zen-restore"/);
  assert.doesNotMatch(html, /#2563eb|#6366f1|#db2777/, 'Purple/pink-blue candy chrome gradient must be removed');
  assert.match(html, /id="music-seek-fill"[\s\S]{0,180}#fff5f8|background:\s*linear-gradient\(90deg,\s*rgba\(241,\s*245,\s*249,\s*0\.86\)\s*0%,\s*#fff5f8\s*100%\)/);
  assert.doesNotMatch(html, /#music-seek-fill\s*\{[^}]*#34d399/);
  assert.match(html, /\.music-time-row\s*\{[^}]*tabular-nums/);
  assert.doesNotMatch(html, /\.music-time-row\s*\{[^}]*var\(--mono\)/);
  assert.match(html, /id="music-lyrics-col"/);
  assert.match(html, /id="music-context-menu"/);
  assert.match(html, /src="\.\/js\/music-stage\.js"/);

  // Verify legacy 'lobby' view migrates cleanly to 'music'
  const els = new Map();
  const make = (id) => {
    if (!els.has(id)) els.set(id, makeMusicEl('div'));
    return els.get(id);
  };
  let musicShown = false;
  const sandbox = {
    State: { mainView: 'calendar' },
    SORA_WALLPAPERS: [{ id: 'tanabata', label: 'Tanabata', img: './images/sora-tanabata.jpg' }],
    localStorage: { setItem: () => {} },
    MusicStage: {
      onShow: () => { musicShown = true; },
      onHide: () => { musicShown = false; },
    },
    ExerciseBank: { render: () => {} },
    document: {
      body: makeMusicEl('body'),
      documentElement: { getAttribute: () => 'tanabata' },
      getElementById: (id) => make(id),
    },
  };
  vm.createContext(sandbox);
  vm.runInContext(
    extractInlineFunction(html, 'switchMainView') + '\n' + extractInlineFunction(html, 'syncTopbarWallpaperButton'),
    sandbox
  );
  sandbox.switchMainView('lobby');
  assert.equal(sandbox.State.mainView, 'music');
  assert.equal(musicShown, true);
  assert.equal(make('wallpaper-toggle-label').textContent, 'Đổi nền');
});
