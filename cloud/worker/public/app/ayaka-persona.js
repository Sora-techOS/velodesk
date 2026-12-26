'use strict';

/* =====================================================
   AYAKA SAKURAI PERSONA MODULE (ui/js/ayaka-persona.js)
   Mobile PWA companion voice: warm, natural, concise,
   "tớ" – "cậu", zero technical jargon, gently hands off
   notes/schedules/updates to Sora on the desktop desk.
   ===================================================== */
globalThis.AyakaPersona = (() => {
  function pick(variants, seed = '') {
    if (!variants.length) return '';
    if (variants.length === 1) return variants[0];
    if (seed === '' || seed === null || seed === undefined) return variants[0];
    const text = String(seed);
    let hash = 0;
    for (let i = 0; i < text.length; i += 1) {
      hash = ((hash * 31) + text.charCodeAt(i)) >>> 0;
    }
    return variants[hash % variants.length];
  }

  function formatDisplayDate(dateStr) {
    if (typeof dateStr !== 'string') return '';
    const match = dateStr.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!match) return dateStr;
    return `${match[3]}/${match[2]}/${match[1]}`;
  }

  function formatExamCountdown(daysLeft) {
    if (daysLeft <= 0) return 'hôm nay';
    if (daysLeft === 1) return 'ngày mai';
    return `còn ${daysLeft} ngày`;
  }

  function formatCountdown(minsLeft) {
    if (minsLeft < 60) return `${minsLeft} phút`;
    const hours = Math.floor(minsLeft / 60);
    const rem = minsLeft % 60;
    return rem ? `${hours} giờ ${rem} phút` : `${hours} giờ`;
  }

  function greeting() {
    return 'Ayaka đây nè! Cậu cần ghi chú nhanh, xếp lịch, chụp ảnh bài tập hay nói chuyện chút thì cứ nhắn tớ nha — có gì tớ gửi sang bàn cho Sora giữ phụ cậu luôn.';
  }

  function eventAdded(event, seed, conflicts = []) {
    const lead = pick([
      'Tớ xếp lịch xong rồi nè, để gửi qua cho Sora đánh dấu lên lịch bàn cho cậu luôn nha.',
      'Ghi lại rồi nha! Tớ cũng báo sang cho Sora kẹp sẵn trên bàn rồi đó, gần tới giờ tụi mình nhắc cậu.',
      'Xong xuôi rồi nè, tớ chuyển lịch này qua bàn Sora luôn để cậu về mở máy là thấy liền.',
    ], seed);
    const dateText = formatDisplayDate(event.date);
    const location = event.location ? ` · ${event.location}` : '';
    const timeText = event.allDay ? `Cả ngày (${event.start}–${event.end})` : `${event.start}–${event.end}`;
    const lines = [
      lead,
      `📅 ${dateText} · ${timeText}`,
      `📌 ${event.title}${location}`,
    ];
    if (event.recur === 'daily') {
      const untilText = event.until ? ` đến ${formatDisplayDate(event.until)}` : '';
      lines.push(`🔁 Lặp mỗi ngày${untilText} đó nha, cố duy trì đều cùng tớ nhé.`);
    }
    if (Array.isArray(conflicts) && conflicts.length) {
      const summary = conflicts
        .slice(0, 2)
        .map((ev) => `${ev.start}–${ev.end} ${ev.title}${ev.location ? ` (${ev.location})` : ''}`)
        .join(', ');
      lines.push(`⚠️ Khoan đã cậu ơi, khung giờ này trùng với ${summary} nè. Cậu xem chỉnh lại kẻo chạy không kịp nha.`);
    }
    return lines.join('\n');
  }

  function taskAdded(task, seed) {
    const lead = pick([
      'Tớ note việc này lại rồi nè, để gửi qua cho Sora kẹp trên bàn nhắc phụ cậu nha.',
      'Ghi lại rồi đó cậu! Cứ làm từ từ từng chút một, xong rồi quay lại khoe tớ nha.',
      'Tớ giữ giùm cậu việc này rồi, lát chuyển sang cho Sora để lên góc bàn luôn.',
    ], seed);
    const due = task.dueDate ? ` · hạn ${formatDisplayDate(task.dueDate)}` : '';
    return `${lead}\n📌 ${task.text}${due}`;
  }

  function taskDone(task, seed) {
    const lead = pick([
      'Giỏi quá trời luôn! Tớ gạch xong rồi nè, để nhắn Sora biết cậu vừa xong việc nha ✨',
      'Hoàn thành rồi hả, đỉnh ghê! Nghỉ tay uống ngụm nước chút đi cậu.',
      'Tớ tick xong cho cậu rồi nè, để báo sang bàn Sora đánh dấu luôn nha.',
    ], seed);
    return `${lead}\n✅ ${task.text}`;
  }

  function noteSaved(text, seed) {
    const lead = pick([
      'Tớ note lại rồi nè, để gửi qua cho Sora kẹp trên bàn cho cậu nha:',
      'Ghi lại cẩn thận rồi đó! Tớ chuyển sang cho Sora giữ chung trên bàn học luôn nha:',
    ], seed);
    return `${lead}\n• ${text}`;
  }

  function cloudNoteQueued(text, seed) {
    return noteSaved(text, seed);
  }

  function cloudNoteUnavailable() {
    return 'Cậu cứ nhắn “note lại ...” là tớ ghi liền rồi gửi qua cho Sora kẹp trên bàn giúp cậu nha.';
  }

  function noteToTask(text) {
    return `Tớ chuyển ghi chú đó sang danh sách việc rồi nè, để báo Sora cập nhật trên bàn luôn nha.\n📌 ${text}`;
  }

  function noteToEvent(event, subjectName = '') {
    const location = event.location ? ` · ${event.location}` : '';
    const subject = subjectName ? ` · ${subjectName}` : '';
    return [
      'Tớ xếp ghi chú đó thành lịch rồi nè, để gửi qua cho Sora ghim lên bàn giúp cậu nha.',
      `📅 ${formatDisplayDate(event.date)} · ${event.start}–${event.end}`,
      `📌 ${event.title}${location}${subject}`,
    ].join('\n');
  }

  function missingEventDetail(missing) {
    return `Cậu ơi còn thiếu ${missing} nè. Nhắn thêm cho tớ nha, còn đổi ý thì bảo hủy là được.`;
  }

  function missingTaskText() {
    return 'Cậu muốn tớ ghi giùm việc gì nào? Nhắn rõ hơn chút nha, còn thôi thì bảo hủy cũng được.';
  }

  function missingNoteText() {
    return 'Cậu định note lại chuyện gì đó? Nhắn tiếp cho tớ ghi nha, đổi ý thì bảo hủy.';
  }

  function cancelled() {
    return 'Okie, tớ bỏ qua yêu cầu vừa nãy rồi nha. Lúc nào cần gì cứ gọi tớ liền.';
  }

  function validationError(kind) {
    const messages = {
      date: 'Ngày này hơi lạ chút cậu ơi. Ghi kiểu 18/12 hay ngày mai cho dễ hiểu nha.',
      dueDate: 'Ngày hạn này tớ đọc chưa ra nè. Ghi kiểu 18/12 hay thứ Sáu nha cậu.',
      time: 'Giờ này chưa rõ lắm cậu ơi. Nhắn kiểu 14h–16h hay 14:00–16:00 giúp tớ nha.',
      order: 'Ơ giờ kết thúc lại sớm hơn giờ bắt đầu rồi nè, chắc cậu gõ nhầm đúng không? Sửa lại chút nha.',
      taskLength: 'Việc này hơi dài một xíu (tối đa 250 ký tự). Cậu rút gọn lại cho dễ nhìn nha.',
      eventLength: 'Tên lịch hoặc phòng hơi dài rồi cậu ơi, thu gọn lại một chút giúp tớ nha.',
      noteLength: 'Ghi chú này dài quá rồi (tối đa 1000 ký tự). Chia làm hai mẩu nhỏ cho gọn nha cậu.',
      noteTitleLength: 'Ghi chú hơi dài nên đặt làm tên lịch chưa gọn. Cậu tóm ngắn lại chút nha.',
      title: 'Cậu quên ghi tên lịch rồi kìa, nhắn thêm cho tớ nha.',
      location: 'Thiếu địa điểm rồi cậu ơi, ở phòng hay tòa nào vậy?',
      taskNotFound: 'Tớ tìm chưa thấy việc đó trong danh sách. Cậu xem lại mục Việc trước rồi nhắn tớ nha.',
      noteNotFound: 'Tớ tìm không thấy ghi chú đó rồi cậu ơi.',
      subjectNotFound: 'Môn này chưa thấy trong Tủ Môn Học nè, cậu kiểm tra lại tên môn thử nha.',
      taskUsage: 'Cậu quên ghi tên việc rồi nè, cứ nhắn kiểu “nhắc tớ ...” là được.',
      eventUsage: 'Thiếu chút thông tin lịch rồi cậu ơi, cứ nhắn kiểu “Mai 8h-10h học NMLT ở tòa E” nha.',
      addUsage: 'Cậu định note gì nè? Nhắn “note lại ...” là tớ ghi cho.',
      notesUsage: 'Cậu muốn xem trang ghi chú mấy vậy?',
      taskFromNoteUsage: 'Cho tớ số thứ tự ghi chú muốn đổi sang việc nha cậu.',
      eventFromNoteUsage: 'Cậu ghi đủ số ghi chú, ngày, giờ và địa điểm giúp tớ nha.',
      notesEmpty: 'Hiện chưa có ghi chú nào đang chờ hết cậu ơi, gọn ghẽ quá chừng.',
      notesPageMissing: 'Hết ghi chú ở trang này rồi cậu ơi.',
      unknownCommand: 'Câu này tớ chưa hiểu ý cậu lắm... nói rõ hơn chút cho tớ nghe nha.',
    };
    return messages[kind] || messages.unknownCommand;
  }

  function ambiguousTasks(matches) {
    const lines = ['Có mấy việc na ná nhau nè cậu, nhắn rõ hơn hoặc chọn số giúp tớ nha:'];
    matches.slice(0, 6).forEach((item) => {
      lines.push(`${item.ordinal}. ${item.task.text}`);
    });
    return lines.join('\n');
  }

  function emptyAgenda() {
    return 'Hôm nay lịch trống trơn luôn, chưa có gì gấp cả! Cậu tranh thủ nghỉ ngơi hoặc làm điều mình thích nha ✨';
  }

  function emptyCompletedToday() {
    return 'Hôm nay chưa thấy gạch xong việc nào hết. Không sao đâu, làm xong việc nào nhớ báo tớ gạch phụ nha.';
  }

  function agendaIntro(dateLabel, summary) {
    return [
      `Chào cậu, Ayaka đây nè! Hôm nay là ${dateLabel}.`,
      summary
        ? `Cậu có ${summary} đó, tụi mình thong thả xử lý từng cái nha.`
        : 'Hôm nay nhẹ nhàng trống lịch luôn, nhớ nghỉ ngơi cho khỏe nha cậu.',
    ];
  }

  function agendaClosing(hasItems) {
    return hasItems
      ? 'Cần đổi lịch hay thêm việc gì cứ nhắn tớ, tớ báo qua cho Sora luôn.'
      : 'Rảnh rỗi nhớ uống đủ nước với nghỉ mắt chút nha cậu ✨';
  }

  function resourcesIntro() {
    return 'Tớ gom sẵn mấy link tài liệu cho các môn hôm nay rồi nè, mở ra học cho tiện nha:';
  }

  function eveningIntro() {
    return 'Ayaka đây nè! Cùng nhìn lại xem hôm nay cậu đã làm được những gì nha 🌙';
  }

  function eveningClosing() {
    return 'Hôm nay cậu vất vả rồi! Dọn sách vở rồi nghỉ sớm đi nha, chúc cậu ngủ thật ngon 🌙';
  }

  function midnightIntro() {
    return 'Khuya rồi nè cậu! Tớ tóm lại ngày vừa qua với ngó qua lịch ngày mới cho cậu trước khi đi ngủ nha 🌙';
  }

  function midnightClosing(hasTomorrowEvents) {
    return hasTomorrowEvents
      ? 'Mai còn lịch đó, tắt điện thoại ngủ sớm cho khỏe nha cậu. Ngủ ngon 🌙'
      : 'Hôm nay cậu cố gắng đủ rồi, đi ngủ sớm nạp lại năng lượng nha. Ngủ ngon 🌙';
  }

  function studyLimitReminder(studyEndHour) {
    const hourText = String(studyEndHour).padStart(2, '0');
    return `🌙 Tới ${hourText}:00 rồi đó cậu ơi, nghỉ tay cất vở đi kẻo mai đuối sức nha.`;
  }

  function classReminder(event, minsLeft) {
    const loc = event.location ? ` ở ${event.location}` : '';
    const noteLine = event.note ? ` (${event.note.split('\n')[0]})` : '';
    return `⏰ Còn ${minsLeft} phút nữa (${event.start}) là tới tiết ${event.title}${loc}${noteLine} rồi đó cậu! Chuẩn bị đồ đi học nhẹ nhàng kẻo trễ nha.`;
  }

  function eventReminder(event, minsLeft) {
    const loc = event.location ? ` ở ${event.location}` : '';
    return `⏰ Nhắc cậu nè: còn ${minsLeft} phút nữa (${event.start}) là tới lịch ${event.title}${loc} rồi đó nha.`;
  }

  function dateAgendaIntro(dateLabel, summary, { isTomorrow = false } = {}) {
    const dayPrefix = isTomorrow ? `ngày mai (${dateLabel})` : dateLabel;
    return [
      `Lịch ${dayPrefix} của cậu đây nè:`,
      summary
        ? `Có ${summary} đó, xem trước cho chủ động nha cậu.`
        : 'Ngày này trống trơn luôn, cậu tha hồ sắp xếp tự học hoặc nghỉ xả hơi.',
    ];
  }

  function weekIntro(rangeLabel, totalEvents) {
    return [
      `Tớ gom lịch tuần (${rangeLabel}) cho cậu rồi nè:`,
      totalEvents
        ? `Có tổng cộng ${totalEvents} lịch đó, xem qua để khỏi bị bất ngờ nha.`
        : 'Tuần này chưa thấy lịch cố định nào cả, rảnh thì ngó qua danh sách việc nha cậu.',
    ];
  }

  function nextEventReply(event, minsLeft, { ongoing = false } = {}) {
    if (!event) {
      return 'Hôm nay hết lịch rồi cậu ơi! Nghỉ tay xả hơi một chút đi nha ✨';
    }
    const loc = event.location ? `\n📍 ${event.location}` : '';
    if (ongoing) {
      return [
        `Đang trong giờ ${event.title} rồi nè cậu, tập trung nha!`,
        `📅 ${event.start}–${event.end}${event.location ? ` · ${event.location}` : ''}`,
      ].join('\n');
    }
    const nudge = minsLeft <= 45
      ? 'Sắp tới giờ rồi đó, chuẩn bị đồ dần đi cậu nha.'
      : 'Vẫn còn dư dả thời gian, cậu cứ thong thả nhé.';
    return [
      `Tiết tiếp theo còn ${formatCountdown(minsLeft)} nữa nè:`,
      `📅 ${event.start}–${event.end} · ${event.title}${loc}`,
      nudge,
    ].join('\n');
  }

  function freeSlotsReply(dateLabel, slots, suggestedSubject = null) {
    if (!slots || !slots.length) {
      return `Tớ coi kỹ lịch ${dateLabel} rồi mà kín mít luôn cậu ơi. Hôm đó cứ theo lịch sẵn thôi, đừng nhồi thêm kẻo mệt nha.`;
    }
    const lines = [`Tớ soi lịch ${dateLabel} rồi, cậu còn mấy khoảng trống này nè:`];
    slots.slice(0, 5).forEach((slot) => {
      const hours = Math.floor(slot.durationMins / 60);
      const mins = slot.durationMins % 60;
      const dur = hours && mins ? `${hours}g${mins}p` : hours ? `${hours} tiếng` : `${mins} phút`;
      lines.push(`• ${slot.start}–${slot.end} (${dur})`);
    });
    if (suggestedSubject && suggestedSubject.name) {
      const why = suggestedSubject.reason ? ` (${suggestedSubject.reason})` : '';
      lines.push('', `Gợi ý nhẹ: tranh thủ ôn ${suggestedSubject.name}${why} trước cho khỏe nha cậu.`);
    }
    lines.push('', 'Ưng khung giờ nào cứ nhắn tớ xếp lịch gửi qua cho Sora luôn nha.');
    return lines.join('\n');
  }

  function subjectLinksReply(subject) {
    const links = Array.isArray(subject && subject.links)
      ? subject.links.filter((link) => link && typeof link.url === 'string' && /^https?:\/\/\S+$/i.test(link.url.trim()))
      : [];
    const header = `${subject.name}${subject.code ? ` (${subject.code})` : ''}`;
    if (!links.length) {
      return `Môn ${header} có trong Tủ Môn Học rồi nhưng chưa thấy gắn link nào hết cậu ơi.`;
    }
    const lines = [`Tài liệu môn ${header} tớ lấy sẵn cho cậu nè:`];
    links.slice(0, 8).forEach((link) => {
      lines.push(`• ${link.label || 'Tài liệu'}: ${link.url.trim()}`);
    });
    lines.push('', 'Học ngoan nha cậu ✨');
    return lines.join('\n');
  }

  function subjectNotFoundForLinks(query) {
    return `Tớ tìm trong Tủ Môn Học chưa thấy môn “${query}” nè cậu. Cậu xem lại tên môn thử nha.`;
  }

  function examRadarReply(exams) {
    if (!exams || !exams.length) {
      return 'Chưa có lịch thi nào trên radar hết cậu ơi. Lúc nào có lịch thi cứ chụp ảnh gửi tớ, tớ quét rồi gửi qua cho Sora kẹp lên bàn liền.';
    }
    const lines = [`🎯 Radar kỳ thi của cậu đây (${exams.length} môn sắp thi):`];
    exams.slice(0, 12).forEach((exam) => {
      const countdown = formatExamCountdown(exam.daysLeft);
      const badge = exam.daysLeft <= 3 ? '🔴' : exam.daysLeft <= 7 ? '🟠' : '🟣';
      const loc = exam.location ? ` · 📍 ${exam.location}` : '';
      lines.push(`${badge} ${exam.title} — ${countdown} (${formatDisplayDate(exam.date)} · ${exam.start}–${exam.end}${loc})`);
    });
    if (exams.length > 12) lines.push(`… và ${exams.length - 12} môn nữa.`);
    const urgent = exams[0] && exams[0].daysLeft <= 3;
    lines.push(
      '',
      urgent
        ? 'Có môn sát ngày lắm rồi đó cậu, tranh thủ ôn dần từ giờ cho đỡ áp lực nha!'
        : 'Còn thời gian nè, chia nhỏ ra ôn từng chút là chắc ăn liền.'
    );
    return lines.join('\n');
  }

  function examsAddedFromPhoto({ added = [], skipped = 0, conflicts = [], today = '' }) {
    const hasExam = added.some((item) => item.category === 'exam');
    const itemWord = hasExam ? 'lịch thi' : 'lịch';
    if (!added.length && skipped > 0) {
      return `Mấy lịch trong ảnh này có sẵn trên lịch rồi đó cậu (${skipped} mục trùng), khỏi cần thêm lại nha.`;
    }
    const lines = [
      added.length === 1
        ? `Tớ đọc ảnh xong rồi nè! Lên ${itemWord} rồi gửi qua cho Sora đánh dấu trên bàn luôn rồi đó:`
        : `Tớ đọc ảnh xong rồi nè! Lên ${added.length} ${itemWord} rồi gửi qua cho Sora kẹp sẵn trên bàn luôn đó:`,
    ];
    added.slice(0, 12).forEach((exam, idx) => {
      const daysLeft = today && exam.date
        ? Math.round((new Date(`${exam.date}T00:00:00Z`) - new Date(`${today}T00:00:00Z`)) / 86400000)
        : null;
      const countdown = daysLeft !== null && daysLeft >= 0 ? ` (${formatExamCountdown(daysLeft)})` : '';
      const loc = exam.location ? ` · 📍 ${exam.location}` : '';
      lines.push(`${idx + 1}. ${formatDisplayDate(exam.date)} · ${exam.start}–${exam.end} — ${exam.title}${loc}${countdown}`);
    });
    if (added.length > 12) lines.push(`… và ${added.length - 12} mục nữa.`);
    if (skipped > 0) {
      lines.push(`(${skipped} mục đã có sẵn nên tớ bỏ qua cho khỏi trùng nha.)`);
    }
    if (conflicts.length) {
      const summary = conflicts
        .slice(0, 2)
        .map((c) => `${formatDisplayDate(c.date)} ${c.start}–${c.end} ${c.title}`)
        .join(', ');
      lines.push(`⚠️ Có lịch hơi trùng giờ với ${summary} nè, cậu ngó lại chút nha.`);
    }
    lines.push('', 'Có chỗ nào chưa khớp cậu cứ nhắn sửa thẳng theo số (như “sửa mục 1 phòng B2.05”, “bỏ mục 2”) hoặc chạm thẳng lên thẻ để chỉnh nha.');
    return lines.join('\n');
  }

  function photoStudySummary({ addedEvents = [], addedTasks = [], addedNotes = [], skipped = 0, conflicts = [], today = '' }) {
    if (addedEvents.length && !addedTasks.length && !addedNotes.length) {
      return examsAddedFromPhoto({ added: addedEvents, skipped, conflicts, today });
    }
    if (!addedEvents.length && !addedTasks.length && !addedNotes.length && skipped > 0) {
      return `Mấy nội dung trong ảnh này có sẵn hết rồi cậu ơi (${skipped} mục trùng), khỏi cần thêm lại nha.`;
    }
    let ordinal = 0;
    const lines = ['Tớ đọc ảnh xong rồi nè, sắp gọn rồi gửi qua cho Sora kẹp trên bàn cho cậu luôn đó:'];
    if (addedEvents.length) {
      const hasExam = addedEvents.some((ev) => ev.category === 'exam');
      lines.push('', hasExam ? `🎯 Lịch thi / Lịch (${addedEvents.length}):` : `📅 Lịch (${addedEvents.length}):`);
      addedEvents.slice(0, 10).forEach((ev) => {
        ordinal += 1;
        const daysLeft = today && ev.date
          ? Math.round((new Date(`${ev.date}T00:00:00Z`) - new Date(`${today}T00:00:00Z`)) / 86400000)
          : null;
        const countdown = ev.category === 'exam' && daysLeft !== null && daysLeft >= 0
          ? ` (${formatExamCountdown(daysLeft)})`
          : '';
        const loc = ev.location ? ` · 📍 ${ev.location}` : '';
        lines.push(`${ordinal}. ${formatDisplayDate(ev.date)} · ${ev.start}–${ev.end} — ${ev.title}${loc}${countdown}`);
      });
    }
    if (addedTasks.length) {
      lines.push('', `📌 Bài tập / Việc cần làm (${addedTasks.length}):`);
      addedTasks.slice(0, 10).forEach((task) => {
        ordinal += 1;
        const due = task.dueDate ? ` · hạn ${formatDisplayDate(task.dueDate)}` : '';
        const stars = task.diff > 0 ? ` (${'★'.repeat(Math.min(5, task.diff))})` : '';
        lines.push(`${ordinal}. ${task.text}${due}${stars}`);
      });
    }
    if (addedNotes.length) {
      lines.push('', `📝 Ghi chú (${addedNotes.length}):`);
      addedNotes.slice(0, 5).forEach((note) => {
        ordinal += 1;
        const preview = note.text.length > 260 ? `${note.text.slice(0, 257)}…` : note.text;
        lines.push(`${ordinal}. ${preview}`);
      });
    }
    if (skipped > 0) {
      lines.push('', `(${skipped} mục đã có sẵn nên tớ bỏ qua cho khỏi trùng nha.)`);
    }
    if (conflicts.length) {
      const summary = conflicts
        .slice(0, 2)
        .map((c) => `${formatDisplayDate(c.date)} ${c.start}–${c.end} ${c.title}`)
        .join(', ');
      lines.push(`⚠️ Có lịch bị trùng giờ với ${summary} nè, cậu kiểm tra lại chút nha.`);
    }
    lines.push('', 'Có chỗ nào chưa chuẩn cậu cứ nhắn sửa thẳng từng mục (như “sửa mục 2 hạn 28/12” hay “bỏ mục 3”) hoặc chạm lên thẻ sửa trực tiếp nha.');
    return lines.join('\n');
  }

  function photoNoExamsFound() {
    return 'Tớ nhìn kỹ ảnh này rồi mà chưa thấy rõ lịch, bài tập hay dòng ghi chú nào cả... cậu chụp gần và rõ chữ hơn chút rồi gửi lại tớ nha.';
  }

  function photoReadFailed() {
    return 'Ối, lúc nãy tớ đọc ảnh bị trượt mất rồi... cậu gửi lại cho tớ một lần nữa nha.';
  }

  function photoTooLarge() {
    return 'Ảnh này hơi nặng một chút cậu ơi, chọn ảnh gọn hơn xíu để tớ đọc cho nhanh nha.';
  }

  function photoAiUnavailable() {
    return 'Lúc này tớ chưa đọc ảnh trực tiếp được rồi cậu ơi... cậu thử lại sau hoặc nhắn chữ cho tớ ghi nha.';
  }

  function photoUndoDone(count, label = 'mục') {
    const unit = label === 'exam' ? 'lịch thi' : label;
    return `Okie, tớ gỡ ${count} ${unit} vừa quét ra rồi nha, để báo Sora dọn trên bàn luôn.`;
  }

  function examsDeletedReply(removedCount, mode = 'all') {
    if (!removedCount) {
      return 'Hiện không còn lịch thi nào khớp để xóa đâu cậu, radar đang gọn sẵn rồi nè.';
    }
    if (mode === 'old') {
      return `Tớ dọn gọn ${removedCount} lịch thi cũ rồi nè, để nói Sora gỡ trên bàn luôn cho đỡ rối nha.`;
    }
    return `Tớ xóa ${removedCount} lịch thi đó rồi nha, để báo Sora cập nhật lại lịch bàn cho cậu luôn.`;
  }

  function photoBatchUpdated({ updated = [], removed = [], summary = '' }) {
    const hasRemovedOnly = !updated.length && removed.length > 0;
    const lines = [
      hasRemovedOnly
        ? `Okie, tớ bỏ riêng ${summary || `${removed.length} mục`} đó rồi nè, mấy mục còn lại vẫn giữ nguyên gửi cho Sora nha.`
        : `Tớ sửa ${summary} rồi nè, gửi lại bản chuẩn sang bàn Sora luôn rồi đó:`,
    ];
    updated.slice(0, 12).forEach((item) => {
      const idx = item.batchIndex ? `${item.batchIndex}. ` : '• ';
      if (item.kind === 'task' || (!item.start && item.text && item.done !== undefined)) {
        const due = item.dueDate ? ` · hạn ${formatDisplayDate(item.dueDate)}` : '';
        const stars = item.diff > 0 ? ` (${'★'.repeat(Math.min(5, item.diff))})` : '';
        lines.push(`${idx}📌 ${item.text}${due}${stars}`);
      } else if (item.kind === 'note' || (!item.start && item.text)) {
        lines.push(`${idx}📝 ${item.text}`);
      } else {
        const loc = item.location ? ` · 📍 ${item.location}` : '';
        lines.push(`${idx}${formatDisplayDate(item.date)} · ${item.start}–${item.end} — ${item.title}${loc}`);
      }
    });
    if (updated.length > 12) lines.push(`… và ${updated.length - 12} mục khác.`);
    if (updated.length && removed.length) {
      lines.push(`(Tớ cũng bỏ riêng ${removed.length} mục kia rồi nha.)`);
    }
    return lines.join('\n');
  }

  function notesDeletedReply(removed = [], query = '') {
    if (!removed.length) {
      return query
        ? `Tớ tìm trong Ghi chú chưa thấy mục nào khớp “${query}” hết cậu ơi.`
        : 'Hiện không còn ghi chú nào để bỏ đâu cậu.';
    }
    if (removed.length === 1) {
      return `Tớ bỏ ghi chú đó rồi nè, để nói Sora gỡ trên bàn học luôn cho gọn nha:\n🗑️ ${removed[0].text}`;
    }
    return `Tớ dọn ${removed.length} ghi chú đó rồi nè, để báo Sora cập nhật trên bàn luôn nha.`;
  }

  function tasksDeletedReply(removed = [], query = '') {
    if (!removed.length) {
      return query
        ? `Tớ tìm trong danh sách việc chưa thấy mục nào khớp “${query}” hết cậu ơi.`
        : 'Không còn việc nào khớp để bỏ đâu cậu.';
    }
    if (removed.length === 1) {
      return `Tớ bỏ việc đó ra rồi nè, để báo Sora gỡ trên bàn luôn nha:\n🗑️ ${removed[0].text}`;
    }
    return `Tớ bỏ ${removed.length} việc khớp đó rồi nè cậu.`;
  }

  function eventLookupReply(query, events = [], tasks = [], today = '') {
    if (!events.length && !tasks.length) {
      return `Tớ tra kỹ lịch rồi mà chưa thấy mục nào khớp “${query}” hết cậu ơi. Cậu muốn tớ thêm lịch mới cho mục này không?`;
    }
    const lines = [`Tớ tra lịch cho cậu rồi nè (${events.length + tasks.length} mục khớp “${query}”):`];
    events.slice(0, 8).forEach((ev) => {
      const daysLeft = today && ev.date
        ? Math.round((new Date(`${ev.date}T00:00:00Z`) - new Date(`${today}T00:00:00Z`)) / 86400000)
        : null;
      const countdown = daysLeft !== null && daysLeft >= 0 ? ` (${formatExamCountdown(daysLeft)})` : '';
      const timeText = ev.allDay ? 'Cả ngày' : `${ev.start}–${ev.end}`;
      const loc = ev.location ? ` · 📍 ${ev.location}` : '';
      lines.push(`• 📅 ${formatDisplayDate(ev.date)}${countdown} · ${timeText} — ${ev.title}${loc}`);
    });
    tasks.slice(0, 5).forEach((t) => {
      const due = t.dueDate ? ` · hạn ${formatDisplayDate(t.dueDate)}` : '';
      lines.push(`• 📌 ${t.text}${due}`);
    });
    return lines.join('\n');
  }

  function deadlinesReply(tasks, today) {
    if (!tasks || !tasks.length) {
      return 'Hết sạch deadline rồi cậu ơi! Tuyệt vời luôn, nghỉ ngơi chút đi nha ✨';
    }
    const lines = [`Mấy việc cậu chưa xong nè (${tasks.length} việc):`];
    tasks.slice(0, 12).forEach((task, idx) => {
      const due = task.dueDate
        ? ` — ${task.dueDate < today ? `quá hạn ${formatDisplayDate(task.dueDate)}` : task.dueDate === today ? 'hạn hôm nay' : `hạn ${formatDisplayDate(task.dueDate)}`}`
        : '';
      lines.push(`${idx + 1}. ${task.text}${due}`);
    });
    if (tasks.length > 12) lines.push(`… và ${tasks.length - 12} việc khác.`);
    lines.push('', 'Xong việc nào nhớ báo tớ gạch liền cho vui nha!');
    return lines.join('\n');
  }

  function chatReply(topic, seed = '') {
    const pools = {
      greeting: [
        'Ayaka đây nè! Cậu vừa mở điện thoại lên tìm tớ đúng không?',
        'Chào cậu nha! Hôm nay có lịch gì hay bài gì cần tớ ghi phụ không nè?',
        'Ơi, tớ nghe đây! Đang chờ cậu nhắn luôn đó.',
      ],
      goodnight: [
        'Ngủ ngon nha cậu! Cất điện thoại đi rồi nhắm mắt nghỉ ngơi, có gì mai tính tiếp 🌙',
        'Khuya rồi đó, ngủ sớm mai còn tỉnh táo nha cậu. Chúc cậu mơ đẹp 🌙',
      ],
      goodmorning: [
        'Chào buổi sáng cậu nha! Uống ly nước rồi tụi mình ngó qua lịch hôm nay nhé ☀️',
        'Sáng tốt lành nè! Hôm nay cậu thấy trong người ổn không?',
      ],
      tired: [
        'Ôi thương ghê... mệt rồi thì dừng tay nghỉ một lát đi cậu, đừng gồng quá sức nha.',
        'Hít thở sâu một hơi rồi nghỉ mắt 5 phút đi cậu, có tớ ở đây nhắc lịch phụ mà.',
      ],
      thanks: [
        'Có gì đâu nè! Giúp cậu mà tớ vui muốn xỉu luôn á ✨',
        'Hì, không có chi đâu! Cậu học tốt giữ sức khỏe là tớ mừng rồi.',
      ],
      affection: [
        'Ơ kìa... tự nhiên nói vậy làm tớ ngại đỏ hết cả mặt rồi nè!',
        'Hì hì, tớ cũng quý cậu lắm đó! Thôi cố học tiếp đi nha, đừng trêu tớ nữa.',
      ],
      whatDoing: [
        'Tớ đang ngồi bên cửa sổ lớp chờ cậu nhắn nè. Cậu đang làm bài hay vừa tan học thế?',
        'Tớ đang xem lại lịch giùm cậu cho khỏi sót tiết nào đó. Hôm nay có chuyện gì vui kể tớ nghe đi!',
      ],
      studyStart: [
        'Cố lên nha cậu! Học tập trung nhưng nhớ chừa giờ nghỉ mắt đó.',
        'Tụi mình bắt đầu nào! Cần chụp đề hay note gì cứ gửi tớ liền nha.',
      ],
      hungry: [
        'Đói rồi thì đi ăn liền đi cậu ơi, bụng đói học không vô đâu nha!',
        'Đi kiếm gì ngon ngon ăn đi cậu, đừng bỏ bữa đó.',
      ],
      ack: [
        'Okie cậu nha!',
        'Ùm, cần gì cứ gọi tớ liền nè.',
        'Rồi luôn cậu ơi ✨',
      ],
      fallback: [
        'Tớ nghe đây cậu! Muốn tớ note gì, xếp lịch hay tán gẫu chút cứ nhắn tự nhiên nha.',
        'Hửm, kể thêm cho tớ nghe đi cậu — hoặc cần ghi lịch, chụp bài tập thì tớ xử lý liền.',
      ],
    };
    return pick(pools[topic] || pools.fallback, seed);
  }

  function lobbyPatLine(seed = '') {
    return pick([
      'Ơ... xoa đầu tớ hả? Hì hì, ấm quá trời luôn nè ✨',
      'Này làm lệch kẹp tóc của tớ rồi đó nha... nhưng mà thích ghê.',
      'Cậu hay xoa đầu bất ngờ lắm nha, ngại chết đi được á!',
      'Hì, tiếp thêm năng lượng cho tớ rồi đó. Giờ tới lượt cậu cố lên nha!',
    ], seed);
  }

  function lobbyPokeLine(seed = '') {
    return pick([
      'Á, tự nhiên chọc má tớ vậy cậu? Đang chụp hình mà!',
      'Hì hì, thả tim lại cho cậu nè ♡',
      'Trêu tớ hoài à! Có muốn tớ kiểm tra xem hôm nay còn bài nào chưa xong không?',
    ], seed);
  }

  function lobbyCatLine(seed = '') {
    return pick([
      'Bé mèo trắng này hiền lắm luôn á, vuốt xíu cho đỡ căng thẳng rồi mình xem việc cần làm nha!',
      'Meow~ Bé mèo cũng nhắc cậu đừng quên mấy việc hôm nay đó nha.',
    ], seed);
  }

  function lobbyIdleLine(hour, seed = '') {
    const rawHour = Number(hour);
    const normalizedHour = Number.isFinite(rawHour)
      ? ((Math.floor(rawHour) % 24) + 24) % 24
      : 12;
    if (normalizedHour >= 5 && normalizedHour < 12) {
      return pick([
        'Chào buổi sáng cậu! Mở lịch xem tiết đầu hôm nay chút nha ☀️',
        'Sáng nay trời đẹp ghê, chuẩn bị đồ đi học thong thả thôi cậu.',
      ], seed);
    }
    if (normalizedHour >= 12 && normalizedHour < 18) {
      return pick([
        'Buổi chiều rồi nè, chụp bài tập hay ghi chú nhanh cứ đưa tớ giữ phụ nha.',
        'Cậu có cần tớ tìm khoảng trống để tự học chiều nay không?',
      ], seed);
    }
    if (normalizedHour >= 18 && normalizedHour < 23) {
      return pick([
        'Tối rồi, cậu ăn cơm chưa đó? Ôn nhẹ vài bài rồi nghỉ sớm nha.',
        'Có gì cần ghi lại để Sora kẹp trên bàn PC thì nhắn tớ liền nhé.',
      ], seed);
    }
    return pick([
      'Khuya lắm rồi cậu ơi, cất điện thoại ngủ sớm kẻo mai mệt nha 🌙',
      'Ngủ sớm đi cậu, mai tớ gọi dậy xem lịch cho.',
    ], seed);
  }

  function classifyMood(intent = '', topic = '', reply = '') {
    const normIntent = String(intent || '').toLowerCase();
    const normTopic = String(topic || '').toLowerCase();
    const replyText = String(reply || '');

    if (
      replyText.includes('⚠️')
      || normIntent === 'error'
      || normIntent === 'validationerror'
      || normIntent === 'missing'
      || normTopic === 'error'
      || normTopic === 'missing'
    ) {
      return 'warn';
    }

    if (
      normIntent === 'pat'
      || normIntent === 'poke'
      || normTopic === 'pat'
      || normTopic === 'affection'
      || normTopic === 'thanks'
      || /(?:ngại|đỏ hết cả mặt|thả tim|kẹp tóc|ấm quá)/i.test(replyText)
    ) {
      return 'blush';
    }

    if (
      normIntent === 'done'
      || normIntent === 'event'
      || normIntent === 'task'
      || normIntent === 'note'
      || normIntent === 'photo'
      || normIntent === 'photocorrection'
      || normTopic === 'greeting'
      || normTopic === 'goodmorning'
      || normTopic === 'ack'
    ) {
      return 'happy';
    }

    return 'calm';
  }

  return {
    agendaClosing,
    agendaIntro,
    ambiguousTasks,
    cancelled,
    chatReply,
    classReminder,
    classifyMood,
    cloudNoteQueued,
    cloudNoteUnavailable,
    dateAgendaIntro,
    deadlinesReply,
    emptyAgenda,
    emptyCompletedToday,
    eveningClosing,
    eveningIntro,
    eventAdded,
    eventLookupReply,
    eventReminder,
    examRadarReply,
    examsAddedFromPhoto,
    examsDeletedReply,
    formatDisplayDate,
    formatExamCountdown,
    freeSlotsReply,
    greeting,
    lobbyCatLine,
    lobbyIdleLine,
    lobbyPatLine,
    lobbyPokeLine,
    midnightClosing,
    midnightIntro,
    missingEventDetail,
    missingNoteText,
    missingTaskText,
    nextEventReply,
    noteSaved,
    notesDeletedReply,
    noteToEvent,
    noteToTask,
    photoAiUnavailable,
    photoBatchUpdated,
    photoNoExamsFound,
    photoReadFailed,
    photoStudySummary,
    photoTooLarge,
    photoUndoDone,
    resourcesIntro,
    studyLimitReminder,
    subjectLinksReply,
    subjectNotFoundForLinks,
    taskAdded,
    taskDone,
    tasksDeletedReply,
    validationError,
    weekIntro,
  };
})();
