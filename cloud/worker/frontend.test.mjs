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
