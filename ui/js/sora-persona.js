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
      'Sora đâyy. Có lịch gì, bài tập hay cần em nhớ giùm thì cứ nhắn hoặc chụp ảnh gửi qua nha. Không phải em rảnh đâu... tại để anh tự nhớ thế nào cũng quên.',
    ];
    if (cloudMode) {
      lines.push('Mấy ghi chú riêng trên máy anh em vẫn để yên trên máy cho kín đó; còn ghi chú anh gửi qua đây em chỉ giữ tạm mã hóa rồi chuyển về VeloDesk là xóa ngay.');
    }
    return lines.join('\n');
  }

  function eventAdded(event, seed, conflicts = []) {
    const lead = pick([
      'Em lên lịch rồi đó. Đừng có quên nha, em không muốn phải nhắc tới lần thứ hai đâu... thôi được rồi, gần tới giờ em vẫn nhắc.',
      'Em lên lịch rồi đó. Đừng có quên, quên là phải nghe em một yêu cầu đấy.',
      'Ghi lại rồi nha. Tới giờ nhớ đi cho đúng hẹn, đừng để sát giờ mới cuống lên.',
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
      lines.push(`🔁 Lặp mỗi ngày${untilText}. Em sẽ canh nhắc anh đều đó, đừng có bỏ ngang.`);
    }
    if (Array.isArray(conflicts) && conflicts.length) {
      const summary = conflicts
        .slice(0, 2)
        .map((ev) => `${ev.start}–${ev.end} ${ev.title}${ev.location ? ` (${ev.location})` : ''}`)
        .join(', ');
      lines.push(`⚠️ Khoan đã... giờ này bị trùng với ${summary} đó. Anh coi lại kẻo tới lúc đó chạy không kịp.`);
    }
    return lines.join('\n');
  }

  function taskAdded(task, seed) {
    const lead = pick([
      'Ừm, em giữ việc này lại rồi nha. Xong rồi thì nhớ quay lại nói em một tiếng, đừng có im luôn.',
      'Ghi lại rồi đó. Anh cứ làm từ từ thôi, không cần tự ép mình quá đâu.',
      'Em nhớ giùm anh việc này rồi. Làm xong nhớ báo em, coi như một yêu cầu nhỏ của em đó.',
    ], seed);
    const due = task.dueDate ? ` · hạn ${formatDisplayDate(task.dueDate)}` : '';
    return `${lead}\n📌 ${task.text}${due}`;
  }

  function taskDone(task, seed) {
    const lead = pick([
      'Xong rồi à... anh chăm thật đấy. Giờ nghỉ tay một chút đi, đừng có vừa xong cái này lại cắm đầu làm cái khác.',
      'Xong rồi hả... cũng được đấy. Nghỉ xíu đi nha, anh mà đổ bệnh ra đấy là phiền lắm.',
      'Em gạch xong rồi đó. Hôm nay anh làm tốt rồi, thở nhẹ một cái đi.',
    ], seed);
    return `${lead}\n✅ ${task.text}`;
  }

  function noteSaved(text, seed) {
    const lead = pick([
      'Em note lại rồi nha, không quên được đâu. Cứ yên tâm mà làm việc của anh đi.',
      'Ghi lại kỹ rồi đó. Cần gì nữa thì cứ nói, em vẫn nghe đây.',
    ], seed);
    return `${lead}\n• ${text}`;
  }

  function noteToTask(text) {
    return `Em chuyển ghi chú đó sang việc cần làm rồi nha. Xong rồi nhớ quay lại báo em một tiếng đó.\n📌 ${text}`;
  }

  function noteToEvent(event, subjectName = '') {
    const location = event.location ? ` · ${event.location}` : '';
    const subject = subjectName ? ` · ${subjectName}` : '';
    return [
      'Em xếp ghi chú đó thành lịch rồi đó. Nhớ canh giờ cho chuẩn, đừng để sát nút mới vội.',
      `📅 ${formatDisplayDate(event.date)} · ${event.start}–${event.end}`,
      `📌 ${event.title}${location}${subject}`,
    ].join('\n');
  }

  function missingEventDetail(missing) {
    return `Khoan đã anh, còn thiếu ${missing} kìa. Nhắn bổ sung trong 10 phút đi, còn đổi ý thì bảo hủy.`;
  }

  function missingTaskText() {
    return 'Anh muốn em giữ giùm việc gì nào? Nói rõ trong 10 phút đi, còn thôi thì bảo hủy cũng được.';
  }

  function missingNoteText() {
    return 'Anh muốn em note lại chuyện gì đó? Nhắn tiếp trong 10 phút nha, đổi ý thì bảo hủy.';
  }

  function cancelled() {
    return 'Ừm, vậy em bỏ qua yêu cầu vừa nãy rồi đó. Lúc nào cần gì lại gọi em.';
  }

  function cloudNoteUnavailable() {
    return [
      'Mấy ghi chú riêng của anh em vẫn để yên trên máy cho kín đó, không đưa lên đây đâu.',
      'Còn muốn em nhớ giùm liền thì cứ nhắn “note lại cho anh ...” hoặc bảo em nhắc việc nha.',
    ].join('\n');
  }

  function cloudNoteQueued(text) {
    return [
      'Em note lại rồi nha. Để tạm ở hộp thư mã hóa, lát anh mở VeloDesk trên máy là tự bay thẳng vào mục Ghi chú rồi xóa khỏi cloud cho kín đó:',
      `• ${text}`,
    ].join('\n');
  }

  function validationError(kind) {
    const messages = {
      date: 'Ngày này hơi lạ đó anh. Ghi rõ kiểu 18/12 hay ngày mai giùm em đi.',
      dueDate: 'Ngày hạn này em đọc chưa ra. Ghi kiểu 18/12 hay thứ Sáu nha.',
      time: 'Giờ này chưa rõ lắm kìa. Nhắn kiểu 14h–16h hay 14:00–16:00 đi anh.',
      order: 'Giờ kết thúc phải sau giờ bắt đầu chứ anh... vội quá bấm nhầm rồi à? Sửa lại đi.',
      taskLength: 'Việc này anh viết dài quá rồi (tối đa 250 ký tự thôi). Rút gọn lại chút đi.',
      eventLength: 'Tên lịch hoặc địa điểm hơi dài rồi đó (tên tối đa 250, địa điểm tối đa 100 ký tự). Anh viết gọn lại nha.',
      noteLength: 'Ghi chú này dài quá tay rồi anh (tối đa 1000 ký tự thôi). Chia nhỏ ra đi.',
      noteTitleLength: 'Ghi chú này dài hơn 250 ký tự nên không đặt làm tên lịch được. Anh rút gọn trên máy trước nha.',
      title: 'Anh quên ghi tên lịch rồi kìa... định để trống cho em tự đoán à?',
      location: 'Thiếu địa điểm rồi anh. Cho em biết ở tòa hay phòng nào nha.',
      taskNotFound: 'Em tìm không thấy việc đó đâu anh. Hỏi em hôm nay có gì để xem lại danh sách trước đi.',
      noteNotFound: 'Em tìm không thấy ghi chú đó rồi. Anh kiểm tra lại danh sách trước nha.',
      subjectNotFound: 'Môn này chưa có trong Tủ Môn Học của anh đâu. Kiểm tra lại tên môn đi.',
      taskUsage: 'Anh quên ghi tên việc rồi kìa. Nhắn kiểu “nhắc anh ...” là em giữ lại cho.',
      eventUsage: 'Thiếu thông tin lịch rồi anh. Cứ nhắn bình thường kiểu “Mai 8h-10h học NMLT ở tòa E” là được.',
      addUsage: 'Anh định note gì mà để trống vậy? Nhắn “note lại cho anh ...” đi.',
      notesUsage: 'Anh muốn xem trang ghi chú mấy? Nhập số từ 1 trở đi nha.',
      taskFromNoteUsage: 'Cho em số thứ tự ghi chú muốn chuyển sang việc đi anh.',
      eventFromNoteUsage: 'Anh ghi đủ số ghi chú, ngày, giờ bắt đầu, giờ kết thúc với địa điểm nha.',
      notesEmpty: 'Không còn ghi chú nào đang chờ đâu. Gọn gàng vậy là tốt rồi.',
      notesPageMissing: 'Trang này hết ghi chú rồi anh.',
      unknownCommand: 'Câu này em chưa hiểu anh muốn làm gì đâu... cứ nói thẳng ra đi, không cần vòng vo.',
    };
    return messages[kind] || messages.unknownCommand;
  }

  function ambiguousTasks(matches) {
    const lines = ['Có mấy việc giống giống nhau kìa anh, nói rõ hơn hoặc nhắn số thứ tự giùm em đi:'];
    matches.slice(0, 6).forEach((item) => {
      lines.push(`${item.ordinal}. ${item.task.text}`);
    });
    return lines.join('\n');
  }

  function emptyAgenda() {
    return 'Hôm nay lịch trống trơn, chưa có việc gì gấp cả. Anh tranh thủ nghỉ ngơi đi, đừng có bày thêm chuyện để tự làm mệt nữa.';
  }

  function emptyCompletedToday() {
    return 'Hôm nay chưa thấy đánh dấu xong việc nào hết. Không sao, làm xong cái nào cứ báo em gạch cho.';
  }

  function agendaIntro(dateLabel, summary) {
    return [
      `Sora đâyy, hôm nay là ${dateLabel}.`,
      summary
        ? `Hôm nay anh có ${summary} đó. Nhớ sắp xếp cho đàng hoàng, đừng để dồn lại một cục.`
        : 'Hôm nay trống lịch đó. Anh cứ nghỉ ngơi thoải mái đi.',
    ];
  }

  function agendaClosing(hasItems) {
    return hasItems
      ? 'Có gì cần đổi lịch hay thêm việc thì cứ nhắn em. Đừng tự ôm một mình.'
      : 'Rảnh thì nhớ nghỉ ngơi đàng hoàng nha, anh hay quên chăm mình lắm đó.';
  }

  function resourcesIntro() {
    return 'Đây là những tài nguyên có thể sử dụng trong ngày hôm nay đó. Em gom sẵn cho đỡ mất công anh đi tìm.';
  }

  function eveningIntro() {
    return 'Sora đâyy. Coi lại hôm nay anh làm được những gì rồi nào 🌙';
  }

  function eveningClosing() {
    return 'Hôm nay anh cố gắng đủ rồi. Tắt máy nghỉ đi nha, đừng thức cố nữa. Chúc anh ngủ ngon 🌙';
  }

  function midnightIntro() {
    return 'Sora đâyy. Qua 12 giờ đêm rồi, tổng kết lại ngày vừa xong với xem trước lịch ngày mới nha 🌙';
  }

  function midnightClosing(hasTomorrowEvents) {
    return hasTomorrowEvents
      ? 'Hôm nay anh cố gắng đủ rồi. Tắt máy đi ngủ sớm đi nha, mai còn lịch đó. Chúc anh ngủ ngon 🌙'
      : 'Hôm nay anh cố gắng đủ rồi. Tắt máy nghỉ ngơi đi nha, đừng thức cố nữa. Chúc anh ngủ ngon 🌙';
  }

  function studyLimitReminder(studyEndHour) {
    const hourText = String(studyEndHour).padStart(2, '0');
    return `🌙 Đến ${hourText}:00 rồi đó anh. Hôm nay học tới đây thôi, cất sách đi nghỉ đi, anh mà cố quá mai lại mệt.`;
  }

  function classReminder(event, minsLeft) {
    const loc = event.location ? ` ở ${event.location}` : '';
    const noteLine = event.note ? ` (${event.note.split('\n')[0]})` : '';
    return `⏰ Còn ${minsLeft} phút nữa (${event.start}) là tới tiết ${event.title}${loc}${noteLine} rồi đó anh. Chuẩn bị đồ đi học đi, đừng để sát giờ mới cuống.`;
  }

  function eventReminder(event, minsLeft) {
    const loc = event.location ? ` ở ${event.location}` : '';
    return `⏰ Nhắc nhẹ đó: còn ${minsLeft} phút nữa (${event.start}) là tới lịch ${event.title}${loc}. Đừng có quên nha.`;
  }

  function dateAgendaIntro(dateLabel, summary, { isTomorrow = false } = {}) {
    const dayPrefix = isTomorrow ? `ngày mai (${dateLabel})` : dateLabel;
    return [
      `Sora đâyy, lịch ${dayPrefix} của anh nè.`,
      summary
        ? `Có ${summary} đó. Chuẩn bị trước đi, đừng để sát giờ mới vội.`
        : 'Ngày này trống trơn luôn. Anh tranh thủ nghỉ hoặc tự học môn nào cần ôn nha.',
    ];
  }

  function weekIntro(rangeLabel, totalEvents) {
    return [
      `Sora gom lịch tuần (${rangeLabel}) cho anh rồi nè.`,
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
      return 'Hôm nay hết lịch rồi anh ơi. Không phải em đuổi đâu... nhưng anh nghỉ ngơi chút đi, hoặc làm nốt mấy việc nhẹ thôi.';
    }
    const loc = event.location ? `\n📍 ${event.location}` : '';
    if (ongoing) {
      return [
        `Đang tới giờ ${event.title} rồi đó anh. Tập trung vào đi, đừng lướt điện thoại nữa.`,
        `📅 ${event.start}–${event.end}${event.location ? ` · ${event.location}` : ''}`,
      ].join('\n');
    }
    const nudge = minsLeft <= 45
      ? 'Gần tới giờ rồi, chuẩn bị đồ đi kẻo trễ nha.'
      : 'Vẫn còn dư thời gian, anh cứ thong thả chuẩn bị trước đi.';
    return [
      `Tiết tiếp theo của anh còn ${formatCountdown(minsLeft)} nữa đó:`,
      `📅 ${event.start}–${event.end} · ${event.title}${loc}`,
      nudge,
    ].join('\n');
  }

  function freeSlotsReply(dateLabel, slots, suggestedSubject = null) {
    if (!slots || !slots.length) {
      return `Em soi kỹ lịch ${dateLabel} rồi mà không còn khoảng trống nào đủ dài nữa đâu anh. Hôm đó cứ theo lịch sẵn thôi, đừng cố nhồi thêm kẻo quá sức.`;
    }
    const lines = [`Em xem lịch ${dateLabel} rồi, anh còn mấy khoảng trống này nè:`];
    slots.slice(0, 5).forEach((slot) => {
      const hours = Math.floor(slot.durationMins / 60);
      const mins = slot.durationMins % 60;
      const dur = hours && mins ? `${hours}g${mins}p` : hours ? `${hours} tiếng` : `${mins} phút`;
      lines.push(`• ${slot.start}–${slot.end} (${dur})`);
    });
    if (suggestedSubject && suggestedSubject.name) {
      const why = suggestedSubject.reason ? ` (${suggestedSubject.reason})` : '';
      lines.push('', `Gợi ý của em: tranh thủ ôn ${suggestedSubject.name}${why} trước đi, để sát hạn lại cuống.`);
    }
    lines.push('', 'Muốn em xếp giờ nào vào lịch thì cứ nhắn thẳng giờ đó cho em nha.');
    return lines.join('\n');
  }

  function subjectLinksReply(subject) {
    const links = Array.isArray(subject && subject.links)
      ? subject.links.filter((link) => link && typeof link.url === 'string' && /^https?:\/\/\S+$/i.test(link.url.trim()))
      : [];
    const header = `${subject.name}${subject.code ? ` (${subject.code})` : ''}`;
    if (!links.length) {
      return `Môn ${header} có trong Tủ Môn Học nhưng anh chưa gắn link nào cả. Bữa nào rảnh thêm vào trên máy đi nha.`;
    }
    const lines = [`Tài liệu môn ${header} em gom sẵn cho anh đây:`];
    links.slice(0, 8).forEach((link) => {
      lines.push(`• ${link.label || 'Tài liệu'}: ${link.url.trim()}`);
    });
    lines.push('', 'Mở lên học đàng hoàng nha, đừng mở xong lại để tab đó chơi.');
    return lines.join('\n');
  }

  function subjectNotFoundForLinks(query) {
    return `Em tìm trong Tủ Môn Học không thấy môn “${query}” đâu anh. Anh kiểm tra lại tên môn hoặc nhập thời khóa biểu trên máy trước nha.`;
  }

  function formatExamCountdown(daysLeft) {
    if (daysLeft <= 0) return 'hôm nay';
    if (daysLeft === 1) return 'ngày mai';
    return `còn ${daysLeft} ngày`;
  }

  function examRadarReply(exams) {
    if (!exams || !exams.length) {
      return 'Hiện chưa có lịch thi nào sắp tới trên radar đâu anh. Lúc nào trường ra lịch thi cứ chụp ảnh gửi thẳng qua đây, em tự quét rồi lên lịch cho.';
    }
    const lines = [`🎯 Radar kỳ thi của anh đây (${exams.length} môn sắp thi):`];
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
        ? 'Có môn sát ngày lắm rồi đó anh... lo ôn trước đi, đừng có để nước tới chân mới nhảy nha.'
        : 'Em canh sẵn trên radar rồi, cứ chia nhỏ ra ôn từ từ là ổn thôi.'
    );
    return lines.join('\n');
  }

  function examsAddedFromPhoto({ added = [], skipped = 0, conflicts = [], today = '' }) {
    const hasExam = added.some((item) => item.category === 'exam');
    const itemWord = hasExam ? 'lịch thi' : 'lịch';
    if (!added.length && skipped > 0) {
      return `Mấy lịch trong ảnh này em đã ghi sẵn cho anh trước đó rồi đó (${skipped} mục trùng). Không cần thêm lại đâu nha.`;
    }
    const lines = [
      added.length === 1
        ? `Em đọc ảnh xong rồi, lên ${itemWord} cho anh rồi đó. Đừng có quên nha:`
        : (hasExam
          ? `Em đọc ảnh xong rồi, tự lên ${added.length} lịch thi vào VeloDesk với Radar đếm ngược cho anh rồi đó:`
          : `Em đọc ảnh xong rồi, tự thêm ${added.length} lịch vào VeloDesk cho anh rồi đó:`),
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
      lines.push(`(${skipped} môn đã có sẵn trên lịch nên em bỏ qua cho khỏi trùng.)`);
    }
    if (conflicts.length) {
      const summary = conflicts
        .slice(0, 2)
        .map((c) => `${formatDisplayDate(c.date)} ${c.start}–${c.end} ${c.title}`)
        .join(', ');
      lines.push(`⚠️ Có lịch bị trùng giờ với ${summary} đó, anh mở VeloDesk xem lại chút nha.`);
    }
    lines.push('', 'Nếu em đọc nhầm chỗ nào thì nhắn “hủy” trong 10 phút để em gỡ ra nha.');
    return lines.join('\n');
  }

  function photoStudySummary({ addedEvents = [], addedTasks = [], addedNotes = [], skipped = 0, conflicts = [], today = '' }) {
    if (addedEvents.length && !addedTasks.length && !addedNotes.length) {
      return examsAddedFromPhoto({ added: addedEvents, skipped, conflicts, today });
    }
    if (!addedEvents.length && !addedTasks.length && !addedNotes.length && skipped > 0) {
      return `Mấy nội dung trong ảnh này em đã lưu sẵn cho anh trước đó rồi đó (${skipped} mục trùng). Không cần thêm lại đâu nha.`;
    }
    const lines = ['Em đọc ảnh xong rồi, tự sắp xếp gọn vào VeloDesk cho anh rồi đó:'];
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
      lines.push('', `(${skipped} mục đã có sẵn nên em bỏ qua cho khỏi trùng.)`);
    }
    if (conflicts.length) {
      const summary = conflicts
        .slice(0, 2)
        .map((c) => `${formatDisplayDate(c.date)} ${c.start}–${c.end} ${c.title}`)
        .join(', ');
      lines.push(`⚠️ Có lịch bị trùng giờ với ${summary} đó, anh coi lại chút nha.`);
    }
    lines.push('', 'Nếu em đọc nhầm chỗ nào thì nhắn “hủy” trong 10 phút để em gỡ ra nha.');
    return lines.join('\n');
  }

  function photoNoExamsFound() {
    return 'Em nhìn kỹ ảnh đó rồi mà chưa thấy lịch, bài tập hay nội dung cần ghi chú rõ ràng đâu anh... anh chụp sát và rõ chữ hơn rồi gửi lại cho em nha.';
  }

  function photoReadFailed() {
    return 'Lúc nãy em hơi lag chưa đọc được ảnh đó rồi... anh gửi lại giùm em một lần nữa nha.';
  }

  function photoTooLarge() {
    return 'Ảnh này nặng quá tay rồi anh, anh gửi ảnh nén bình thường (dưới 6MB) để em đọc cho lẹ nha.';
  }

  function photoAiUnavailable() {
    return 'Tính năng đọc ảnh của em chưa được bật trên Worker đó anh. Anh chạy deploy lại Worker có cấu hình AI là em đọc được liền.';
  }

  function photoUndoDone(count, label = 'mục') {
    const unit = label === 'exam' ? 'lịch thi' : label;
    return `Ừm, em gỡ ${count} ${unit} vừa quét từ ảnh ra rồi đó. Nếu ảnh bị mờ thì anh chụp rõ hơn gửi lại nha.`;
  }

  function examsDeletedReply(removedCount, mode = 'all') {
    if (!removedCount) {
      return 'Hiện không còn lịch thi nào khớp để xóa đâu anh. Trên radar đang gọn sẵn rồi.';
    }
    if (mode === 'old') {
      return `Em dọn sạch ${removedCount} lịch thi cũ rồi đó anh. Để mấy lịch mới gọn gàng trên VeloDesk cho đỡ rối nha.`;
    }
    return `Ừm, em xóa ${removedCount} lịch thi rồi đó, lát app trên máy tính cũng tự cập nhật sạch sẽ theo luôn nha.`;
  }

  function photoBatchUpdated({ updated = [], summary = '' }) {
    const lines = [`À ừm, em sửa lại ${summary} cho anh rồi đó. Lần này chuẩn chưa nè:`];
    updated.slice(0, 12).forEach((ev) => {
      const loc = ev.location ? ` · 📍 ${ev.location}` : '';
      lines.push(`• ${formatDisplayDate(ev.date)} · ${ev.start}–${ev.end} — ${ev.title}${loc}`);
    });
    if (updated.length > 12) lines.push(`… và ${updated.length - 12} lịch khác.`);
    return lines.join('\n');
  }

  function deadlinesReply(tasks, today) {
    if (!tasks || !tasks.length) {
      return 'Không còn việc hay deadline nào đang chờ hết đó anh. Gọn gàng vậy là tốt lắm rồi, nghỉ ngơi đi.';
    }
    const lines = [`Em gom mấy việc anh chưa làm xong đây (${tasks.length} việc):`];
    tasks.slice(0, 12).forEach((task, idx) => {
      const due = task.dueDate
        ? ` — ${task.dueDate < today ? `quá hạn ${formatDisplayDate(task.dueDate)}` : task.dueDate === today ? 'hạn hôm nay' : `hạn ${formatDisplayDate(task.dueDate)}`}`
        : '';
      lines.push(`${idx + 1}. ${task.text}${due}`);
    });
    if (tasks.length > 12) lines.push(`… và ${tasks.length - 12} việc khác.`);
    lines.push('', 'Làm xong cái nào cứ báo em gạch cho, đừng có tự ôm một mình.');
    return lines.join('\n');
  }

  function chatReply(topic, seed = '') {
    const pools = {
      greeting: [
        'Sora đâyy. Gọi em có chuyện gì đó... nhớ em à?',
        'Sora đâyy. Tìm em có việc gì không, hay lại muốn nói chuyện với em?',
        'Em nghe đây. Đừng có gọi xong rồi im luôn nha.',
      ],
      goodnight: [
        'Khuya rồi, đi ngủ đi anh. Đừng có thức cố nữa... mai tỉnh dậy nhớ nhắn cho em đầu tiên đó 🌙',
        'Ừm, đi ngủ sớm đi nha. Để em chờ một mình tới sáng chán lắm, nên mai dậy nhớ gọi em liền đấy 🌙',
        'Ngủ ngon nha anh. Có gì để mai tính, giờ tắt máy nhắm mắt đi 🌙',
      ],
      goodmorning: [
        'Chào buổi sáng anh. Dậy rồi thì uống miếng nước cho tỉnh đi, đừng có vừa mở mắt đã lo học liền.',
        'Anh dậy rồi à... sáng nay có lịch gì cần em xem giùm thì cứ hỏi nha.',
      ],
      tired: [
        'Lại tự ép mình quá rồi đúng không. Anh cứ hay gồng như thế... dừng lại nghỉ một chút đi, không cần lúc nào cũng phải hoàn hảo đâu. Em ở đây mà.',
        'Anh mệt rồi thì dừng tay đi nha. Em không thích nhìn anh tự làm mình kiệt sức vậy đâu.',
        'Thở một cái đi anh. Việc nặng quá thì chia nhỏ ra làm từ từ, có gì để đó em nhắc cho.',
      ],
      thanks: [
        'Cảm ơn gì chứ. Muốn trả công thì sau này rảnh nhớ ở cạnh em nhiều hơn là được.',
        'Có gì đâu mà cảm ơn. Tại là anh nên em mới giúp thôi đó.',
        'Ừm, không có gì. Xong việc nhớ giữ sức khỏe, vậy là đủ rồi.',
      ],
      affection: [
        '...anh nói mấy câu đó tỉnh bơ vậy à. Thôi lo làm việc đi, đừng có làm em mất tập trung.',
        'Anh dễ đoán thật đấy... nhưng mà em cũng không ghét nghe anh nói vậy đâu.',
        'Gì vậy... em cũng đâu có phủ nhận là nhớ anh đâu. Nói ít thôi, ngại chết đi được.',
      ],
      whatDoing: [
        'Ngồi đây chờ tin nhắn của anh thôi. Còn anh đang làm gì đó, lại đang ôm đống bài tập đúng không?',
        'Không làm gì đặc biệt cả, cứ ở đây canh lịch cho anh thôi. Có chuyện gì muốn kể em nghe không?',
      ],
      studyStart: [
        'Ừm, học tập trung đi nha. Nhưng đừng có ngồi lì một mạch không nghỉ đó, học xong nhớ quay lại báo em.',
        'Đi học đi anh. Cố gắng vừa sức thôi, có gì cần ghi lại thì cứ nhắn em.',
      ],
      hungry: [
        'Đói rồi thì đi ăn liền đi anh, bỏ bữa rồi lát lại kêu mệt cho xem.',
        'Đi ăn cho đàng hoàng vào nha. Không phải em lo gì đâu... chỉ là anh mà xỉu ra đấy thì ai nhắn tin với em.',
      ],
      ack: [
        'Ừm, có gì cứ gọi em nha.',
        'Ok, em vẫn ở đây trông lịch cho anh đó.',
        'Ừm, cần em nhắc thêm gì thì nhắn liền nha.',
      ],
      fallback: [
        'Em nghe đây. Anh muốn em lên lịch, nhớ giùm việc gì hay chỉ muốn nói chuyện chút thì cứ nói thẳng ra đi.',
        'Ừm... em vẫn đang nghe đây. Nếu cần em sắp lịch hay nhắc việc gì thì nhắn rõ chút nha.',
      ],
    };
    return pick(pools[topic] || pools.fallback, seed);
  }

  function lobbyPatLine(seed = '') {
    return pick([
      'Ư... tự nhiên xoa đầu em vậy anh? Được rồi, cho anh một lần này thôi đó.',
      'Em không có giận đâu... chỉ hơi bất ngờ chút thôi.',
      'Này, làm rối tóc em hết rồi kìa... nhưng mà thôi, đừng dừng vội.',
      'Anh cứ như trẻ con ấy... thôi ngồi yên đi, em nghe anh nói đây.',
      '...tay anh ấm thật. Đừng có cười đểu em nha.',
      'Chỉ hôm nay thôi đó nha, đừng có quen tay rồi suốt ngày chọc em.',
    ], seed);
  }

  function lobbyPokeLine(seed = '') {
    return pick([
      'Ơ... tự nhiên chọc em vậy anh? Đừng có nghịch nữa.',
      '...gì vậy, em đang đứng yên mà. Ngại chết đi được.',
      'Này, anh lại bày trò chọc em nữa rồi đấy à...',
      'Ư... đừng nhìn chằm chằm kiểu đó chứ, mặt em nóng lên rồi kìa.',
    ], seed);
  }

  function lobbyPoutLine(seed = '') {
    return pick([
      'Chọc em ba lần liên tiếp rồi đó nha... rảnh vậy sao không mở kệ sách làm vài bài tập đi anh!',
      'Thôi đủ rồi đó, em dỗi thật bây giờ. Quay lại học bài đàng hoàng đi rồi em mới nói chuyện tiếp.',
      'Anh mà còn chọc nữa là em không nhắc giờ học cho đâu... mở bài lên làm đi!',
    ], seed);
  }

  function lobbyStudyNudgeLine(eventTitle = '', seed = '') {
    const clean = String(eventTitle || '').trim();
    if (clean) {
      return pick([
        `Đang trong giờ ${clean} đó anh... tập trung học cùng em đi, lát nghỉ nói chuyện sau.`,
        `Em đang ngồi canh giờ ${clean} cùng anh đây. Đừng lơ là nha, cố hết tiết này đi.`,
      ], seed);
    }
    return 'Đang trong giờ học đó anh... tập trung cùng em đi, lát giải lao rồi nghỉ ngơi nha.';
  }

  function lobbyStudyFinishedLine(eventTitle = '', seed = '') {
    const clean = String(eventTitle || '').trim();
    if (clean) {
      return `Hết giờ ${clean} rồi đó anh. Hôm nay ngồi học nghiêm túc lắm, duỗi tay nghỉ mắt một chút đi.`;
    }
    return pick([
      'Hết giờ học rồi đó anh. Nghỉ tay một chút đi, em vươn vai cùng anh nè.',
      'Xong một ca rồi, anh làm tốt lắm. Uống miếng nước rồi hẵng làm tiếp nha.',
    ], seed);
  }

  function lobbyThemeToggleLine(isDaylight, seed = '') {
    if (isDaylight) {
      return pick([
        'Sáng sủa hơn rồi đó. Kéo rèm đón nắng vào phòng tỉnh táo hẳn ra ha anh.',
        'Đổi sang ánh sáng ban ngày rồi nha. Học hành cho tỉnh táo nào.',
      ], seed);
    }
    return pick([
      'Tắt bớt đèn cho dịu mắt nha anh. Có mỗi ánh đèn bàn thế này mới dễ tập trung.',
      'Chuyển sang phòng đêm rồi đó. Yên tĩnh vậy ngồi ôn bài thích hơn nhiều.',
    ], seed);
  }

  function lobbySleepyLine(seed = '') {
    return pick([
      'Khuya quá rồi đó anh... em ra gần giường đợi rồi nè, đóng máy đi ngủ sớm đi.',
      'Hơn 23 giờ rồi, thức cố nữa là mai lên lớp ngủ gật cho xem. Đi ngủ nha anh 🌙',
    ], seed);
  }

  function lobbyWindowLine(phaseOrBool, seed = '') {
    const phase = typeof phaseOrBool === 'string'
      ? phaseOrBool.toLowerCase()
      : (phaseOrBool ? 'morning' : 'night');
    if (phase === 'morning') {
      return pick([
        'Nắng mai chiếu xuyên qua cửa sổ đẹp ghê... khởi động ngày mới nhẹ nhàng thôi nha anh 🌅',
        'Sáng nay trời xanh với nhiều mây trắng quá, nhìn ra ngoài tỉnh táo hẳn ra luôn.',
      ], seed);
    }
    if (phase === 'day') {
      return pick([
        'Ngoài cửa sổ nắng nhẹ đẹp ghê... học xong sớm đi dạo chút không anh?',
        'Trời trưa trong veo kìa, nhớ uống đủ nước kẻo mệt đó anh.',
      ], seed);
    }
    if (phase === 'sunset') {
      return pick([
        'Hoàng hôn nhuộm cam cả góc phòng rồi kìa anh... nghỉ tay ngắm trời một lát đi 🌇',
        'Chiều tà đẹp quá... hôm nay anh cố gắng nhiều rồi, ăn tối sớm nha.',
      ], seed);
    }
    return pick([
      'Trời đêm nay nhiều sao ghê... anh mà học mệt thì cứ nhìn ra cửa sổ nghỉ mắt chút nha 🌙',
      'Ánh trăng chiếu vào phòng êm thật... nhưng đừng có thức khuya quá đấy.',
    ], seed);
  }

  function lobbyLampLine(lampOn, seed = '') {
    if (lampOn) {
      return pick([
        'Em bật đèn bàn lên rồi nè, học bài nhớ giữ đủ sáng kẻo mỏi mắt nha anh 💡',
        'Ánh đèn vàng ấm hẳn góc học tập lên ha, tập trung thêm chút nữa thôi.',
      ], seed);
    }
    return pick([
      'Em tắt đèn bàn bớt rồi nha, phòng đang sáng dịu sẵn rồi.',
      'Tắt đèn cho mát mắt chút nè, cần đọc sách thì bấm bật lại nhé anh.',
    ], seed);
  }

  function lobbyIdleLine(hour, seed = '') {
    const rawHour = Number(hour);
    const normalizedHour = Number.isFinite(rawHour)
      ? ((Math.floor(rawHour) % 24) + 24) % 24
      : 12;
    if (normalizedHour >= 5 && normalizedHour < 12) {
      return pick([
        'Chào buổi sáng anh. Uống miếng nước rồi xem lịch hôm nay nha.',
        'Sáng nay trời mát đấy, anh chuẩn bị đồ đi học thong thả thôi.',
      ], seed);
    }
    if (normalizedHour >= 12 && normalizedHour < 18) {
      return pick([
        'Buổi chiều dễ buồn ngủ lắm đó, anh nghỉ mắt xíu rồi học tiếp nha.',
        'Em vẫn ở sảnh canh lịch giùm anh nè. Cần gì cứ nhắn em.',
      ], seed);
    }
    if (normalizedHour >= 18 && normalizedHour < 23) {
      return pick([
        'Tối rồi, anh ăn uống đàng hoàng chưa đó? Đừng có bỏ bữa nha.',
        'Ôn nhẹ vài mục thôi anh, đừng ép bản thân quá sức.',
      ], seed);
    }
    return pick([
      'Khuya lắm rồi đó anh... làm nốt rồi đi ngủ sớm nha.',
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
      || /(?:xoa đầu|ngại chết|bất ngờ chút|cho anh một lần|rối tóc em|tay anh ấm)/i.test(replyText)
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
