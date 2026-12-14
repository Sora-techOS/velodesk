'use strict';

const TelegramModule = {
  tokenKey: 'ls_telegram_bot_token',
  chatIdKey: 'ls_telegram_allowed_chat_id',
  updateIdKey: 'ls_telegram_last_update_id',
  commandQueue: Promise.resolve(),

  readConfig() {
    try {
      return {
        token: localStorage.getItem(this.tokenKey) || '',
        chatId: localStorage.getItem(this.chatIdKey) || '',
      };
    } catch (error) {
      this.setStatus('Không thể đọc cài đặt Telegram trên thiết bị.');
      return { token: '', chatId: '' };
    }
  },

  setStatus(message) {
    const status = document.getElementById('telegram-status');
    if (status) status.textContent = message || 'Chưa thiết lập';
  },

  async initialize() {
    if (
      !window.electronAPI ||
      typeof window.electronAPI.configureTelegram !== 'function'
    ) {
      this.setStatus('Telegram Bot chỉ hoạt động trong ứng dụng desktop.');
      return;
    }

    await window.electronAPI.onTelegramStatus((message) => this.setStatus(message));
    await window.electronAPI.onTelegramCommand((payload) => {
      this.commandQueue = this.commandQueue
        .then(() => this.handleCommand(payload))
        .catch(() => this.setStatus('Không xử lý được lệnh Telegram.'));
      return this.commandQueue;
    });

    const config = this.readConfig();
    if (!config.token || !config.chatId) {
      this.setStatus('Chưa thiết lập Telegram Bot.');
      return;
    }

    try {
      await window.electronAPI.configureTelegram(config.token, config.chatId);
      this.setStatus('Đang kết nối Telegram Bot...');
    } catch (error) {
      this.setStatus(error.message || 'Không thể khởi động Telegram Bot.');
    }
  },

  openSettings() {
    const config = this.readConfig();
    document.getElementById('telegram-bot-token').value = '';
    document.getElementById('telegram-bot-token').placeholder = config.token
      ? 'Đã lưu trên máy — để trống nếu giữ token hiện tại'
      : 'Nhập token từ BotFather';
    document.getElementById('telegram-chat-id').value = config.chatId;
    document.getElementById('telegram-modal-overlay').classList.add('open');
  },

  closeSettings() {
    document.getElementById('telegram-modal-overlay').classList.remove('open');
  },

  async saveSettings() {
    const config = this.readConfig();
    const enteredToken = document.getElementById('telegram-bot-token').value.trim();
    const token = enteredToken || config.token;
    const chatId = document.getElementById('telegram-chat-id').value.trim();
    if (!token || !chatId) {
      this.setStatus('Cần nhập Bot Token và Chat ID.');
      return;
    }
    if (!/^[1-9]\d{0,18}$/.test(chatId)) {
      this.setStatus('Chat ID phải là số dương của cuộc trò chuyện riêng.');
      return;
    }
    if (!window.electronAPI || typeof window.electronAPI.configureTelegram !== 'function') {
      this.setStatus('Không tìm thấy kết nối với ứng dụng desktop.');
      return;
    }

    try {
      localStorage.setItem(this.tokenKey, token);
      localStorage.setItem(this.chatIdKey, chatId);
      if (enteredToken && enteredToken !== config.token) {
        localStorage.removeItem(this.updateIdKey);
      }
      await window.electronAPI.configureTelegram(token, chatId);
      document.getElementById('telegram-bot-token').value = '';
      this.setStatus('Đã lưu. Đang kết nối Telegram Bot...');
      showToast('🤖', 'Đã lưu Telegram Bot', 'Bot đang kết nối với Telegram.', 'success');
    } catch (error) {
      this.setStatus(error.message || 'Không thể lưu cài đặt Telegram.');
    }
  },

  async disconnect() {
    if (!window.electronAPI || typeof window.electronAPI.configureTelegram !== 'function') {
      this.setStatus('Không tìm thấy kết nối với ứng dụng desktop.');
      return;
    }
    try {
      await window.electronAPI.configureTelegram('', '');
      localStorage.removeItem(this.tokenKey);
      localStorage.removeItem(this.chatIdKey);
      document.getElementById('telegram-bot-token').value = '';
      document.getElementById('telegram-chat-id').value = '';
      this.setStatus('Đã ngắt kết nối Telegram Bot.');
      showToast('🤖', 'Đã ngắt kết nối', 'Token đã được xóa khỏi thiết bị.', 'success');
    } catch (error) {
      this.setStatus(error.message || 'Không thể ngắt kết nối Telegram.');
    }
  },

  sendReminder(text) {
    const config = this.readConfig();
    if (!config.token || !config.chatId || !window.electronAPI) return;
    window.electronAPI.sendTelegramMessage(text).catch(() => {
      this.setStatus('Không gửi được lời nhắc Telegram.');
    });
  },

  todayMessage() {
    const today = fmtDate(new Date());
    const events = getEventsForDate(today).sort((a, b) => a.start.localeCompare(b.start));
    const pending = State.tasks.filter((task) => !task.done);
    const lines = [`📅 Hôm nay (${today})`, '', 'Lịch:'];
    if (events.length) {
      events.forEach((event) => {
        const room = event.location ? ` · ${event.location}` : '';
        lines.push(`• ${event.start}–${event.end} ${event.title}${room}`);
      });
    } else {
      lines.push('• Không có sự kiện.');
    }
    lines.push('', `Việc chưa hoàn thành (${pending.length}):`);
    if (pending.length) {
      pending.forEach((task, index) => {
        const due = task.dueDate ? ` · hạn ${task.dueDate}` : '';
        lines.push(`${index + 1}. ${task.text}${due}`);
      });
    } else {
      lines.push('• Không có việc đang chờ.');
    }
    const message = lines.join('\n');
    return message.length > 3800 ? `${message.slice(0, 3780)}\n… Nội dung đã được rút gọn.` : message;
  },

  parseEventDate(value) {
    let year;
    let month;
    let day;
    const isoDate = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (isoDate) {
      year = Number(isoDate[1]);
      month = Number(isoDate[2]);
      day = Number(isoDate[3]);
    } else {
      const localDate = value.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/);
      if (!localDate) return null;
      day = Number(localDate[1]);
      month = Number(localDate[2]);
      year = localDate[3] ? Number(localDate[3]) : new Date().getFullYear();
    }

    const date = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const dateValue = new Date(`${date}T00:00:00`);
    return Number.isFinite(dateValue.getTime()) && fmtDate(dateValue) === date ? date : null;
  },

  parseEventTime(value) {
    const match = value.match(/^(\d{1,2})(?:[:gh](\d{2}))?$/i);
    if (!match) return null;
    const hour = Number(match[1]);
    const minute = Number(match[2] || 0);
    if (hour > 23 || minute > 59) return null;
    return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  },

  parseEventInput(argument) {
    const match = (argument || '').trim().match(/^(\S+)\s+(\S+)\s+(\S+)\s+(.+)$/);
    if (!match) return { error: 'format' };

    const date = this.parseEventDate(match[1]);
    if (!date) return { error: 'date' };
    const start = this.parseEventTime(match[2]);
    const end = this.parseEventTime(match[3]);
    if (!start || !end) return { error: 'time' };
    if (start >= end) return { error: 'order' };

    const details = match[4];
    const separator = details.indexOf('|');
    if (separator < 0) return { error: 'location' };
    const title = details.slice(0, separator).trim();
    const location = details.slice(separator + 1).trim();
    if (!title) return { error: 'title' };
    if (!location) return { error: 'location' };
    if (title.length > 250 || location.length > 100) return { error: 'length' };

    return { date, start, end, title, location };
  },

  async handleCommand(payload) {
    if (!payload || !Number.isSafeInteger(payload.updateId)) return;
    const lastUpdateId = Number(localStorage.getItem(this.updateIdKey) || '-1');
    if (payload.updateId <= lastUpdateId) return;

    let response;
    if (payload.command === 'help') {
      response = [
        '🤖 VeloDesk Bot',
        '/today — Xem lịch và việc hôm nay',
        '/add <ghi chú> — Ghi nhanh vào khung Ghi chú',
        '/task <tên task> — Thêm việc cần làm',
        '/event <ngày> <giờ bắt đầu> <giờ kết thúc> <tên> | <địa điểm>',
        '/done <số thứ tự> — Hoàn thành một việc chưa xong',
        'Ví dụ: /event 15/12 22g30 23g30 Học bù MA006 | E34',
        'Bỏ năm = năm hiện tại; ngày DD/MM[/YYYY] hoặc YYYY-MM-DD.',
        'Giờ dùng dạng 22g30, 22h30 hoặc 22:30.',
      ].join('\n');
    } else if (payload.command === 'today') {
      response = this.todayMessage();
    } else if (payload.command === 'add') {
      const text = (payload.argument || '').trim();
      if (!text || text.length > 1000) {
        response = 'Cú pháp: /add <ghi chú> (tối đa 1000 ký tự).';
      } else {
        addNote(text);
        response = `📝 Đã lưu ghi chú: ${text}`;
      }
    } else if (payload.command === 'task') {
      const text = (payload.argument || '').trim();
      if (!text || text.length > 250) {
        response = 'Cú pháp: /task <tên task> (tối đa 250 ký tự).';
      } else {
        State.tasks.push({ id: uid(), text, done: false, diff: 0, dueDate: '' });
        saveToStorage();
        renderTasks();
        response = `✅ Đã thêm việc: ${text}`;
      }
    } else if (payload.command === 'event') {
      const event = this.parseEventInput(payload.argument);
      if (event.error) {
        const errors = {
          format: 'Cú pháp: /event <ngày> <giờ bắt đầu> <giờ kết thúc> <tên> | <địa điểm>.',
          date: 'Ngày không hợp lệ. Dùng DD/MM, DD/MM/YYYY hoặc YYYY-MM-DD.',
          time: 'Giờ không hợp lệ. Dùng 22g30, 22h30 hoặc 22:30.',
          order: 'Giờ kết thúc phải sau giờ bắt đầu.',
          title: 'Bạn cần nhập tên sự kiện.',
          location: 'Bạn cần thêm địa điểm sau dấu |, ví dụ | E34.',
          length: 'Tên sự kiện tối đa 250 ký tự; địa điểm tối đa 100 ký tự.',
        };
        response = `${errors[event.error] || errors.format}\nVí dụ: /event 15/12 22g30 23g30 Học bù MA006 | E34`;
      } else {
        State.events.push({
          id: uid(),
          title: event.title,
          date: event.date,
          start: event.start,
          end: event.end,
          color: 'ev-purple',
          category: 'school',
          recur: 'none',
          interval: 1,
          until: '',
          location: event.location,
          diff: 2,
          note: '',
          source: 'manual',
        });
        State.viewDate = new Date(`${event.date}T00:00:00`);
        State.miniCalDate = new Date(State.viewDate);
        saveToStorage();
        renderCalendar();
        renderMiniCal();
        updateWorkload();
        updateUpcoming();
        const location = event.location ? ` · ${event.location}` : '';
        response = `✅ Đã thêm lịch: ${event.date} · ${event.start}–${event.end} ${event.title}${location}`;
      }
    } else if (payload.command === 'done') {
      const ordinalText = (payload.argument || '').trim();
      const pending = State.tasks.filter((task) => !task.done);
      const ordinal = /^\d+$/.test(ordinalText) ? Number(ordinalText) : 0;
      const task = ordinal > 0 ? pending[ordinal - 1] : null;
      if (!task) {
        response = 'Không tìm thấy việc đó. Dùng /today để xem số thứ tự, rồi /done <số>.';
      } else {
        task.done = true;
        saveToStorage();
        renderTasks();
        response = `✅ Đã hoàn thành: ${task.text}`;
      }
    } else {
      response = 'Không nhận diện được lệnh. Gửi /help để xem hướng dẫn.';
    }

    await window.electronAPI.sendTelegramMessage(response);
    localStorage.setItem(this.updateIdKey, String(payload.updateId));
  },
};
