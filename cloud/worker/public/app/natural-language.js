'use strict';

globalThis.SoraNaturalLanguage = (() => {
  const fold = (value) => value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();

  const WEEKDAY_MAP = {
    '2': 1,
    hai: 1,
    '3': 2,
    ba: 2,
    '4': 3,
    tu: 3,
    '5': 4,
    nam: 4,
    '6': 5,
    sau: 5,
    '7': 6,
    bay: 6,
    'chu nhat': 0,
    cn: 0,
  };

  function weekdayNumber(value) {
    const weekday = fold(value).replace(/\s+/g, ' ').trim().replace(/^thu\s*/, '');
    return WEEKDAY_MAP[weekday];
  }

  function extractDate(text, today, parseDate) {
    const explicit = text.match(/(?:(?:vào|vao)\s+)?(?:ngày\s*)?(\d{1,2}[/-]\d{1,2}(?:[/-]\d{4})?|\d{4}-\d{2}-\d{2})/i);
    if (explicit) {
      const date = parseDate(explicit[1]);
      return { date, match: explicit[0], invalid: !date, period: '' };
    }

    const relative = text.match(
      /(^|\s)((?:(?:sáng|sang|trưa|trua|chiều|chieu|tối|toi)\s+)?(?:hôm\s+nay|hom\s+nay|ngày\s+mai|ngay\s+mai|mai|ngày\s+mốt|ngay\s+mot|mốt|mot|nay)|thứ\s*(?:2|3|4|5|6|7|hai|ba|tư|tu|năm|nam|sáu|sau|bảy|bay)|thu\s*(?:2|3|4|5|6|7|hai|ba|tu|nam|sau|bay)|chủ\s+nhật|chu\s+nhat)(?=$|\s|[,.!?])/i
    );
    if (!relative) return { date: '', match: '', invalid: false, period: '' };

    const rawToken = fold(relative[2]).replace(/\s+/g, ' ').trim();
    const periodMatch = rawToken.match(/^(sang|trua|chieu|toi)\s+(.+)$/);
    const period = periodMatch ? periodMatch[1] : '';
    const token = periodMatch ? periodMatch[2] : rawToken;
    if (token === 'nay' && !period) return { date: '', match: '', invalid: false, period: '' };

    const [year, month, day] = today.split('-').map(Number);
    const base = new Date(Date.UTC(year, month - 1, day));
    if (token === 'hom nay' || token === 'nay') {
      return { date: today, match: relative[0].trim(), invalid: false, period };
    }
    if (token === 'mai' || token === 'ngay mai') {
      base.setUTCDate(base.getUTCDate() + 1);
    } else if (token === 'mot' || token === 'ngay mot') {
      base.setUTCDate(base.getUTCDate() + 2);
    } else {
      const targetDay = weekdayNumber(token);
      if (targetDay === undefined) return { date: '', match: '', invalid: false, period: '' };
      const daysAhead = (targetDay - base.getUTCDay() + 7) % 7;
      base.setUTCDate(base.getUTCDate() + daysAhead);
    }
    return {
      date: base.toISOString().slice(0, 10),
      match: relative[0].trim(),
      invalid: false,
      period,
    };
  }

  function removeText(source, value) {
    if (!value) return source;
    const index = source.toLowerCase().indexOf(value.toLowerCase());
    return index < 0 ? source : `${source.slice(0, index)} ${source.slice(index + value.length)}`;
  }

  function cleanContent(value, { stripDeadlineWord = false } = {}) {
    let text = value.trim();
    let prev;
    do {
      prev = text;
      text = text
        .replace(/^\s*(?:(?:giúp|giup|giùm|gium|hộ|ho|cho)\s+(?:mình|minh|anh|tao|tui|tớ|to)|cái\s+này|cai\s+nay|điều\s+này|dieu\s+nay|là)(?=$|\s|[:,-])\s*/i, '')
        .replace(/^\s*[:,-]+\s*/, '')
        .replace(/(?:^|\s+)(?:(?:giúp|giup|giùm|gium|hộ|ho|cho)\s+(?:mình|minh|anh|tao|tui|tớ|to|cậu|cau)|cái\s+này|cai\s+nay|với\s+nha|voi\s+nha|nha\s+(?:em|cậu|cau)|nhé\s+(?:em|cậu|cau)|nhe\s+(?:em|cậu|cau)|nhé\s+(?:sora|ayaka)|nha\s+(?:sora|ayaka)|nhé|nhe|nha|nè|ne|với|voi|đi|di)\s*[.!?]*$/i, '')
        .trim();
    } while (text !== prev);

    text = text.replace(/(?:^|\s+)(?:hạn|han|trước|truoc|vào\s+ngày|vao\s+ngay|vào|vao|từ|tu|lúc|luc|on|from)$/i, '');
    if (stripDeadlineWord) {
      text = text.replace(/\s+deadline$/i, '');
    }
    return text.replace(/\s+/g, ' ').trim();
  }

  function dateAtWeekday(startDate, weekday) {
    const [year, month, day] = startDate.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    const daysAhead = (weekday - date.getUTCDay() + 7) % 7;
    date.setUTCDate(date.getUTCDate() + daysAhead);
    return date.toISOString().slice(0, 10);
  }

  function normalizeClock(hourText, minuteText, periodText, parseTime) {
    let hour = Number(hourText);
    const minute = Number(minuteText || 0);
    const period = periodText ? fold(periodText) : '';
    if (!Number.isInteger(hour) || !Number.isInteger(minute) || hour > 23 || minute > 59) return null;
    if ((period === 'chieu' || period === 'toi') && hour > 0 && hour < 12) hour += 12;
    if (period === 'sang' && hour === 12) hour = 0;
    if (period === 'trua' && hour > 0 && hour < 11) hour += 12;
    return parseTime(`${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`);
  }

  function extractTimeRange(text, contextPeriod, parseTime) {
    const pattern = /(?:^|\s)((?:từ|tu|vào|vao|lúc|luc|from)\s+)?(\d{1,2})(?:\s*(?:([:gh])\s*(\d{1,2})?|(giờ|gio)(?:\s*(\d{1,2}))?))?\s*(sáng|sang|trưa|trua|chiều|chieu|tối|toi)?\s*(?:-|–|—|đến|den|tới|toi)\s*(\d{1,2})(?:\s*(?:([:gh])\s*(\d{1,2})?|(giờ|gio)(?:\s*(\d{1,2}))?))?\s*(sáng|sang|trưa|trua|chiều|chieu|tối|toi)?(?=$|\s|[,.!?])/i;
    const match = text.match(pattern);
    if (!match) return null;

    const hasLead = Boolean(match[1]);
    const hasStartUnit = Boolean(match[3] || match[5] || match[7]);
    const hasEndUnit = Boolean(match[9] || match[11] || match[13]);
    if (!hasLead && !hasStartUnit && !hasEndUnit) return null;

    const startMinute = match[4] || match[6] || '';
    const endMinute = match[10] || match[12] || '';
    let startPeriod = match[7] ? fold(match[7]) : '';
    let endPeriod = match[13] ? fold(match[13]) : '';
    if (!startPeriod && endPeriod) {
      const startHour = Number(match[2]);
      const endHour = Number(match[8]);
      if (startHour <= endHour && startHour < 12) startPeriod = endPeriod;
    } else if (startPeriod && !endPeriod) {
      endPeriod = startPeriod;
    } else if (!startPeriod && !endPeriod && contextPeriod) {
      startPeriod = contextPeriod;
      endPeriod = contextPeriod;
    }

    const start = normalizeClock(match[2], startMinute, startPeriod, parseTime);
    const end = normalizeClock(match[8], endMinute, endPeriod, parseTime);
    return {
      match: match[0].trim(),
      start: start || '',
      end: end || '',
      invalid: !start || !end,
    };
  }

  function findTimeMarkers(text) {
    const markers = [];
    const pattern = /(?:^|\s)(vào|vao|lúc|luc|từ|tu|đến|den|bắt\s+đầu|kết\s+thúc|at|from|to)?\s*(\d{1,2})(?:\s*(?:[:gh]\s*(\d{1,2})?|giờ|gio))?\s*(sáng|sang|trưa|trua|chiều|chieu|tối|toi)?(?=$|\s|[,.!?])/gi;
    let match;
    while ((match = pattern.exec(text))) {
      const hasUnit = /[:gh]|giờ|gio/i.test(match[0]);
      if (match[1] || hasUnit || match[4]) markers.push(match);
    }
    return markers;
  }

  function parseTimeMarker(marker, contextPeriod, parseTime) {
    const period = marker[4] || contextPeriod || '';
    return normalizeClock(marker[2], marker[3], period, parseTime);
  }

  function detectChatTopic(folded) {
    const clean = folded.replace(/[!?.,~]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!clean) return 'greeting';

    if (/^(?:em la ai|sora la ai|ayaka la ai|cau la ai|gioi thieu|huong dan|cach dung|(?:em|sora|ayaka|cau) lam duoc gi|giup (?:anh|minh|to|cau) voi|help)\b/.test(clean)
      || /(?:em|sora|ayaka|cau)\s+lam\s+duoc\s+gi/.test(clean)) {
      return 'help';
    }
    if (/(?:di ngu|ngu ngon|buon ngu|ngu thoi|khuya roi|good\s*night|g9)/.test(clean)) {
      return 'goodnight';
    }
    if (/(?:chao buoi sang|buoi sang|moi day|good\s*morning|morning)/.test(clean)) {
      return 'goodmorning';
    }
    if (/(?:met qua|met lam|hom nay met|oai qua|chan qua|stress|ap luc|nan qua|buon qua|hoc khong vo|kiet suc|met moi)/.test(clean)) {
      return 'tired';
    }
    if (/(?:cam on|cam on em|cam on sora|cam on ayaka|cam on cau|thanks|thank you|tks|ty|em ngoan qua|em gioi qua|sora gioi qua|ayaka gioi qua|tuyet voi)/.test(clean)) {
      return 'thanks';
    }
    if (/(?:nho em|nho sora|nho ayaka|yeu em|iu em|thuong em|thuong ayaka|de thuong qua|xinh qua|cute qua)/.test(clean)) {
      return 'affection';
    }
    if (/(?:dang lam gi|lam gi do|lam gi vay|(?:em|ayaka|cau) khoe khong|khoe khong|hom nay the nao|co gi vui)/.test(clean)) {
      return 'whatDoing';
    }
    if (/(?:di hoc day|bat dau hoc|chuan bi hoc|hoc bai thoi|cay bai|di hoc thoi)/.test(clean)) {
      return 'studyStart';
    }
    if (/(?:doi qua|di an day|an com chua|(?:em|ayaka|cau) an chua|chua an gi|di an com)/.test(clean)) {
      return 'hungry';
    }
    if (/^(?:ok|oki|oke|okey|okay|okie|okela|u|um|uk|ukm|uhm|uh|da|vang|duoc roi|biet roi|ro roi)(?:\s+(?:em|sora|ayaka|cau|nha|nhe|ne))*$/.test(clean)) {
      return 'ack';
    }
    if (/^(?:alo|hello|helo|hi|hey|yo|chao|chao em|chao sora|chao ayaka|chao cau|sora|sora oi|ayaka|ayaka oi|em oi|co do khong|(?:em|sora|ayaka) dau roi)(?:\s+(?:sora|ayaka|em|cau|oi|a|ne|nha))*$/.test(clean)) {
      return 'greeting';
    }
    return '';
  }

  function extractLocation(details) {
    const explicit = details.match(/(?:^|\s)(?:ở|o|tại|tai)\s+(.+)$/i);
    if (explicit) {
      return {
        location: cleanContent(explicit[1]),
        rest: details.slice(0, explicit.index),
      };
    }
    const implicit = details.match(/\s+((?:tòa|toa|phòng|phong|lầu|lau)\s+[A-Za-z0-9._-]+(?:\s+[A-Za-z0-9._-]+)?)$/i);
    if (implicit) {
      return {
        location: cleanContent(implicit[1]),
        rest: details.slice(0, implicit.index),
      };
    }
    return { location: '', rest: details };
  }

  function parseDoneIntent(input, folded) {
    if (/[?]|\b(?:gi|nao|chua|may|bao nhieu)\b/.test(folded)) return null;

    const ordinalMatch = input.match(/(?:(?:đánh\s+dấu|danh\s+dau|gạch|gach)\s+)?(?:đã\s+|da\s+)?(?:làm\s+|lam\s+)?(?:xong|hoàn\s+thành|hoan\s+thanh)\s+(?:việc|viec|task)\s*(?:số\s*|so\s*|#)?(\d+)(?=$|\s|[,.!?])/i);
    if (ordinalMatch) {
      return { intent: 'done', ordinal: Number(ordinalMatch[1]), query: '' };
    }

    const namedMatch = input.match(/(?:(?:anh|tao|mình|minh)\s+)?(?:(?:đã|da)\s+)?(?:(?:làm|lam)\s+)?(?:xong|hoàn\s+thành|hoan\s+thanh)\s+(?:việc\s+|viec\s+|task\s+)?(.+?)(?:\s+(?:rồi|roi|nha|nhé|nhe|nè|ne|á|a|đó|do))*\s*[.!?]*$/i);
    if (namedMatch && /(?:xong|hoan\s+thanh)/.test(folded)) {
      const hasActorOrMarker = /\b(?:anh|tao|minh|da|roi|viec|task|hoan thanh)\b/.test(folded);
      if (!hasActorOrMarker) return null;
      const query = cleanContent(namedMatch[1]
        .replace(/\s+(?:rồi|roi|nha|nhé|nhe|nè|ne|á|a|đó|do)$/i, ''));
      if (query && !/^(?:hết|het|rồi|roi|tất\s+cả|tat\s+ca|việc|viec|bài|bai)$/i.test(query)) {
        return { intent: 'done', ordinal: 0, query };
      }
    }
    return null;
  }

  function timeToMinutes(value) {
    if (typeof value !== 'string') return null;
    const match = value.trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!match) return null;
    const hour = Number(match[1]);
    const minute = Number(match[2]);
    if (hour > 23 || minute > 59) return null;
    return hour * 60 + minute;
  }

  function minutesToTime(totalMinutes) {
    const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.floor(totalMinutes)));
    const h = Math.floor(clamped / 60);
    const m = clamped % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  function findEventConflicts(candidate, sameDayEvents) {
    if (candidate && candidate.allDay === true) return [];
    const start = timeToMinutes(candidate && candidate.start);
    const end = timeToMinutes(candidate && candidate.end);
    if (start === null || end === null || start >= end || !Array.isArray(sameDayEvents)) return [];
    return sameDayEvents
      .filter((event) => {
        if (!event || event.allDay === true || (candidate.id && event.id === candidate.id)) return false;
        const evStart = timeToMinutes(event.start);
        const evEnd = timeToMinutes(event.end);
        return evStart !== null && evEnd !== null && start < evEnd && evStart < end;
      })
      .sort((a, b) => String(a.start || '').localeCompare(String(b.start || '')));
  }

  function findFreeSlotsForDate({
    dateStr,
    events = [],
    todayStr = '',
    nowMinutes = 0,
    slotLen = 60,
    minStart = 8 * 60,
    maxEnd = 22 * 60,
    bufferMins = 15,
  }) {
    if (!dateStr || (todayStr && dateStr < todayStr)) return [];
    const intervals = events
      .map((event) => {
        const s = timeToMinutes(event && event.start);
        const e = timeToMinutes(event && event.end);
        return s !== null && e !== null && e > s ? { s, e } : null;
      })
      .filter(Boolean)
      .sort((a, b) => a.s - b.s);

    const merged = [];
    intervals.forEach((iv) => {
      if (!merged.length || iv.s > merged[merged.length - 1].e) {
        merged.push({ ...iv });
      } else {
        merged[merged.length - 1].e = Math.max(merged[merged.length - 1].e, iv.e);
      }
    });

    const roundedNow = Math.ceil((nowMinutes + 15) / 15) * 15;
    let cursor = dateStr === todayStr ? Math.max(minStart, roundedNow) : minStart;
    if (cursor >= maxEnd) return [];

    const rawGaps = [];
    merged.forEach((block) => {
      if (block.e <= cursor) return;
      if (block.s > cursor) {
        rawGaps.push({ s: cursor, e: Math.min(block.s, maxEnd) });
      }
      cursor = Math.max(cursor, block.e + bufferMins);
    });
    if (cursor < maxEnd) {
      rawGaps.push({ s: cursor, e: maxEnd });
    }

    const toSlot = (gap) => ({
      start: minutesToTime(gap.s),
      end: minutesToTime(gap.e),
      durationMins: gap.e - gap.s,
    });
    const exact = rawGaps.filter((gap) => gap.e - gap.s >= slotLen).map(toSlot);
    if (exact.length || slotLen <= 45) return exact;
    return rawGaps.filter((gap) => gap.e - gap.s >= 45).map(toSlot);
  }

  function parseNaturalMessage(text, { today, parseDate, parseTime }) {
    const input = typeof text === 'string' ? text.trim() : '';
    if (!input) return { intent: 'help' };

    const folded = fold(input);

    // Explicit delete/remove for notes or tasks MUST run before add-note/add-task triggers
    const deleteNoteMatch = input.match(
      /^(?:bỏ|bo|xóa|xoá|xoa|gỡ|go|dọn|don)\s+(?:(?:giúp|giup|giùm|gium|hộ|ho|cho)\s+(?:mình|minh|anh|tao|tui|tớ|to|cậu|cau)\s+)?(?:mấy\s+|các\s+|cái\s+|mục\s+)?(?:note|ghi\s+chú|ghi\s+chu)\b(.*)$/i
    );
    if (deleteNoteMatch) {
      const rest = deleteNoteMatch[1].trim();
      const restFold = fold(rest);
      const isAll = /^(?:hết|het|tất\s+cả|tat\s+ca|toàn\s+bộ|toan\s+bo|sạch|sach)?(?:\s+(?:đi|di|i|nha|nhé|nhe|nè|ne))*[.!?]*$/i.test(rest)
        && /\b(?:het|tat ca|toan bo|sach)\b/.test(restFold);
      const query = cleanContent(rest.replace(/^\s*(?:này|nay|cũ|cu|có\s+nội\s+dung|co\s+noi\s+dung)\s+/i, ''));
      if (isAll) return { intent: 'deleteNote', mode: 'all', query: '' };
      if (query) return { intent: 'deleteNote', mode: 'match', query };
    }

    const deleteTaskMatch = input.match(
      /^(?:bỏ|bo|xóa|xoá|xoa|gỡ|go|dọn|don)\s+(?:(?:giúp|giup|giùm|gium|hộ|ho|cho)\s+(?:mình|minh|anh|tao|tui|tớ|to|cậu|cau)\s+)?(?:cái\s+|mục\s+)?(?:task|việc|viec|bài\s+tập|bai\s+tap)\b(.*)$/i
    );
    if (deleteTaskMatch) {
      const rest = deleteTaskMatch[1].trim();
      const query = cleanContent(rest);
      if (query && !/^(?:số|so|#)?\d+$/i.test(query)) {
        return { intent: 'deleteTask', query };
      }
    }

    const eventMatch = input.match(/lên\s+lịch|len\s+lich|đặt\s+lịch|dat\s+lich|thêm\s+lịch|them\s+lich|tạo\s+lịch|tao\s+lich/i);
    const taskMatch = input.match(
      /thêm\s+(?:task|việc)|them\s+(?:task|viec)|tạo\s+(?:task|việc)|tao\s+(?:task|viec)|nhắc\s+(?:mình|anh|tao|tui|tớ)|nhac\s+(?:minh|anh|tao|tui|to)/i
    );
    const noteMatch = input.match(
      /ghi\s+chú|ghi\s+chu|\bnote(?:\s+lại|\s+lai)?\b|lưu\s+(?:lại|giúp|giùm)|luu\s+(?:lai|giup|gium)|ghi\s+(?:lại|nhớ)|ghi\s+(?:lai|nho)|nhớ\s+(?:giúp|giùm|hộ)|nho\s+(?:giup|gium|ho)/i
    );

    if (noteMatch) {
      return { intent: 'note', text: cleanContent(input.slice(noteMatch.index + noteMatch[0].length)) };
    }

    const allDayMatch = input.match(/(?:^|\s)(cả\s+ngày|ca\s+ngay|nguyên\s+ngày|nguyen\s+ngay|suốt\s+ngày|suot\s+ngay|all[\s-]?day)(?=$|\s|[,.!?])/i);
    const inputForDate = allDayMatch ? removeText(input, allDayMatch[0].trim()) : input;
    const date = extractDate(inputForDate, today, parseDate);
    const contextPeriod = date.period
      || ((/(?:buổi\s*)?chiều|buoi\s*chieu/i.test(input)) ? 'chieu'
        : (/(?:buổi\s*)?tối|buoi\s*toi/i.test(input)) ? 'toi'
          : (/(?:buổi\s*)?sáng|buoi\s*sang/i.test(input)) ? 'sang'
            : (/(?:buổi\s*)?trưa|buoi\s*trua/i.test(input)) ? 'trua' : '');
    const withoutDate = removeText(inputForDate, date.match);
    const timeRange = extractTimeRange(withoutDate, contextPeriod, parseTime);
    const markers = timeRange ? [] : findTimeMarkers(withoutDate);

    if (!eventMatch && !taskMatch) {
      const deleteMatch = input.match(/(?:xóa|xoá|xoa|gỡ|go|bỏ|bo|dọn|don)\s+(?:giúp\s+(?:anh|mình|tao)\s+|giùm\s+(?:anh|mình|tao)\s+)?(.+)$/i);
      if (deleteMatch && /(?:lich thi|mon thi|ky thi|lich)/.test(folded)) {
        const restFold = fold(deleteMatch[1]);
        const isExamScope = /(?:lich thi|mon thi|ky thi)/.test(folded);
        if (isExamScope) {
          const isOld = /\bcu\b|\btrung\b/.test(restFold);
          const isAll = /\b(?:het|tat ca|toan bo|sach)\b/.test(restFold) && !isOld;
          if (isOld) return { intent: 'deleteExams', mode: 'old', query: '', date: '' };
          if (isAll || /^(?:mấy\s+|may\s+|các\s+|cac\s+)?(?:lịch\s+thi|lich\s+thi)(?:\s+(?:đi|di|i|nha|nhé|nhe|nè|ne))*\s*[.!?]*$/i.test(deleteMatch[1].trim())) {
            return { intent: 'deleteExams', mode: 'all', query: '', date: '' };
          }
          const query = cleanContent(
            removeText(deleteMatch[1], date.match)
              .replace(/(?:^|\s+)(?:mấy|may|các|cac|lịch\s+thi|lich\s+thi|môn\s+thi|mon\s+thi|môn|mon|cũ|cu|đi|di|i)(?=$|\s+|[,.!?])/gi, ' ')
              .replace(/(?:^|\s+)(?:lịch\s+thi|lich\s+thi|môn\s+thi|mon\s+thi|môn|mon|đi|di|i)(?=$|\s+|[,.!?])/gi, ' ')
          );
          if (query || date.date) {
            return { intent: 'deleteExams', mode: 'match', query, date: date.date };
          }
          return { intent: 'deleteExams', mode: 'all', query: '', date: '' };
        }
      }

      if (/(?:tiet tiep theo|lich tiep theo|mon tiep theo|tiet toi|lich toi|sap toi hoc|sap toi co tiet|sap toi co lich|may gio toi tiet|may gio di hoc|may gio hoc tiep|hoc phong nao|hoc toa nao)/.test(folded)) {
        return { intent: 'nextEvent' };
      }

      if (/(?:ranh luc nao|ranh gio nao|ranh khi nao|ranh may gio|gio trong|khung gio trong|goi y (?:gio |khung gio )?tu hoc|tu hoc luc nao|khi nao tu hoc)/.test(folded)) {
        if (date.invalid) return { intent: 'freeSlots', date: '', error: 'date' };
        return { intent: 'freeSlots', date: date.date || today, error: '' };
      }

      const subjectLinkMatch = input.match(
        /(?:(?:lấy|lay|xem|mở|mo|gửi|gui|tìm|tim|cho\s+(?:anh|mình|tao)(?:\s+xin)?)\s+)?(?:link|tài\s+liệu|tai\s+lieu|tài\s+nguyên|tai\s+nguyen|notebooklm|courses)\s+(?:của\s+|cua\s+)?(?:môn\s+|mon\s+)?(.+)$/i
      ) || input.match(
        /(?:môn|mon)\s+(.+?)\s+(?:có\s+|co\s+)?(?:link|tài\s+liệu|tai\s+lieu|tài\s+nguyên|tai\s+nguyen)(?:\s+(?:gì|gi|nào|nao|không|khong))?\s*[.!?]*$/i
      );
      if (subjectLinkMatch) {
        const query = cleanContent(subjectLinkMatch[1]
          .replace(/\s+(?:gì|gi|nào|nao|không|khong|đâu|dau|vậy|vay)$/i, ''));
        if (query && !/^(?:hôm\s+nay|hom\s+nay)$/i.test(query)) {
          return { intent: 'subjectLinks', query };
        }
      }

      if (/(?:lich thi|khi nao thi|may ngay nua thi|con may ngay (?:nua )?thi|radar ky thi|radar thi|sap thi mon nao|thi mon gi|dem nguoc thi)/.test(folded)
        && !/(?:xoa|go|bo|huy|sua|doi)/.test(folded)) {
        return { intent: 'exams' };
      }

      if (/(?:tuan nay|tuan toi).*(?:co gi|co lich|lich|hoc gi|the nao|co tiet)|(?:lich|xem lich)\s+(?:tuan nay|tuan toi)/.test(folded)) {
        return { intent: 'week', offsetDays: folded.includes('tuan toi') ? 7 : 0 };
      }

      if (/(?:con\s+)?(?:viec gi|task gi|deadline nao|bai nao)\s+(?:chua lam|chua xong|sap toi|gap|can lam)|(?:deadline|han)\s+(?:sap toi|tuan nay|gan nhat|nao)|^(?:xem\s+|cho anh xem\s+)?(?:danh sach\s+)?(?:deadline|viec can lam|viec chua xong|task chua xong)\b/.test(folded)) {
        return { intent: 'deadlines' };
      }

      // Deterministic schedule/date lookup: "mình cần đăng kí học phần vào ngày nào", "khi nào họp nhóm", "tìm lịch NMLT"
      const whenSuffixMatch = input.match(
        /^(?:(?:mình|minh|anh|tao|tui|tớ|to|em)\s+)?(?:(?:cần|can|phải|phai|sắp|sap|có|co|lịch|lich)\s+)*(.+?)\s+(?:vào\s+|vao\s+|lúc\s+|luc\s+)?(?:ngày\s+nào|ngay\s+nao|hôm\s+nào|hom\s+nao|khi\s+nào|khi\s+nao|thứ\s+mấy|thu\s+may|mấy\s+giờ|may\s+gio)(?:\s+(?:vậy|vay|nhỉ|nhi|ta|nha|á|a|hả|ha|thế|the))*\s*[?!.]*$/i
      );
      const whenPrefixMatch = !whenSuffixMatch && input.match(
        /^(?:khi\s+nào|khi\s+nao|ngày\s+nào|ngay\s+nao|hôm\s+nào|hom\s+nao|mấy\s+giờ|may\s+gio|tìm\s+lịch|tim\s+lich|tra\s+lịch|tra\s+lich)\s+(?:(?:mình|minh|anh|tao|tui|tớ|to)\s+)?(?:(?:cần|can|phải|phai|có|co)\s+)*(.+?)(?:\s+(?:vậy|vay|nhỉ|nhi|ta|nha|á|a|hả|ha|thế|the))*\s*[?!.]*$/i
      );
      const rawLookup = whenSuffixMatch ? whenSuffixMatch[1] : (whenPrefixMatch ? whenPrefixMatch[1] : '');
      if (rawLookup && !date.date) {
        const lookupQuery = cleanContent(
          rawLookup
            .replace(/^\s*(?:sora|ayaka|em|cậu|cau)\s*(?:ơi|oi)?[\s,:-]*/i, '')
            .replace(/^\s*(?:xem\s+|coi\s+|kiểm\s+tra\s+|kiem\s+tra\s+)?(?:lịch\s+|lich\s+)?/i, '')
        );
        const lookupFold = fold(lookupQuery);
        const isGeneric = !lookupQuery || lookupQuery.length < 2
          || /^(?:thi|di hoc|hoc|ranh|co lich|lich|viec|lam gi|ngu|an com)$/.test(lookupFold);
        if (!isGeneric) {
          return { intent: 'findEvent', query: lookupQuery };
        }
      }
    }

    if (folded.includes('hom nay') && !/(?:em|sora|ayaka|cau)\s+(?:the nao|khoe khong)/.test(folded)) {
      if (/(da lam|lam xong|hoan thanh|da nop|xong viec|da hoc)/.test(folded)) {
        return { intent: 'completedToday' };
      }
      if (/(lich|viec|task|co gi|the nao|schedule|today)/.test(folded)) {
        return { intent: 'today' };
      }
    }

    if (taskMatch && !eventMatch && !allDayMatch && !timeRange && !markers.length) {
      let task = input.slice(taskMatch.index + taskMatch[0].length);
      task = cleanContent(removeText(task, date.match), { stripDeadlineWord: Boolean(date.match) });
      if (date.invalid) return { intent: 'task', error: 'date' };
      if (task.length > 250) return { intent: 'task', error: 'length' };
      return { intent: 'task', text: task, dueDate: date.date };
    }

    const recurrenceMatch = input.match(/(?:mỗi|moi|hằng|hang|hàng)\s+(?:ngày|ngay)/i);
    const scheduledActivity = /học|hoc|họp|hop|thi|làm|lam|gặp|gap|đi|di|khám|kham|tập|tap|lên\s+lớp|len\s+lop/i.test(input);
    const hasLocationHint = /(?:^|\s)(?:ở|o|tại|tai)\s+(?:tòa|toa|phòng|phong|trường|truong|thư\s+viện|thu\s+vien)/i.test(input);
    if (
      eventMatch
      || (taskMatch && (allDayMatch || timeRange || markers.length))
      || (date.date && (allDayMatch || timeRange || markers.length) && (scheduledActivity || hasLocationHint))
    ) {
      let start = '';
      let end = '';
      let error = '';
      let isAllDay = false;
      if (timeRange) {
        start = timeRange.start;
        end = timeRange.end;
        if (timeRange.invalid) error = 'time';
        else if (start >= end) error = 'order';
      } else if (markers.length) {
        start = parseTimeMarker(markers[0], contextPeriod, parseTime) || '';
        end = markers.length > 1
          ? (parseTimeMarker(markers[markers.length - 1], contextPeriod, parseTime) || '')
          : '';
        if (!start || (markers.length > 1 && !end)) error = 'time';
        else if (end && start >= end) error = 'order';
      } else if (allDayMatch) {
        start = '07:00';
        end = '22:00';
        isAllDay = true;
      }

      const untilWeekdayMatch = recurrenceMatch
        && input.match(/(?:đến|den|tới|toi)\s+(chủ\s+nhật|chu\s+nhat|thứ\s*(?:2|3|4|5|6|7|hai|ba|tư|tu|năm|nam|sáu|sau|bảy|bay)|thu\s*(?:2|3|4|5|6|7|hai|ba|tu|nam|sau|bay))/i);
      const untilWeekday = untilWeekdayMatch ? weekdayNumber(untilWeekdayMatch[1]) : undefined;
      const until = date.date && untilWeekday !== undefined
        ? dateAtWeekday(date.date, untilWeekday)
        : '';
      const recurrenceRange = untilWeekdayMatch
        && input.match(/(?:từ|tu)\s+.+?\s+(?:đến|den|tới|toi)\s+(?:chủ\s+nhật|chu\s+nhat|thứ\s*(?:2|3|4|5|6|7|hai|ba|tư|tu|năm|nam|sáu|sau|bảy|bay)|thu\s*(?:2|3|4|5|6|7|hai|ba|tu|nam|sau|bay))/i);

      const triggerMatch = eventMatch || taskMatch;
      let details = triggerMatch
        ? input.slice(triggerMatch.index + triggerMatch[0].length)
        : input;
      details = removeText(details, recurrenceRange && recurrenceRange[0]);
      details = removeText(details, recurrenceMatch && recurrenceMatch[0]);
      details = removeText(details, date.match);
      if (allDayMatch) details = removeText(details, allDayMatch[0].trim());
      if (timeRange) {
        details = removeText(details, timeRange.match);
      } else {
        markers.forEach((marker) => {
          details = removeText(details, marker[0]);
        });
      }
      details = details.replace(/(?:buổi\s*)?(?:sáng|trưa|chiều|tối)/gi, ' ');
      details = cleanContent(details);
      details = details.replace(/^\s*(?:để\s+|de\s+)?(?:nhắc|nhac)\s+(?:mình|minh|anh|tao|tui|tớ|to)\s+/i, '');
      if (!triggerMatch) {
        details = details
          .replace(/^\s*(?:sora|ayaka)\b[\s,:-]*/i, '')
          .replace(/^\s*(?:thêm|them)\s+(?:lời\s+)?(?:nhắc|nhac|việc|viec|task|lịch|lich)\s*/i, '');
      }
      const { location, rest } = extractLocation(details);
      const title = cleanContent(rest);
      if (date.invalid) error = 'date';
      else if (title.length > 250 || location.length > 100) error = 'length';
      const needs = [];
      if (!title) needs.push('title');
      if (!date.date && !date.invalid) needs.push('date');
      if (!start) needs.push('time');
      else if (!end) needs.push('endTime');
      return {
        intent: 'event',
        title,
        date: date.date,
        start,
        end,
        location,
        recur: recurrenceMatch ? 'daily' : 'none',
        interval: 1,
        until,
        needs,
        error,
        ...(isAllDay ? { allDay: true } : {}),
      };
    }

    if (
      date.date
      && !timeRange
      && !markers.length
      && /(?:co gi|co lich|lich|hoc gi|may tiet|co tiet|co hoc|may gio hoc|the nao|lam gi|co viec)/.test(folded)
    ) {
      return date.date === today
        ? { intent: 'today' }
        : { intent: 'scheduleDate', date: date.date };
    }

    const doneIntent = parseDoneIntent(input, folded);
    if (doneIntent) return doneIntent;

    const chatTopic = detectChatTopic(folded);
    if (chatTopic === 'help') return { intent: 'help' };
    if (chatTopic) return { intent: 'chat', topic: chatTopic };

    return { intent: 'fallback' };
  }

  function subjectTokens(subject) {
    const name = fold(subject?.name || '').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
    const rawCode = fold(subject?.code || '').trim();
    const baseCode = rawCode.split(/[.\s_-]/)[0] || '';
    const words = name ? name.split(' ').filter(Boolean) : [];
    const acronym = words.length >= 3 ? words.map((w) => w[0]).join('') : '';
    return { name, rawCode, baseCode, acronym };
  }

  function matchesSubjectText(text, subject) {
    if (!text || !subject) return false;
    const folded = fold(text);
    const { name, rawCode, baseCode, acronym } = subjectTokens(subject);
    if (name && folded.includes(name)) return true;
    if (rawCode && folded.includes(rawCode)) return true;
    if (baseCode && baseCode.length >= 4 && new RegExp(`(?:^|[^a-z0-9])${baseCode}(?=$|[^a-z0-9])`).test(folded)) {
      return true;
    }
    if (acronym && acronym.length >= 3 && new RegExp(`(?:^|[^a-z0-9])${acronym}(?=$|[^a-z0-9])`).test(folded)) {
      return true;
    }
    return false;
  }

  function findSubjectForRecord(record, subjects) {
    if (!record || !Array.isArray(subjects) || !subjects.length) return null;
    if (record.subjectId) {
      const byId = subjects.find((subject) => subject && subject.id === record.subjectId);
      if (byId) return byId;
    }
    const recCode = fold(record.subjectCode || '').trim();
    const recBaseCode = recCode.split(/[.\s_-]/)[0] || '';
    const recName = fold(record.subjectName || '').trim();
    const text = record.title || record.text || '';

    return subjects.find((subject) => {
      if (!subject) return false;
      const { name, rawCode, baseCode } = subjectTokens(subject);
      if (recCode && rawCode && (recCode === rawCode || (recBaseCode && baseCode && recBaseCode === baseCode))) {
        return true;
      }
      if (recName && name && recName === name) return true;
      return matchesSubjectText(text, subject);
    }) || null;
  }

  function isExamEvent(event) {
    if (!event || typeof event !== 'object') return false;
    if (event.category === 'exam') return true;
    const title = fold(String(event.title || ''));
    return /(?:^|[^a-z0-9])(?:thi|kiem tra|midterm|final|van dap)(?=$|[^a-z0-9])/.test(title);
  }

  function daysBetweenDateKeys(fromDate, toDate) {
    const a = new Date(`${fromDate}T00:00:00Z`);
    const b = new Date(`${toDate}T00:00:00Z`);
    if (!Number.isFinite(a.getTime()) || !Number.isFinite(b.getTime())) return 0;
    return Math.round((b.getTime() - a.getTime()) / 86400000);
  }

  function collectUpcomingExams(events, today, maxDays = 180) {
    if (!Array.isArray(events) || !today) return [];
    const items = [];
    for (const event of events) {
      if (!isExamEvent(event) || !event.date) continue;
      if (event.date < today) continue;
      const daysLeft = daysBetweenDateKeys(today, event.date);
      if (daysLeft < 0 || daysLeft > maxDays) continue;
      items.push({ ...event, daysLeft });
    }
    return items.sort((a, b) => (
      a.date !== b.date
        ? a.date.localeCompare(b.date)
        : String(a.start || '').localeCompare(String(b.start || ''))
    ));
  }

  function sortPendingTasks(tasks, today) {
    const priorityGroup = (task) => {
      if (task.dueDate && task.dueDate < today) return 0; // overdue
      if (task.dueDate && task.dueDate === today) return 1; // due today
      if (task.dueDate) return 2; // upcoming
      return 3; // undated
    };
    return [...tasks].sort((a, b) => {
      const ga = priorityGroup(a);
      const gb = priorityGroup(b);
      if (ga !== gb) return ga - gb;
      if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) {
        return a.dueDate.localeCompare(b.dueDate);
      }
      const da = Number(a.diff) || 0;
      const db = Number(b.diff) || 0;
      if (da !== db) return db - da;
      return (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0);
    });
  }

  return {
    collectUpcomingExams,
    daysBetweenDateKeys,
    parseNaturalMessage,
    findEventConflicts,
    findFreeSlotsForDate,
    findSubjectForRecord,
    isExamEvent,
    matchesSubjectText,
    minutesToTime,
    sortPendingTasks,
    timeToMinutes,
  };
})();
