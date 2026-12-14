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
        const room = event.location ? ` · Phòng ${event.location}` : '';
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

  async handleCommand(payload) {
    if (!payload || !Number.isSafeInteger(payload.updateId)) return;
    const lastUpdateId = Number(localStorage.getItem(this.updateIdKey) || '-1');
    if (payload.updateId <= lastUpdateId) return;

    let response;
    if (payload.command === 'help') {
      response = [
        '🤖 VeloDesk Bot',
        '/today — Xem lịch và việc hôm nay',
        '/add <tên task> — Thêm việc cần làm',
        '/done <số thứ tự> — Hoàn thành một việc chưa xong',
      ].join('\n');
    } else if (payload.command === 'today') {
      response = this.todayMessage();
    } else if (payload.command === 'add') {
      const text = (payload.argument || '').trim();
      if (!text || text.length > 250) {
        response = 'Cú pháp: /add <tên task> (tối đa 250 ký tự).';
      } else {
        State.tasks.push({ id: uid(), text, done: false, diff: 0, dueDate: '' });
        saveToStorage();
        renderTasks();
        response = `✅ Đã thêm việc: ${text}`;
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
