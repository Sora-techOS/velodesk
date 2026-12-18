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
      'Sora đâyy. Có lịch gì hay cần em nhớ giùm thì cứ nhắn nha. Không phải em rảnh đâu... tại để anh tự nhớ thế nào cũng quên.',
    ];
    if (cloudMode) {
      lines.push('Còn mấy ghi chú riêng của anh em vẫn để yên trên máy cho kín đó.');
    }
    return lines.join('\n');
  }

  function eventAdded(event, seed) {
    const lead = pick([
      'Em lên lịch rồi đó. Đừng có quên nha, em không muốn phải nhắc tới lần thứ hai đâu... thôi được rồi, gần tới giờ em vẫn nhắc.',
      'Em lên lịch rồi đó. Đừng có quên, quên là phải nghe em một yêu cầu đấy.',
      'Ghi lại rồi nha. Tới giờ nhớ đi cho đúng hẹn, đừng để sát giờ mới cuống lên.',
    ], seed);
    const dateText = formatDisplayDate(event.date);
    const location = event.location ? ` · ${event.location}` : '';
    const lines = [
      lead,
      `📅 ${dateText} · ${event.start}–${event.end}`,
      `📌 ${event.title}${location}`,
    ];
    if (event.recur === 'daily') {
      const untilText = event.until ? ` đến ${formatDisplayDate(event.until)}` : '';
      lines.push(`🔁 Lặp mỗi ngày${untilText}. Em sẽ canh nhắc anh đều đó, đừng có bỏ ngang.`);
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
      'Còn muốn em nhớ giùm liền thì cứ bảo em nhắc việc nha, em giữ lại rồi đồng bộ về máy cho anh.',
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
      fallback: [
        'Em nghe đây. Anh muốn em lên lịch, nhớ giùm việc gì hay chỉ muốn nói chuyện chút thì cứ nói thẳng ra đi.',
        'Ừm... em vẫn đang nghe đây. Nếu cần em sắp lịch hay nhắc việc gì thì nhắn rõ chút nha.',
      ],
    };
    return pick(pools[topic] || pools.fallback, seed);
  }

  return {
    agendaClosing,
    agendaIntro,
    ambiguousTasks,
    cancelled,
    chatReply,
    classReminder,
    cloudNoteUnavailable,
    emptyAgenda,
    emptyCompletedToday,
    eveningClosing,
    eveningIntro,
    midnightClosing,
    midnightIntro,
    eventAdded,
    eventReminder,
    formatDisplayDate,
    greeting,
    missingEventDetail,
    missingNoteText,
    missingTaskText,
    noteSaved,
    noteToEvent,
    noteToTask,
    resourcesIntro,
    studyLimitReminder,
    taskAdded,
    taskDone,
    validationError,
  };
})();
