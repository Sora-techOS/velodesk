'use strict';

(() => {
  const LANG_STORAGE = 'gkiet_lang';
  const KEY_STORAGE = 'vd_pwa_sync_key';

  const I18N = {
    en: {
      navProfile: 'Profile',
      navProjects: 'Projects',
      navGames: 'Games',
      ownerBtn: 'Owner',
      ownerActive: 'Owner On',
      kickerProfile: 'PROFILE',
      profileMeta: 'PERSONAL BENCH · 2027',
      addAge: '+ Add age',
      editProfile: 'Edit profile',
      addTelegram: '+ Add Telegram',
      stackLabel: 'STACK & RUNTIME',
      telemetryTitle: 'Sora Cloud 24/7',
      workerOnline: 'Online',
      pingBtn: 'Ping Worker',
      openPwa: 'Open /app',
      kickerProjects: 'PROJECTS',
      projectsMeta: 'FLAGSHIP · V3.5.0',
      heroBadge: 'DESKTOP & CLOUD · v3.5.0',
      heroSub: 'Personalized Study & Schedule App',
      heroDesc: 'Plan UIT classes, sync 24/7 with Sora & Ayaka, solve KaTeX exercises offline, and watch live 3-line lyrics over your own animated backdrop — all inside a 4.5 MB Rust desktop app.',
      downloadBtn: 'Download Now',
      openMobileBtn: 'Open Mobile PWA',
      kickerSystems: 'CO-BUILT SYSTEMS',
      systemsMeta: 'DESKTOP · MOBILE · CLOUD',
      systemsHeading: 'Built to stay fast and out of the way',
      feat1Title: 'Tauri v2 Desktop & Lyrics Stage',
      feat1Desc: 'Rust core, UIT .ics timetable, 3-tier offline KaTeX exercise bank, native WinRT Spotify volume & 3-line C-pop/V-pop synced lyrics.',
      feat2Title: 'Ayaka Mobile PWA & HD Upscaler',
      feat2Desc: 'Installable Obsidian Tech Android PWA with Cloud 24/7 UltraMix & Nature 2x/4x upscaler, live 60 FPS blend & VAPID Web Push.',
      feat3Title: 'Sora Cloud Bot & Vision OCR',
      feat3Desc: 'End-to-end AES-GCM D1 sync, multi-item camera OCR for exam schedules & homework, plus isolated 7-day AI persona memories.',
      kickerGames: 'GAME ARCHIVE',
      gamesMeta: 'LIVE RANKING & MEMORIES',
      gamesHeading: 'Beyond the calendar',
      gamesSub: 'Auto-synced osu! stats & top PP plays alongside AI-sorted game memories and profile screenshots.',
      postMemoryBtn: 'Post memory',
      refreshBtn: 'Refresh',
      statRank: 'GLOBAL RANK',
      statPp: 'PERFORMANCE',
      statAcc: 'ACCURACY',
      statPlays: 'PLAY COUNT',
      statLevel: 'LEVEL',
      topPlaysLabel: 'TOP PP PLAYS',
      memoriesHeading: 'Game memories & profiles',
      allGames: 'All',
      ownerModalTitle: 'Owner Mode',
      ownerModalNote: 'Enter your VeloDesk Cloud Sync Key to edit your profile, refresh live osu! stats, and upload game memories with AI auto-detection.',
      unlockBtn: 'Unlock Owner Mode',
      ownerActiveNote: 'Owner Mode is active on this browser. You can edit profile fields, upload screenshots, and delete memories right here.',
      lockBtn: 'Lock Owner Mode',
      pickShotLabel: 'Choose a game screenshot',
      pickShotHint: 'AI detects the game automatically & compresses to crisp WebP',
      ageUnit: 'y/o',
      emptyPublic: 'No screenshots posted in this game tab yet.',
      emptyOwner: 'Upload your first screenshot — AI will detect the game automatically.',
      detecting: 'AI is detecting the game...',
      detectedPrefix: 'Detected:',
    },
    vi: {
      navProfile: 'Hồ sơ',
      navProjects: 'Dự án',
      navGames: 'Game',
      ownerBtn: 'Chủ nhà',
      ownerActive: 'Chủ nhà ✓',
      kickerProfile: 'HỒ SƠ',
      profileMeta: 'TRANG CÁ NHÂN · 2027',
      addAge: '+ Thêm tuổi',
      editProfile: 'Sửa hồ sơ',
      addTelegram: '+ Thêm Telegram',
      stackLabel: 'CÔNG NGHỆ & HẠ TẦNG',
      telemetryTitle: 'Sora Cloud 24/7',
      workerOnline: 'Hoạt động',
      pingBtn: 'Kiểm tra kết nối',
      openPwa: 'Mở /app',
      kickerProjects: 'DỰ ÁN',
      projectsMeta: 'NỔI BẬT · V3.5.0',
      heroBadge: 'DESKTOP & CLOUD · v3.5.0',
      heroSub: 'Ứng dụng lịch học & không gian cá nhân',
      heroDesc: 'Quản lý lịch UIT, đồng bộ 24/7 cùng Sora & Ayaka, kho bài tập KaTeX offline và màn hình lời bài hát 3 dòng trên nền động tự chọn — gọn nhẹ 4.5 MB bằng Rust.',
      downloadBtn: 'Tải về ngay',
      openMobileBtn: 'Mở bản Mobile PWA',
      kickerSystems: 'HỆ SINH THÁI ĐÃ XÂY',
      systemsMeta: 'DESKTOP · MOBILE · CLOUD',
      systemsHeading: 'Thiết kế gọn, nhanh và không gây vướng mắt',
      feat1Title: 'VeloDesk Desktop & Lyrics Stage',
      feat1Desc: 'Lõi Rust Tauri v2, nhập lịch UIT .ics, kho bài tập KaTeX 3 tầng offline, chỉnh âm lượng Spotify gốc & đồng bộ lyrics tiếng Trung/Việt.',
      feat2Title: 'Ayaka Mobile PWA & Làm nét HD',
      feat2Desc: 'App Android cài màn hình chính tông Obsidian Tech, làm nét ảnh Cloud GPU UltraMix & Nature 2x/4x và thông báo nền Web Push.',
      feat3Title: 'Sora Cloud Bot & Quét ảnh OCR',
      feat3Desc: 'Đồng bộ mã hóa AES-GCM trên D1, quét ảnh lịch thi/bài tập sửa từng mục và mạch nhớ AI 7 ngày tách riêng cho PC và điện thoại.',
      kickerGames: 'KỆ GAME & KỶ NIỆM',
      gamesMeta: 'RANK LIVE & ẢNH PROFILE',
      gamesHeading: 'Ngoài giờ học & code',
      gamesSub: 'Tự động kéo rank & top play osu!, đồng thời lưu ảnh profile & khoảnh khắc game do AI tự nhận diện.',
      postMemoryBtn: 'Đăng kỷ niệm',
      refreshBtn: 'Làm mới',
      statRank: 'HẠNG TOÀN CẦU',
      statPp: 'ĐIỂM PP',
      statAcc: 'ĐỘ CHÍNH XÁC',
      statPlays: 'LƯỢT CHƠI',
      statLevel: 'CẤP ĐỘ',
      topPlaysLabel: 'TOP PP PLAYS',
      memoriesHeading: 'Kỷ niệm & ảnh profile game',
      allGames: 'Tất cả',
      ownerModalTitle: 'Chế độ Chủ nhà',
      ownerModalNote: 'Nhập Cloud Sync Key của VeloDesk để sửa hồ sơ, làm mới rank osu! và đăng ảnh kỷ niệm game (AI tự nhận diện tên game).',
      unlockBtn: 'Mở khóa Chủ nhà',
      ownerActiveNote: 'Đang bật chế độ Chủ nhà trên trình duyệt này. Bạn có thể sửa hồ sơ, đăng ảnh và xóa kỷ niệm ngay tại đây.',
      lockBtn: 'Khóa lại',
      pickShotLabel: 'Chọn ảnh chụp màn hình game',
      pickShotHint: 'AI tự nhận diện game & nén gọn chuẩn WebP sắc nét',
      ageUnit: 'tuổi',
      emptyPublic: 'Chưa có ảnh kỷ niệm nào trong mục game này.',
      emptyOwner: 'Tải lên tấm ảnh đầu tiên — AI sẽ tự nhận diện tên game cho bạn.',
      detecting: 'AI đang nhận diện game...',
      detectedPrefix: 'Đã nhận diện:',
    },
  };

  const State = {
    lang: 'en',
    syncKey: '',
    isOwner: false,
    activeGameFilter: '__all__',
    profile: {
      displayName: 'gkiet',
      schoolEn: 'University of Information Technology (UIT — VNU-HCM)',
      schoolVi: 'ĐH Công nghệ Thông tin (UIT — ĐHQG-HCM)',
      age: '',
      bioEn: 'CS student at UIT building lightweight desktop & cloud tools with Rust, Tauri, and Workers AI. Off hours on osu! and Arena of Valor.',
      bioVi: 'Sinh viên UIT thích tự dựng ứng dụng desktop & hệ thống cloud gọn nhẹ bằng Rust, Tauri và Workers AI. Rảnh tay là cày osu! với Liên Quân.',
      githubUrl: 'https://github.com/Sora-techOS',
      telegramUrl: '',
      osuUserId: '30514999',
      aovIgn: 'tuilaKiet.',
      avatarUrl: 'https://a.ppy.sh/30514999',
    },
    memories: [],
    osu: null,
    pendingImageDataUrl: '',
    editingMemoryId: '',
    activeLightboxItem: null,
  };

  const $ = (id) => document.getElementById(id);
  let toastTimer = null;

  function t(key) {
    return (I18N[State.lang] && I18N[State.lang][key]) || I18N.en[key] || key;
  }

  function showToast(msg, ms = 2800) {
    const el = $('toast');
    if (!el || !msg) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, ms);
  }

  function fmtNum(val) {
    const n = Number(val);
    return Number.isFinite(n) ? Math.round(n).toLocaleString('en-US') : '—';
  }

  function fmtDateShort(ts) {
    const d = new Date(Number(ts) || Date.now());
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  }

  function applyLanguage() {
    document.documentElement.lang = State.lang;
    const btn = $('btn-lang-toggle');
    if (btn) btn.textContent = State.lang.toUpperCase();
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key === 'ownerBtn') {
        el.textContent = State.isOwner ? t('ownerActive') : t('ownerBtn');
      } else {
        el.textContent = t(key);
      }
    });
    renderProfile();
    renderGameTabs();
    renderMemories();
  }

  function applyOwnerUi() {
    document.querySelectorAll('.owner-only').forEach((el) => {
      el.hidden = !State.isOwner;
    });
    const ownerBtn = $('btn-owner-toggle');
    const ownerLabel = $('owner-btn-label');
    if (ownerBtn) ownerBtn.classList.toggle('is-owner', State.isOwner);
    if (ownerLabel) ownerLabel.textContent = State.isOwner ? t('ownerActive') : t('ownerBtn');
    const locked = $('owner-locked-view');
    const unlocked = $('owner-unlocked-view');
    if (locked) locked.hidden = State.isOwner;
    if (unlocked) unlocked.hidden = !State.isOwner;
    renderProfile();
    renderMemories();
  }

  function renderProfile() {
    const p = State.profile;
    $('profile-name').textContent = p.displayName || 'gkiet';
    $('profile-school').textContent = State.lang === 'vi'
      ? (p.schoolVi || p.schoolEn || '')
      : (p.schoolEn || p.schoolVi || '');
    $('profile-bio').textContent = State.lang === 'vi'
      ? (p.bioVi || p.bioEn || '')
      : (p.bioEn || p.bioVi || '');
    if (p.avatarUrl) $('profile-avatar').src = p.avatarUrl;

    const ageEl = $('profile-age');
    const ageHint = $('btn-age-hint');
    if (p.age) {
      ageEl.textContent = /^\d+$/.test(String(p.age).trim()) ? `${p.age} ${t('ageUnit')}` : p.age;
      ageEl.hidden = false;
      if (ageHint) ageHint.hidden = true;
    } else {
      ageEl.hidden = true;
      if (ageHint) ageHint.hidden = !State.isOwner;
    }

    const gh = $('link-github');
    const navGh = $('nav-github-link');
    if (p.githubUrl) {
      gh.href = p.githubUrl;
      gh.hidden = false;
      if (navGh) navGh.href = p.githubUrl;
    } else {
      gh.hidden = true;
    }

    const tg = $('link-telegram');
    const tgHint = $('btn-telegram-hint');
    if (p.telegramUrl) {
      tg.href = p.telegramUrl;
      tg.hidden = false;
      if (tgHint) tgHint.hidden = true;
    } else {
      tg.hidden = true;
      if (tgHint) tgHint.hidden = !State.isOwner;
    }

    const osuId = p.osuUserId || '30514999';
    $('link-osu').href = `https://osu.ppy.sh/users/${encodeURIComponent(osuId)}`;
    $('osu-profile-link').href = `https://osu.ppy.sh/users/${encodeURIComponent(osuId)}`;

    const aovChip = $('aov-ign-chip');
    if (aovChip) {
      if (p.aovIgn) {
        aovChip.textContent = `Liên Quân · ${p.aovIgn}`;
        aovChip.hidden = false;
      } else {
        aovChip.hidden = true;
      }
    }
  }

  function renderOsu() {
    const o = State.osu;
    if (!o) return;
    $('osu-username').textContent = o.username || 'elainababe';
    if (o.avatarUrl) $('osu-avatar').src = o.avatarUrl;
    if (o.profileUrl) $('osu-profile-link').href = o.profileUrl;
    $('osu-stat-rank').textContent = o.globalRank ? `#${fmtNum(o.globalRank)}` : '—';
    $('osu-stat-pp').textContent = o.pp ? `${fmtNum(o.pp)}pp` : '—';
    $('osu-stat-acc').textContent = o.accuracy ? `${Number(o.accuracy).toFixed(2)}%` : '—';
    $('osu-stat-plays').textContent = o.playcount ? fmtNum(o.playcount) : '—';
    $('osu-stat-level').textContent = o.level ? Number(o.level).toFixed(2) : '—';
    $('osu-stat-grades').textContent = `${Number(o.countSS) || 0} / ${Number(o.countS) || 0} / ${Number(o.countA) || 0}`;

    if (o.fetchedAt) {
      const prefix = State.lang === 'vi' ? 'Đồng bộ' : 'Synced';
      $('osu-updated').textContent = `${prefix} · ${fmtDateShort(o.fetchedAt)}`;
    }

    const grid = $('osu-top-plays');
    grid.textContent = '';
    const plays = Array.isArray(o.topPlays) ? o.topPlays : [];
    for (const play of plays.slice(0, 6)) {
      const card = document.createElement('a');
      card.className = 'play-card';
      card.href = play.url || `https://osu.ppy.sh/beatmaps/${play.beatmapId}`;
      card.target = '_blank';
      card.rel = 'noopener noreferrer';

      if (play.coverUrl) {
        const bg = document.createElement('img');
        bg.className = 'play-bg';
        bg.src = play.coverUrl;
        bg.alt = '';
        bg.loading = 'lazy';
        card.appendChild(bg);
      }
      const scrim = document.createElement('div');
      scrim.className = 'play-scrim';
      card.appendChild(scrim);

      const top = document.createElement('div');
      top.className = 'play-top';
      const badges = document.createElement('div');
      badges.className = 'play-badges';
      const grade = document.createElement('span');
      const gText = String(play.rank || 'A').toUpperCase();
      grade.className = `rank-pill grade-${gText}`;
      grade.textContent = gText;
      badges.appendChild(grade);
      for (const mod of (Array.isArray(play.mods) ? play.mods : [])) {
        const mp = document.createElement('span');
        mp.className = 'mod-pill';
        mp.textContent = `+${mod}`;
        badges.appendChild(mp);
      }
      top.appendChild(badges);
      if (play.stars) {
        const st = document.createElement('span');
        st.className = 'play-stars';
        st.textContent = `${Number(play.stars).toFixed(2)}★`;
        top.appendChild(st);
      }

      const bottom = document.createElement('div');
      bottom.className = 'play-bottom';
      const meta = document.createElement('div');
      meta.className = 'play-meta';
      const title = document.createElement('div');
      title.className = 'play-title';
      title.textContent = play.title || `Beatmap #${play.beatmapId}`;
      const diff = document.createElement('div');
      diff.className = 'play-diff';
      diff.textContent = [play.artist, play.version ? `[${play.version}]` : ''].filter(Boolean).join(' · ');
      meta.append(title, diff);

      const pp = document.createElement('strong');
      pp.className = 'play-pp';
      pp.textContent = `${Math.round(Number(play.pp) || 0)}pp`;

      bottom.append(meta, pp);
      card.append(top, bottom);
      grid.appendChild(card);
    }
  }

  function getGameBuckets() {
    const counts = new Map();
    for (const m of State.memories) {
      const name = String(m.game || 'Other').trim() || 'Other';
      counts.set(name, (counts.get(name) || 0) + 1);
    }
    const base = ['osu!', 'Liên Quân Mobile'];
    const extras = [...counts.keys()].filter((k) => !base.includes(k)).sort();
    return [...base, ...extras].map((name) => ({
      name,
      count: counts.get(name) || 0,
    }));
  }

  function renderGameTabs() {
    const bar = $('game-filter-tabs');
    if (!bar) return;
    bar.textContent = '';
    const buckets = getGameBuckets();

    const makeTab = (id, label, count) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `filter-tab${State.activeGameFilter === id ? ' active' : ''}`;
      btn.setAttribute('role', 'tab');
      btn.textContent = label;
      if (typeof count === 'number') {
        const sp = document.createElement('span');
        sp.className = 'f-count';
        sp.textContent = String(count);
        btn.appendChild(sp);
      }
      btn.addEventListener('click', () => {
        State.activeGameFilter = id;
        renderGameTabs();
        renderMemories();
      });
      return btn;
    };

    bar.appendChild(makeTab('__all__', t('allGames'), State.memories.length));
    for (const b of buckets) {
      const cnt = b.name === 'osu!' && State.osu ? Math.max(b.count, (State.osu.topPlays || []).length) : b.count;
      bar.appendChild(makeTab(b.name, b.name, cnt));
    }
  }

  function renderMemories() {
    const osuPanel = $('osu-panel');
    const memPanel = $('memories-panel');
    const filter = State.activeGameFilter;
    if (osuPanel) osuPanel.hidden = !(filter === '__all__' || filter === 'osu!');

    const items = filter === '__all__'
      ? State.memories
      : State.memories.filter((m) => String(m.game || '').trim() === filter);

    const heading = $('memories-heading');
    if (heading) {
      heading.textContent = filter === '__all__' ? t('memoriesHeading') : `${filter}`;
    }
    const countEl = $('memories-count');
    if (countEl) {
      countEl.textContent = State.lang === 'vi' ? `${items.length} mục` : `${items.length} items`;
    }

    const aovChip = $('aov-ign-chip');
    if (aovChip && State.profile.aovIgn) {
      aovChip.hidden = !(filter === '__all__' || filter === 'Liên Quân Mobile');
    }

    const grid = $('memories-grid');
    if (!grid) return;
    grid.textContent = '';

    if (!items.length) {
      if (filter === 'osu!' && State.osu && (State.osu.topPlays || []).length) {
        if (memPanel) memPanel.hidden = !State.isOwner;
      } else if (memPanel) {
        memPanel.hidden = false;
      }
      const empty = document.createElement('div');
      empty.className = 'empty-memories';
      const msg = document.createElement('span');
      msg.textContent = State.isOwner ? t('emptyOwner') : t('emptyPublic');
      empty.appendChild(msg);
      if (State.isOwner) {
        const addBtn = document.createElement('button');
        addBtn.type = 'button';
        addBtn.className = 'btn-lime btn-xs';
        addBtn.textContent = `+ ${t('postMemoryBtn')}`;
        addBtn.addEventListener('click', () => openMemoryModal(null, filter !== '__all__' ? filter : 'Liên Quân Mobile'));
        empty.appendChild(addBtn);
      }
      grid.appendChild(empty);
      return;
    }

    if (memPanel) memPanel.hidden = false;
    for (const item of items) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'memory-card';

      const cover = document.createElement('div');
      cover.className = 'memory-cover';
      const img = document.createElement('img');
      img.src = item.imageData;
      img.alt = item.title || item.game || 'Game memory';
      img.loading = 'lazy';
      const tag = document.createElement('span');
      tag.className = 'game-tag';
      tag.textContent = item.game || 'Game';
      cover.append(img, tag);

      const body = document.createElement('div');
      body.className = 'memory-body';
      const row = document.createElement('div');
      row.className = 'memory-title-row';
      const title = document.createElement('strong');
      title.textContent = item.title;
      row.appendChild(title);
      if (item.badge) {
        const bd = document.createElement('span');
        bd.className = 'memory-badge';
        bd.textContent = item.badge;
        row.appendChild(bd);
      }
      body.appendChild(row);
      if (item.caption) {
        const cap = document.createElement('p');
        cap.className = 'memory-caption';
        cap.textContent = item.caption;
        body.appendChild(cap);
      }
      card.append(cover, body);
      card.addEventListener('click', () => openLightbox(item));
      grid.appendChild(card);
    }
  }

  function openModal(id) {
    const el = $(id);
    if (el) el.hidden = false;
  }

  function closeModal(id) {
    const el = $(id);
    if (el) el.hidden = true;
  }

  function openLightbox(item) {
    State.activeLightboxItem = item;
    $('lb-game').textContent = item.game || 'Game';
    $('lb-title').textContent = item.title || '';
    $('lb-img').src = item.imageData;
    $('lb-img').alt = item.title || '';
    const bd = $('lb-badge');
    if (item.badge) {
      bd.textContent = item.badge;
      bd.hidden = false;
    } else {
      bd.hidden = true;
    }
    $('lb-date').textContent = fmtDateShort(item.createdAt);
    const cap = $('lb-caption');
    if (item.caption) {
      cap.textContent = item.caption;
      cap.hidden = false;
    } else {
      cap.hidden = true;
    }
    const lnk = $('lb-link');
    if (item.linkUrl) {
      lnk.href = item.linkUrl;
      lnk.hidden = false;
    } else {
      lnk.hidden = true;
    }
    $('lb-edit-btn').hidden = !State.isOwner;
    $('lb-delete-btn').hidden = !State.isOwner;
    openModal('lightbox-modal');
  }

  function openProfileModal() {
    const p = State.profile;
    $('pf-name').value = p.displayName || 'gkiet';
    $('pf-age').value = p.age || '';
    $('pf-school-en').value = p.schoolEn || '';
    $('pf-school-vi').value = p.schoolVi || '';
    $('pf-github').value = p.githubUrl || '';
    $('pf-telegram').value = p.telegramUrl || '';
    $('pf-osu').value = p.osuUserId || '30514999';
    $('pf-aov').value = p.aovIgn || '';
    $('pf-bio-en').value = p.bioEn || '';
    $('pf-bio-vi').value = p.bioVi || '';
    $('profile-error').hidden = true;
    openModal('profile-modal');
  }

  function openMemoryModal(item = null, presetGame = 'Liên Quân Mobile') {
    State.editingMemoryId = item ? item.id : '';
    State.pendingImageDataUrl = '';
    $('memory-modal-title').textContent = item
      ? (State.lang === 'vi' ? 'Sửa kỷ niệm' : 'Edit memory')
      : t('postMemoryBtn');
    $('mem-id').value = item ? item.id : '';
    $('mem-game').value = item ? (item.game || '') : presetGame;
    $('mem-title').value = item ? (item.title || '') : '';
    $('mem-badge').value = item ? (item.badge || '') : '';
    $('mem-caption').value = item ? (item.caption || '') : '';
    $('mem-link').value = item ? (item.linkUrl || '') : '';
    $('memory-error').hidden = true;
    $('mem-detect-status').hidden = true;
    const prev = $('mem-preview-img');
    const copy = $('mem-upload-copy');
    if (item && item.imageData) {
      prev.src = item.imageData;
      prev.hidden = false;
      copy.hidden = true;
    } else {
      prev.hidden = true;
      prev.src = '';
      copy.hidden = false;
    }
    openModal('memory-modal');
  }

  function compressScreenshot(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read file.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Unsupported image format.'));
        img.onload = () => {
          const maxSide = 1600;
          let w = img.naturalWidth || img.width;
          let h = img.naturalHeight || img.height;
          if (Math.max(w, h) > maxSide) {
            const r = maxSide / Math.max(w, h);
            w = Math.round(w * r);
            h = Math.round(h * r);
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          let out = canvas.toDataURL('image/webp', 0.85);
          if (!out.startsWith('data:image/webp')) {
            out = canvas.toDataURL('image/jpeg', 0.85);
          }
          if (out.length > 1250000) {
            out = canvas.toDataURL('image/jpeg', 0.72);
          }
          resolve(out);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function apiJson(path, options = {}, keyOverride = '') {
    const headers = {
      ...(options.body ? { 'content-type': 'application/json' } : {}),
      ...(keyOverride || State.syncKey ? { authorization: `Bearer ${keyOverride || State.syncKey}` } : {}),
    };
    const res = await fetch(path, {
      method: options.method || 'GET',
      cache: 'no-store',
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  }

  async function verifyOwnerKey(key, silent = false) {
    try {
      const res = await fetch('/api/state?persona=sora', {
        cache: 'no-store',
        headers: { authorization: `Bearer ${key}` },
      });
      if (!res.ok) throw new Error(res.status === 401 ? 'Sync Key is invalid.' : `HTTP ${res.status}`);
      State.syncKey = key;
      State.isOwner = true;
      localStorage.setItem(KEY_STORAGE, key);
      applyOwnerUi();
      return true;
    } catch (err) {
      if (!silent) throw err;
      return false;
    }
  }

  async function loadPortfolio() {
    try {
      const data = await apiJson('/api/public/portfolio');
      if (data.profile) State.profile = { ...State.profile, ...data.profile };
      if (Array.isArray(data.memories)) State.memories = data.memories;
      renderProfile();
      renderGameTabs();
      renderMemories();
    } catch (_e) {}
  }

  async function loadOsu(forceRefresh = false) {
    try {
      const url = forceRefresh ? '/api/public/osu?refresh=1' : '/api/public/osu';
      const data = await apiJson(url);
      if (data.osu) {
        State.osu = data.osu;
        renderOsu();
        renderGameTabs();
      }
    } catch (_e) {}
  }

  function setupScrollEffects() {
    const root = document.documentElement;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const bar = $('scroll-progress');
    const links = [...document.querySelectorAll('.nav-links a[href^="#"]')];
    const secs = links.map((a) => document.querySelector(a.getAttribute('href'))).filter(Boolean);

    if (!reduced && 'IntersectionObserver' in window) {
      root.classList.add('js-reveal');
      const obs = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('in-view');
          obs.unobserve(entry.target);
        });
      }, { threshold: 0.1, rootMargin: '0px 0px -4% 0px' });
      document.querySelectorAll('[data-reveal]').forEach((el) => obs.observe(el));
    }

    let rafPending = false;
    const tick = () => {
      rafPending = false;
      const top = window.scrollY || document.documentElement.scrollTop || 0;
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      if (bar) bar.style.transform = `scaleX(${Math.min(1, Math.max(0, top / max)).toFixed(4)})`;
      if (!reduced) root.style.setProperty('--hero-shift', `${Math.min(44, top * 0.08).toFixed(1)}px`);
      if (secs.length) {
        let cur = secs[0].id;
        const cut = window.innerHeight * 0.35;
        for (const s of secs) {
          if (s.getBoundingClientRect().top <= cut) cur = s.id;
        }
        links.forEach((a) => a.classList.toggle('active', a.getAttribute('href') === `#${cur}`));
      }
    };
    window.addEventListener('scroll', () => {
      if (rafPending) return;
      rafPending = true;
      requestAnimationFrame(tick);
    }, { passive: true });
    tick();
  }

  function bindEvents() {
    $('btn-lang-toggle').addEventListener('click', () => {
      State.lang = State.lang === 'en' ? 'vi' : 'en';
      localStorage.setItem(LANG_STORAGE, State.lang);
      applyLanguage();
    });

    $('btn-owner-toggle').addEventListener('click', () => openModal('owner-modal'));
    $('owner-open-profile-btn').addEventListener('click', () => {
      closeModal('owner-modal');
      openProfileModal();
    });
    $('owner-open-memory-btn').addEventListener('click', () => {
      closeModal('owner-modal');
      openMemoryModal();
    });
    $('btn-edit-profile').addEventListener('click', openProfileModal);
    $('btn-age-hint').addEventListener('click', openProfileModal);
    $('btn-telegram-hint').addEventListener('click', openProfileModal);
    $('btn-add-memory').addEventListener('click', () => openMemoryModal(null, State.activeGameFilter !== '__all__' ? State.activeGameFilter : 'Liên Quân Mobile'));

    $('owner-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const key = ($('owner-key-input').value || '').trim();
      const errEl = $('owner-error');
      errEl.hidden = true;
      $('owner-submit-btn').disabled = true;
      try {
        await verifyOwnerKey(key, false);
        $('owner-key-input').value = '';
        showToast(State.lang === 'vi' ? 'Đã bật chế độ Chủ nhà.' : 'Owner Mode unlocked.');
      } catch (err) {
        errEl.textContent = err.message || 'Invalid Sync Key.';
        errEl.hidden = false;
      } finally {
        $('owner-submit-btn').disabled = false;
      }
    });

    $('owner-lock-btn').addEventListener('click', () => {
      State.isOwner = false;
      State.syncKey = '';
      localStorage.removeItem(KEY_STORAGE);
      applyOwnerUi();
      closeModal('owner-modal');
      showToast(State.lang === 'vi' ? 'Đã khóa chế độ Chủ nhà.' : 'Owner Mode locked.');
    });

    $('profile-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = $('profile-error');
      errEl.hidden = true;
      $('profile-save-btn').disabled = true;
      try {
        const res = await apiJson('/api/public/profile', {
          method: 'POST',
          body: {
            displayName: $('pf-name').value.trim(),
            age: $('pf-age').value.trim(),
            schoolEn: $('pf-school-en').value.trim(),
            schoolVi: $('pf-school-vi').value.trim(),
            githubUrl: $('pf-github').value.trim(),
            telegramUrl: $('pf-telegram').value.trim(),
            osuUserId: $('pf-osu').value.trim(),
            aovIgn: $('pf-aov').value.trim(),
            bioEn: $('pf-bio-en').value.trim(),
            bioVi: $('pf-bio-vi').value.trim(),
          },
        });
        if (res.profile) State.profile = res.profile;
        renderProfile();
        closeModal('profile-modal');
        showToast(State.lang === 'vi' ? 'Đã cập nhật hồ sơ.' : 'Profile saved.');
        loadOsu(true);
      } catch (err) {
        errEl.textContent = err.message || 'Could not save profile.';
        errEl.hidden = false;
      } finally {
        $('profile-save-btn').disabled = false;
      }
    });

    $('mem-file-input').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      const errEl = $('memory-error');
      errEl.hidden = true;
      try {
        const dataUrl = await compressScreenshot(file);
        State.pendingImageDataUrl = dataUrl;
        $('mem-preview-img').src = dataUrl;
        $('mem-preview-img').hidden = false;
        $('mem-upload-copy').hidden = true;

        const st = $('mem-detect-status');
        st.textContent = t('detecting');
        st.hidden = false;
        try {
          const det = await apiJson('/api/public/detect-game', {
            method: 'POST',
            body: { imageDataUrl: dataUrl },
          });
          if (det.game) {
            $('mem-game').value = det.game;
            st.textContent = `${t('detectedPrefix')} ${det.game}`;
          }
          if (!$('mem-title').value.trim() && det.suggestedTitle) {
            $('mem-title').value = det.suggestedTitle;
          }
          if (!$('mem-badge').value.trim() && det.suggestedBadge) {
            $('mem-badge').value = det.suggestedBadge;
          }
        } catch (_detErr) {
          st.hidden = true;
        }
      } catch (err) {
        errEl.textContent = err.message || 'Could not load screenshot.';
        errEl.hidden = false;
      }
    });

    document.querySelectorAll('#mem-game-chips .mini-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        $('mem-game').value = chip.dataset.game || '';
      });
    });

    $('memory-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = $('memory-error');
      errEl.hidden = true;
      if (!State.editingMemoryId && !State.pendingImageDataUrl) {
        errEl.textContent = State.lang === 'vi' ? 'Vui lòng chọn 1 tấm ảnh chụp màn hình.' : 'Please choose a screenshot.';
        errEl.hidden = false;
        return;
      }
      $('memory-save-btn').disabled = true;
      try {
        const body = {
          id: State.editingMemoryId || undefined,
          game: $('mem-game').value.trim(),
          title: $('mem-title').value.trim(),
          badge: $('mem-badge').value.trim(),
          caption: $('mem-caption').value.trim(),
          linkUrl: $('mem-link').value.trim(),
        };
        if (State.pendingImageDataUrl) body.imageDataUrl = State.pendingImageDataUrl;
        const res = await apiJson('/api/public/memories', { method: 'POST', body });
        if (Array.isArray(res.memories)) State.memories = res.memories;
        renderGameTabs();
        renderMemories();
        closeModal('memory-modal');
        showToast(State.lang === 'vi' ? 'Đã đăng kỷ niệm game.' : 'Memory published.');
      } catch (err) {
        errEl.textContent = err.message || 'Could not save memory.';
        errEl.hidden = false;
      } finally {
        $('memory-save-btn').disabled = false;
      }
    });

    $('lb-edit-btn').addEventListener('click', () => {
      const item = State.activeLightboxItem;
      closeModal('lightbox-modal');
      if (item) openMemoryModal(item);
    });

    $('lb-delete-btn').addEventListener('click', async () => {
      const item = State.activeLightboxItem;
      if (!item) return;
      try {
        await apiJson('/api/public/memories/delete', { method: 'POST', body: { id: item.id } });
        State.memories = State.memories.filter((m) => m.id !== item.id);
        closeModal('lightbox-modal');
        renderGameTabs();
        renderMemories();
        showToast(State.lang === 'vi' ? 'Đã xóa kỷ niệm.' : 'Memory deleted.');
      } catch (err) {
        showToast(err.message || 'Delete failed.');
      }
    });

    $('btn-refresh-osu').addEventListener('click', async () => {
      const btn = $('btn-refresh-osu');
      btn.disabled = true;
      await loadOsu(true);
      btn.disabled = false;
      showToast(State.lang === 'vi' ? 'Đã làm mới chỉ số osu!.' : 'osu! stats refreshed.');
    });

    $('health-check-btn').addEventListener('click', async () => {
      const btn = $('health-check-btn');
      const st = $('health-check-status');
      const dot = $('nav-live-dot');
      btn.disabled = true;
      st.textContent = 'pinging...';
      try {
        const start = performance.now();
        const res = await fetch('/health?format=json', { cache: 'no-store' });
        const data = await res.json();
        const ms = Math.max(1, Math.round(performance.now() - start));
        const ok = Boolean(data && data.ok);
        st.textContent = ok ? `online · ${ms}ms` : 'offline';
        if (dot) dot.classList.toggle('offline', !ok);
      } catch {
        st.textContent = 'unreachable';
        if (dot) dot.classList.add('offline');
      } finally {
        btn.disabled = false;
      }
    });

    document.querySelectorAll('.modal-close').forEach((btn) => {
      btn.addEventListener('click', () => closeModal(btn.dataset.close));
    });
    document.querySelectorAll('.modal-overlay').forEach((overlay) => {
      overlay.addEventListener('click', (e) => {
        if (e.target === overlay) overlay.hidden = true;
      });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        document.querySelectorAll('.modal-overlay').forEach((el) => { el.hidden = true; });
      }
    });
  }

  function boot() {
    try {
      const savedLang = localStorage.getItem(LANG_STORAGE);
      if (savedLang === 'vi' || savedLang === 'en') State.lang = savedLang;
      const savedKey = localStorage.getItem(KEY_STORAGE) || '';
      if (savedKey) verifyOwnerKey(savedKey, true);
    } catch (_e) {}

    applyLanguage();
    applyOwnerUi();
    bindEvents();
    setupScrollEffects();
    loadPortfolio();
    loadOsu(false);
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
