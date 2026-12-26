'use strict';

/* =====================================================
   STATE & STORAGE MODULE (js/storage.js)
   ===================================================== */
function createEmptyExerciseBank() {
  return { chapters: [], items: [], customSubjects: [] };
}

function normalizeExerciseBank(raw) {
  const empty = createEmptyExerciseBank();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return empty;
  return {
    chapters: Array.isArray(raw.chapters)
      ? raw.chapters.filter((ch) => ch && typeof ch.id === 'string' && typeof ch.name === 'string')
      : [],
    items: Array.isArray(raw.items)
      ? raw.items.filter((ex) => ex && typeof ex.id === 'string' && typeof ex.title === 'string')
      : [],
    customSubjects: Array.isArray(raw.customSubjects)
      ? raw.customSubjects.filter((s) => s && typeof s.id === 'string' && typeof s.name === 'string')
      : [],
  };
}

const State = {
  now: new Date(),
  viewDate: new Date(),
  view: 'week',
  mainView: 'calendar',
  events: [],
  tasks: [],
  notes: [],
  subjects: [],
  exercises: createEmptyExerciseBank(),
  editingEventId: null,
  selectedColor: 'ev-purple',
  selectedCategory: 'event',
  selectedRecur: 'none',
  selectedDiff: 0,
  miniCalDate: new Date(),
};

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function fmtDate(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function escHtml(s) {
  const d = document.createElement('div');
  d.textContent = s == null ? '' : String(s);
  return d.innerHTML;
}

function readStoredArray(key) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function comparableCloudRecord(record) {
  const copy = { ...record };
  delete copy.updatedAt;
  return JSON.stringify(copy);
}

function stampArrayChanges(previous, items, type, now) {
  const previousById = new Map(previous.filter((item) => item && item.id).map((item) => [item.id, item]));
  const currentIds = new Set();
  items.forEach((item) => {
    if (!item || typeof item.id !== 'string') return;
    currentIds.add(item.id);
    const old = previousById.get(item.id);
    if (!old || comparableCloudRecord(old) !== comparableCloudRecord(item)) {
      item.updatedAt = now;
    }
  });

  const tombstones = readStoredArray('ls_cloud_tombstones');
  previousById.forEach((_item, id) => {
    if (!currentIds.has(id)) tombstones.push({ type, id, updatedAt: now });
  });
  const latest = new Map();
  tombstones.forEach((item) => {
    if (!item || !item.type || !item.id) return;
    const keyValue = `${item.type}:${item.id}`;
    if (!latest.has(keyValue) || latest.get(keyValue).updatedAt < item.updatedAt) {
      latest.set(keyValue, item);
    }
  });
  localStorage.setItem('ls_cloud_tombstones', JSON.stringify([...latest.values()]));
}

function stampCloudChanges(key, items, type, now) {
  stampArrayChanges(readStoredArray(key), items, type, now);
}

function stampExerciseChanges(bank, now) {
  let prev = createEmptyExerciseBank();
  try {
    prev = normalizeExerciseBank(JSON.parse(localStorage.getItem('ls_exercises') || 'null'));
  } catch {
    prev = createEmptyExerciseBank();
  }
  stampArrayChanges(prev.chapters, bank.chapters, 'exerciseChapters', now);
  stampArrayChanges(prev.items, bank.items, 'exerciseItems', now);
  stampArrayChanges(prev.customSubjects, bank.customSubjects, 'exerciseCustomSubjects', now);
}

function saveToStorage() {
  try {
    const cloudEnabled = Boolean(localStorage.getItem('ls_telegram_cloud_url'));
    const telegramModule = globalThis.TelegramModule;
    const cloudSyncSuppressed = Boolean(telegramModule && telegramModule.suppressCloudSync);
    const normalizedExercises = normalizeExerciseBank(State.exercises);
    State.exercises = normalizedExercises;
    if (cloudEnabled && !cloudSyncSuppressed) {
      const now = Date.now();
      stampCloudChanges('ls_events', State.events, 'events', now);
      stampCloudChanges('ls_tasks', State.tasks, 'tasks', now);
      stampCloudChanges('ls_subjects', State.subjects, 'subjects', now);
      stampCloudChanges('ls_notes', Array.isArray(State.notes) ? State.notes : [], 'notes', now);
      stampExerciseChanges(normalizedExercises, now);
      localStorage.setItem('ls_cloud_dirty', '1');
    }
    localStorage.setItem('ls_events', JSON.stringify(State.events));
    localStorage.setItem('ls_tasks', JSON.stringify(State.tasks));
    localStorage.setItem('ls_notes', JSON.stringify(State.notes));
    localStorage.setItem('ls_subjects', JSON.stringify(State.subjects));
    localStorage.setItem('ls_exercises', JSON.stringify(normalizedExercises));
    if (cloudEnabled && !cloudSyncSuppressed && telegramModule && typeof telegramModule.scheduleCloudSync === 'function') {
      telegramModule.scheduleCloudSync();
    }
  } catch (e) {}
}

function loadFromStorage() {
  try {
    State.events = JSON.parse(localStorage.getItem('ls_events') || '[]');
    State.tasks = JSON.parse(localStorage.getItem('ls_tasks') || '[]');
    const notes = JSON.parse(localStorage.getItem('ls_notes') || '[]');
    State.notes = Array.isArray(notes)
      ? notes.filter((note) => note && typeof note.id === 'string' && typeof note.text === 'string')
      : [];
    State.subjects = JSON.parse(localStorage.getItem('ls_subjects') || '[]');
    State.exercises = normalizeExerciseBank(JSON.parse(localStorage.getItem('ls_exercises') || 'null'));
  } catch (e) {
    State.events = [];
    State.tasks = [];
    State.notes = [];
    State.subjects = [];
    State.exercises = createEmptyExerciseBank();
  }
}

function getEventsForDate(dateStr) {
  return State.events.filter((e) => {
    if (e.until && dateStr > e.until) return false;
    if (e.date === dateStr) return true;
    if (!e.recur || e.recur === 'none') return false;

    const eD = new Date(e.date + 'T00:00:00');
    const tD = new Date(dateStr + 'T00:00:00');
    if (tD < eD) return false;

    const interval = Math.max(1, Number(e.interval) || 1);

    if (e.recur === 'daily') {
      const daysDiff = Math.round((tD - eD) / 86400000);
      return daysDiff % interval === 0;
    }
    if (e.recur === 'weekly') {
      if (eD.getDay() !== tD.getDay()) return false;
      const weeksDiff = Math.round((tD - eD) / (7 * 86400000));
      return weeksDiff % interval === 0;
    }
    if (e.recur === 'monthly') {
      if (eD.getDate() !== tD.getDate()) return false;
      const monthsDiff = (tD.getFullYear() - eD.getFullYear()) * 12 + (tD.getMonth() - eD.getMonth());
      return monthsDiff % interval === 0;
    }
    if (e.recur === 'yearly') {
      return eD.getDate() === tD.getDate() && eD.getMonth() === tD.getMonth();
    }
    return false;
  });
}

const StorageBackup = {
  exportJson() {
    const payload = {
      app: 'VeloDesk',
      version: '3.2.1',
      exportedAt: new Date().toISOString(),
      events: State.events,
      tasks: State.tasks,
      notes: State.notes,
      subjects: State.subjects,
      exercises: normalizeExerciseBank(State.exercises),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `velodesk-backup-${fmtDate(new Date())}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast('📤', 'Đã xuất dữ liệu', 'File sao lưu .json đã được tải xuống.', 'success');
  },

  importJson(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = JSON.parse(e.target.result || '{}');
        if (
          !Array.isArray(data.events) &&
          !Array.isArray(data.tasks) &&
          !Array.isArray(data.notes) &&
          !Array.isArray(data.subjects) &&
          !(data.exercises && typeof data.exercises === 'object')
        ) {
          showToast('⚠️', 'File không hợp lệ', 'Không đúng định dạng sao lưu .json.', 'warn');
          return;
        }
        if (Array.isArray(data.events)) State.events = data.events;
        if (Array.isArray(data.tasks)) State.tasks = data.tasks;
        if (Array.isArray(data.notes)) {
          State.notes = data.notes.filter(
            (note) => note && typeof note.id === 'string' && typeof note.text === 'string'
          );
        }
        if (Array.isArray(data.subjects)) State.subjects = data.subjects;
        if (data.exercises && typeof data.exercises === 'object') {
          State.exercises = normalizeExerciseBank(data.exercises);
        }
        saveToStorage();
        renderCalendar();
        renderMiniCal();
        renderTasks();
        renderNotes();
        SubjectsModule.render();
        if (typeof ExerciseBank !== 'undefined') ExerciseBank.render();
        updateWorkload();
        updateUpcoming();
        showToast('📥', 'Đã khôi phục dữ liệu', 'Lịch, Tasks, Tủ Môn Học và Kho bài tập đã được nhập.', 'success');
      } catch (err) {
        showToast('⚠️', 'Lỗi đọc file', 'File .json bị lỗi cú pháp.', 'warn');
      }
    };
    reader.readAsText(file, 'UTF-8');
  },
};
