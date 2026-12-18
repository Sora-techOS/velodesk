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
