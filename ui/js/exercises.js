'use strict';

/* =====================================================
   3-TIER KATEX EXERCISE BANK MODULE (js/exercises.js)
   Tier 1: Môn học (Subjects)
   Tier 2: Chương / Chủ đề (Chapters)
   Tier 3: Bài tập chi tiết hỗ trợ KaTeX offline
   ===================================================== */
const ExerciseBank = {
  selectedSubjectId: '',
  selectedChapterId: '__all__',
  statusFilter: 'all',
  searchQuery: '',
  editingExerciseId: null,
  sourceNoteId: null,
  activeMathField: 'ex-prompt',
  expandedSolutions: new Set(),

  KATEX_DELIMITERS: [
    { left: '$$', right: '$$', display: true },
    { left: '\\[', right: '\\]', display: true },
    { left: '$', right: '$', display: false },
    { left: '\\(', right: '\\)', display: false },
  ],

  STATUS_META: {
    todo: { label: 'Chưa làm', icon: '○', next: 'review', order: 0 },
    review: { label: 'Đang ôn', icon: '◐', next: 'done', order: 1 },
    done: { label: 'Đã nắm', icon: '●', next: 'todo', order: 2 },
  },

  ensureBank() {
    if (!State.exercises || typeof State.exercises !== 'object' || Array.isArray(State.exercises)) {
      State.exercises = { chapters: [], items: [], customSubjects: [] };
    }
    if (!Array.isArray(State.exercises.chapters)) State.exercises.chapters = [];
    if (!Array.isArray(State.exercises.items)) State.exercises.items = [];
    if (!Array.isArray(State.exercises.customSubjects)) State.exercises.customSubjects = [];
    return State.exercises;
  },

  getSubjects() {
    const bank = this.ensureBank();
    const map = new Map();

    (State.subjects || []).forEach((s) => {
      if (!s || !s.id || !s.name) return;
      map.set(s.id, {
        id: s.id,
        name: s.name,
        code: s.code || '',
        isCustom: false,
      });
    });

    bank.customSubjects.forEach((s) => {
      if (!s || !s.id || !s.name || map.has(s.id)) return;
      map.set(s.id, {
        id: s.id,
        name: s.name,
        code: s.code || '',
        isCustom: true,
      });
    });

    // Preserve any orphaned subject referenced by existing chapters or exercises
    bank.chapters.forEach((ch) => {
      if (ch && ch.subjectId && !map.has(ch.subjectId)) {
        map.set(ch.subjectId, {
          id: ch.subjectId,
          name: ch.subjectName || 'Môn đã lưu',
          code: '',
          isCustom: true,
        });
      }
    });
    bank.items.forEach((ex) => {
      if (ex && ex.subjectId && !map.has(ex.subjectId)) {
        map.set(ex.subjectId, {
          id: ex.subjectId,
          name: ex.subjectName || 'Môn đã lưu',
          code: '',
          isCustom: true,
        });
      }
    });

    return [...map.values()].map((subj) => {
      const chapters = bank.chapters.filter((ch) => ch.subjectId === subj.id);
      const items = bank.items.filter((ex) => ex.subjectId === subj.id);
      const doneCount = items.filter((ex) => ex.status === 'done').length;
      return {
        ...subj,
        chapterCount: chapters.length,
        totalCount: items.length,
        doneCount,
      };
    });
  },

  addSubject(rawName, rawCode = '') {
    const name = String(rawName || '').trim();
    const code = String(rawCode || '').trim().toUpperCase();
    if (!name) return null;

    const existing = this.getSubjects().find(
      (s) =>
        s.name.toLowerCase() === name.toLowerCase() ||
        (code && s.code && s.code.toLowerCase() === code.toLowerCase())
    );
    if (existing) {
      this.selectedSubjectId = existing.id;
      this.selectedChapterId = '__all__';
      this.render();
      return existing;
    }

    const subj = {
      id: uid(),
      name,
      code,
      location: '',
      until: '',
      note: '',
      links: typeof SubjectsModule !== 'undefined' && typeof SubjectsModule.buildDefaultLinks === 'function'
        ? SubjectsModule.buildDefaultLinks(name, code)
        : [],
    };
    if (!Array.isArray(State.subjects)) State.subjects = [];
    State.subjects.push(subj);
    this.selectedSubjectId = subj.id;
    this.selectedChapterId = '__all__';
    saveToStorage();
    if (typeof SubjectsModule !== 'undefined' && typeof SubjectsModule.render === 'function') {
      SubjectsModule.render();
    }
    this.render();
    return subj;
  },

  deleteCustomSubject(subjectId) {
    const bank = this.ensureBank();
    bank.customSubjects = bank.customSubjects.filter((s) => s.id !== subjectId);
    bank.chapters = bank.chapters.filter((ch) => ch.subjectId !== subjectId);
    bank.items = bank.items.filter((ex) => ex.subjectId !== subjectId);
    if (this.selectedSubjectId === subjectId) {
      this.selectedSubjectId = '';
      this.selectedChapterId = '__all__';
    }
    saveToStorage();
    if (typeof SubjectsModule !== 'undefined' && typeof SubjectsModule.render === 'function') SubjectsModule.render();
    this.render();
  },

  getChapters(subjectId) {
    const bank = this.ensureBank();
    if (!subjectId) return [];
    const list = bank.chapters
      .filter((ch) => ch.subjectId === subjectId)
      .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0) || (a.createdAt || 0) - (b.createdAt || 0));
    return list.map((ch) => {
      const items = bank.items.filter((ex) => ex.chapterId === ch.id);
      return {
        ...ch,
        totalCount: items.length,
        doneCount: items.filter((ex) => ex.status === 'done').length,
      };
    });
  },

  addChapter(subjectId, rawName) {
    const bank = this.ensureBank();
    const name = String(rawName || '').trim();
    if (!subjectId || !name) return null;

    const existing = bank.chapters.find(
      (ch) => ch.subjectId === subjectId && ch.name.toLowerCase() === name.toLowerCase()
    );
    if (existing) {
      this.selectedSubjectId = subjectId;
      this.selectedChapterId = existing.id;
      this.render();
      return existing;
    }

    const subj = this.getSubjects().find((s) => s.id === subjectId);
    const sameSubjCount = bank.chapters.filter((ch) => ch.subjectId === subjectId).length;
    const chapter = {
      id: uid(),
      subjectId,
      subjectName: subj ? subj.name : '',
      name,
      order: sameSubjCount + 1,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    bank.chapters.push(chapter);
    this.selectedSubjectId = subjectId;
    this.selectedChapterId = chapter.id;
    saveToStorage();
    this.render();
    return chapter;
  },

  renameChapter(chapterId, rawName) {
    const bank = this.ensureBank();
    const name = String(rawName || '').trim();
    if (!chapterId || !name) return false;
    const ch = bank.chapters.find((item) => item.id === chapterId);
    if (!ch) return false;
    ch.name = name;
    ch.updatedAt = Date.now();
    saveToStorage();
    this.render();
    return true;
  },

  deleteChapter(chapterId) {
    const bank = this.ensureBank();
    bank.chapters = bank.chapters.filter((ch) => ch.id !== chapterId);
    bank.items = bank.items.filter((ex) => ex.chapterId !== chapterId);
    if (this.selectedChapterId === chapterId) {
      this.selectedChapterId = '__all__';
    }
    saveToStorage();
    if (typeof SubjectsModule !== 'undefined' && typeof SubjectsModule.render === 'function') SubjectsModule.render();
    this.render();
  },

  saveExerciseData(payload) {
    const bank = this.ensureBank();
    const title = String(payload.title || '').trim();
    const prompt = String(payload.prompt || '').trim();
    const solution = String(payload.solution || '').trim();
    if (!title && !prompt) return null;

    let subjectId = String(payload.subjectId || '').trim();
    if (!subjectId && payload.newSubjectName) {
      const created = this.addSubject(payload.newSubjectName);
      subjectId = created ? created.id : '';
    }
    if (!subjectId) {
      const subjects = this.getSubjects();
      if (subjects.length) {
        subjectId = subjects[0].id;
      } else {
        const fallback = this.addSubject('Tổng hợp');
        subjectId = fallback ? fallback.id : '';
      }
    }

    let chapterId = String(payload.chapterId || '').trim();
    if (payload.newChapterName && String(payload.newChapterName).trim()) {
      const ch = this.addChapter(subjectId, payload.newChapterName);
      chapterId = ch ? ch.id : '';
    }
    if (!chapterId || !bank.chapters.some((c) => c.id === chapterId && c.subjectId === subjectId)) {
      const existingChapters = this.getChapters(subjectId);
      if (existingChapters.length) {
        chapterId = existingChapters[0].id;
      } else {
        const defaultCh = this.addChapter(subjectId, 'Chương 1: Tổng hợp');
        chapterId = defaultCh ? defaultCh.id : '';
      }
    }

    const subj = this.getSubjects().find((s) => s.id === subjectId);
    const status = this.STATUS_META[payload.status] ? payload.status : 'todo';
    const diff = Math.max(1, Math.min(5, Number(payload.diff) || 3));
    const now = Date.now();

    if (payload.id) {
      const existing = bank.items.find((item) => item.id === payload.id);
      if (existing) {
        existing.subjectId = subjectId;
        existing.subjectName = subj ? subj.name : existing.subjectName || '';
        existing.chapterId = chapterId;
        existing.title = title || prompt.slice(0, 72);
        existing.prompt = prompt;
        existing.solution = solution;
        existing.diff = diff;
        existing.status = status;
        existing.updatedAt = now;
        this.selectedSubjectId = subjectId;
        this.selectedChapterId = chapterId;
        saveToStorage();
        if (typeof SubjectsModule !== 'undefined' && typeof SubjectsModule.render === 'function') SubjectsModule.render();
        this.render();
        return existing;
      }
    }

    const record = {
      id: uid(),
      subjectId,
      subjectName: subj ? subj.name : '',
      chapterId,
      title: title || prompt.slice(0, 72),
      prompt,
      solution,
      diff,
      status,
      source: payload.source || 'manual',
      createdAt: now,
      updatedAt: now,
    };
    bank.items.unshift(record);
    this.selectedSubjectId = subjectId;
    this.selectedChapterId = chapterId;
    saveToStorage();
    if (typeof SubjectsModule !== 'undefined' && typeof SubjectsModule.render === 'function') SubjectsModule.render();
    this.render();
    return record;
  },

  cycleStatus(exerciseId) {
    const bank = this.ensureBank();
    const item = bank.items.find((ex) => ex.id === exerciseId);
    if (!item) return null;
    const meta = this.STATUS_META[item.status] || this.STATUS_META.todo;
    item.status = meta.next;
    item.updatedAt = Date.now();
    saveToStorage();
    this.render();
    return item.status;
  },

  deleteExercise(exerciseId) {
    const bank = this.ensureBank();
    bank.items = bank.items.filter((ex) => ex.id !== exerciseId);
    this.expandedSolutions.delete(exerciseId);
    saveToStorage();
    if (typeof SubjectsModule !== 'undefined' && typeof SubjectsModule.render === 'function') SubjectsModule.render();
    this.render();
  },

  getFilteredExercises(opts = {}) {
    const bank = this.ensureBank();
    const subjectId = opts.subjectId !== undefined ? opts.subjectId : this.selectedSubjectId;
    const chapterId = opts.chapterId !== undefined ? opts.chapterId : this.selectedChapterId;
    const status = opts.status !== undefined ? opts.status : this.statusFilter;
    const query = String(opts.query !== undefined ? opts.query : this.searchQuery).trim().toLowerCase();

    const chapterMap = new Map(bank.chapters.map((ch) => [ch.id, ch.name]));
    return bank.items
      .filter((ex) => {
        if (subjectId && ex.subjectId !== subjectId) return false;
        if (chapterId && chapterId !== '__all__' && ex.chapterId !== chapterId) return false;
        if (status && status !== 'all' && ex.status !== status) return false;
        if (query) {
          const chName = (chapterMap.get(ex.chapterId) || '').toLowerCase();
          const haystack = `${ex.title || ''}\n${ex.prompt || ''}\n${ex.solution || ''}\n${chName}`.toLowerCase();
          if (!haystack.includes(query)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const oa = (this.STATUS_META[a.status] || this.STATUS_META.todo).order;
        const ob = (this.STATUS_META[b.status] || this.STATUS_META.todo).order;
        if (oa !== ob) return oa - ob;
        return (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0);
      });
  },

  renderMathInto(el, rawText) {
    if (!el) return;
    el.textContent = rawText == null ? '' : String(rawText);
    if (typeof globalThis.renderMathInElement === 'function') {
      try {
        globalThis.renderMathInElement(el, {
          delimiters: this.KATEX_DELIMITERS,
          throwOnError: false,
          strict: 'ignore',
          trust: false,
        });
      } catch (_e) {}
    }
  },

  selectSubject(subjectId) {
    this.selectedSubjectId = subjectId || '';
    this.selectedChapterId = '__all__';
    this.render();
  },

  openForSubject(subjectId) {
    this.selectSubject(subjectId);
    if (typeof switchMainView === 'function') switchMainView('exercises');
  },

  selectChapter(chapterId) {
    this.selectedChapterId = chapterId || '__all__';
    this.render();
  },

  setStatusFilter(status) {
    this.statusFilter = status || 'all';
    this.render();
  },

  setSearchQuery(value) {
    this.searchQuery = String(value || '');
    this.renderExerciseList();
  },

  toggleSolution(exerciseId) {
    if (this.expandedSolutions.has(exerciseId)) {
      this.expandedSolutions.delete(exerciseId);
    } else {
      this.expandedSolutions.add(exerciseId);
    }
    this.renderExerciseList();
  },

  promptAddSubject() {
    const wrap = document.getElementById('ex-inline-subject-form');
    const inp = document.getElementById('ex-new-subject-input');
    if (!wrap || !inp) return;
    wrap.hidden = false;
    inp.value = '';
    inp.focus();
  },

  submitInlineSubject() {
    const wrap = document.getElementById('ex-inline-subject-form');
    const inp = document.getElementById('ex-new-subject-input');
    const codeInp = document.getElementById('ex-new-subject-code');
    if (!inp) return;
    const name = inp.value.trim();
    const code = codeInp ? codeInp.value.trim() : '';
    if (!name) return;
    const subj = this.addSubject(name, code);
    inp.value = '';
    if (codeInp) codeInp.value = '';
    if (wrap) wrap.hidden = true;
    if (subj && typeof showToast === 'function') {
      showToast('📚', 'Đã thêm môn học', `"${subj.name}" đã sẵn sàng ở Tầng 1.`, 'success');
    }
  },

  cancelInlineSubject() {
    const wrap = document.getElementById('ex-inline-subject-form');
    if (wrap) wrap.hidden = true;
  },

  promptAddChapter() {
    if (!this.selectedSubjectId) {
      if (typeof showToast === 'function') {
        showToast('📚', 'Chọn môn trước nhé', 'Hãy tạo hoặc chọn 1 môn ở Tầng 1 trước khi thêm chương.', 'warn');
      }
      this.promptAddSubject();
      return;
    }
    const wrap = document.getElementById('ex-inline-chapter-form');
    const inp = document.getElementById('ex-new-chapter-input');
    if (!wrap || !inp) return;
    wrap.hidden = false;
    inp.value = '';
    inp.focus();
  },

  submitInlineChapter() {
    const wrap = document.getElementById('ex-inline-chapter-form');
    const inp = document.getElementById('ex-new-chapter-input');
    if (!inp || !this.selectedSubjectId) return;
    const name = inp.value.trim();
    if (!name) return;
    const ch = this.addChapter(this.selectedSubjectId, name);
    inp.value = '';
    if (wrap) wrap.hidden = true;
    if (ch && typeof showToast === 'function') {
      showToast('📂', 'Đã thêm chương', `"${ch.name}" đã vào Tầng 2.`, 'success');
    }
  },

  cancelInlineChapter() {
    const wrap = document.getElementById('ex-inline-chapter-form');
    if (wrap) wrap.hidden = true;
  },

  promptRenameChapter(chapterId) {
    const bank = this.ensureBank();
    const ch = bank.chapters.find((item) => item.id === chapterId);
    if (!ch) return;
    const next = prompt('Đổi tên chương / chủ đề:', ch.name);
    if (next && next.trim()) {
      this.renameChapter(chapterId, next.trim());
    }
  },

  confirmDeleteChapter(chapterId) {
    const bank = this.ensureBank();
    const ch = bank.chapters.find((item) => item.id === chapterId);
    if (!ch) return;
    const count = bank.items.filter((ex) => ex.chapterId === chapterId).length;
    const msg = count
      ? `Xóa "${ch.name}" và ${count} bài tập bên trong?`
      : `Xóa chương "${ch.name}"?`;
    if (!confirm(msg)) return;
    this.deleteChapter(chapterId);
    if (typeof showToast === 'function') {
      showToast('🗑', 'Đã xóa chương', `"${ch.name}" đã được xóa.`, '');
    }
  },

  openModal(exerciseId = null, preset = null) {
    this.ensureBank();
    this.editingExerciseId = exerciseId;
    this.sourceNoteId = preset && preset.sourceNoteId ? preset.sourceNoteId : null;

    const existing = exerciseId
      ? State.exercises.items.find((item) => item.id === exerciseId)
      : null;

    const titleEl = document.getElementById('ex-modal-title-text');
    const delBtn = document.getElementById('ex-modal-delete-btn');
    if (titleEl) titleEl.textContent = existing ? '✏️ Chỉnh sửa bài tập KaTeX' : '📐 Thêm bài tập KaTeX';
    if (delBtn) delBtn.style.display = existing ? '' : 'none';

    const targetSubjectId =
      (existing && existing.subjectId) ||
      (preset && preset.subjectId) ||
      this.selectedSubjectId ||
      (this.getSubjects()[0] ? this.getSubjects()[0].id : '');

    this.populateModalSubjects(targetSubjectId);
    const targetChapterId =
      (existing && existing.chapterId) ||
      (this.selectedChapterId !== '__all__' ? this.selectedChapterId : '');
    this.populateModalChapters(targetSubjectId, targetChapterId);

    document.getElementById('ex-new-chapter-inline').value = '';
    document.getElementById('ex-title').value = existing
      ? existing.title
      : (preset && preset.title) || '';
    document.getElementById('ex-prompt').value = existing
      ? existing.prompt
      : (preset && preset.prompt) || '';
    document.getElementById('ex-solution').value = existing ? existing.solution || '' : '';
    document.getElementById('ex-diff').value = String(existing ? existing.diff || 3 : 3);
    document.getElementById('ex-status').value = existing ? existing.status || 'todo' : 'todo';
    this.activeMathField = 'ex-prompt';

    this.updateLivePreview();
    document.getElementById('exercise-modal-overlay').classList.add('open');
    setTimeout(() => {
      const inp = document.getElementById('ex-title');
      if (inp) inp.focus();
    }, 80);
  },

  closeModal() {
    const overlay = document.getElementById('exercise-modal-overlay');
    if (overlay) overlay.classList.remove('open');
    this.editingExerciseId = null;
    this.sourceNoteId = null;
  },

  populateModalSubjects(selectedId) {
    const sel = document.getElementById('ex-modal-subject');
    if (!sel) return;
    const subjects = this.getSubjects();
    sel.innerHTML = '';
    if (!subjects.length) {
      sel.add(new Option('Tổng hợp (tự tạo)', ''));
    } else {
      subjects.forEach((s) => {
        const label = s.code ? `${s.code} · ${s.name}` : s.name;
        sel.add(new Option(label, s.id));
      });
    }
    if (selectedId && [...sel.options].some((o) => o.value === selectedId)) {
      sel.value = selectedId;
    }
  },

  populateModalChapters(subjectId, selectedChapterId = '') {
    const sel = document.getElementById('ex-modal-chapter');
    if (!sel) return;
    const chapters = this.getChapters(subjectId);
    sel.innerHTML = '';
    if (!chapters.length) {
      sel.add(new Option('Chương 1: Tổng hợp (tự tạo)', ''));
    } else {
      chapters.forEach((ch) => sel.add(new Option(ch.name, ch.id)));
    }
    if (selectedChapterId && [...sel.options].some((o) => o.value === selectedChapterId)) {
      sel.value = selectedChapterId;
    }
  },

  onModalSubjectChange() {
    const sel = document.getElementById('ex-modal-subject');
    if (!sel) return;
    this.populateModalChapters(sel.value, '');
  },

  setActiveMathField(fieldId) {
    if (fieldId === 'ex-prompt' || fieldId === 'ex-solution') {
      this.activeMathField = fieldId;
    }
  },

  insertLatexSnippet(snippet) {
    const el = document.getElementById(this.activeMathField) || document.getElementById('ex-prompt');
    if (!el) return;
    const start = el.selectionStart != null ? el.selectionStart : el.value.length;
    const end = el.selectionEnd != null ? el.selectionEnd : el.value.length;
    const selected = el.value.slice(start, end);
    let insertText = snippet;
    let cursorOffset = insertText.length;

    if (snippet === '$...$') {
      insertText = selected ? `$${selected}$` : '$$';
      cursorOffset = selected ? insertText.length : 1;
    } else if (snippet === '$$...$$') {
      insertText = selected ? `$$\n${selected}\n$$` : '$$\n\n$$';
      cursorOffset = selected ? insertText.length : 3;
    }

    el.value = el.value.slice(0, start) + insertText + el.value.slice(end);
    el.focus();
    const nextPos = start + cursorOffset;
    if (typeof el.setSelectionRange === 'function') {
      el.setSelectionRange(nextPos, nextPos);
    }
    this.updateLivePreview();
  },

  updateLivePreview() {
    const promptVal = document.getElementById('ex-prompt') ? document.getElementById('ex-prompt').value : '';
    const solVal = document.getElementById('ex-solution') ? document.getElementById('ex-solution').value : '';
    const promptPrev = document.getElementById('ex-prompt-preview');
    const solPrev = document.getElementById('ex-solution-preview');

    if (promptPrev) {
      if (promptVal.trim()) {
        this.renderMathInto(promptPrev, promptVal);
      } else {
        promptPrev.innerHTML = '<span class="ex-preview-placeholder">Xem trước công thức KaTeX (VD: $\\lim_{x \\to 0} \\frac{\\sin x}{x} = 1$)</span>';
      }
    }
    if (solPrev) {
      if (solVal.trim()) {
        this.renderMathInto(solPrev, solVal);
      } else {
        solPrev.innerHTML = '<span class="ex-preview-placeholder">Xem trước lời giải / gợi ý...</span>';
      }
    }
  },

  saveFromModal() {
    const title = document.getElementById('ex-title').value.trim();
    const prompt = document.getElementById('ex-prompt').value.trim();
    if (!title && !prompt) {
      if (typeof showToast === 'function') {
        showToast('⚠️', 'Thiếu nội dung', 'Nhập ít nhất tiêu đề hoặc đề bài tập nhé.', 'warn');
      }
      document.getElementById('ex-title').focus();
      return;
    }

    const subjectId = document.getElementById('ex-modal-subject').value;
    const chapterId = document.getElementById('ex-modal-chapter').value;
    const newChapterName = document.getElementById('ex-new-chapter-inline').value.trim();
    const solution = document.getElementById('ex-solution').value.trim();
    const diff = Number(document.getElementById('ex-diff').value) || 3;
    const status = document.getElementById('ex-status').value || 'todo';

    const saved = this.saveExerciseData({
      id: this.editingExerciseId,
      subjectId,
      chapterId,
      newChapterName,
      title,
      prompt,
      solution,
      diff,
      status,
      source: this.sourceNoteId ? 'note' : 'manual',
    });

    if (saved && this.sourceNoteId && typeof markNoteProcessed === 'function') {
      markNoteProcessed(this.sourceNoteId, 'exercise');
    }

    this.closeModal();
    if (typeof switchMainView === 'function') switchMainView('exercises');
    if (saved && typeof showToast === 'function') {
      showToast('📐', 'Đã lưu bài tập', `"${saved.title}" đã vào Kho bài tập KaTeX.`, 'success');
    }
  },

  deleteCurrentFromModal() {
    if (!this.editingExerciseId) return;
    if (!confirm('Xóa bài tập này khỏi kho?')) return;
    this.deleteExercise(this.editingExerciseId);
    this.closeModal();
    if (typeof showToast === 'function') {
      showToast('🗑', 'Đã xóa bài tập', 'Bài tập đã được gỡ khỏi kho.', '');
    }
  },

  openFromNote(noteId) {
    const note = (State.notes || []).find((n) => n.id === noteId);
    if (!note) return;
    const matchedSubj = (
      globalThis.SoraNaturalLanguage &&
      typeof globalThis.SoraNaturalLanguage.findSubjectForRecord === 'function' &&
      globalThis.SoraNaturalLanguage.findSubjectForRecord({ title: note.text, text: note.text }, State.subjects)
    ) || null;
    const firstLine = note.text.split(/\r?\n/)[0].trim();
    this.openModal(null, {
      sourceNoteId: note.id,
      subjectId: matchedSubj ? matchedSubj.id : this.selectedSubjectId,
      title: firstLine.slice(0, 78),
      prompt: note.text,
    });
  },

  scheduleExerciseReview(exerciseId) {
    const bank = this.ensureBank();
    const ex = bank.items.find((item) => item.id === exerciseId);
    if (!ex || typeof openModal !== 'function') return;
    const now = new Date();
    const todayStr = fmtDate(now);
    const nowMins = now.getHours() * 60 + now.getMinutes();
    const slots = (
      globalThis.SoraNaturalLanguage &&
      typeof globalThis.SoraNaturalLanguage.findFreeSlotsForDate === 'function'
    )
      ? globalThis.SoraNaturalLanguage.findFreeSlotsForDate({
          dateStr: todayStr,
          events: getEventsForDate(todayStr),
          todayStr,
          nowMinutes: nowMins,
          slotLen: 60,
        })
      : [];

    let startStr = '20:00';
    let endStr = '21:00';
    if (slots.length) {
      startStr = slots[0].start;
      const sMin = globalThis.SoraNaturalLanguage.timeToMinutes(startStr);
      endStr = globalThis.SoraNaturalLanguage.minutesToTime(sMin + Math.min(90, Math.max(60, slots[0].durationMins)));
    }

    openModal(null, todayStr, startStr);
    document.getElementById('ev-title').value = `Ôn bài: ${ex.title}`.slice(0, 250);
    document.getElementById('ev-end').value = endStr;
    document.getElementById('ev-note').value = ex.prompt.slice(0, 500);
    if (typeof setMCat === 'function') setMCat('self');
    if (typeof setMColor === 'function') setMColor('ev-green');
    if (typeof setMDiff === 'function') setMDiff(ex.diff || 3);
  },

  seedSampleExercise() {
    const subjects = this.getSubjects();
    const subj = subjects.find((s) => /giải tích|ma006|toán/i.test(`${s.code} ${s.name}`)) ||
      subjects[0] ||
      this.addSubject('Giải tích', 'MA006');
    const ch = this.addChapter(subj.id, 'Chương 1: Giới hạn & Tích phân');
    this.saveExerciseData({
      subjectId: subj.id,
      chapterId: ch.id,
      title: 'Tính giới hạn và tích phân lượng giác cơ bản',
      prompt: 'Tính hai biểu thức sau:\n1) $L = \\lim_{x \\to 0} \\dfrac{\\sin(3x)}{x}$\n2) $$I = \\int_{0}^{\\pi/2} \\sin^2 x\\,dx$$',
      solution: '1) Dùng giới hạn cơ bản $\\lim_{u \\to 0} \\frac{\\sin u}{u} = 1$:\n$$L = 3 \\cdot \\lim_{x \\to 0} \\frac{\\sin(3x)}{3x} = 3$$\n2) Hạ bậc $\\sin^2 x = \\frac{1 - \\cos 2x}{2}$:\n$$I = \\left[\\frac{x}{2} - \\frac{\\sin 2x}{4}\\right]_{0}^{\\pi/2} = \\frac{\\pi}{4}$$',
      diff: 3,
      status: 'review',
      source: 'manual',
    });
    if (typeof showToast === 'function') {
      showToast('✨', 'Đã tạo bài mẫu KaTeX', 'Nhấn "Xem lời giải" để xem công thức hiển thị nha!', 'success');
    }
  },

  render() {
    const bank = this.ensureBank();
    const subjects = this.getSubjects();

    // Update topbar badge
    const navBadge = document.getElementById('ex-nav-badge');
    if (navBadge) navBadge.textContent = bank.items.length;

    // Ensure valid selectedSubjectId
    if (!this.selectedSubjectId || !subjects.some((s) => s.id === this.selectedSubjectId)) {
      this.selectedSubjectId = subjects.length ? subjects[0].id : '';
      this.selectedChapterId = '__all__';
    }

    // Overall progress pill
    const totalDone = bank.items.filter((ex) => ex.status === 'done').length;
    const progressEl = document.getElementById('ex-overall-stat');
    if (progressEl) {
      progressEl.textContent = `${totalDone}/${bank.items.length} đã nắm`;
    }

    // Status filter pills
    document.querySelectorAll('.ex-filter-pill').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.status === this.statusFilter);
    });

    this.renderSubjectShelf(subjects);
    this.renderChapterList();
    this.renderExerciseList();
    if (typeof SoraLobby !== 'undefined' && typeof SoraLobby.refreshHud === 'function') {
      SoraLobby.refreshHud();
    }
  },

  renderSubjectShelf(subjects) {
    const shelf = document.getElementById('ex-tier1-list');
    if (!shelf) return;
    shelf.innerHTML = '';

    if (!subjects.length) {
      shelf.innerHTML = '<div class="ex-tier1-empty">Chưa có môn học nào — bấm "+ Môn" hoặc nhập lịch .ics để tạo Tầng 1.</div>';
      return;
    }

    subjects.forEach((subj) => {
      const pct = subj.totalCount ? Math.round((subj.doneCount / subj.totalCount) * 100) : 0;
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `ex-subj-pill${subj.id === this.selectedSubjectId ? ' active' : ''}`;
      card.innerHTML = `
        <div class="ex-subj-top">
          <span class="ex-subj-name" title="${escHtml(subj.name)}">${subj.code ? `<span class="ex-subj-code">${escHtml(subj.code)}</span> ` : ''}${escHtml(subj.name)}</span>
          <span class="ex-subj-count">${subj.doneCount}/${subj.totalCount}</span>
        </div>
        <div class="ex-mini-bar"><div class="ex-mini-fill" style="width:${pct}%"></div></div>
      `;
      card.addEventListener('click', () => this.selectSubject(subj.id));
      shelf.appendChild(card);
    });
  },

  renderChapterList() {
    const list = document.getElementById('ex-tier2-list');
    if (!list) return;
    list.innerHTML = '';

    if (!this.selectedSubjectId) {
      list.innerHTML = '<div class="ex-empty-hint">Chọn 1 môn ở Tầng 1 để xem các chương.</div>';
      return;
    }

    const bank = this.ensureBank();
    const chapters = this.getChapters(this.selectedSubjectId);
    const subjItems = bank.items.filter((ex) => ex.subjectId === this.selectedSubjectId);
    const subjDone = subjItems.filter((ex) => ex.status === 'done').length;

    // "All chapters" entry
    const allRow = document.createElement('div');
    allRow.className = `ex-chapter-item${this.selectedChapterId === '__all__' ? ' active' : ''}`;
    allRow.innerHTML = `
      <div class="ex-ch-main">
        <span class="ex-ch-name">📚 Tất cả chương</span>
        <span class="ex-ch-count">${subjDone}/${subjItems.length}</span>
      </div>
    `;
    allRow.addEventListener('click', () => this.selectChapter('__all__'));
    list.appendChild(allRow);

    if (!chapters.length) {
      const hint = document.createElement('div');
      hint.className = 'ex-empty-hint';
      hint.textContent = 'Chưa có chương nào. Nhấn "+ Chương" để chia chủ đề nha.';
      list.appendChild(hint);
      return;
    }

    chapters.forEach((ch) => {
      const pct = ch.totalCount ? Math.round((ch.doneCount / ch.totalCount) * 100) : 0;
      const row = document.createElement('div');
      row.className = `ex-chapter-item${this.selectedChapterId === ch.id ? ' active' : ''}`;
      row.innerHTML = `
        <div class="ex-ch-main">
          <span class="ex-ch-name" title="${escHtml(ch.name)}">${escHtml(ch.name)}</span>
          <span class="ex-ch-count">${ch.doneCount}/${ch.totalCount}</span>
        </div>
        <div class="ex-ch-foot">
          <div class="ex-mini-bar"><div class="ex-mini-fill" style="width:${pct}%"></div></div>
          <div class="ex-ch-actions">
            <button type="button" class="ex-icon-btn ch-rename" title="Đổi tên chương">✏️</button>
            <button type="button" class="ex-icon-btn ch-del" title="Xóa chương">✕</button>
          </div>
        </div>
      `;
      row.addEventListener('click', (e) => {
        if (e.target.closest('.ex-icon-btn')) return;
        this.selectChapter(ch.id);
      });
      row.querySelector('.ch-rename').addEventListener('click', (e) => {
        e.stopPropagation();
        this.promptRenameChapter(ch.id);
      });
      row.querySelector('.ch-del').addEventListener('click', (e) => {
        e.stopPropagation();
        this.confirmDeleteChapter(ch.id);
      });
      list.appendChild(row);
    });
  },

  renderExerciseList() {
    const container = document.getElementById('ex-tier3-list');
    const crumbEl = document.getElementById('ex-tier3-crumb');
    if (!container) return;

    const subjects = this.getSubjects();
    const activeSubj = subjects.find((s) => s.id === this.selectedSubjectId);
    const chapters = this.getChapters(this.selectedSubjectId);
    const activeCh = chapters.find((ch) => ch.id === this.selectedChapterId);
    const chapterMap = new Map(chapters.map((ch) => [ch.id, ch.name]));

    if (crumbEl) {
      if (!activeSubj) {
        crumbEl.textContent = 'Tầng 3 · Danh sách bài tập KaTeX';
      } else {
        crumbEl.textContent = activeCh
          ? `${activeSubj.name}  ›  ${activeCh.name}`
          : `${activeSubj.name}  ›  Tất cả chương`;
      }
    }

    const items = this.getFilteredExercises();
    container.innerHTML = '';

    if (!items.length) {
      const totalAny = this.ensureBank().items.length;
      const empty = document.createElement('div');
      empty.className = 'ex-empty-state';
      empty.innerHTML = `
        <div class="ex-empty-icon">📐</div>
        <div class="ex-empty-title">${totalAny ? 'Không có bài tập phù hợp bộ lọc' : 'Kho bài tập KaTeX đang trống'}</div>
        <div class="ex-empty-desc">${
          totalAny
            ? 'Thử đổi bộ lọc trạng thái, từ khóa tìm kiếm, hoặc thêm bài mới vào chương này.'
            : 'Phân loại bài tập theo 3 tầng: Môn học → Chương / Chủ đề → Bài tập có công thức toán KaTeX & lời giải ẩn/hiện.'
        }</div>
        <div class="ex-empty-actions">
          <button type="button" class="btn-save" id="ex-empty-add-btn">+ Thêm bài tập</button>
          ${totalAny ? '' : '<button type="button" class="btn-cancel" id="ex-empty-sample-btn">✨ Thêm 1 bài mẫu KaTeX</button>'}
        </div>
      `;
      empty.querySelector('#ex-empty-add-btn').addEventListener('click', () => this.openModal());
      const sampleBtn = empty.querySelector('#ex-empty-sample-btn');
      if (sampleBtn) sampleBtn.addEventListener('click', () => this.seedSampleExercise());
      container.appendChild(empty);
      return;
    }

    items.forEach((ex) => {
      const meta = this.STATUS_META[ex.status] || this.STATUS_META.todo;
      const isExpanded = this.expandedSolutions.has(ex.id);
      const chName = chapterMap.get(ex.chapterId) || '';
      const stars = '★'.repeat(Math.max(1, Math.min(5, Number(ex.diff) || 3))) +
        '☆'.repeat(5 - Math.max(1, Math.min(5, Number(ex.diff) || 3)));

      const card = document.createElement('article');
      card.className = `ex-card status-${ex.status || 'todo'}`;
      card.innerHTML = `
        <div class="ex-card-head">
          <button type="button" class="ex-status-pill ${ex.status || 'todo'}" title="Nhấn để chuyển trạng thái">${meta.icon} ${meta.label}</button>
          <div class="ex-card-title"></div>
          <span class="ex-diff-stars" title="Độ khó ${ex.diff || 3}/5">${stars}</span>
          <div class="ex-card-tools">
            <button type="button" class="ex-icon-btn ex-sched-btn" title="Xếp lịch ôn trên lịch tuần">📅</button>
            <button type="button" class="ex-icon-btn ex-edit-btn" title="Chỉnh sửa bài tập">✏️</button>
            <button type="button" class="ex-icon-btn ex-del-btn" title="Xóa bài tập">✕</button>
          </div>
        </div>
        ${this.selectedChapterId === '__all__' && chName ? `<div class="ex-card-chapter-tag">📂 ${escHtml(chName)}</div>` : ''}
        <div class="ex-math-body ex-card-prompt"></div>
        ${ex.solution ? `
          <div class="ex-solution-wrap">
            <button type="button" class="ex-sol-toggle">${isExpanded ? '🙈 Ẩn lời giải' : '👁 Xem lời giải'}</button>
            <div class="ex-math-body ex-card-solution"${isExpanded ? '' : ' hidden'}></div>
          </div>
        ` : ''}
      `;

      this.renderMathInto(card.querySelector('.ex-card-title'), ex.title);
      this.renderMathInto(card.querySelector('.ex-card-prompt'), ex.prompt || '');
      if (ex.solution) {
        const solEl = card.querySelector('.ex-card-solution');
        if (isExpanded) this.renderMathInto(solEl, ex.solution);
        card.querySelector('.ex-sol-toggle').addEventListener('click', () => this.toggleSolution(ex.id));
      }

      card.querySelector('.ex-status-pill').addEventListener('click', () => this.cycleStatus(ex.id));
      card.querySelector('.ex-sched-btn').addEventListener('click', () => this.scheduleExerciseReview(ex.id));
      card.querySelector('.ex-edit-btn').addEventListener('click', () => this.openModal(ex.id));
      card.querySelector('.ex-del-btn').addEventListener('click', () => {
        if (!confirm(`Xóa bài tập "${ex.title}"?`)) return;
        this.deleteExercise(ex.id);
      });

      container.appendChild(card);
    });
  },
};

globalThis.ExerciseBank = ExerciseBank;
