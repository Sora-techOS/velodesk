'use strict';

globalThis.SoraNaturalLanguage = (() => {
  const fold = (value) => value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();

  function extractDate(text, today, parseDate) {
    const explicit = text.match(/(?:ngày\s*)?(\d{1,2}[/-]\d{1,2}(?:[/-]\d{4})?|\d{4}-\d{2}-\d{2})/i);
    if (explicit) {
      const date = parseDate(explicit[1]);
      return { date, match: explicit[0], invalid: !date };
    }

    const relative = text.match(/(^|\s)(hôm\s+nay|hom\s+nay|ngày\s+mai|ngay\s+mai|mai|thứ\s+(?:hai|ba|tư|tu|năm|nam|sáu|sau|bảy|bay)|thu\s+(?:hai|ba|tu|nam|sau|bay)|chủ\s+nhật|chu\s+nhat)(?=$|\s|[,.!?])/i);
    if (!relative) return { date: '', match: '', invalid: false };

    const token = fold(relative[2]).replace(/\s+/g, ' ').trim();
    const [year, month, day] = today.split('-').map(Number);
    const base = new Date(Date.UTC(year, month - 1, day));
    if (token === 'hom nay') return { date: today, match: relative[0].trim(), invalid: false };
    if (token === 'mai' || token === 'ngay mai') {
      base.setUTCDate(base.getUTCDate() + 1);
    } else {
      const weekday = token.replace(/^(thu|thu)\s*/, '');
      const targetDay = {
        hai: 1,
        ba: 2,
        tu: 3,
        nam: 4,
        sau: 5,
        bay: 6,
        'chu nhat': 0,
      }[weekday];
      if (targetDay === undefined) return { date: '', match: '', invalid: false };
      const daysAhead = (targetDay - base.getUTCDay() + 7) % 7;
      base.setUTCDate(base.getUTCDate() + daysAhead);
    }
    return {
      date: base.toISOString().slice(0, 10),
      match: relative[0].trim(),
      invalid: false,
    };
  }

  function removeText(source, value) {
    if (!value) return source;
    const index = source.toLowerCase().indexOf(value.toLowerCase());
    return index < 0 ? source : `${source.slice(0, index)} ${source.slice(index + value.length)}`;
  }

  function cleanContent(value) {
    return value
      .replace(/^\s*(?:giúp\s+mình|giúp\s+anh|giup\s+minh|giup\s+anh|là|:|,|-)+\s*/i, '')
      .replace(/\s*(?:cái này|cai nay|nhé|nhe|nha|giúp mình|giúp anh|giup minh|giup anh)\s*[.!?]*$/i, '')
      .replace(/\s*(?:hạn|deadline|trước|vào ngày|vào|từ|tu|on|from)\s*$/i, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function parseNaturalMessage(text, { today, parseDate, parseTime }) {
    const input = typeof text === 'string' ? text.trim() : '';
    if (!input) return { intent: 'help' };

    const noteMatch = input.match(/ghi\s+chú|ghi\s+chu|\bnote\b|lưu\s+lại|luu\s+lai|ghi\s+lại|ghi\s+lai|nhớ\s+giúp(?:\s+mình)?|nho\s+giup(?:\s+minh)?/i);
    if (noteMatch) {
      return { intent: 'note', text: cleanContent(input.slice(noteMatch.index + noteMatch[0].length)) };
    }

    const taskMatch = input.match(/thêm\s+(?:task|việc)|them\s+(?:task|viec)|tạo\s+(?:task|việc)|tao\s+(?:task|viec)|nhắc\s+(?:mình|anh)|nhac\s+(?:minh|anh)/i);
    if (taskMatch) {
      const date = extractDate(input, today, parseDate);
      let task = input.slice(taskMatch.index + taskMatch[0].length);
      task = cleanContent(removeText(task, date.match));
      if (date.invalid) return { intent: 'task', error: 'date' };
      if (task.length > 250) return { intent: 'task', error: 'length' };
      return { intent: 'task', text: task, dueDate: date.date };
    }

    const eventMatch = input.match(/lên\s+lịch|len\s+lich|đặt\s+lịch|dat\s+lich|thêm\s+lịch|them\s+lich|tạo\s+lịch|tao\s+lich/i);
    const date = extractDate(input, today, parseDate);
    const timeMatch = input.match(/(\d{1,2}(?:[:gh]\d{2})?)\s*(?:-|–|đến|den|tới|toi)\s*(\d{1,2}(?:[:gh]\d{2})?)/i);
    const scheduledActivity = /học|hoc|họp|hop|thi|làm|lam|gặp|gap|đi|di|khám|kham|tập|tap/i.test(input);
    if (eventMatch || (date.date && timeMatch && scheduledActivity)) {
      let start = '';
      let end = '';
      let error = '';
      if (timeMatch) {
        start = parseTime(timeMatch[1]) || '';
        end = parseTime(timeMatch[2]) || '';
        if (!start || !end) error = 'time';
        else if (start >= end) error = 'order';
      }

      let details = eventMatch
        ? input.slice(eventMatch.index + eventMatch[0].length)
        : input;
      details = removeText(details, date.match);
      details = removeText(details, timeMatch && timeMatch[0]);
      details = details.replace(/(?:buổi\s*)?(?:sáng|trưa|chiều|tối)/gi, ' ');
      details = cleanContent(details);
      const locationMatch = details.match(/\s+(?:ở|o|tại|tai)\s+(.+)$/i);
      const location = locationMatch ? cleanContent(locationMatch[1]) : '';
      if (locationMatch) details = details.slice(0, locationMatch.index);
      const title = cleanContent(details);
      if (date.invalid) error = 'date';
      else if (title.length > 250 || location.length > 100) error = 'length';
      const needs = [];
      if (!title) needs.push('title');
      if (!date.date && !date.invalid) needs.push('date');
      if (!start || !end) needs.push('time');
      return {
        intent: 'event',
        title,
        date: date.date,
        start,
        end,
        location,
        needs,
        error,
      };
    }

    const folded = fold(input);
    if (folded.includes('hom nay') && /(lich|co gi|the nao|schedule|today)/.test(folded)) {
      return { intent: 'today' };
    }
    return { intent: 'help' };
  }

  return { parseNaturalMessage };
})();
