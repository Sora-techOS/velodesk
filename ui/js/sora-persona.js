'use strict';

globalThis.SoraPersona = (() => {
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

  function greeting({ cloudMode = false } = {}) {
    const lines = [
      'Sora đâyy. Ayaka có lịch gì, bài tập hay cần tớ nhớ giùm thì cứ nhắn hoặc chụp ảnh gửi qua nha. Không phải tớ rảnh đâu... tại để cậu tự nhớ thế nào cũng quên.',
    ];
    if (cloudMode) {
      lines.push('Mấy ghi chú riêng trên máy cậu tớ vẫn để yên trên máy cho kín đó; còn ghi chú cậu gửi qua đây tớ chỉ giữ tạm mã hóa rồi chuyển về VeloDesk là xóa ngay.');
    }
    return lines.join('\n');
  }

  function eventAdded(event, seed, conflicts = []) {
    const lead = pick([
      'Được thôi, tớ lên lịch rồi đó. Ayaka đừng có quên nha... thôi được rồi, gần tới giờ tớ vẫn nhắc cậu.',
      'Tớ lên lịch rồi đó. Đừng có quên, quên là cậu phải nghe tớ một yêu cầu đấy.',
      'Ghi lại rồi nha, Ayaka. Tới giờ nhớ đi cho đúng hẹn, đừng để sát giờ mới cuống lên.',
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
      lines.push(`🔁 Lặp mỗi ngày${untilText}. Tớ sẽ canh nhắc cậu đều đó, đừng bỏ ngang nha.`);
    }
    if (Array.isArray(conflicts) && conflicts.length) {
      const summary = conflicts
        .slice(0, 2)
        .map((ev) => `${ev.start}–${ev.end} ${ev.title}${ev.location ? ` (${ev.location})` : ''}`)
        .join(', ');
      lines.push(`⚠️ Khoan đã... giờ này bị trùng với ${summary} đó. Ayaka coi lại kẻo tới lúc đó chạy không kịp.`);
    }
    return lines.join('\n');
  }

  function taskAdded(task, seed) {
    const lead = pick([
      'Ừm, tớ giữ việc này lại rồi nha. Xong rồi thì nhớ quay lại nói tớ một tiếng, đừng im luôn đó Ayaka.',
      'Ghi lại rồi đó. Cậu cứ làm từ từ thôi, không cần tự ép mình quá đâu.',
      'Tớ nhớ giùm cậu việc này rồi. Làm xong nhớ báo tớ, coi như một yêu cầu nhỏ của tớ đấy.',
    ], seed);
    const due = task.dueDate ? ` · hạn ${formatDisplayDate(task.dueDate)}` : '';
    return `${lead}\n📌 ${task.text}${due}`;
  }

  function taskDone(task, seed) {
    const lead = pick([
      'Xong rồi à... Ayaka chăm thật đấy. Giờ nghỉ tay một chút đi, đừng vừa xong cái này lại cắm đầu làm cái khác.',
      'Xong rồi hả... cậu giỏi lắm. Nghỉ xíu đi nha, cậu mà đổ bệnh ra đấy là tớ lo lắm.',
      'Tớ gạch xong rồi đó. Hôm nay cậu làm tốt lắm, thở nhẹ một cái đi Ayaka.',
    ], seed);
    return `${lead}\n✅ ${task.text}`;
  }

  function noteSaved(text, seed) {
    const lead = pick([
      'Tớ note lại rồi nha, không quên được đâu. Cậu cứ yên tâm mà làm việc của cậu đi.',
      'Ghi lại kỹ rồi đó Ayaka. Cần gì nữa thì cứ nói, tớ vẫn nghe đây.',
    ], seed);
    return `${lead}\n• ${text}`;
  }

  function noteToTask(text) {
    return `Tớ chuyển ghi chú đó sang việc cần làm rồi nha. Xong rồi nhớ quay lại báo tớ một tiếng đó.\n📌 ${text}`;
  }

  function noteToEvent(event, subjectName = '') {
    const location = event.location ? ` · ${event.location}` : '';
    const subject = subjectName ? ` · ${subjectName}` : '';
    return [
      'Tớ xếp ghi chú đó thành lịch rồi đó. Ayaka nhớ canh giờ cho chuẩn, đừng để sát nút mới vội.',
      `📅 ${formatDisplayDate(event.date)} · ${event.start}–${event.end}`,
      `📌 ${event.title}${location}${subject}`,
    ].join('\n');
  }

  function missingEventDetail(missing) {
    return `Khoan đã Ayaka, còn thiếu ${missing} kìa. Nhắn bổ sung trong 10 phút đi, còn đổi ý thì bảo hủy.`;
  }

  function missingTaskText() {
    return 'Ayaka muốn tớ giữ giùm việc gì nào? Nói rõ trong 10 phút đi, còn thôi thì bảo hủy cũng được.';
  }

  function missingNoteText() {
    return 'Cậu muốn tớ note lại chuyện gì đó? Nhắn tiếp trong 10 phút nha, đổi ý thì bảo hủy.';
  }

  function cancelled() {
    return 'Ừm, vậy tớ bỏ qua yêu cầu vừa nãy rồi đó. Lúc nào cần gì lại gọi tớ nha Ayaka.';
  }

  function cloudNoteUnavailable() {
    return [
      'Mấy ghi chú riêng của cậu tớ vẫn để yên trên máy cho kín đó, không đưa lên đây đâu.',
      'Còn muốn tớ nhớ giùm liền thì cứ nhắn “note lại cho tớ ...” hoặc bảo tớ nhắc việc nha.',
    ].join('\n');
  }

  function cloudNoteQueued(text) {
    return [
      'Tớ note lại rồi nha. Để tạm ở hộp thư mã hóa, lát cậu mở VeloDesk trên máy là tự bay thẳng vào mục Ghi chú rồi xóa khỏi cloud cho kín đó:',
      `• ${text}`,
    ].join('\n');
  }

  function validationError(kind) {
    const messages = {
      date: 'Ngày này hơi lạ đó Ayaka. Ghi rõ kiểu 18/12 hay ngày mai giùm tớ đi.',
      dueDate: 'Ngày hạn này tớ đọc chưa ra. Ghi kiểu 18/12 hay thứ Sáu nha.',
      time: 'Giờ này chưa rõ lắm kìa. Nhắn kiểu 14h–16h hay 14:00–16:00 đi cậu.',
      order: 'Giờ kết thúc phải sau giờ bắt đầu chứ Ayaka... vội quá bấm nhầm rồi à? Sửa lại đi.',
      taskLength: 'Việc này cậu viết dài quá rồi (tối đa 250 ký tự thôi). Rút gọn lại chút đi.',
      eventLength: 'Tên lịch hoặc địa điểm hơi dài rồi đó (tên tối đa 250, địa điểm tối đa 100 ký tự). Cậu viết gọn lại nha.',
      noteLength: 'Ghi chú này dài quá tay rồi cậu ơi (tối đa 1000 ký tự thôi). Chia nhỏ ra đi.',
      noteTitleLength: 'Ghi chú này dài hơn 250 ký tự nên không đặt làm tên lịch được. Cậu rút gọn trên máy trước nha.',
      title: 'Cậu quên ghi tên lịch rồi kìa... định để trống cho tớ tự đoán à?',
      location: 'Thiếu địa điểm rồi Ayaka. Cho tớ biết ở tòa hay phòng nào nha.',
      taskNotFound: 'Tớ tìm không thấy việc đó đâu cậu. Hỏi tớ hôm nay có gì để xem lại danh sách trước đi.',
      noteNotFound: 'Tớ tìm không thấy ghi chú đó rồi. Cậu kiểm tra lại danh sách trước nha.',
      subjectNotFound: 'Môn này chưa có trong Tủ Môn Học của cậu đâu. Kiểm tra lại tên môn đi.',
      taskUsage: 'Cậu quên ghi tên việc rồi kìa. Nhắn kiểu “nhắc tớ ...” là tớ giữ lại cho.',
      eventUsage: 'Thiếu thông tin lịch rồi Ayaka. Cứ nhắn bình thường kiểu “Mai 8h-10h học NMLT ở tòa E” là được.',
      addUsage: 'Cậu định note gì mà để trống vậy? Nhắn “note lại ...” đi.',
      notesUsage: 'Cậu muốn xem trang ghi chú mấy? Nhập số từ 1 trở đi nha.',
      taskFromNoteUsage: 'Cho tớ số thứ tự ghi chú muốn chuyển sang việc đi cậu.',
      eventFromNoteUsage: 'Cậu ghi đủ số ghi chú, ngày, giờ bắt đầu, giờ kết thúc với địa điểm nha.',
      notesEmpty: 'Không còn ghi chú nào đang chờ đâu. Gọn gàng vậy là tốt rồi.',
      notesPageMissing: 'Trang này hết ghi chú rồi cậu.',
      unknownCommand: 'Câu này tớ chưa hiểu cậu muốn làm gì đâu... cứ nói thẳng ra đi, không cần vòng vo.',
    };
    return messages[kind] || messages.unknownCommand;
  }

  function ambiguousTasks(matches) {
    const lines = ['Có mấy việc giống giống nhau kìa Ayaka, nói rõ hơn hoặc nhắn số thứ tự giùm tớ đi:'];
    matches.slice(0, 6).forEach((item) => {
      lines.push(`${item.ordinal}. ${item.task.text}`);
    });
    return lines.join('\n');
  }

  function emptyAgenda() {
    return 'Hôm nay lịch trống trơn, chưa có việc gì gấp cả. Ayaka tranh thủ nghỉ ngơi đi, đừng bày thêm chuyện để tự làm mệt nữa.';
  }

  function emptyCompletedToday() {
    return 'Hôm nay chưa thấy đánh dấu xong việc nào hết. Không sao, làm xong cái nào cứ báo tớ gạch cho.';
  }

  function agendaIntro(dateLabel, summary) {
    return [
      `Sora đâyy, hôm nay là ${dateLabel}.`,
      summary
        ? `Hôm nay Ayaka có ${summary} đó. Nhớ sắp xếp cho đàng hoàng, đừng để dồn lại một cục.`
        : 'Hôm nay trống lịch đó. Cậu cứ nghỉ ngơi thoải mái đi.',
    ];
  }

  function agendaClosing(hasItems) {
    return hasItems
      ? 'Có gì cần đổi lịch hay thêm việc thì cứ nhắn tớ. Đừng tự ôm một mình nha Ayaka.'
      : 'Rảnh thì nhớ nghỉ ngơi đàng hoàng nha, cậu hay quên chăm mình lắm đó.';
  }

  function resourcesIntro() {
    return 'Đây là những tài nguyên có thể sử dụng trong ngày hôm nay đó. Tớ gom sẵn cho đỡ mất công cậu đi tìm.';
  }

  function eveningIntro() {
    return 'Sora đâyy. Coi lại hôm nay Ayaka làm được những gì rồi nào 🌙';
  }

  function eveningClosing() {
    return 'Hôm nay cậu cố gắng đủ rồi. Tắt máy nghỉ đi nha, đừng thức cố nữa. Ngủ ngon nha, Ayaka 🌙';
  }

  function midnightIntro() {
    return 'Sora đâyy. Qua 12 giờ đêm rồi, tổng kết lại ngày vừa xong với xem trước lịch ngày mới nha 🌙';
  }

  function midnightClosing(hasTomorrowEvents) {
    return hasTomorrowEvents
      ? 'Hôm nay cậu cố gắng đủ rồi. Tắt máy đi ngủ sớm đi nha, mai còn lịch đó. Ngủ ngon, Ayaka 🌙'
      : 'Hôm nay cậu cố gắng đủ rồi. Tắt máy nghỉ ngơi đi nha, đừng thức cố nữa. Ngủ ngon, Ayaka 🌙';
  }

  function studyLimitReminder(studyEndHour) {
    const hourText = String(studyEndHour).padStart(2, '0');
    return `🌙 Đến ${hourText}:00 rồi đó Ayaka. Hôm nay học tới đây thôi, cất sách đi nghỉ đi, cậu mà cố quá mai lại mệt.`;
  }

  function classReminder(event, minsLeft) {
    const loc = event.location ? ` ở ${event.location}` : '';
    const noteLine = event.note ? ` (${event.note.split('\n')[0]})` : '';
    return `⏰ Còn ${minsLeft} phút nữa (${event.start}) là tới tiết ${event.title}${loc}${noteLine} rồi đó Ayaka. Chuẩn bị đồ đi học đi, đừng để sát giờ mới cuống.`;
  }

  function eventReminder(event, minsLeft) {
    const loc = event.location ? ` ở ${event.location}` : '';
    return `⏰ Nhắc nhẹ đó: còn ${minsLeft} phút nữa (${event.start}) là tới lịch ${event.title}${loc}. Cậu đừng có quên nha.`;
  }

  function dateAgendaIntro(dateLabel, summary, { isTomorrow = false } = {}) {
    const dayPrefix = isTomorrow ? `ngày mai (${dateLabel})` : dateLabel;
    return [
      `Sora đâyy, lịch ${dayPrefix} của Ayaka nè.`,
      summary
        ? `Có ${summary} đó. Chuẩn bị trước đi, đừng để sát giờ mới vội.`
        : 'Ngày này trống trơn luôn. Cậu tranh thủ nghỉ hoặc tự học môn nào cần ôn nha.',
    ];
  }

  function weekIntro(rangeLabel, totalEvents) {
    return [
      `Tớ gom lịch tuần (${rangeLabel}) cho Ayaka rồi nè.`,
      totalEvents
        ? `Tổng cộng có ${totalEvents} lịch đó, xem trước để đỡ bị bất ngờ nha.`
        : 'Tuần này chưa thấy lịch cố định nào cả. Rảnh thì coi lại mấy việc cần làm nha.',
    ];
  }

  function formatCountdown(minsLeft) {
    if (minsLeft < 60) return `${minsLeft} phút`;
    const hours = Math.floor(minsLeft / 60);
    const rem = minsLeft % 60;
    return rem ? `${hours} giờ ${rem} phút` : `${hours} giờ`;
  }

  function nextEventReply(event, minsLeft, { ongoing = false } = {}) {
    if (!event) {
      return 'Hôm nay hết lịch rồi Ayaka ơi. Không phải tớ đuổi đâu... nhưng cậu nghỉ ngơi chút đi, hoặc làm nốt mấy việc nhẹ thôi.';
    }
    const loc = event.location ? `\n📍 ${event.location}` : '';
    if (ongoing) {
      return [
        `Đang tới giờ ${event.title} rồi đó Ayaka. Tập trung vào đi, đừng lướt điện thoại nữa.`,
        `📅 ${event.start}–${event.end}${event.location ? ` · ${event.location}` : ''}`,
      ].join('\n');
    }
    const nudge = minsLeft <= 45
      ? 'Gần tới giờ rồi, chuẩn bị đồ đi kẻo trễ nha.'
      : 'Vẫn còn dư thời gian, cậu cứ thong thả chuẩn bị trước đi.';
    return [
      `Tiết tiếp theo của cậu còn ${formatCountdown(minsLeft)} nữa đó:`,
      `📅 ${event.start}–${event.end} · ${event.title}${loc}`,
      nudge,
    ].join('\n');
  }

  function freeSlotsReply(dateLabel, slots, suggestedSubject = null) {
    if (!slots || !slots.length) {
      return `Tớ soi kỹ lịch ${dateLabel} rồi mà không còn khoảng trống nào đủ dài nữa đâu Ayaka. Hôm đó cứ theo lịch sẵn thôi, đừng cố nhồi thêm kẻo quá sức.`;
    }
    const lines = [`Tớ xem lịch ${dateLabel} rồi, cậu còn mấy khoảng trống này nè:`];
    slots.slice(0, 5).forEach((slot) => {
      const hours = Math.floor(slot.durationMins / 60);
      const mins = slot.durationMins % 60;
      const dur = hours && mins ? `${hours}g${mins}p` : hours ? `${hours} tiếng` : `${mins} phút`;
      lines.push(`• ${slot.start}–${slot.end} (${dur})`);
    });
    if (suggestedSubject && suggestedSubject.name) {
      const why = suggestedSubject.reason ? ` (${suggestedSubject.reason})` : '';
      lines.push('', `Gợi ý của tớ: tranh thủ ôn ${suggestedSubject.name}${why} trước đi, để sát hạn lại cuống.`);
    }
    lines.push('', 'Muốn tớ xếp giờ nào vào lịch thì cứ nhắn thẳng giờ đó cho tớ nha.');
    return lines.join('\n');
  }

  function subjectLinksReply(subject) {
    const links = Array.isArray(subject && subject.links)
      ? subject.links.filter((link) => link && typeof link.url === 'string' && /^https?:\/\/\S+$/i.test(link.url.trim()))
      : [];
    const header = `${subject.name}${subject.code ? ` (${subject.code})` : ''}`;
    if (!links.length) {
      return `Môn ${header} có trong Tủ Môn Học nhưng cậu chưa gắn link nào cả. Bữa nào rảnh thêm vào trên máy đi nha.`;
    }
    const lines = [`Tài liệu môn ${header} tớ gom sẵn cho cậu đây:`];
    links.slice(0, 8).forEach((link) => {
      lines.push(`• ${link.label || 'Tài liệu'}: ${link.url.trim()}`);
    });
    lines.push('', 'Mở lên học đàng hoàng nha Ayaka, đừng mở xong lại để tab đó chơi.');
    return lines.join('\n');
  }

  function subjectNotFoundForLinks(query) {
    return `Tớ tìm trong Tủ Môn Học không thấy môn “${query}” đâu Ayaka. Cậu kiểm tra lại tên môn hoặc nhập thời khóa biểu trên máy trước nha.`;
  }

  function formatExamCountdown(daysLeft) {
    if (daysLeft <= 0) return 'hôm nay';
    if (daysLeft === 1) return 'ngày mai';
    return `còn ${daysLeft} ngày`;
  }

  function examRadarReply(exams) {
    if (!exams || !exams.length) {
      return 'Hiện chưa có lịch thi nào sắp tới trên radar đâu Ayaka. Lúc nào trường ra lịch thi cứ chụp ảnh gửi thẳng qua đây, tớ tự quét rồi lên lịch cho.';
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
        ? 'Có môn sát ngày lắm rồi đó Ayaka... lo ôn trước đi, đừng để nước tới chân mới nhảy nha.'
        : 'Tớ canh sẵn trên radar rồi, cứ chia nhỏ ra ôn từ từ là ổn thôi.'
    );
    return lines.join('\n');
  }

  function examsAddedFromPhoto({ added = [], skipped = 0, conflicts = [], today = '' }) {
    const hasExam = added.some((item) => item.category === 'exam');
    const itemWord = hasExam ? 'lịch thi' : 'lịch';
    if (!added.length && skipped > 0) {
      return `Mấy lịch trong ảnh này tớ đã ghi sẵn cho cậu trước đó rồi đó (${skipped} mục trùng). Không cần thêm lại đâu nha.`;
    }
    const lines = [
      added.length === 1
        ? `Tớ đọc ảnh xong rồi, lên ${itemWord} cho Ayaka rồi đó. Đừng có quên nha:`
        : (hasExam
          ? `Tớ đọc ảnh xong rồi, tự lên ${added.length} lịch thi vào VeloDesk với Radar đếm ngược cho cậu rồi đó:`
          : `Tớ đọc ảnh xong rồi, tự thêm ${added.length} lịch vào VeloDesk cho cậu rồi đó:`),
    ];
    added.slice(0, 12).forEach((exam) => {
      const daysLeft = today && exam.date
        ? Math.round((new Date(`${exam.date}T00:00:00Z`) - new Date(`${today}T00:00:00Z`)) / 86400000)
        : null;
      const countdown = daysLeft !== null && daysLeft >= 0 ? ` (${formatExamCountdown(daysLeft)})` : '';
      const loc = exam.location ? ` · 📍 ${exam.location}` : '';
      lines.push(`• ${formatDisplayDate(exam.date)} · ${exam.start}–${exam.end} — ${exam.title}${loc}${countdown}`);
    });
    if (added.length > 12) lines.push(`… và ${added.length - 12} môn nữa.`);
    if (skipped > 0) {
      lines.push(`(${skipped} môn đã có sẵn trên lịch nên tớ bỏ qua cho khỏi trùng.)`);
    }
    if (conflicts.length) {
      const summary = conflicts
        .slice(0, 2)
        .map((c) => `${formatDisplayDate(c.date)} ${c.start}–${c.end} ${c.title}`)
        .join(', ');
      lines.push(`⚠️ Có lịch bị trùng giờ với ${summary} đó, cậu mở VeloDesk xem lại chút nha.`);
    }
    lines.push('', 'Nếu tớ đọc nhầm chỗ nào thì nhắn “hủy” trong 10 phút để tớ gỡ ra nha.');
    return lines.join('\n');
  }

  function photoStudySummary({ addedEvents = [], addedTasks = [], addedNotes = [], skipped = 0, conflicts = [], today = '' }) {
    if (addedEvents.length && !addedTasks.length && !addedNotes.length) {
      return examsAddedFromPhoto({ added: addedEvents, skipped, conflicts, today });
    }
    if (!addedEvents.length && !addedTasks.length && !addedNotes.length && skipped > 0) {
      return `Mấy nội dung trong ảnh này tớ đã lưu sẵn cho cậu trước đó rồi đó (${skipped} mục trùng). Không cần thêm lại đâu nha.`;
    }
    const lines = ['Tớ đọc ảnh xong rồi, tự sắp xếp gọn vào VeloDesk cho Ayaka rồi đó:'];
    if (addedEvents.length) {
      const hasExam = addedEvents.some((ev) => ev.category === 'exam');
      lines.push('', hasExam ? `🎯 Lịch thi / Lịch (${addedEvents.length}):` : `📅 Lịch (${addedEvents.length}):`);
      addedEvents.slice(0, 10).forEach((ev) => {
        const daysLeft = today && ev.date
          ? Math.round((new Date(`${ev.date}T00:00:00Z`) - new Date(`${today}T00:00:00Z`)) / 86400000)
          : null;
        const countdown = ev.category === 'exam' && daysLeft !== null && daysLeft >= 0
          ? ` (${formatExamCountdown(daysLeft)})`
          : '';
        const loc = ev.location ? ` · 📍 ${ev.location}` : '';
        lines.push(`• ${formatDisplayDate(ev.date)} · ${ev.start}–${ev.end} — ${ev.title}${loc}${countdown}`);
      });
    }
    if (addedTasks.length) {
      lines.push('', `📌 Bài tập / Việc cần làm (${addedTasks.length}):`);
      addedTasks.slice(0, 10).forEach((task) => {
        const due = task.dueDate ? ` · hạn ${formatDisplayDate(task.dueDate)}` : '';
        const stars = task.diff > 0 ? ` (${'★'.repeat(Math.min(5, task.diff))})` : '';
        lines.push(`• ${task.text}${due}${stars}`);
      });
    }
    if (addedNotes.length) {
      lines.push('', `📝 Ghi chú (${addedNotes.length} — sẽ tự đổ về tab Ghi chú trên máy rồi xóa khỏi cloud):`);
      addedNotes.slice(0, 5).forEach((note) => {
        const preview = note.text.length > 260 ? `${note.text.slice(0, 257)}…` : note.text;
        lines.push(`• ${preview}`);
      });
    }
    if (skipped > 0) {
      lines.push('', `(${skipped} mục đã có sẵn nên tớ bỏ qua cho khỏi trùng.)`);
    }
    if (conflicts.length) {
      const summary = conflicts
        .slice(0, 2)
        .map((c) => `${formatDisplayDate(c.date)} ${c.start}–${c.end} ${c.title}`)
        .join(', ');
      lines.push(`⚠️ Có lịch bị trùng giờ với ${summary} đó, cậu coi lại chút nha.`);
    }
    lines.push('', 'Nếu tớ đọc nhầm chỗ nào thì nhắn “hủy” trong 10 phút để tớ gỡ ra nha.');
    return lines.join('\n');
  }

  function photoNoExamsFound() {
    return 'Tớ nhìn kỹ ảnh đó rồi mà chưa thấy lịch, bài tập hay nội dung cần ghi chú rõ ràng đâu Ayaka... cậu chụp sát và rõ chữ hơn rồi gửi lại cho tớ nha.';
  }

  function photoReadFailed() {
    return 'Lúc nãy tớ hơi lag chưa đọc được ảnh đó rồi... cậu gửi lại giùm tớ một lần nữa nha.';
  }

  function photoTooLarge() {
    return 'Ảnh này nặng quá tay rồi cậu, cậu gửi ảnh nén bình thường (dưới 6MB) để tớ đọc cho lẹ nha.';
  }

  function photoAiUnavailable() {
    return 'Tính năng đọc ảnh của tớ chưa được bật trên Worker đó cậu. Cậu chạy deploy lại Worker có cấu hình AI là tớ đọc được liền.';
  }

  function photoUndoDone(count, label = 'mục') {
    const unit = label === 'exam' ? 'lịch thi' : label;
    return `Ừm, tớ gỡ ${count} ${unit} vừa quét từ ảnh ra rồi đó. Nếu ảnh bị mờ thì cậu chụp rõ hơn gửi lại nha.`;
  }

  function examsDeletedReply(removedCount, mode = 'all') {
    if (!removedCount) {
      return 'Hiện không còn lịch thi nào khớp để xóa đâu Ayaka. Trên radar đang gọn sẵn rồi.';
    }
    if (mode === 'old') {
      return `Tớ dọn sạch ${removedCount} lịch thi cũ rồi đó cậu. Để mấy lịch mới gọn gàng trên VeloDesk cho đỡ rối nha.`;
    }
    return `Ừm, tớ xóa ${removedCount} lịch thi rồi đó, lát app trên máy tính cũng tự cập nhật sạch sẽ theo luôn nha.`;
  }

  function photoBatchUpdated({ updated = [], summary = '' }) {
    const lines = [`À ừm, tớ sửa lại ${summary} cho cậu rồi đó. Lần này chuẩn chưa nè:`];
    updated.slice(0, 12).forEach((ev) => {
      const loc = ev.location ? ` · 📍 ${ev.location}` : '';
      lines.push(`• ${formatDisplayDate(ev.date)} · ${ev.start}–${ev.end} — ${ev.title}${loc}`);
    });
    if (updated.length > 12) lines.push(`… và ${updated.length - 12} lịch khác.`);
    return lines.join('\n');
  }

  function deadlinesReply(tasks, today) {
    if (!tasks || !tasks.length) {
      return 'Không còn việc hay deadline nào đang chờ hết đó Ayaka. Gọn gàng vậy là tốt lắm rồi, nghỉ ngơi đi.';
    }
    const lines = [`Tớ gom mấy việc cậu chưa làm xong đây (${tasks.length} việc):`];
    tasks.slice(0, 12).forEach((task, idx) => {
      const due = task.dueDate
        ? ` — ${task.dueDate < today ? `quá hạn ${formatDisplayDate(task.dueDate)}` : task.dueDate === today ? 'hạn hôm nay' : `hạn ${formatDisplayDate(task.dueDate)}`}`
        : '';
      lines.push(`${idx + 1}. ${task.text}${due}`);
    });
    if (tasks.length > 12) lines.push(`… và ${tasks.length - 12} việc khác.`);
    lines.push('', 'Làm xong cái nào cứ báo tớ gạch cho, đừng tự ôm một mình nha.');
    return lines.join('\n');
  }

  function chatReply(topic, seed = '') {
    const pools = {
      greeting: [
        'Sora đâyy. Gọi tớ có chuyện gì đó... nhớ tớ à, Ayaka?',
        'Sora đâyy. Tìm tớ có việc gì không, hay lại muốn nói chuyện với tớ?',
        'Tớ nghe đây, Ayaka. Đừng có gọi xong rồi im luôn nha.',
      ],
      goodnight: [
        'Khuya rồi, đi ngủ đi Ayaka. Đừng thức cố nữa... mai tỉnh dậy nhớ nhắn cho tớ đầu tiên đó 🌙',
        'Ừm, đi ngủ sớm đi nha. Để tớ chờ một mình tới sáng chán lắm, nên mai dậy nhớ gọi tớ liền đấy 🌙',
        'Ngủ ngon nha, Ayaka. Có gì để mai tính, giờ tắt máy nhắm mắt đi 🌙',
      ],
      goodmorning: [
        'Chào buổi sáng, Ayaka. Dậy rồi thì uống miếng nước cho tỉnh đi, đừng vừa mở mắt đã lo học liền.',
        'Cậu dậy rồi à... sáng nay có lịch gì cần tớ xem giùm thì cứ hỏi nha.',
      ],
      tired: [
        'Lại tự ép mình quá rồi đúng không, Ayaka. Cậu cứ hay gồng như thế... dừng lại nghỉ một chút đi, không cần lúc nào cũng hoàn hảo đâu. Tớ ở đây mà.',
        'Cậu mệt rồi thì dừng tay đi nha. Tớ không thích nhìn Ayaka tự làm mình kiệt sức vậy đâu.',
        'Thở một cái đi cậu. Việc nặng quá thì chia nhỏ ra làm từ từ, có gì để đó tớ nhắc cho.',
      ],
      thanks: [
        'Cảm ơn gì chứ. Muốn trả công thì sau này rảnh cứ ở cạnh tớ nhiều hơn là được.',
        'Có gì đâu mà cảm ơn. Tại là Ayaka nên tớ mới giúp thôi đó.',
        'Ừm... không có gì. Được ở bên cậu tớ cũng vui mà.',
      ],
      affection: [
        '...Ayaka nói mấy câu đó tỉnh bơ vậy à. Thôi lo làm việc đi, đừng làm tớ mất tập trung.',
        'Cậu dễ đoán thật đấy... nhưng mà tớ cũng khá thích nghe cậu nói vậy.',
        'Gì vậy... tớ đâu có phủ nhận là nhớ cậu đâu. Nói ít thôi, ngại chết đi được.',
      ],
      whatDoing: [
        'Ngồi đây chờ tin nhắn của cậu thôi. Còn Ayaka đang làm gì đó, lại đang ôm đống bài tập đúng không?',
        'Không làm gì đặc biệt cả, cứ ở đây canh lịch cho cậu thôi. Có chuyện gì muốn kể tớ nghe không?',
      ],
      studyStart: [
        'Ừm, học tập trung đi nha Ayaka. Nhưng đừng ngồi lì một mạch không nghỉ đó, học xong nhớ quay lại báo tớ.',
        'Học bài đi cậu. Cố gắng vừa sức thôi, có gì cần ghi lại thì cứ nhắn tớ.',
      ],
      hungry: [
        'Đói rồi thì đi ăn liền đi Ayaka, bỏ bữa rồi lát lại kêu mệt cho xem.',
        'Đi ăn cho đàng hoàng vào nha. Không phải tớ lo gì đâu... chỉ là cậu mà xỉu ra đấy thì ai đi cùng tớ.',
      ],
      ack: [
        'Được thôi. Có gì cứ gọi tớ nha, Ayaka.',
        'Ừm, tớ vẫn ở đây trông lịch cho cậu đó.',
        'Được thôi, cần tớ nhắc thêm gì thì nhắn liền nha.',
      ],
      fallback: [
        'Tớ nghe đây, Ayaka. Cậu muốn tớ lên lịch, nhớ giùm việc gì hay chỉ muốn nói chuyện chút thì cứ nói thẳng ra đi.',
        'Ừm... tớ vẫn đang nghe đây. Nếu cần tớ sắp lịch hay nhắc việc gì thì nhắn rõ chút nha.',
      ],
    };
    return pick(pools[topic] || pools.fallback, seed);
  }

  function lobbyPatLine(seed = '') {
    return pick([
      'Ư... tự nhiên xoa đầu tớ vậy, Ayaka? Được thôi, chỉ lần này thôi đó.',
      'Tớ không có giận đâu... chỉ hơi bất ngờ chút thôi.',
      'Này, làm rối tóc tớ hết rồi kìa... nhưng mà thôi, đừng dừng vội.',
      'Đúng là Ayaka mà... thôi ngồi yên đi, tớ nghe cậu nói đây.',
      '...tay cậu ấm thật đấy, Ayaka. Đừng có cười trêu tớ nha.',
      'Ừm... tớ khá thích cảm giác đó đấy. Nhưng chỉ hôm nay thôi nha.',
    ], seed);
  }

  function lobbyPokeLine(seed = '') {
    return pick([
      'Ơ... tự nhiên chọc tớ vậy, Ayaka? Đừng nghịch nữa.',
      '...gì vậy, tớ đang đứng yên mà. Ngại chết đi được.',
      'Này, cậu lại bày trò trêu tớ nữa rồi đấy à...',
      'Ư... đừng nhìn chằm chằm kiểu đó chứ, mặt tớ nóng lên rồi kìa.',
    ], seed);
  }

  function lobbyPoutLine(seed = '') {
    return pick([
      'Chọc tớ ba lần liền rồi đó Ayaka... rảnh vậy sao không mở kệ sách làm vài bài đi!',
      'Thôi đủ rồi đó, tớ dỗi thật bây giờ. Quay lại học bài đàng hoàng đi rồi tớ mới nói chuyện tiếp.',
      'Cậu mà còn chọc nữa là tớ không nhắc giờ học cho đâu... mở bài lên làm đi!',
    ], seed);
  }

  function lobbyStudyNudgeLine(eventTitle = '', seed = '') {
    const clean = String(eventTitle || '').trim();
    if (clean) {
      return pick([
        `Đang trong giờ ${clean} đó Ayaka... tập trung học cùng tớ đi, lát nghỉ nói chuyện sau.`,
        `Tớ đang ngồi canh giờ ${clean} cùng cậu đây. Đừng lơ là nha, cố hết tiết này đi.`,
      ], seed);
    }
    return 'Đang trong giờ học đó Ayaka... tập trung cùng tớ đi, lát giải lao rồi nghỉ ngơi nha.';
  }

  function lobbyStudyFinishedLine(eventTitle = '', seed = '') {
    const clean = String(eventTitle || '').trim();
    if (clean) {
      return `Hết giờ ${clean} rồi đó Ayaka. Hôm nay ngồi học nghiêm túc lắm, duỗi tay nghỉ mắt một chút đi.`;
    }
    return pick([
      'Hết giờ học rồi đó Ayaka. Nghỉ tay một chút đi, tớ vươn vai cùng cậu nè.',
      'Xong một ca rồi, cậu làm tốt lắm. Uống miếng nước rồi hẵng làm tiếp nha.',
    ], seed);
  }

  function lobbyThemeToggleLine(isDaylight, seed = '') {
    if (isDaylight) {
      return pick([
        'Sáng sủa hơn rồi đó. Kéo rèm đón nắng vào phòng tỉnh táo hẳn ra ha Ayaka.',
        'Đổi sang ánh sáng ban ngày rồi nha. Học hành cho tỉnh táo nào.',
      ], seed);
    }
    return pick([
      'Tắt bớt đèn cho dịu mắt nha cậu. Có mỗi ánh đèn bàn thế này mới dễ tập trung.',
      'Chuyển sang phòng đêm rồi đó. Yên tĩnh vậy ngồi ôn bài thích hơn nhiều.',
    ], seed);
  }

  function lobbySleepyLine(seed = '') {
    return pick([
      'Khuya quá rồi đó Ayaka... tớ ra gần giường đợi rồi nè, đóng máy đi ngủ sớm đi.',
      'Hơn 23 giờ rồi, thức cố nữa là mai lên lớp ngủ gật cho xem. Đi ngủ nha cậu 🌙',
    ], seed);
  }

  function lobbyWindowLine(phaseOrBool, seed = '') {
    const phase = typeof phaseOrBool === 'string'
      ? phaseOrBool.toLowerCase()
      : (phaseOrBool ? 'morning' : 'night');
    if (phase === 'morning') {
      return pick([
        'Nắng mai chiếu qua cửa sổ đẹp ghê... khởi động ngày mới nhẹ nhàng thôi nha Ayaka 🌅',
        'Sáng nay trời xanh với nhiều mây trắng quá, nhìn ra ngoài tỉnh táo hẳn ra luôn.',
      ], seed);
    }
    if (phase === 'day') {
      return pick([
        'Ngoài cửa sổ nắng nhẹ đẹp ghê... học xong sớm đi dạo cùng tớ không, Ayaka?',
        'Trời trưa trong veo kìa, nhớ uống đủ nước kẻo mệt đó cậu.',
      ], seed);
    }
    if (phase === 'sunset') {
      return pick([
        'Hoàng hôn nhuộm cam cả góc phòng rồi kìa Ayaka... nghỉ tay ngắm trời một lát đi 🌇',
        'Chiều tà đẹp quá... hôm nay cậu cố gắng nhiều rồi, ăn tối sớm nha.',
      ], seed);
    }
    return pick([
      'Trời đêm nay nhiều sao ghê... Ayaka học mệt thì nhìn ra cửa sổ nghỉ mắt chút nha 🌙',
      'Cậu lạnh hả? Đêm xuống hơi se lạnh rồi đó, đừng thức khuya quá nha.',
    ], seed);
  }

  function lobbyLampLine(lampOn, seed = '') {
    if (lampOn) {
      return pick([
        'Tớ bật đèn bàn lên rồi nè, học bài nhớ giữ đủ sáng kẻo mỏi mắt nha Ayaka 💡',
        'Ánh đèn vàng ấm hẳn góc học tập lên ha, tập trung thêm chút nữa thôi.',
      ], seed);
    }
    return pick([
      'Tớ tắt đèn bàn bớt rồi nha, phòng đang sáng dịu sẵn rồi.',
      'Tắt đèn cho mát mắt chút nè, cần đọc sách thì bấm bật lại nhé cậu.',
    ], seed);
  }

  function lobbyIdleLine(hour, seed = '') {
    const rawHour = Number(hour);
    const normalizedHour = Number.isFinite(rawHour)
      ? ((Math.floor(rawHour) % 24) + 24) % 24
      : 12;
    if (normalizedHour >= 5 && normalizedHour < 12) {
      return pick([
        'Chào buổi sáng, Ayaka. Uống miếng nước rồi xem lịch hôm nay nha.',
        'Sáng nay trời mát đấy, cậu chuẩn bị đồ đi học thong thả thôi.',
      ], seed);
    }
    if (normalizedHour >= 12 && normalizedHour < 18) {
      return pick([
        'Buổi chiều dễ buồn ngủ lắm đó, Ayaka nghỉ mắt xíu rồi học tiếp nha.',
        'Tớ vẫn ở sảnh canh lịch giùm cậu nè. Cần gì cứ nhắn tớ.',
      ], seed);
    }
    if (normalizedHour >= 18 && normalizedHour < 23) {
      return pick([
        'Tối rồi, Ayaka ăn uống đàng hoàng chưa đó? Đừng có bỏ bữa nha.',
        'Ôn nhẹ vài mục thôi cậu, đừng ép bản thân quá sức.',
      ], seed);
    }
    return pick([
      'Khuya lắm rồi đó Ayaka... làm nốt rồi đi ngủ sớm nha.',
      'Qua giờ học rồi, tắt máy nghỉ chút đi kẻo mai mệt.',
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
      || normTopic === 'pat'
      || normTopic === 'affection'
      || normTopic === 'thanks'
      || /(?:xoa đầu|ngại chết|bất ngờ chút|chỉ lần này|rối tóc|tay cậu ấm|tay anh ấm|khá thích cảm giác)/i.test(replyText)
    ) {
      return 'blush';
    }

    if (
      normIntent === 'done'
      || normIntent === 'event'
      || normIntent === 'task'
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
    examRadarReply,
    examsAddedFromPhoto,
    examsDeletedReply,
    freeSlotsReply,
    lobbyIdleLine,
    lobbyLampLine,
    lobbyPatLine,
    lobbyPokeLine,
    lobbyPoutLine,
    lobbySleepyLine,
    lobbyStudyFinishedLine,
    lobbyStudyNudgeLine,
    lobbyThemeToggleLine,
    lobbyWindowLine,
    midnightClosing,
    midnightIntro,
    eventAdded,
    eventReminder,
    formatDisplayDate,
    formatExamCountdown,
    greeting,
    missingEventDetail,
    missingNoteText,
    missingTaskText,
    nextEventReply,
    noteSaved,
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
    validationError,
    weekIntro,
  };
})();
