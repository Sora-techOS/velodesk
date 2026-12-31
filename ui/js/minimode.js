'use strict';

/* =====================================================
   MINI-MODE MODULE (js/minimode.js)
   ===================================================== */
const MiniMode = {
  active: false,
  subjectName: 'VeloDesk',
  note: 'Đang tập trung',
  startedAt: 0,
  timerInterval: null,

  formatElapsed(ms) {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const hrs = Math.floor(totalSec / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;
    if (hrs > 0) {
      return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  },

  updateTimer() {
    const timerEl = document.getElementById('mini-timer');
    if (!timerEl || !this.startedAt) return;
    timerEl.textContent = this.formatElapsed(Date.now() - this.startedAt);
  },

  enter(info = {}) {
    this.active = true;
    this.subjectName = info.subjectName || 'VeloDesk';
    this.note = info.note || 'Đang tập trung';
    this.startedAt = Date.now();
    document.body.classList.add('mini-mode');
    this.render();
    this.updateTimer();
    if (this.timerInterval) clearInterval(this.timerInterval);
    this.timerInterval = setInterval(() => this.updateTimer(), 1000);
    if (typeof MusicStage !== 'undefined' && typeof MusicStage.pauseForMiniMode === 'function') {
      MusicStage.pauseForMiniMode();
    }
    if (window.electronAPI && typeof window.electronAPI.setMiniMode === 'function') {
      window.electronAPI.setMiniMode(true);
    }
  },

  exit() {
    if (!this.active) return;
    this.active = false;
    this.startedAt = 0;
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
    document.body.classList.remove('mini-mode');
    if (typeof MusicStage !== 'undefined' && typeof MusicStage.resumeFromMiniMode === 'function') {
      MusicStage.resumeFromMiniMode();
    }
    if (window.electronAPI && typeof window.electronAPI.setMiniMode === 'function') {
      window.electronAPI.setMiniMode(false);
    }
  },

  completeCurrentTask() {
    const pending = State.tasks.find((t) => !t.done);
    if (!pending) {
      showToast('✅', 'Hoàn thành!', 'Không còn task nào đang chờ.', 'success');
      return;
    }
    setTaskCompletion(pending, true);
    saveToStorage();
    renderTasks();
    this.render();
  },

  togglePlayPause() {
    if (typeof sendSpotifyMedia === 'function') {
      sendSpotifyMedia('playpause');
    }
  },

  render() {
    const nameEl = document.getElementById('mini-subj-name');
    const noteEl = document.getElementById('mini-subj-note');
    const taskBtn = document.getElementById('mini-task-btn');
    if (!nameEl || !noteEl || !taskBtn) return;

    nameEl.textContent = this.subjectName;
    nameEl.title = this.subjectName;
    noteEl.textContent = this.note;
    noteEl.title = this.note;

    const pending = State.tasks.find((t) => !t.done);
    if (pending) {
      taskBtn.textContent = `✓ ${pending.text}`;
      taskBtn.title = `Tick xong: ${pending.text}`;
      taskBtn.disabled = false;
    } else {
      taskBtn.textContent = '✓ Xong hết';
      taskBtn.title = 'Không còn việc cần làm';
      taskBtn.disabled = true;
    }
  },
};
