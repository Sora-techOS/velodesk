'use strict';

(() => {
  const LANG_STORAGE = 'gkiet_lang';
  const KEY_STORAGE = 'vd_pwa_sync_key';
  const PAGE_SIZE = 24;

  const VELODESK_PREVIEWS = {
    calendar: {
      title: 'VeloDesk · Calendar',
      badge: 'Week · Synced',
      rows: [
        { on: true, name: 'IT001 · Exam Countdown Radar', meta: '09:30' },
        { on: false, name: 'UIT .ics Timetable Import', meta: 'Auto' },
        { on: true, name: 'All-Day Milestones Strip', meta: 'Sync' },
        { on: false, name: '30-min Cloud Reminders', meta: '24/7' },
      ],
    },
    lyrics: {
      title: 'VeloDesk · Music Stage',
      badge: 'Spotify SMTC',
      rows: [
        { on: true, name: '3-Line Trio Synced Lyrics', meta: 'Live' },
        { on: true, name: 'Custom Video / Anime BG', meta: '60 FPS' },
        { on: false, name: 'LRCLIB + Custom .lrc Drop', meta: 'Cached' },
        { on: false, name: 'Optional Web Now Playing', meta: 'Opt-in' },
      ],
    },
    katex: {
      title: 'VeloDesk · Exercise Bank',
      badge: 'Offline KaTeX',
      rows: [
        { on: true, name: 'Subject → Chapter → Exercise', meta: '3-Tier' },
        { on: false, name: 'Instant LaTeX Math Render', meta: 'Local' },
        { on: true, name: 'Photo OCR Homework Capture', meta: 'Workers AI' },
        { on: false, name: 'Encrypted D1 Sync', meta: 'AES-GCM' },
      ],
    },
    pwa: {
      title: 'Ayaka · Mobile PWA',
      badge: 'Android / iOS',
      rows: [
        { on: true, name: 'Obsidian Tech Standalone UI', meta: '/app' },
        { on: true, name: 'VAPID Web Push Reminders', meta: 'Native' },
        { on: false, name: '24/7 Cloud HD Upscaler', meta: '2x / 4x' },
        { on: false, name: '7-Day Separate AI Memory', meta: 'Ayaka' },
      ],
    },
  };

  const I18N = {
    en: {
      navIntro: 'Intro',
      navAbout: 'About',
      ownerBtn: 'Sign in',
      ownerActive: 'Owner',
      listeningTo: 'Listening',
      shareBtn: 'Share',
      shareCopied: 'Profile URL copied.',
      addAge: '+ Add age',
      addDiscord: '+ Discord',
      addTelegram: '+ Telegram',
      editProfile: 'Edit intro',
      veloKind: 'Desktop & Cloud Ecosystem · Tauri v2 + Rust',
      veloDesc: 'Personalized study planner, native Spotify lyrics stage, offline KaTeX exercise bank, and 24/7 cloud assistant synced between Windows and Android.',
      downloadBtn: 'Download .exe',
      androidApkBtn: 'Android .apk',
      mobilePwaBtn: 'Mobile PWA',
      moreProjectsHeading: 'More projects',
      addProjectBtn: '+ Add project',
      specHeading: 'In every build',
      spec1Title: '4.5 MB Rust Core',
      spec1Desc: 'Native Tauri v2 installer, tray mode, signed auto-updater, and zero bloat.',
      spec2Title: 'Sora Cloud 24/7',
      spec2Desc: 'Encrypted AES-GCM D1 sync, exam OCR, and 30-min reminders while PC is off.',
      spec3Title: 'Ayaka Mobile PWA',
      spec3Desc: 'Obsidian Tech Android web app with VAPID Web Push and separate 7-day memory.',
      spec4Title: 'ZeroGPU Upscaler',
      spec4Desc: 'Cloud 2x/4x UltraMix & Nature enhancement with live 60 FPS before/after blend.',
      gamesHeading: 'About me · Games',
      editAboutBtn: '✎ Edit intro',
      addAboutHint: '+ Write your About me intro',
      addOsuBioHint: '+ Write osu! intro',
      addAovBioHint: '+ Write Liên Quân intro',
      addGameCardBtn: '+ Add game',
      osuTrendLabel: 'RANK TREND',
      profileBioHint: 'Write freely in either box — if only one is filled, it shows across both EN/VI. Leave any optional field blank to hide it.',
      uploadAvatarBtn: 'Upload avatar',
      resetAvatarBtn: 'Use osu! avatar',
      themeAccentLabel: 'Accent theme',
      aboutModalTitle: 'About me intro',
      aboutBioLabel: 'Intro text (leave blank to hide)',
      aovModalTitle: 'Customize Liên Quân card',
      osuModalTitle: 'Customize osu! card',
      cgModalTitle: 'Game card',
      projModalTitle: 'Project card',
      cardTitleLabel: 'Card title',
      cardKickerLabel: 'Top subtitle (optional)',
      cardColorLabel: 'Glow accent color',
      cardBioLabel: 'Your intro / description',
      cardTagsLabel: 'Tags (comma-separated, shown exactly as typed)',
      cardFooterLabel: 'Footer note (optional)',
      pinMemoryLabel: 'Pin to top of gallery',
      pinBtn: 'Pin',
      unpinBtn: 'Unpin',
      pinnedTag: 'Pinned',
      loadMoreBtn: 'Load more',
      exportBackupBtn: 'Export backup (.json)',
      deleteBtn: 'Delete',
      cancelBtn: 'Cancel',
      saveBtn: 'Save',
      aovSettingsTip: 'Customize Liên Quân card',
      osuSettingsTip: 'Customize osu! card',
      unlockToEditAov: 'Unlock Owner Mode to customize the Liên Quân card.',
      unlockToEditOsu: 'Unlock Owner Mode to customize the osu! card.',
      unlockToEditAbout: 'Unlock Owner Mode to edit About me.',
      unlockToEditGame: 'Unlock Owner Mode to edit this game card.',
      unlockToEditProj: 'Unlock Owner Mode to edit this project.',
      postMemoryBtn: '+ Post memory',
      refreshBtn: 'Refresh',
      viewGalleryBtn: 'View gallery',
      topPlaysLabel: 'TOP PP PLAYS',
      memoriesHeading: 'GAME MEMORIES & PROFILES',
      allGames: 'All',
      ownerModalTitle: 'Owner Mode',
      ownerModalNote: 'Enter your VeloDesk Cloud Sync Key to edit your profile, customize cards, refresh osu!, and upload game memories.',
      unlockBtn: 'Unlock Owner Mode',
      ownerActiveNote: 'Owner Mode is active on this browser. Edit your intro, upload screenshots, export a backup, or lock when done.',
      lockBtn: 'Lock Owner Mode',
      pickShotLabel: 'Drop, paste (Ctrl+V), or choose a screenshot',
      pickShotHint: 'AI detects the game automatically & compresses to crisp WebP',
      ageUnit: 'y/o',
      emptyPublic: 'No screenshots posted in this game tab yet.',
      emptyOwner: 'Upload or paste (Ctrl+V) your first screenshot — AI will detect the game automatically.',
      detecting: 'AI is detecting the game...',
      detectedPrefix: 'Detected:',
      copiedDiscord: 'Copied Discord:',
      cropBtn: '✂ Crop',
      resetCropBtn: '↺ Original',
      changeImgBtn: 'Change image',
      cropModalTitle: 'Crop screenshot',
      cropCardRatio: '16:10 · Card',
      cropFreeRatio: 'Free',
      cropSelectAllBtn: 'Full',
      cropApplyBtn: 'Apply crop',
      cropSaveDirectBtn: 'Save crop',
      copyMemLinkBtn: 'Copy link',
      memLinkCopied: 'Memory link copied!',
      guestbookHeading: 'GUESTBOOK',
      guestbookSendBtn: 'Send',
      guestbookEmpty: 'Be the first to leave a short note!',
      guestbookSent: 'Note posted!',
      guestbookNickPh: 'Nickname',
      guestbookMsgPh: 'Leave a short 1-line note...',
      footerTag: 'Built with Rust, Tauri v2 & Cloudflare Workers. Hosting VeloDesk, Ayaka PWA, and Sora 24/7.',
      footerCol1: 'Site',
      footerCol2: 'Apps',
      footerCol3: 'Social',
    },
    vi: {
      navIntro: 'Giới thiệu',
      navAbout: 'About me',
      ownerBtn: 'Chủ nhà',
      ownerActive: 'Chủ nhà ✓',
      listeningTo: 'Đang nghe',
      shareBtn: 'Chia sẻ',
      shareCopied: 'Đã sao chép link trang cá nhân.',
      addAge: '+ Thêm tuổi',
      addDiscord: '+ Discord',
      addTelegram: '+ Telegram',
      editProfile: 'Sửa giới thiệu',
      veloKind: 'Hệ sinh thái Desktop & Cloud · Tauri v2 + Rust',
      veloDesc: 'Ứng dụng lịch học cá nhân, màn hình lyrics Spotify nền động, kho bài tập KaTeX offline và trợ lý 24/7 đồng bộ giữa Windows & Android.',
      downloadBtn: 'Tải về .exe',
      androidApkBtn: 'Tải Android .apk',
      mobilePwaBtn: 'Bản Mobile PWA',
      moreProjectsHeading: 'Dự án khác',
      addProjectBtn: '+ Thêm dự án',
      specHeading: 'Có sẵn trong từng bản dựng',
      spec1Title: 'Lõi Rust 4.5 MB',
      spec1Desc: 'Bộ cài Tauri v2 gốc, khay hệ thống, tự cập nhật ký số và cực kỳ nhẹ RAM.',
      spec2Title: 'Sora Cloud 24/7',
      spec2Desc: 'Đồng bộ mã hóa AES-GCM trên D1, quét ảnh lịch thi & nhắc lịch khi tắt PC.',
      spec3Title: 'Ayaka Mobile PWA',
      spec3Desc: 'Web app Android tông Obsidian Tech kèm thông báo nền Web Push và mạch nhớ riêng.',
      spec4Title: 'ZeroGPU Upscaler',
      spec4Desc: 'Làm nét ảnh Cloud 2x/4x UltraMix & Nature, kéo so sánh trực tiếp 60 FPS.',
      gamesHeading: 'About me · Game',
      editAboutBtn: '✎ Sửa giới thiệu',
      addAboutHint: '+ Tự viết lời giới thiệu About me',
      addOsuBioHint: '+ Tự viết giới thiệu osu!',
      addAovBioHint: '+ Tự viết giới thiệu Liên Quân',
      addGameCardBtn: '+ Thêm game',
      osuTrendLabel: 'BIỂU ĐỒ RANK',
      profileBioHint: 'Viết tự do ở 1 trong 2 ô — nếu chỉ điền 1 ô sẽ tự hiện cho cả EN/VI. Để trống ô nào thì sẽ ẩn ô đó.',
      uploadAvatarBtn: 'Tải avatar mới',
      resetAvatarBtn: 'Dùng avatar osu!',
      themeAccentLabel: 'Tông màu nhấn',
      aboutModalTitle: 'Lời giới thiệu About me',
      aboutBioLabel: 'Nội dung tự viết (để trống để ẩn)',
      aovModalTitle: 'Tùy chỉnh thẻ Liên Quân',
      osuModalTitle: 'Tùy chỉnh thẻ osu!',
      cgModalTitle: 'Thẻ game tùy chỉnh',
      projModalTitle: 'Thẻ dự án',
      cardTitleLabel: 'Tiêu đề thẻ',
      cardKickerLabel: 'Dòng phụ góc trên (tùy chọn)',
      cardColorLabel: 'Màu viền phát sáng',
      cardBioLabel: 'Giới thiệu / mô tả tự viết',
      cardTagsLabel: 'Thẻ tag (cách nhau bằng dấu phẩy, giữ nguyên chữ bạn gõ)',
      cardFooterLabel: 'Ghi chú góc dưới trái (tùy chọn)',
      pinMemoryLabel: 'Ghim lên đầu bộ sưu tập',
      pinBtn: 'Ghim đầu',
      unpinBtn: 'Bỏ ghim',
      pinnedTag: 'Đã ghim',
      loadMoreBtn: 'Xem thêm ảnh',
      exportBackupBtn: 'Xuất bản sao lưu (.json)',
      deleteBtn: 'Xóa',
      cancelBtn: 'Hủy',
      saveBtn: 'Lưu',
      aovSettingsTip: 'Tùy chỉnh thẻ Liên Quân',
      osuSettingsTip: 'Tùy chỉnh thẻ osu!',
      unlockToEditAov: 'Mở khóa Chủ nhà để chỉnh sửa thẻ Liên Quân.',
      unlockToEditOsu: 'Mở khóa Chủ nhà để chỉnh sửa thẻ osu!.',
      unlockToEditAbout: 'Mở khóa Chủ nhà để sửa giới thiệu About me.',
      unlockToEditGame: 'Mở khóa Chủ nhà để sửa thẻ game này.',
      unlockToEditProj: 'Mở khóa Chủ nhà để sửa thẻ dự án này.',
      postMemoryBtn: '+ Đăng kỷ niệm',
      refreshBtn: 'Làm mới',
      viewGalleryBtn: 'Xem ảnh',
      topPlaysLabel: 'TOP PP PLAYS',
      memoriesHeading: 'KỶ NIỆM & ẢNH PROFILE GAME',
      allGames: 'Tất cả',
      ownerModalTitle: 'Chế độ Chủ nhà',
      ownerModalNote: 'Nhập Cloud Sync Key của VeloDesk để sửa hồ sơ, tùy chỉnh thẻ game, làm mới osu! và đăng ảnh kỷ niệm.',
      unlockBtn: 'Mở khóa Chủ nhà',
      ownerActiveNote: 'Đang bật chế độ Chủ nhà trên trình duyệt này. Bạn có thể sửa hồ sơ, thêm thẻ game, xuất backup hoặc khóa lại.',
      lockBtn: 'Khóa lại',
      pickShotLabel: 'Kéo thả, dán (Ctrl+V) hoặc bấm chọn ảnh game',
      pickShotHint: 'AI tự nhận diện game & nén gọn chuẩn WebP sắc nét',
      ageUnit: 'tuổi',
      emptyPublic: 'Chưa có ảnh kỷ niệm nào trong mục game này.',
      emptyOwner: 'Tải lên hoặc dán (Ctrl+V) tấm ảnh đầu tiên — AI sẽ tự nhận diện tên game cho bạn.',
      detecting: 'AI đang nhận diện game...',
      detectedPrefix: 'Đã nhận diện:',
      copiedDiscord: 'Đã sao chép Discord:',
      cropBtn: '✂ Cắt ảnh',
      resetCropBtn: '↺ Ảnh gốc',
      changeImgBtn: 'Đổi ảnh',
      cropModalTitle: 'Cắt khung ảnh',
      cropCardRatio: '16:10 · Khít thẻ',
      cropFreeRatio: 'Tự do',
      cropSelectAllBtn: 'Full ảnh',
      cropApplyBtn: 'Áp dụng cắt',
      cropSaveDirectBtn: 'Lưu ảnh đã cắt',
      copyMemLinkBtn: 'Copy link',
      memLinkCopied: 'Đã sao chép link kỷ niệm!',
      guestbookHeading: 'SỔ LƯU BÚT',
      guestbookSendBtn: 'Gửi',
      guestbookEmpty: 'Chưa có lời nhắn nào — để lại dòng đầu tiên nha!',
      guestbookSent: 'Đã gửi lời nhắn!',
      guestbookNickPh: 'Tên của bạn',
      guestbookMsgPh: 'Để lại 1 dòng lời nhắn ngắn...',
      footerTag: 'Xây bằng Rust, Tauri v2 & Cloudflare Workers. Vận hành VeloDesk, Ayaka PWA và Sora 24/7.',
      footerCol1: 'Trang',
      footerCol2: 'Ứng dụng',
      footerCol3: 'Liên hệ',
    },
  };

  const State = {
    lang: 'en',
    syncKey: '',
    isOwner: false,
    activeGameFilter: '__all__',
    selectedThemeDraft: 'lavender',
    selectedGameColor: '#5cc8ff',
    selectedProjColor: '#a48dff',
    profile: {
      displayName: 'gkiet',
      schoolEn: '',
      schoolVi: '',
      age: '',
      bioEn: '',
      bioVi: '',
      aboutBio: '',
      githubUrl: 'https://github.com/Sora-techOS',
      discord: '',
      telegramUrl: '',
      osuUserId: '30514999',
      osuKicker: '',
      osuBio: '',
      osuTags: [],
      aovKicker: '',
      aovTitle: 'Liên Quân',
      aovBio: '',
      aovTags: [],
      aovFooter: '',
      aovIgn: '',
      themeAccent: 'lavender',
      customAvatar: false,
      avatarVersion: 0,
      customGames: [],
      customProjects: [],
      avatarUrl: 'https://a.ppy.sh/30514999',
    },
    memories: [],
    totalMemories: 0,
    hasMoreMemories: false,
    gameCounts: {},
    osu: null,
    release: null,
    nowPlaying: null,
    guestbook: [],
    deepMemory: null,
    myReactions: {},
    pendingImageDataUrl: '',
    originalImageSource: '',
    isImageCropped: false,
    editingMemoryId: '',
    activeLightboxList: [],
    activeLightboxIndex: -1,
    activeLightboxItem: null,
    previewAudio: null,
    previewPlayBtn: null,
    previewUrl: '',
  };

  const $ = (id) => document.getElementById(id);
  let toastTimer = null;

  function t(key) {
    return (I18N[State.lang] && I18N[State.lang][key]) || I18N.en[key] || key;
  }

  function showToast(msg, ms = 2600) {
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

  function memImgSrc(item) {
    return (item && (item.imageUrl || item.imageData)) || '';
  }

  function applyThemeAccent(theme) {
    const valid = ['lavender', 'sakura', 'amber', 'ice', 'mono'];
    const name = valid.includes(theme) ? theme : 'lavender';
    if (name === 'lavender') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', name);
  }

  function applyLanguage() {
    document.documentElement.lang = State.lang;
    const btn = $('btn-lang-toggle');
    if (btn) btn.textContent = State.lang.toUpperCase();
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key === 'ownerBtn') el.textContent = State.isOwner ? t('ownerActive') : t('ownerBtn');
      else el.textContent = t(key);
    });
    const gbNick = $('gb-nickname');
    const gbMsg = $('gb-message');
    if (gbNick) gbNick.placeholder = t('guestbookNickPh');
    if (gbMsg) gbMsg.placeholder = t('guestbookMsgPh');
    renderProfile();
    renderRelease();
    renderGameTabs();
    renderMemories();
    renderGuestbook();
  }

  function applyOwnerUi() {
    document.body.classList.toggle('is-owner', State.isOwner);
    document.querySelectorAll('.owner-only').forEach((el) => {
      el.hidden = !State.isOwner;
    });
    const label = $('owner-btn-label');
    if (label) label.textContent = State.isOwner ? t('ownerActive') : t('ownerBtn');
    const locked = $('owner-locked-view');
    const unlocked = $('owner-unlocked-view');
    if (locked) locked.hidden = State.isOwner;
    if (unlocked) unlocked.hidden = !State.isOwner;
    renderProfile();
    renderMemories();
    renderGuestbook();
  }

  function renderNowPlaying() {
    const pill = $('now-playing-pill');
    if (!pill) return;
    const np = State.nowPlaying;
    const lbl = $('np-label');
    const trk = $('np-track');
    const art = $('np-artist');
    const lyr = $('np-lyric');
    if (np && np.osuRunning && (!np.isPlaying || !np.track)) {
      pill.classList.add('is-gaming');
      if (lbl) lbl.textContent = State.lang === 'vi' ? 'Đang chơi osu!' : 'Playing osu!';
      if (trk) trk.textContent = np.osuBeatmap || 'osu!standard';
      if (art) art.textContent = '';
      if (lyr) { lyr.hidden = true; lyr.textContent = ''; }
      pill.hidden = false;
    } else if (np && np.isPlaying && np.track) {
      pill.classList.toggle('is-gaming', Boolean(np.osuRunning));
      if (lbl) {
        lbl.textContent = np.osuRunning
          ? 'osu! · ' + (np.source || 'Music')
          : (np.source && np.source !== 'Spotify' ? np.source : t('listeningTo'));
      }
      if (trk) trk.textContent = np.track;
      if (art) art.textContent = np.artist ? `· ${np.artist}` : '';
      if (lyr) {
        if (np.lyricLine) {
          lyr.textContent = `♪ ${np.lyricLine}`;
          lyr.hidden = false;
        } else {
          lyr.hidden = true;
          lyr.textContent = '';
        }
      }
      pill.hidden = false;
    } else {
      pill.classList.remove('is-gaming');
      if (lyr) { lyr.hidden = true; lyr.textContent = ''; }
      pill.hidden = true;
    }
  }

  let _npPollTimer = null;
  function startNowPlayingPolling() {
    if (_npPollTimer) clearInterval(_npPollTimer);
    const poll = async () => {
      if (document.hidden) return;
      try {
        const res = await apiJson('/api/public/now-playing');
        if (res && res.ok) {
          State.nowPlaying = res.nowPlaying || null;
          renderNowPlaying();
        }
      } catch {}
    };
    _npPollTimer = setInterval(poll, 12000);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) poll();
    });
  }

  function renderRelease() {
    const rel = State.release;
    if (!rel) return;
    const meta = $('velodesk-release-meta');
    if (meta) {
      const dlText = Number(rel.downloads) > 0
        ? ` · ${fmtNum(rel.downloads)} ${State.lang === 'vi' ? 'lượt tải' : 'downloads'}`
        : '';
      meta.textContent = `${rel.tagName || 'v3.5.0'} · Windows x64 (${rel.exeSizeMb || 4.5} MB)${dlText}`;
    }
    const dlLink = $('velodesk-download-link');
    if (dlLink && rel.downloadUrl) {
      dlLink.href = rel.downloadUrl;
    }
    const apkLink = $('velodesk-apk-link');
    if (apkLink) {
      if (rel.apkDownloadUrl) apkLink.href = rel.apkDownloadUrl;
      if (Number(rel.apkSizeMb) > 0) {
        apkLink.title = `AyakaDesk.apk (${rel.apkSizeMb} MB)`;
      }
    }
  }

  function renderVeloDeskPreview(tabKey) {
    const cfg = VELODESK_PREVIEWS[tabKey] || VELODESK_PREVIEWS.calendar;
    const titleEl = $('bg-ui-title');
    const badgeEl = $('bg-ui-badge');
    const rowsEl = $('bg-ui-rows');
    if (titleEl) titleEl.textContent = cfg.title;
    if (badgeEl) badgeEl.textContent = cfg.badge;
    if (rowsEl) {
      rowsEl.textContent = '';
      for (const r of cfg.rows) {
        const row = document.createElement('div');
        row.className = 'bg-ui-row';
        const dot = document.createElement('i');
        if (r.on) dot.className = 'on';
        const strong = document.createElement('strong');
        strong.textContent = r.name;
        const em = document.createElement('em');
        em.textContent = r.meta;
        row.append(dot, strong, em);
        rowsEl.appendChild(row);
      }
    }
    document.querySelectorAll('#velodesk-preview-tabs .r2-ptab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.ptab === tabKey);
    });
  }

  function getCountForGame(gameName) {
    if (State.gameCounts && typeof State.gameCounts[gameName] === 'number') {
      return State.gameCounts[gameName];
    }
    return State.memories.filter((m) => String(m.game || '').trim() === gameName).length;
  }

  function renderAovPills() {
    const list = $('aov-pills');
    if (!list) return;
    list.textContent = '';
    const tags = Array.isArray(State.profile.aovTags) ? State.profile.aovTags : [];
    for (const tag of tags) {
      const li = document.createElement('li');
      li.textContent = tag;
      list.appendChild(li);
    }
    const aovCount = getCountForGame('Liên Quân Mobile');
    const countLi = document.createElement('li');
    countLi.id = 'aov-mem-count-pill';
    countLi.textContent = State.lang === 'vi' ? `${aovCount} ảnh` : `${aovCount} screenshots`;
    list.appendChild(countLi);
  }

  function renderOsuCustomTags() {
    const list = $('osu-pills');
    if (!list) return;
    list.querySelectorAll('li[data-custom-osu-tag="1"]').forEach((el) => el.remove());
    const tags = Array.isArray(State.profile.osuTags) ? State.profile.osuTags : [];
    for (const tag of tags) {
      const li = document.createElement('li');
      li.dataset.customOsuTag = '1';
      li.textContent = tag;
      list.appendChild(li);
    }
  }

  function makeSettingsGearSvg() {
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '22');
    svg.setAttribute('height', '22');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.85');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(svgNS, 'path');
    path.setAttribute('d', 'M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3Z');
    const circle = document.createElementNS(svgNS, 'circle');
    circle.setAttribute('cx', '12');
    circle.setAttribute('cy', '12');
    circle.setAttribute('r', '3');
    svg.append(path, circle);
    return svg;
  }

  function renderCustomGameCards() {
    const grid = $('games-tiles-grid');
    if (!grid) return;
    grid.querySelectorAll('article[data-custom-game-card="1"]').forEach((el) => el.remove());
    const list = Array.isArray(State.profile.customGames) ? State.profile.customGames : [];
    for (const game of list) {
      const tile = document.createElement('article');
      tile.className = 'r2-tile r2-tile-custom';
      tile.dataset.customGameCard = '1';
      tile.style.setProperty('--tile', game.color || '#5cc8ff');

      const top = document.createElement('div');
      top.className = 'r2-tile-top';
      const kicker = document.createElement('span');
      kicker.className = 'r2-tile-kind';
      kicker.textContent = game.kicker || '';
      const setBtn = document.createElement('button');
      setBtn.type = 'button';
      setBtn.className = 'r2-tile-logo is-custom is-btn';
      setBtn.setAttribute('aria-label', `Customize ${game.title}`);
      setBtn.setAttribute('title', `Customize ${game.title}`);
      setBtn.appendChild(makeSettingsGearSvg());
      setBtn.addEventListener('click', () => openCustomGameModal(game));
      top.append(kicker, setBtn);

      const titleWrap = document.createElement('div');
      titleWrap.className = 'r2-tile-title-wrap';
      const h3 = document.createElement('h3');
      h3.className = 'r2-tile-name';
      h3.textContent = game.title;
      const hot = document.createElement('span');
      hot.className = 'r2-tile-name is-hot';
      hot.setAttribute('aria-hidden', 'true');
      hot.textContent = game.title;
      titleWrap.append(h3, hot);

      tile.append(top, titleWrap);

      if (game.bio) {
        const bio = document.createElement('p');
        bio.className = 'r2-tile-desc is-preline';
        bio.textContent = game.bio;
        tile.appendChild(bio);
      }

      const pills = document.createElement('ul');
      pills.className = 'r2-pills';
      const tags = Array.isArray(game.tags) ? game.tags : [];
      for (const tg of tags) {
        const li = document.createElement('li');
        li.textContent = tg;
        pills.appendChild(li);
      }
      const gCount = getCountForGame(game.title);
      if (gCount > 0 || !tags.length) {
        const cLi = document.createElement('li');
        cLi.textContent = State.lang === 'vi' ? `${gCount} ảnh` : `${gCount} screenshots`;
        pills.appendChild(cLi);
      }
      tile.appendChild(pills);

      const foot = document.createElement('div');
      foot.className = 'r2-tile-foot';
      const meta = document.createElement('div');
      meta.className = 'r2-tile-meta';
      if (game.footer) {
        const ft = document.createElement('span');
        ft.className = 'r2-tile-trial';
        ft.textContent = game.footer;
        meta.appendChild(ft);
      }
      const btns = document.createElement('div');
      btns.className = 'r2-tile-btns';
      if (game.linkUrl) {
        const lnk = document.createElement('a');
        lnk.className = 'r2-btn r2-btn-sm r2-btn-ghost';
        lnk.href = game.linkUrl;
        lnk.target = '_blank';
        lnk.rel = 'noopener noreferrer';
        lnk.textContent = game.linkLabel || 'Profile ↗';
        btns.appendChild(lnk);
      }
      const galBtn = document.createElement('button');
      galBtn.type = 'button';
      galBtn.className = 'r2-btn r2-btn-sm r2-btn-ghost';
      galBtn.textContent = t('viewGalleryBtn');
      galBtn.addEventListener('click', () => {
        if (!getCountForGame(game.title) && State.isOwner) {
          openMemoryModal(null, game.title);
          return;
        }
        State.activeGameFilter = game.title;
        renderGameTabs();
        renderMemories();
        const loadedForGame = State.memories.filter((m) => String(m.game || '').trim() === game.title).length;
        if (loadedForGame < getCountForGame(game.title)) {
          loadPortfolio(false, game.title);
        }
        const target = $('memories-panel');
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      btns.appendChild(galBtn);
      foot.append(meta, btns);
      tile.appendChild(foot);

      grid.appendChild(tile);
    }
    bindTileSpotlights();
  }

  function renderCustomProjects() {
    const wrap = $('custom-projects-wrap');
    const grid = $('custom-projects-grid');
    const emptyBar = $('add-project-empty-bar');
    if (!wrap || !grid) return;
    const list = Array.isArray(State.profile.customProjects) ? State.profile.customProjects : [];
    grid.textContent = '';

    if (!list.length) {
      wrap.hidden = true;
      if (emptyBar) emptyBar.hidden = !State.isOwner;
      return;
    }

    wrap.hidden = false;
    if (emptyBar) emptyBar.hidden = true;

    for (const proj of list) {
      const tile = document.createElement('article');
      tile.className = 'r2-tile r2-tile-custom';
      tile.style.setProperty('--tile', proj.color || '#a48dff');

      const top = document.createElement('div');
      top.className = 'r2-tile-top';
      const kind = document.createElement('span');
      kind.className = 'r2-tile-kind';
      kind.textContent = proj.kind || '';
      const setBtn = document.createElement('button');
      setBtn.type = 'button';
      setBtn.className = 'r2-tile-logo is-custom is-btn';
      setBtn.setAttribute('aria-label', `Edit ${proj.title}`);
      setBtn.setAttribute('title', `Edit ${proj.title}`);
      setBtn.appendChild(makeSettingsGearSvg());
      setBtn.addEventListener('click', () => openProjectModal(proj));
      top.append(kind, setBtn);

      const titleWrap = document.createElement('div');
      titleWrap.className = 'r2-tile-title-wrap';
      const h3 = document.createElement('h3');
      h3.className = 'r2-tile-name';
      h3.textContent = proj.title;
      const hot = document.createElement('span');
      hot.className = 'r2-tile-name is-hot';
      hot.setAttribute('aria-hidden', 'true');
      hot.textContent = proj.title;
      titleWrap.append(h3, hot);

      tile.append(top, titleWrap);

      if (proj.desc) {
        const desc = document.createElement('p');
        desc.className = 'r2-tile-desc is-preline';
        desc.textContent = proj.desc;
        tile.appendChild(desc);
      }

      if (Array.isArray(proj.tags) && proj.tags.length) {
        const pills = document.createElement('ul');
        pills.className = 'r2-pills';
        for (const tg of proj.tags) {
          const li = document.createElement('li');
          li.textContent = tg;
          pills.appendChild(li);
        }
        tile.appendChild(pills);
      }

      const foot = document.createElement('div');
      foot.className = 'r2-tile-foot';
      const meta = document.createElement('div');
      meta.className = 'r2-tile-meta';
      if (proj.meta) {
        const sp = document.createElement('span');
        sp.className = 'r2-tile-trial';
        sp.textContent = proj.meta;
        meta.appendChild(sp);
      }
      const btns = document.createElement('div');
      btns.className = 'r2-tile-btns';
      if (proj.linkUrl) {
        const a = document.createElement('a');
        a.className = 'r2-btn r2-btn-sm r2-btn-primary';
        a.href = proj.linkUrl;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = proj.linkLabel || 'Open ↗';
        btns.appendChild(a);
      }
      if (proj.repoUrl) {
        const r = document.createElement('a');
        r.className = 'r2-btn r2-btn-sm r2-btn-ghost';
        r.href = proj.repoUrl;
        r.target = '_blank';
        r.rel = 'noopener noreferrer';
        r.textContent = 'GitHub';
        btns.appendChild(r);
      }
      foot.append(meta, btns);
      tile.appendChild(foot);
      grid.appendChild(tile);
    }
    bindTileSpotlights();
  }

  function renderProfile() {
    const p = State.profile;
    applyThemeAccent(p.themeAccent || 'lavender');

    $('profile-name').textContent = p.displayName || 'gkiet';
    const wm = $('bg-watermark');
    if (wm) wm.textContent = String(p.displayName || 'GKIET').toUpperCase().slice(0, 12);

    const schoolText = State.lang === 'vi'
      ? (p.schoolVi || p.schoolEn || '')
      : (p.schoolEn || p.schoolVi || '');
    const schoolEl = $('profile-school');
    schoolEl.textContent = schoolText;
    schoolEl.hidden = !schoolText;

    const bioText = State.lang === 'vi'
      ? (p.bioVi || p.bioEn || '')
      : (p.bioEn || p.bioVi || '');
    const bioEl = $('profile-bio');
    bioEl.textContent = bioText;
    bioEl.hidden = !bioText;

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

    const dc = $('link-discord');
    const dcLbl = $('discord-label');
    const dcHint = $('btn-discord-hint');
    if (p.discord) {
      const isUrl = /^https:\/\//i.test(p.discord);
      dc.href = isUrl ? p.discord : '#discord';
      dc.dataset.mode = isUrl ? 'url' : 'copy';
      dc.dataset.val = p.discord;
      if (isUrl) dc.setAttribute('target', '_blank');
      else dc.removeAttribute('target');
      if (dcLbl) dcLbl.textContent = isUrl ? 'Discord' : p.discord;
      dc.hidden = false;
      if (dcHint) dcHint.hidden = true;
    } else {
      dc.hidden = true;
      if (dcHint) dcHint.hidden = !State.isOwner;
    }

    const tg = $('link-telegram');
    const fTg = $('footer-telegram');
    const tgHint = $('btn-telegram-hint');
    if (p.telegramUrl) {
      tg.href = p.telegramUrl;
      tg.hidden = false;
      if (fTg) { fTg.href = p.telegramUrl; fTg.hidden = false; }
      if (tgHint) tgHint.hidden = true;
    } else {
      tg.hidden = true;
      if (fTg) fTg.hidden = true;
      if (tgHint) tgHint.hidden = !State.isOwner;
    }

    const gh = $('link-github');
    const fGh = $('footer-github');
    if (p.githubUrl) {
      gh.href = p.githubUrl;
      gh.hidden = false;
      if (fGh) fGh.href = p.githubUrl;
    } else {
      gh.hidden = true;
    }

    const osuId = p.osuUserId || '30514999';
    const osuUrl = `https://osu.ppy.sh/users/${encodeURIComponent(osuId)}`;
    $('link-osu').href = osuUrl;
    $('osu-profile-link').href = osuUrl;
    const fOsu = $('footer-osu');
    if (fOsu) fOsu.href = osuUrl;

    const aboutSub = $('games-sub');
    const aboutHint = $('btn-about-hint');
    const aboutEdit = $('btn-edit-about');
    if (p.aboutBio) {
      if (aboutSub) { aboutSub.textContent = p.aboutBio; aboutSub.hidden = false; }
      if (aboutHint) aboutHint.hidden = true;
      if (aboutEdit) aboutEdit.hidden = !State.isOwner;
    } else {
      if (aboutSub) { aboutSub.textContent = ''; aboutSub.hidden = true; }
      if (aboutHint) aboutHint.hidden = !State.isOwner;
      if (aboutEdit) aboutEdit.hidden = true;
    }

    const osuBtn = $('btn-osu-settings');
    if (osuBtn) {
      osuBtn.setAttribute('aria-label', t('osuSettingsTip'));
      osuBtn.setAttribute('title', t('osuSettingsTip'));
    }
    const osuKicker = $('osu-kicker');
    if (osuKicker) osuKicker.textContent = p.osuKicker || '';
    const osuBio = $('osu-bio');
    const osuBioHint = $('btn-osu-bio-hint');
    if (p.osuBio) {
      if (osuBio) { osuBio.textContent = p.osuBio; osuBio.hidden = false; }
      if (osuBioHint) osuBioHint.hidden = true;
    } else {
      if (osuBio) { osuBio.textContent = ''; osuBio.hidden = true; }
      if (osuBioHint) osuBioHint.hidden = !State.isOwner;
    }
    renderOsuCustomTags();

    const aovBtn = $('btn-aov-settings');
    if (aovBtn) {
      aovBtn.setAttribute('aria-label', t('aovSettingsTip'));
      aovBtn.setAttribute('title', t('aovSettingsTip'));
    }
    const aovKicker = $('aov-kicker');
    if (aovKicker) aovKicker.textContent = p.aovKicker || '';
    const aovTitleText = p.aovTitle || 'Liên Quân';
    const aovTitle = $('aov-title');
    const aovTitleHot = $('aov-title-hot');
    if (aovTitle) aovTitle.textContent = aovTitleText;
    if (aovTitleHot) aovTitleHot.textContent = aovTitleText;

    const aovBio = $('aov-bio');
    const aovBioHint = $('btn-aov-bio-hint');
    if (p.aovBio) {
      if (aovBio) { aovBio.textContent = p.aovBio; aovBio.hidden = false; }
      if (aovBioHint) aovBioHint.hidden = true;
    } else {
      if (aovBio) { aovBio.textContent = ''; aovBio.hidden = true; }
      if (aovBioHint) aovBioHint.hidden = !State.isOwner;
    }

    const aovFooter = $('aov-footer-text');
    if (aovFooter) {
      aovFooter.textContent = p.aovFooter || '';
      aovFooter.hidden = !p.aovFooter;
    }
    renderAovPills();
    renderCustomGameCards();
    renderCustomProjects();
  }

  function renderOsuSparkline(o) {
    const wrap = $('osu-sparkline-wrap');
    const svg = $('osu-sparkline-svg');
    const deltaEl = $('osu-delta-pill');
    if (!wrap || !svg) return;
    const ranks = Array.isArray(o?.rankHistory) ? o.rankHistory.filter((n) => Number(n) > 0) : [];
    if (ranks.length < 2) {
      wrap.hidden = true;
      return;
    }
    wrap.hidden = false;
    const minR = Math.min(...ranks);
    const maxR = Math.max(...ranks);
    const span = Math.max(1, maxR - minR);
    const w = 240;
    const h = 40;
    const padY = 5;
    // Lower rank number = HIGHER on chart!
    const pts = ranks.map((r, i) => {
      const x = (i / (ranks.length - 1)) * w;
      const norm = (r - minR) / span; // 0 = best rank (top), 1 = worst rank (bottom)
      const y = padY + norm * (h - padY * 2);
      return [Number(x.toFixed(1)), Number(y.toFixed(1))];
    });

    const svgNS = 'http://www.w3.org/2000/svg';
    svg.textContent = '';
    const defs = document.createElementNS(svgNS, 'defs');
    const grad = document.createElementNS(svgNS, 'linearGradient');
    grad.setAttribute('id', 'osuSparkGrad');
    grad.setAttribute('x1', '0'); grad.setAttribute('y1', '0');
    grad.setAttribute('x2', '0'); grad.setAttribute('y2', '1');
    const s1 = document.createElementNS(svgNS, 'stop');
    s1.setAttribute('offset', '0%'); s1.setAttribute('stop-color', '#ff66ab'); s1.setAttribute('stop-opacity', '0.32');
    const s2 = document.createElementNS(svgNS, 'stop');
    s2.setAttribute('offset', '100%'); s2.setAttribute('stop-color', '#ff66ab'); s2.setAttribute('stop-opacity', '0');
    grad.append(s1, s2);
    defs.appendChild(grad);
    svg.appendChild(defs);

    const lineD = pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'}${p[0]},${p[1]}`).join(' ');
    const areaD = `${lineD} L${w},${h} L0,${h} Z`;

    const area = document.createElementNS(svgNS, 'path');
    area.setAttribute('d', areaD);
    area.setAttribute('fill', 'url(#osuSparkGrad)');

    const path = document.createElementNS(svgNS, 'path');
    path.setAttribute('d', lineD);
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', '#ff66ab');
    path.setAttribute('stroke-width', '2');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');

    const lastPt = pts[pts.length - 1];
    const dot = document.createElementNS(svgNS, 'circle');
    dot.setAttribute('cx', String(lastPt[0]));
    dot.setAttribute('cy', String(lastPt[1]));
    dot.setAttribute('r', '3');
    dot.setAttribute('fill', '#ff66ab');

    svg.append(area, path, dot);

    if (deltaEl) {
      const parts = [];
      const rd = Number(o.rankDelta) || 0;
      const pd = Number(o.ppDelta) || 0;
      if (rd !== 0) parts.push(`${rd > 0 ? '▲' : '▼'} ${fmtNum(Math.abs(rd))}`);
      if (pd !== 0) parts.push(`${pd > 0 ? '+' : ''}${Math.round(pd)}pp`);
      deltaEl.textContent = parts.join(' · ') || `${ranks.length} pts`;
      deltaEl.classList.toggle('is-up', rd > 0 || pd > 0);
      deltaEl.classList.toggle('is-down', rd < 0 && pd <= 0);
    }
  }

  function stopAudioPreview() {
    if (State.previewAudio) {
      try { State.previewAudio.pause(); } catch {}
      State.previewAudio = null;
    }
    if (State.previewPlayBtn) {
      State.previewPlayBtn.classList.remove('is-playing');
      State.previewPlayBtn.textContent = '▶';
      State.previewPlayBtn = null;
    }
    State.previewUrl = '';
  }

  function toggleAudioPreview(url, btn) {
    if (!url) return;
    if (State.previewUrl === url && State.previewAudio) {
      stopAudioPreview();
      return;
    }
    stopAudioPreview();
    try {
      const audio = new Audio(url);
      audio.volume = 0.45;
      State.previewAudio = audio;
      State.previewPlayBtn = btn;
      State.previewUrl = url;
      btn.classList.add('is-playing');
      btn.textContent = '❚❚';
      audio.addEventListener('ended', stopAudioPreview);
      audio.addEventListener('error', () => {
        stopAudioPreview();
        showToast(State.lang === 'vi' ? 'Không phát được nhạc preview.' : 'Audio preview unavailable.');
      });
      audio.play().catch(() => stopAudioPreview());
    } catch {
      stopAudioPreview();
    }
  }

  function renderOsu() {
    const o = State.osu;
    const tile = $('tile-osu');
    if (!o) return;
    if (tile) tile.classList.remove('is-loading');

    $('osu-username').textContent = o.username || 'elainababe';
    if (o.profileUrl) $('osu-profile-link').href = o.profileUrl;
    $('osu-stat-rank').textContent = o.globalRank ? `#${fmtNum(o.globalRank)}` : '—';
    $('osu-stat-pp').textContent = o.pp ? `${fmtNum(o.pp)}pp` : '—';
    $('osu-stat-acc').textContent = o.accuracy ? `${Number(o.accuracy).toFixed(2)}%` : '—';
    $('osu-stat-plays').textContent = o.playcount ? `${fmtNum(o.playcount)} plays` : '—';
    $('osu-stat-level').textContent = o.level ? `Lv ${Number(o.level).toFixed(2)}` : '—';
    $('osu-stat-grades').textContent = `${Number(o.countSS) || 0} SS · ${Number(o.countS) || 0} S · ${Number(o.countA) || 0} A`;
    if (o.fetchedAt) {
      const prefix = State.lang === 'vi' ? 'Cập nhật' : 'Synced';
      $('osu-updated').textContent = `${prefix} ${fmtDateShort(o.fetchedAt)}`;
    }
    renderOsuSparkline(o);

    const grid = $('osu-top-plays');
    grid.textContent = '';
    const plays = Array.isArray(o.topPlays) ? o.topPlays : [];
    const cnt = $('osu-plays-count');
    if (cnt) cnt.textContent = `${Math.min(6, plays.length)} scores`;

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

      const topRight = document.createElement('div');
      topRight.className = 'play-top-right';
      if (play.stars) {
        const st = document.createElement('span');
        st.className = 'play-stars';
        st.textContent = `${Number(play.stars).toFixed(2)}★`;
        topRight.appendChild(st);
      }
      if (play.previewUrl) {
        const pBtn = document.createElement('button');
        pBtn.type = 'button';
        pBtn.className = 'play-preview-btn';
        pBtn.textContent = '▶';
        pBtn.title = State.lang === 'vi' ? 'Nghe thử 10 giây' : '10s audio preview';
        pBtn.setAttribute('aria-label', 'Play beatmap audio preview');
        pBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          toggleAudioPreview(play.previewUrl, pBtn);
        });
        topRight.appendChild(pBtn);
      }
      top.appendChild(topRight);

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
    if (State.gameCounts && typeof State.gameCounts === 'object') {
      for (const [k, v] of Object.entries(State.gameCounts)) {
        if (Number(v) > 0) counts.set(k, Number(v));
      }
    }
    if (!counts.size) {
      for (const m of State.memories) {
        const name = String(m.game || 'Other').trim() || 'Other';
        counts.set(name, (counts.get(name) || 0) + 1);
      }
    }
    const base = ['osu!', 'Liên Quân Mobile'];
    const customNames = (Array.isArray(State.profile.customGames) ? State.profile.customGames : []).map((g) => g.title);
    const ordered = [...new Set([...base, ...customNames])];
    const extras = [...counts.keys()].filter((k) => !ordered.includes(k)).sort();
    return [...ordered, ...extras].map((name) => ({ name, count: counts.get(name) || 0 }));
  }

  function renderGameTabs() {
    const bar = $('game-filter-tabs');
    if (!bar) return;
    bar.textContent = '';
    const buckets = getGameBuckets();
    renderAovPills();

    const makeTab = (id, label, count) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `filter-tab${State.activeGameFilter === id ? ' active' : ''}`;
      btn.setAttribute('role', 'tab');
      btn.textContent = label;
      const sp = document.createElement('span');
      sp.className = 'f-count';
      sp.textContent = String(count);
      btn.appendChild(sp);
      btn.addEventListener('click', () => {
        State.activeGameFilter = id;
        renderGameTabs();
        renderMemories();
        if (id !== '__all__') {
          const loadedForGame = State.memories.filter((m) => String(m.game || '').trim() === id).length;
          if (loadedForGame < getCountForGame(id)) {
            loadPortfolio(false, id);
          }
        }
      });
      return btn;
    };

    const totalAll = Math.max(State.totalMemories || 0, State.memories.length);
    bar.appendChild(makeTab('__all__', t('allGames'), totalAll));
    for (const b of buckets) {
      const cnt = b.name === 'osu!' && State.osu ? Math.max(b.count, (State.osu.topPlays || []).length) : b.count;
      bar.appendChild(makeTab(b.name, b.name, cnt));
    }
  }

  function getFilteredMemories() {
    const filter = State.activeGameFilter;
    return filter === '__all__'
      ? State.memories
      : State.memories.filter((m) => String(m.game || '').trim() === filter);
  }

  function renderMemories() {
    const osuPanel = $('osu-panel');
    const memPanel = $('memories-panel');
    const loadMoreWrap = $('memories-load-more-wrap');
    const filter = State.activeGameFilter;
    if (osuPanel) osuPanel.hidden = !(filter === '__all__' || filter === 'osu!');

    const items = getFilteredMemories();

    const heading = $('memories-heading');
    if (heading) heading.textContent = filter === '__all__' ? t('memoriesHeading') : filter.toUpperCase();
    const countEl = $('memories-count');
    const shownCount = filter === '__all__' ? Math.max(items.length, State.totalMemories || 0) : getCountForGame(filter);
    if (countEl) countEl.textContent = State.lang === 'vi' ? `${shownCount} mục` : `${shownCount} items`;

    const grid = $('memories-grid');
    if (!grid) return;
    grid.textContent = '';

    if (loadMoreWrap) {
      const canLoadMore = filter === '__all__'
        ? (State.hasMoreMemories || items.length < shownCount)
        : (items.length < shownCount);
      loadMoreWrap.hidden = !canLoadMore;
    }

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
        addBtn.className = 'r2-btn r2-btn-sm r2-btn-primary';
        addBtn.textContent = t('postMemoryBtn');
        addBtn.addEventListener('click', () => openMemoryModal(null, filter !== '__all__' ? filter : 'Liên Quân Mobile'));
        empty.appendChild(addBtn);
      }
      grid.appendChild(empty);
      return;
    }

    if (memPanel) memPanel.hidden = false;
    items.forEach((item, idx) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = `memory-card${item.pinned ? ' is-pinned' : ''}`;
      if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches && !window.matchMedia('(hover: none)').matches) {
        let tiltRaf = 0;
        let lastEvent = null;
        card.addEventListener('pointermove', (ev) => {
          lastEvent = ev;
          if (tiltRaf) return;
          tiltRaf = requestAnimationFrame(() => {
            tiltRaf = 0;
            if (!lastEvent) return;
            const r = card.getBoundingClientRect();
            if (!r.width || !r.height) return;
            const px = Math.max(0, Math.min(1, (lastEvent.clientX - r.left) / r.width));
            const py = Math.max(0, Math.min(1, (lastEvent.clientY - r.top) / r.height));
            const maxDeg = item.pinned ? 8.5 : 4.2;
            const ry = ((px - 0.5) * maxDeg * 2).toFixed(2);
            const rx = ((0.5 - py) * maxDeg * 2).toFixed(2);
            card.classList.add('is-tilting');
            card.style.setProperty('--rx', `${rx}deg`);
            card.style.setProperty('--ry', `${ry}deg`);
            card.style.setProperty('--hx', `${(px * 100).toFixed(1)}%`);
            card.style.setProperty('--hy', `${(py * 100).toFixed(1)}%`);
          });
        }, { passive: true });
        card.addEventListener('pointerleave', () => {
          if (tiltRaf) { cancelAnimationFrame(tiltRaf); tiltRaf = 0; }
          lastEvent = null;
          card.classList.remove('is-tilting');
          card.style.setProperty('--rx', '0deg');
          card.style.setProperty('--ry', '0deg');
        }, { passive: true });
      }

      const cover = document.createElement('div');
      cover.className = 'memory-cover';
      const imgSrc = memImgSrc(item);
      const bgImg = document.createElement('img');
      bgImg.className = 'memory-cover-bg';
      bgImg.src = imgSrc;
      bgImg.alt = '';
      bgImg.setAttribute('aria-hidden', 'true');
      bgImg.loading = 'lazy';
      bgImg.decoding = 'async';

      const img = document.createElement('img');
      img.className = 'memory-cover-fg';
      img.src = imgSrc;
      img.alt = item.title || item.game || 'Game memory';
      img.loading = 'lazy';
      img.decoding = 'async';
      const syncOrientation = () => {
        if (img.naturalWidth > 0 && img.naturalHeight > img.naturalWidth * 1.05) {
          cover.classList.add('is-portrait');
        }
      };
      img.addEventListener('load', syncOrientation, { once: true });
      if (img.complete && img.naturalWidth > 0) syncOrientation();

      const tag = document.createElement('span');
      tag.className = 'game-tag';
      tag.textContent = item.game || 'Game';
      cover.append(bgImg, img, tag);

      if (item.pinned) {
        const pinBadge = document.createElement('span');
        pinBadge.className = 'memory-pin-badge';
        pinBadge.textContent = `★ ${t('pinnedTag')}`;
        cover.appendChild(pinBadge);
      }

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
      const rxRow = document.createElement('div');
      rxRow.className = 'memory-reactions';
      const counts = item.reactions && typeof item.reactions === 'object' ? item.reactions : {};
      let shownAny = false;
      for (const emoji of VALID_REACTIONS) {
        const cnt = Number(counts[emoji]) || 0;
        if (cnt > 0 || isMyReactionActive(item.id, emoji)) {
          shownAny = true;
          const pill = document.createElement('span');
          pill.className = `react-pill${isMyReactionActive(item.id, emoji) ? ' is-active' : ''}`;
          pill.setAttribute('role', 'button');
          pill.tabIndex = 0;
          pill.textContent = cnt > 0 ? `${emoji} ${cnt}` : emoji;
          pill.addEventListener('click', (e) => {
            e.stopPropagation();
            toggleReaction(item, emoji);
          });
          rxRow.appendChild(pill);
        }
      }
      if (!shownAny) {
        const quick = document.createElement('span');
        quick.className = 'react-pill';
        quick.setAttribute('role', 'button');
        quick.tabIndex = 0;
        quick.textContent = '🔥';
        quick.title = 'React';
        quick.addEventListener('click', (e) => {
          e.stopPropagation();
          toggleReaction(item, '🔥');
        });
        rxRow.appendChild(quick);
      }
      body.appendChild(rxRow);
      card.append(cover, body);
      card.addEventListener('click', () => openLightbox(items, idx));
      grid.appendChild(card);
    });
  }

  const VALID_REACTIONS = ['🔥', '❤️', '👑', '🎯'];
  const MY_REACTIONS_STORAGE = 'gkiet_my_reactions_v1';

  function loadMyReactions() {
    try {
      const parsed = JSON.parse(localStorage.getItem(MY_REACTIONS_STORAGE) || '{}');
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  function saveMyReactions() {
    try {
      localStorage.setItem(MY_REACTIONS_STORAGE, JSON.stringify(State.myReactions || {}));
    } catch {}
  }

  function isMyReactionActive(memId, emoji) {
    const arr = State.myReactions && State.myReactions[memId];
    return Array.isArray(arr) && arr.includes(emoji);
  }

  function setMyReactionActive(memId, emoji, active) {
    if (!State.myReactions) State.myReactions = {};
    const cur = Array.isArray(State.myReactions[memId]) ? [...State.myReactions[memId]] : [];
    const next = active
      ? [...new Set([...cur, emoji])]
      : cur.filter((x) => x !== emoji);
    if (next.length) State.myReactions[memId] = next;
    else delete State.myReactions[memId];
    saveMyReactions();
  }

  async function toggleReaction(item, emoji) {
    if (!item || !item.id || !VALID_REACTIONS.includes(emoji)) return;
    try {
      const res = await apiJson('/api/public/memories/react', {
        method: 'POST',
        body: { id: item.id, emoji },
      });
      if (res && res.reactions && typeof res.reactions === 'object') {
        item.reactions = res.reactions;
        const found = State.memories.find((m) => m.id === item.id);
        if (found) found.reactions = res.reactions;
        setMyReactionActive(item.id, emoji, Boolean(res.active));
        renderMemories();
        if (State.activeLightboxItem && State.activeLightboxItem.id === item.id) {
          renderLightboxReactions(item);
        }
      }
    } catch (err) {
      showToast(err.message || 'Could not react.');
    }
  }

  function renderLightboxReactions(item) {
    const host = $('lb-reactions');
    if (!host || !item) return;
    host.textContent = '';
    const counts = item.reactions && typeof item.reactions === 'object' ? item.reactions : {};
    for (const emoji of VALID_REACTIONS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const cnt = Number(counts[emoji]) || 0;
      btn.className = `react-pill${isMyReactionActive(item.id, emoji) ? ' is-active' : ''}`;
      btn.textContent = cnt > 0 ? `${emoji} ${cnt}` : emoji;
      btn.addEventListener('click', () => toggleReaction(item, emoji));
      host.appendChild(btn);
    }
  }

  function renderGuestbook() {
    const list = $('guestbook-list');
    const countEl = $('guestbook-count');
    if (!list) return;
    const items = Array.isArray(State.guestbook) ? State.guestbook : [];
    if (countEl) {
      countEl.textContent = State.lang === 'vi' ? `${items.length} lời nhắn` : `${items.length} notes`;
    }
    list.textContent = '';
    if (!items.length) {
      const empty = document.createElement('div');
      empty.className = 'gb-empty';
      empty.textContent = t('guestbookEmpty');
      list.appendChild(empty);
      return;
    }
    for (const entry of items) {
      const row = document.createElement('div');
      row.className = `gb-row${entry.pinned ? ' is-pinned' : ''}`;
      const main = document.createElement('div');
      main.className = 'gb-row-main';
      if (entry.pinned) {
        const pin = document.createElement('span');
        pin.className = 'gb-pin';
        pin.textContent = '★';
        main.appendChild(pin);
      }
      const nick = document.createElement('span');
      nick.className = 'gb-nick';
      nick.textContent = entry.nickname || 'anon';
      const msg = document.createElement('span');
      msg.className = 'gb-msg';
      msg.textContent = entry.message || '';
      main.append(nick, msg);

      const side = document.createElement('div');
      side.className = 'gb-row-side';
      const tm = document.createElement('span');
      tm.className = 'gb-time r2-mono';
      tm.textContent = fmtDateShort(entry.createdAt);
      side.appendChild(tm);
      if (State.isOwner) {
        const pinBtn = document.createElement('button');
        pinBtn.type = 'button';
        pinBtn.className = 'r2-btn r2-btn-sm r2-btn-ghost';
        pinBtn.textContent = entry.pinned ? t('unpinBtn') : t('pinBtn');
        pinBtn.addEventListener('click', () => moderateGuestbook(entry.id, entry.pinned ? 'unpin' : 'pin'));
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn-danger';
        delBtn.textContent = '✕';
        delBtn.setAttribute('aria-label', 'Delete note');
        delBtn.addEventListener('click', () => moderateGuestbook(entry.id, 'delete'));
        side.append(pinBtn, delBtn);
      }
      row.append(main, side);
      list.appendChild(row);
    }
  }

  async function moderateGuestbook(id, action) {
    try {
      const res = await apiJson('/api/public/guestbook/moderate', {
        method: 'POST',
        body: { id, action },
      });
      if (Array.isArray(res.items)) State.guestbook = res.items;
      renderGuestbook();
      showToast(action === 'delete'
        ? (State.lang === 'vi' ? 'Đã xóa lời nhắn.' : 'Note deleted.')
        : (State.lang === 'vi' ? 'Đã cập nhật ghim.' : 'Pin updated.'));
    } catch (err) {
      showToast(err.message || 'Moderation failed.');
    }
  }

  function openModal(id) {
    const el = $(id);
    if (!el) return;
    el.hidden = false;
    const focusable = el.querySelector('input:not([type="hidden"]), textarea, button.r2-btn-primary');
    if (focusable) setTimeout(() => { try { focusable.focus(); } catch {} }, 30);
  }

  function closeModal(id) {
    const el = $(id);
    if (el) el.hidden = true;
    if (id === 'lightbox-modal') {
      const wrap = $('lb-media-wrap');
      if (wrap) wrap.classList.remove('is-zoomed');
      try {
        if (window.location.search.includes('m=')) {
          history.replaceState(null, '', window.location.pathname + window.location.hash);
        }
      } catch {}
    }
  }

  function renderActiveLightbox() {
    const list = State.activeLightboxList;
    const idx = State.activeLightboxIndex;
    const item = list[idx];
    if (!item) return;
    State.activeLightboxItem = item;

    const src = memImgSrc(item);
    $('lb-game').textContent = item.game || 'Game';
    $('lb-title').textContent = item.title || '';
    $('lb-counter').textContent = list.length > 1 ? `${idx + 1} / ${list.length}` : '';
    const img = $('lb-img');
    img.src = src;
    img.alt = item.title || '';
    const wrap = $('lb-media-wrap');
    if (wrap) wrap.classList.remove('is-zoomed');

    const prevBtn = $('lb-prev-btn');
    const nextBtn = $('lb-next-btn');
    if (prevBtn) prevBtn.hidden = list.length <= 1;
    if (nextBtn) nextBtn.hidden = list.length <= 1;

    const bd = $('lb-badge');
    if (item.badge) { bd.textContent = item.badge; bd.hidden = false; } else bd.hidden = true;
    $('lb-date').textContent = fmtDateShort(item.createdAt);
    const cap = $('lb-caption');
    if (item.caption) { cap.textContent = item.caption; cap.hidden = false; } else cap.hidden = true;
    const lnk = $('lb-link');
    if (item.linkUrl) { lnk.href = item.linkUrl; lnk.hidden = false; } else lnk.hidden = true;

    const dl = $('lb-download-btn');
    if (dl) {
      dl.href = src;
      const safeName = String(item.title || 'memory').replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 48);
      dl.setAttribute('download', `${safeName}.webp`);
    }

    const pinBtn = $('lb-pin-btn');
    if (pinBtn) {
      pinBtn.hidden = !State.isOwner;
      pinBtn.textContent = item.pinned ? t('unpinBtn') : t('pinBtn');
    }
    const cropBtn = $('lb-crop-btn');
    if (cropBtn) cropBtn.hidden = !State.isOwner;
    $('lb-edit-btn').hidden = !State.isOwner;
    $('lb-delete-btn').hidden = !State.isOwner;
    renderLightboxReactions(item);
    try {
      if (item.id) {
        history.replaceState(null, '', `/?m=${encodeURIComponent(item.id)}`);
      }
    } catch {}
  }

  function openLightbox(items, idx) {
    State.activeLightboxList = Array.isArray(items) ? items : [items];
    State.activeLightboxIndex = Math.max(0, Math.min(idx || 0, State.activeLightboxList.length - 1));
    renderActiveLightbox();
    openModal('lightbox-modal');
  }

  function stepLightbox(delta) {
    const len = State.activeLightboxList.length;
    if (len <= 1) return;
    State.activeLightboxIndex = (State.activeLightboxIndex + delta + len) % len;
    renderActiveLightbox();
  }

  function setSwatchActive(containerId, attr, val) {
    const box = $(containerId);
    if (!box) return;
    box.querySelectorAll('.swatch-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset[attr] === val);
    });
  }

  function openProfileModal() {
    const p = State.profile;
    $('pf-avatar-preview').src = p.avatarUrl || `https://a.ppy.sh/${p.osuUserId || '30514999'}`;
    State.selectedThemeDraft = p.themeAccent || 'lavender';
    setSwatchActive('pf-theme-swatches', 'theme', State.selectedThemeDraft);
    $('pf-name').value = p.displayName || 'gkiet';
    $('pf-age').value = p.age || '';
    $('pf-school-en').value = p.schoolEn || '';
    $('pf-school-vi').value = p.schoolVi || '';
    $('pf-discord').value = p.discord || '';
    $('pf-telegram').value = p.telegramUrl || '';
    $('pf-github').value = p.githubUrl || '';
    $('pf-osu').value = p.osuUserId || '30514999';
    $('pf-bio-en').value = p.bioEn || '';
    $('pf-bio-vi').value = p.bioVi || '';
    $('profile-error').hidden = true;
    openModal('profile-modal');
  }

  function openAboutModal() {
    if (!State.isOwner) {
      openModal('owner-modal');
      showToast(t('unlockToEditAbout'));
      return;
    }
    $('ab-bio-input').value = State.profile.aboutBio || '';
    $('about-error').hidden = true;
    openModal('about-modal');
  }

  function openAovModal() {
    if (!State.isOwner) {
      openModal('owner-modal');
      showToast(t('unlockToEditAov'));
      return;
    }
    const p = State.profile;
    $('aov-title-input').value = p.aovTitle || 'Liên Quân';
    $('aov-kicker-input').value = p.aovKicker || '';
    $('aov-bio-input').value = p.aovBio || '';
    $('aov-tags-input').value = Array.isArray(p.aovTags) ? p.aovTags.join(', ') : '';
    $('aov-footer-input').value = p.aovFooter || '';
    $('aov-error').hidden = true;
    openModal('aov-modal');
  }

  function openOsuModal() {
    if (!State.isOwner) {
      openModal('owner-modal');
      showToast(t('unlockToEditOsu'));
      return;
    }
    const p = State.profile;
    $('osu-id-input').value = p.osuUserId || '30514999';
    $('osu-kicker-input').value = p.osuKicker || '';
    $('osu-bio-input').value = p.osuBio || '';
    $('osu-tags-input').value = Array.isArray(p.osuTags) ? p.osuTags.join(', ') : '';
    $('osu-error').hidden = true;
    openModal('osu-modal');
  }

  function openCustomGameModal(game = null) {
    if (!State.isOwner) {
      openModal('owner-modal');
      showToast(t('unlockToEditGame'));
      return;
    }
    $('cg-id').value = game ? (game.id || '') : '';
    $('cg-title').value = game ? (game.title || '') : '';
    $('cg-kicker').value = game ? (game.kicker || '') : '';
    $('cg-bio').value = game ? (game.bio || '') : '';
    $('cg-tags').value = game && Array.isArray(game.tags) ? game.tags.join(', ') : '';
    $('cg-link').value = game ? (game.linkUrl || '') : '';
    $('cg-link-label').value = game ? (game.linkLabel || '') : '';
    $('cg-footer').value = game ? (game.footer || '') : '';
    State.selectedGameColor = (game && game.color) || '#5cc8ff';
    setSwatchActive('cg-color-swatches', 'color', State.selectedGameColor);
    $('cg-delete-btn').hidden = !game;
    $('cg-error').hidden = true;
    openModal('custom-game-modal');
  }

  function openProjectModal(proj = null) {
    if (!State.isOwner) {
      openModal('owner-modal');
      showToast(t('unlockToEditProj'));
      return;
    }
    $('proj-id').value = proj ? (proj.id || '') : '';
    $('proj-title').value = proj ? (proj.title || '') : '';
    $('proj-kind').value = proj ? (proj.kind || '') : '';
    $('proj-desc').value = proj ? (proj.desc || '') : '';
    $('proj-tags').value = proj && Array.isArray(proj.tags) ? proj.tags.join(', ') : '';
    $('proj-meta').value = proj ? (proj.meta || '') : '';
    $('proj-link').value = proj ? (proj.linkUrl || '') : '';
    $('proj-repo').value = proj ? (proj.repoUrl || '') : '';
    State.selectedProjColor = (proj && proj.color) || '#a48dff';
    setSwatchActive('proj-color-swatches', 'color', State.selectedProjColor);
    $('proj-delete-btn').hidden = !proj;
    $('proj-error').hidden = true;
    openModal('project-modal');
  }

  function syncMemImageTools(hasImage) {
    const tools = $('mem-image-tools');
    if (tools) tools.hidden = !hasImage;
    const resetBtn = $('btn-mem-reset-crop');
    if (resetBtn) resetBtn.hidden = !(hasImage && State.isImageCropped && State.originalImageSource);
  }

  function openMemoryModal(item = null, presetGame = 'Liên Quân Mobile') {
    State.editingMemoryId = item ? item.id : '';
    State.pendingImageDataUrl = '';
    State.isImageCropped = false;
    $('memory-modal-title').textContent = item
      ? (State.lang === 'vi' ? 'Sửa kỷ niệm' : 'Edit memory')
      : t('postMemoryBtn');
    $('mem-id').value = item ? item.id : '';
    $('mem-game').value = item ? (item.game || '') : presetGame;
    $('mem-title').value = item ? (item.title || '') : '';
    $('mem-badge').value = item ? (item.badge || '') : '';
    $('mem-caption').value = item ? (item.caption || '') : '';
    $('mem-link').value = item ? (item.linkUrl || '') : '';
    $('mem-pinned').checked = Boolean(item && item.pinned);
    $('memory-error').hidden = true;
    $('mem-detect-status').hidden = true;
    const prev = $('mem-preview-img');
    const copy = $('mem-upload-copy');
    const src = memImgSrc(item);
    State.originalImageSource = src || '';
    if (src) {
      prev.src = src;
      prev.hidden = false;
      copy.hidden = true;
      syncMemImageTools(true);
    } else {
      prev.hidden = true;
      prev.src = '';
      copy.hidden = false;
      syncMemImageTools(false);
    }
    openModal('memory-modal');
  }

  function compressImage(file, maxSide = 1600, maxDataLen = 1250000, squareCrop = false) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Could not read file.'));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('Unsupported image format.'));
        img.onload = () => {
          const nw = img.naturalWidth || img.width;
          const nh = img.naturalHeight || img.height;
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');
          if (squareCrop) {
            const side = Math.min(nw, nh);
            const sx = Math.round((nw - side) / 2);
            const sy = Math.round((nh - side) / 2);
            canvas.width = maxSide;
            canvas.height = maxSide;
            ctx.drawImage(img, sx, sy, side, side, 0, 0, maxSide, maxSide);
          } else {
            let w = nw;
            let h = nh;
            if (Math.max(w, h) > maxSide) {
              const r = maxSide / Math.max(w, h);
              w = Math.round(w * r);
              h = Math.round(h * r);
            }
            canvas.width = w;
            canvas.height = h;
            ctx.drawImage(img, 0, 0, w, h);
          }
          let out = canvas.toDataURL('image/webp', maxSide > 1000 ? 0.93 : 0.85);
          if (!out.startsWith('data:image/webp')) out = canvas.toDataURL('image/jpeg', maxSide > 1000 ? 0.92 : 0.85);
          if (out.length > maxDataLen) out = canvas.toDataURL('image/webp', 0.84);
          if (out.length > maxDataLen) out = canvas.toDataURL('image/jpeg', 0.78);
          resolve(out);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function canvasToBlobAsync(canvas, mime, quality) {
    return new Promise((resolve) => canvas.toBlob((b) => resolve(b), mime, quality));
  }

  function blobToDataUrlAsync(blob) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result || ''));
      r.onerror = () => reject(new Error('Could not encode image.'));
      r.readAsDataURL(blob);
    });
  }

  async function encodeCroppedRegion(img, rect, maxSide = 3200, maxBytes = 4.5 * 1024 * 1024) {
    const natW = img.naturalWidth || img.width;
    const natH = img.naturalHeight || img.height;
    const sx = Math.max(0, Math.min(natW - 1, Math.round(rect.x * natW)));
    const sy = Math.max(0, Math.min(natH - 1, Math.round(rect.y * natH)));
    const sw = Math.max(1, Math.min(natW - sx, Math.round(rect.w * natW)));
    const sh = Math.max(1, Math.min(natH - sy, Math.round(rect.h * natH)));

    let scale = Math.min(1, maxSide / Math.max(sw, sh));
    let dw = Math.max(1, Math.round(sw * scale));
    let dh = Math.max(1, Math.round(sh * scale));

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const qualities = [0.94, 0.89, 0.83, 0.76];
    let bestBlob = null;

    for (let round = 0; round < 3; round += 1) {
      canvas.width = dw;
      canvas.height = dh;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.clearRect(0, 0, dw, dh);
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh);
      for (const q of qualities) {
        let blob = await canvasToBlobAsync(canvas, 'image/webp', q);
        if (!blob || blob.type !== 'image/webp') {
          blob = await canvasToBlobAsync(canvas, 'image/jpeg', q);
        }
        if (blob && (!bestBlob || blob.size < bestBlob.size)) bestBlob = blob;
        if (blob && blob.size <= maxBytes) {
          bestBlob = blob;
          break;
        }
      }
      if (bestBlob && bestBlob.size <= maxBytes) break;
      dw = Math.max(480, Math.round(dw * 0.82));
      dh = Math.max(480, Math.round(dh * 0.82));
    }
    canvas.width = 0;
    canvas.height = 0;
    if (!bestBlob) throw new Error('Could not encode cropped image.');
    return blobToDataUrlAsync(bestBlob);
  }

  function computeFittedRect(imgW, imgH, ratio) {
    if (!ratio || !imgW || !imgH) return { x: 0, y: 0, w: 1, h: 1 };
    const normRatio = ratio / (imgW / imgH); // box width / box height in normalized [0..1] coords
    let w = 0.94;
    let h = w / normRatio;
    if (h > 0.94) {
      h = 0.94;
      w = h * normRatio;
    }
    w = Math.min(1, Math.max(0.1, w));
    h = Math.min(1, Math.max(0.1, h));
    return { x: (1 - w) / 2, y: (1 - h) / 2, w, h };
  }

  function applyCropResize(startRect, dx, dy, handle, ratio, imgW, imgH) {
    const MIN_S = 0.08;
    let { x, y, w, h } = startRect;
    const right = x + w;
    const bottom = y + h;

    if (handle === 'move') {
      return {
        x: Math.max(0, Math.min(1 - w, x + dx)),
        y: Math.max(0, Math.min(1 - h, y + dy)),
        w,
        h,
      };
    }

    if (!ratio) {
      let nx = x;
      let ny = y;
      let nr = right;
      let nb = bottom;
      if (handle.includes('w')) nx = Math.max(0, Math.min(right - MIN_S, x + dx));
      if (handle.includes('e')) nr = Math.min(1, Math.max(x + MIN_S, right + dx));
      if (handle.includes('n')) ny = Math.max(0, Math.min(bottom - MIN_S, y + dy));
      if (handle.includes('s')) nb = Math.min(1, Math.max(y + MIN_S, bottom + dy));
      return { x: nx, y: ny, w: nr - nx, h: nb - ny };
    }

    const normRatio = ratio / (imgW / imgH);
    const minW = Math.max(MIN_S, MIN_S * normRatio);

    let anchorX = x;
    let anchorY = y;
    let dirX = 1;
    let dirY = 1;
    let rawW = w;

    if (handle === 'se') {
      anchorX = x; anchorY = y; dirX = 1; dirY = 1;
      rawW = Math.max(w + dx, (h + dy) * normRatio);
    } else if (handle === 'sw') {
      anchorX = right; anchorY = y; dirX = -1; dirY = 1;
      rawW = Math.max(w - dx, (h + dy) * normRatio);
    } else if (handle === 'ne') {
      anchorX = x; anchorY = bottom; dirX = 1; dirY = -1;
      rawW = Math.max(w + dx, (h - dy) * normRatio);
    } else if (handle === 'nw') {
      anchorX = right; anchorY = bottom; dirX = -1; dirY = -1;
      rawW = Math.max(w - dx, (h - dy) * normRatio);
    } else if (handle === 'e') {
      anchorX = x; anchorY = y + h / 2; dirX = 1; dirY = 0;
      rawW = w + dx;
    } else if (handle === 'w') {
      anchorX = right; anchorY = y + h / 2; dirX = -1; dirY = 0;
      rawW = w - dx;
    } else if (handle === 's') {
      anchorX = x + w / 2; anchorY = y; dirX = 0; dirY = 1;
      rawW = (h + dy) * normRatio;
    } else if (handle === 'n') {
      anchorX = x + w / 2; anchorY = bottom; dirX = 0; dirY = -1;
      rawW = (h - dy) * normRatio;
    }

    const maxWByX = dirX === 1 ? (1 - anchorX) : dirX === -1 ? anchorX : Math.min(anchorX, 1 - anchorX) * 2;
    const maxHByY = dirY === 1 ? (1 - anchorY) : dirY === -1 ? anchorY : Math.min(anchorY, 1 - anchorY) * 2;
    const maxW = Math.max(0.05, Math.min(maxWByX, maxHByY * normRatio));
    const nw = Math.max(Math.min(minW, maxW), Math.min(maxW, rawW));
    const nh = nw / normRatio;

    const nx = dirX === 1 ? anchorX : dirX === -1 ? anchorX - nw : anchorX - nw / 2;
    const ny = dirY === 1 ? anchorY : dirY === -1 ? anchorY - nh : anchorY - nh / 2;
    return {
      x: Math.max(0, Math.min(1 - nw, nx)),
      y: Math.max(0, Math.min(1 - nh, ny)),
      w: nw,
      h: nh,
    };
  }

  const CropController = {
    mode: 'modal', // 'modal' | 'direct'
    directItem: null,
    ratio: 1.6,
    rect: { x: 0, y: 0, w: 1, h: 1 },
    imgW: 0,
    imgH: 0,
    drag: null,
    bound: false,

    syncBoxUi() {
      const box = $('crop-box');
      if (!box) return;
      box.style.left = `${(this.rect.x * 100).toFixed(3)}%`;
      box.style.top = `${(this.rect.y * 100).toFixed(3)}%`;
      box.style.width = `${(this.rect.w * 100).toFixed(3)}%`;
      box.style.height = `${(this.rect.h * 100).toFixed(3)}%`;
      const readout = $('crop-dim-readout');
      if (readout && this.imgW && this.imgH) {
        const pxW = Math.max(1, Math.round(this.rect.w * this.imgW));
        const pxH = Math.max(1, Math.round(this.rect.h * this.imgH));
        readout.textContent = `${pxW} × ${pxH}`;
      }
    },

    setRatio(ratioVal) {
      this.ratio = ratioVal === 'free' ? null : Number(ratioVal);
      document.querySelectorAll('#crop-ratio-bar .mini-chip[data-ratio]').forEach((btn) => {
        const matches = this.ratio === null
          ? btn.dataset.ratio === 'free'
          : Math.abs(Number(btn.dataset.ratio) - this.ratio) < 0.01;
        btn.classList.toggle('active', matches);
      });
      if (this.imgW && this.imgH) {
        this.rect = this.ratio === null ? { x: 0.05, y: 0.05, w: 0.9, h: 0.9 } : computeFittedRect(this.imgW, this.imgH, this.ratio);
        this.syncBoxUi();
      }
    },

    selectAll() {
      this.ratio = null;
      document.querySelectorAll('#crop-ratio-bar .mini-chip[data-ratio]').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.ratio === 'free');
      });
      this.rect = { x: 0, y: 0, w: 1, h: 1 };
      this.syncBoxUi();
    },

    open(src, { mode = 'modal', directItem = null, defaultRatio = 1.6 } = {}) {
      if (!src) return;
      this.bindOnce();
      this.mode = mode;
      this.directItem = directItem;
      this.ratio = defaultRatio === 'free' ? null : Number(defaultRatio);
      const applyBtn = $('btn-crop-apply');
      if (applyBtn) {
        applyBtn.disabled = false;
        applyBtn.textContent = mode === 'direct' ? t('cropSaveDirectBtn') : t('cropApplyBtn');
      }
      document.querySelectorAll('#crop-ratio-bar .mini-chip[data-ratio]').forEach((btn) => {
        btn.classList.toggle('active', this.ratio !== null && Math.abs(Number(btn.dataset.ratio) - this.ratio) < 0.01);
      });

      const img = $('crop-target-img');
      const initRect = () => {
        this.imgW = img.naturalWidth || img.width || 1;
        this.imgH = img.naturalHeight || img.height || 1;
        this.rect = computeFittedRect(this.imgW, this.imgH, this.ratio);
        this.syncBoxUi();
      };
      img.onload = initRect;
      openModal('crop-modal');
      if (img.src !== src) {
        img.src = src;
      } else if (img.complete && img.naturalWidth > 0) {
        initRect();
      }
    },

    bindOnce() {
      if (this.bound) return;
      this.bound = true;

      document.querySelectorAll('#crop-ratio-bar .mini-chip[data-ratio]').forEach((btn) => {
        btn.addEventListener('click', () => this.setRatio(btn.dataset.ratio));
      });
      $('btn-crop-select-all')?.addEventListener('click', () => this.selectAll());

      const box = $('crop-box');
      const wrap = $('crop-canvas-wrap');
      if (!box || !wrap) return;

      box.addEventListener('pointerdown', (e) => {
        const handleEl = e.target.closest('.crop-handle');
        const handle = handleEl ? handleEl.dataset.handle : 'move';
        e.preventDefault();
        e.stopPropagation();
        const wr = wrap.getBoundingClientRect();
        if (!wr.width || !wr.height) return;
        this.drag = {
          handle,
          startX: e.clientX,
          startY: e.clientY,
          wrapW: wr.width,
          wrapH: wr.height,
          startRect: { ...this.rect },
        };
        if (box.setPointerCapture) box.setPointerCapture(e.pointerId);
      });

      box.addEventListener('pointermove', (e) => {
        if (!this.drag) return;
        const dx = (e.clientX - this.drag.startX) / this.drag.wrapW;
        const dy = (e.clientY - this.drag.startY) / this.drag.wrapH;
        this.rect = applyCropResize(
          this.drag.startRect,
          dx,
          dy,
          this.drag.handle,
          this.ratio,
          this.imgW,
          this.imgH
        );
        this.syncBoxUi();
      });

      const endDrag = () => { this.drag = null; };
      box.addEventListener('pointerup', endDrag);
      box.addEventListener('pointercancel', endDrag);

      $('btn-crop-apply')?.addEventListener('click', async () => {
        const img = $('crop-target-img');
        const btn = $('btn-crop-apply');
        if (!img || !img.naturalWidth) return;
        btn.disabled = true;
        try {
          const croppedDataUrl = await encodeCroppedRegion(img, this.rect, 3200, 4.5 * 1024 * 1024);
          if (this.mode === 'direct' && this.directItem) {
            const item = this.directItem;
            const res = await apiJson('/api/public/memories', {
              method: 'POST',
              body: {
                id: item.id,
                game: item.game,
                title: item.title,
                badge: item.badge || '',
                caption: item.caption || '',
                linkUrl: item.linkUrl || '',
                pinned: Boolean(item.pinned),
                imageDataUrl: croppedDataUrl,
              },
            });
            if (Array.isArray(res.memories)) State.memories = res.memories;
            if (typeof res.totalMemories === 'number') State.totalMemories = res.totalMemories;
            State.hasMoreMemories = Boolean(res.hasMoreMemories);
            if (res.gameCounts) State.gameCounts = res.gameCounts;
            renderGameTabs();
            renderMemories();
            if (res.item) {
              const filtered = getFilteredMemories();
              State.activeLightboxList = filtered;
              const nextIdx = filtered.findIndex((x) => x.id === res.item.id);
              State.activeLightboxIndex = nextIdx >= 0 ? nextIdx : 0;
              renderActiveLightbox();
            }
            closeModal('crop-modal');
            showToast(State.lang === 'vi' ? 'Đã lưu ảnh cắt mới!' : 'Cropped image saved!');
          } else {
            State.pendingImageDataUrl = croppedDataUrl;
            State.isImageCropped = true;
            $('mem-preview-img').src = croppedDataUrl;
            $('mem-preview-img').hidden = false;
            $('mem-upload-copy').hidden = true;
            syncMemImageTools(true);
            closeModal('crop-modal');
            showToast(State.lang === 'vi' ? 'Đã áp dụng khung cắt.' : 'Crop applied.');
          }
        } catch (err) {
          showToast(err.message || 'Could not crop image.');
        } finally {
          btn.disabled = false;
        }
      });
    },
  };

  async function processSelectedMemoryFile(file) {
    if (!file || !String(file.type || '').startsWith('image/')) return;
    const errEl = $('memory-error');
    errEl.hidden = true;
    try {
      const dataUrl = await compressImage(file, 3200, 6200000, false);
      State.originalImageSource = dataUrl;
      State.pendingImageDataUrl = dataUrl;
      State.isImageCropped = false;
      $('mem-preview-img').src = dataUrl;
      $('mem-preview-img').hidden = false;
      $('mem-upload-copy').hidden = true;
      syncMemImageTools(true);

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
        } else {
          st.hidden = true;
        }
        if (!$('mem-title').value.trim() && det.suggestedTitle) $('mem-title').value = det.suggestedTitle;
        if (!$('mem-badge').value.trim() && det.suggestedBadge) $('mem-badge').value = det.suggestedBadge;
      } catch {
        st.hidden = true;
      }
    } catch (err) {
      errEl.textContent = err.message || 'Could not load screenshot.';
      errEl.hidden = false;
    }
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
      const res = await fetch('/api/public/auth/verify', {
        method: 'POST',
        cache: 'no-store',
        headers: { authorization: `Bearer ${key}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || (res.status === 401 ? 'Sync Key is invalid.' : `HTTP ${res.status}`));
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

  function hydrateFromBootData() {
    const tag = $('boot-data');
    if (!tag || !tag.textContent) return false;
    try {
      const boot = JSON.parse(tag.textContent);
      if (boot.profile) State.profile = { ...State.profile, ...boot.profile };
      if (Array.isArray(boot.memories)) State.memories = boot.memories;
      if (typeof boot.totalMemories === 'number') State.totalMemories = boot.totalMemories;
      if (typeof boot.hasMoreMemories === 'boolean') State.hasMoreMemories = boot.hasMoreMemories;
      if (boot.gameCounts && typeof boot.gameCounts === 'object') State.gameCounts = boot.gameCounts;
      if (boot.osu) State.osu = boot.osu;
      if (boot.release) State.release = boot.release;
      if (boot.nowPlaying) State.nowPlaying = boot.nowPlaying;
      if (Array.isArray(boot.guestbook)) State.guestbook = boot.guestbook;
      if (boot.deepMemory) State.deepMemory = boot.deepMemory;
      return true;
    } catch {
      return false;
    }
  }

  async function loadPortfolio(append = false, gameFilter = '') {
    try {
      const isFiltered = Boolean(gameFilter && gameFilter !== '__all__');
      const existingCount = isFiltered
        ? State.memories.filter((m) => String(m.game || '').trim() === gameFilter).length
        : State.memories.length;
      const offset = append ? existingCount : 0;
      const gameParam = isFiltered ? `&game=${encodeURIComponent(gameFilter)}` : '';
      const data = await apiJson(`/api/public/portfolio?limit=${PAGE_SIZE}&offset=${offset}${gameParam}`);
      if (!append && !isFiltered && data.profile) State.profile = { ...State.profile, ...data.profile };
      if (Array.isArray(data.memories)) {
        if (append || isFiltered) {
          const seen = new Set(State.memories.map((m) => m.id));
          for (const item of data.memories) {
            if (!seen.has(item.id)) {
              State.memories.push(item);
              seen.add(item.id);
            }
          }
        } else {
          State.memories = data.memories;
        }
      }
      if (typeof data.totalMemories === 'number') State.totalMemories = data.totalMemories;
      if (!isFiltered) State.hasMoreMemories = Boolean(data.hasMoreMemories);
      if (data.gameCounts && typeof data.gameCounts === 'object') State.gameCounts = data.gameCounts;
      if (!append && !isFiltered && data.release) State.release = data.release;
      if (!append && !isFiltered) State.nowPlaying = data.nowPlaying || null;
      if (!append && !isFiltered && Array.isArray(data.guestbook)) State.guestbook = data.guestbook;
      renderProfile();
      renderNowPlaying();
      renderRelease();
      renderGameTabs();
      renderMemories();
      renderGuestbook();
    } catch (_e) {}
  }

  async function loadOsu(forceRefresh = false) {
    try {
      const data = await apiJson(forceRefresh ? '/api/public/osu?refresh=1' : '/api/public/osu');
      if (data.osu) {
        State.osu = data.osu;
        renderOsu();
        renderGameTabs();
      }
    } catch (_e) {
      const tile = $('tile-osu');
      if (tile) tile.classList.remove('is-loading');
    }
  }

  function bindTileSpotlights() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || window.matchMedia('(hover: none)').matches) {
      return;
    }
    document.querySelectorAll('.r2-tile').forEach((tile) => {
      if (tile.dataset.spotBound === '1') return;
      tile.dataset.spotBound = '1';
      tile.addEventListener('pointermove', (e) => {
        const rect = tile.getBoundingClientRect();
        tile.style.setProperty('--spot-x', `${(e.clientX - rect.left).toFixed(1)}px`);
        tile.style.setProperty('--spot-y', `${(e.clientY - rect.top).toFixed(1)}px`);
      }, { passive: true });
    });
  }

  function startBackdropShapes() {
    const canvas = $('bg-shapes');
    if (!canvas || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let w = 0;
    let h = 0;
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize, { passive: true });

    const palette = ['rgba(164,141,255,', 'rgba(255,102,171,', 'rgba(242,162,58,', 'rgba(255,255,255,'];
    const kinds = ['circle', 'triangle', 'diamond', 'cross'];
    const shapes = Array.from({ length: 18 }, (_, i) => ({
      x: Math.random() * w,
      y: Math.random() * h,
      vx: (Math.random() - 0.5) * 0.22,
      vy: (Math.random() - 0.5) * 0.18 - 0.04,
      r: 10 + Math.random() * 24,
      rot: Math.random() * Math.PI * 2,
      vr: (Math.random() - 0.5) * 0.004,
      alpha: 0.05 + Math.random() * 0.06,
      color: palette[i % palette.length],
      kind: kinds[i % kinds.length],
    }));

    let rafId = 0;
    const frame = () => {
      ctx.clearRect(0, 0, w, h);
      for (const s of shapes) {
        s.x += s.vx;
        s.y += s.vy;
        s.rot += s.vr;
        if (s.x < -60) s.x = w + 60;
        if (s.x > w + 60) s.x = -60;
        if (s.y < -60) s.y = h + 60;
        if (s.y > h + 60) s.y = -60;

        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.rot);
        ctx.strokeStyle = `${s.color}${s.alpha.toFixed(3)})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        if (s.kind === 'circle') {
          ctx.arc(0, 0, s.r, 0, Math.PI * 2);
        } else if (s.kind === 'triangle') {
          for (let k = 0; k < 3; k += 1) {
            const a = (k * Math.PI * 2) / 3 - Math.PI / 2;
            const px = Math.cos(a) * s.r;
            const py = Math.sin(a) * s.r;
            if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          }
          ctx.closePath();
        } else if (s.kind === 'diamond') {
          ctx.moveTo(0, -s.r);
          ctx.lineTo(s.r * 0.85, 0);
          ctx.lineTo(0, s.r);
          ctx.lineTo(-s.r * 0.85, 0);
          ctx.closePath();
        } else {
          ctx.moveTo(-s.r * 0.5, 0); ctx.lineTo(s.r * 0.5, 0);
          ctx.moveTo(0, -s.r * 0.5); ctx.lineTo(0, s.r * 0.5);
        }
        ctx.stroke();
        ctx.restore();
      }
      if (!document.hidden) rafId = requestAnimationFrame(frame);
    };

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { cancelAnimationFrame(rafId); rafId = 0; }
      else if (!rafId) rafId = requestAnimationFrame(frame);
    });
    rafId = requestAnimationFrame(frame);
  }

  function setupScrollEffects() {
    const root = document.documentElement;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const bar = $('scroll-progress');
    const header = $('site-header');
    const links = [...document.querySelectorAll('.r2-nav a[href^="#"]')];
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

    let lastY = window.scrollY || 0;
    let rafPending = false;
    const tick = () => {
      rafPending = false;
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      if (bar) bar.style.transform = `scaleX(${Math.min(1, Math.max(0, y / max)).toFixed(4)})`;
      if (header) header.classList.toggle('is-hidden', y > 120 && y > lastY + 4);
      lastY = y;
      if (secs.length) {
        let cur = secs[0].id;
        const cut = window.innerHeight * 0.35;
        for (const s of secs) if (s.getBoundingClientRect().top <= cut) cur = s.id;
        links.forEach((a) => a.classList.toggle('active', a.getAttribute('href') === `#${cur}`));
      }
    };
    window.addEventListener('scroll', () => {
      if (rafPending) return;
      rafPending = true;
      requestAnimationFrame(tick);
    }, { passive: true });
    tick();

    if (!reduced) {
      window.addEventListener('pointermove', (e) => {
        const nx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
        const ny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
        root.style.setProperty('--mx', `${(-nx * 18).toFixed(1)}px`);
        root.style.setProperty('--my', `${(-ny * 12).toFixed(1)}px`);
      }, { passive: true });
    }
  }

  function bindEvents() {
    $('btn-lang-toggle').addEventListener('click', () => {
      State.lang = State.lang === 'en' ? 'vi' : 'en';
      localStorage.setItem(LANG_STORAGE, State.lang);
      applyLanguage();
    });

    $('btn-share-site').addEventListener('click', async () => {
      const url = window.location.origin + '/';
      try {
        if (navigator.share) {
          await navigator.share({ title: document.title, url });
          return;
        }
        await navigator.clipboard.writeText(url);
        showToast(t('shareCopied'));
      } catch {
        showToast(url);
      }
    });

    $('link-discord').addEventListener('click', async (e) => {
      const el = $('link-discord');
      if (el.dataset.mode === 'copy' && el.dataset.val) {
        e.preventDefault();
        try {
          await navigator.clipboard.writeText(el.dataset.val);
          showToast(`${t('copiedDiscord')} ${el.dataset.val}`);
        } catch {
          showToast(el.dataset.val);
        }
      }
    });

    document.querySelectorAll('#velodesk-preview-tabs .r2-ptab').forEach((btn) => {
      btn.addEventListener('click', () => renderVeloDeskPreview(btn.dataset.ptab || 'calendar'));
    });

    $('btn-filter-aov').addEventListener('click', () => {
      const aovCount = getCountForGame('Liên Quân Mobile');
      if (!aovCount && State.isOwner) {
        openMemoryModal(null, 'Liên Quân Mobile');
        return;
      }
      State.activeGameFilter = 'Liên Quân Mobile';
      renderGameTabs();
      renderMemories();
      const loadedForGame = State.memories.filter((m) => String(m.game || '').trim() === 'Liên Quân Mobile').length;
      if (loadedForGame < aovCount) {
        loadPortfolio(false, 'Liên Quân Mobile');
      }
      const target = $('memories-panel');
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    $('btn-owner-toggle').addEventListener('click', () => openModal('owner-modal'));
    $('owner-open-profile-btn').addEventListener('click', () => { closeModal('owner-modal'); openProfileModal(); });
    $('owner-open-memory-btn').addEventListener('click', () => { closeModal('owner-modal'); openMemoryModal(); });
    $('owner-export-btn').addEventListener('click', async () => {
      try {
        const data = await apiJson('/api/public/backup');
        const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `gkiet-portfolio-backup-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast(State.lang === 'vi' ? 'Đã xuất file backup JSON.' : 'Backup JSON exported.');
      } catch (err) {
        showToast(err.message || 'Export failed.');
      }
    });

    $('btn-edit-profile').addEventListener('click', openProfileModal);
    $('btn-age-hint').addEventListener('click', openProfileModal);
    $('btn-discord-hint').addEventListener('click', openProfileModal);
    $('btn-telegram-hint').addEventListener('click', openProfileModal);
    $('btn-edit-about').addEventListener('click', openAboutModal);
    $('btn-about-hint').addEventListener('click', openAboutModal);
    $('btn-aov-settings').addEventListener('click', openAovModal);
    $('btn-aov-bio-hint').addEventListener('click', openAovModal);
    $('btn-osu-settings').addEventListener('click', openOsuModal);
    $('btn-osu-bio-hint').addEventListener('click', openOsuModal);
    $('btn-add-game-card').addEventListener('click', () => openCustomGameModal(null));
    $('btn-add-project').addEventListener('click', () => openProjectModal(null));
    $('btn-add-project-inline').addEventListener('click', () => openProjectModal(null));
    $('btn-add-memory').addEventListener('click', () => openMemoryModal(null, State.activeGameFilter !== '__all__' ? State.activeGameFilter : 'Liên Quân Mobile'));
    $('btn-load-more-memories').addEventListener('click', async () => {
      const btn = $('btn-load-more-memories');
      btn.disabled = true;
      await loadPortfolio(true, State.activeGameFilter !== '__all__' ? State.activeGameFilter : '');
      btn.disabled = false;
    });

    // Swatch selectors
    document.querySelectorAll('#pf-theme-swatches .swatch-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        State.selectedThemeDraft = btn.dataset.theme || 'lavender';
        setSwatchActive('pf-theme-swatches', 'theme', State.selectedThemeDraft);
        applyThemeAccent(State.selectedThemeDraft);
      });
    });
    document.querySelectorAll('#cg-color-swatches .swatch-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        State.selectedGameColor = btn.dataset.color || '#5cc8ff';
        setSwatchActive('cg-color-swatches', 'color', State.selectedGameColor);
      });
    });
    document.querySelectorAll('#proj-color-swatches .swatch-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        State.selectedProjColor = btn.dataset.color || '#a48dff';
        setSwatchActive('proj-color-swatches', 'color', State.selectedProjColor);
      });
    });

    // Custom avatar upload / reset
    $('pf-avatar-input').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      const errEl = $('profile-error');
      errEl.hidden = true;
      try {
        const dataUrl = await compressImage(file, 320, 320000, true);
        const res = await apiJson('/api/public/avatar', { method: 'POST', body: { imageDataUrl: dataUrl } });
        if (res.profile) State.profile = res.profile;
        $('pf-avatar-preview').src = State.profile.avatarUrl;
        renderProfile();
        showToast(State.lang === 'vi' ? 'Đã cập nhật avatar riêng.' : 'Custom avatar updated.');
      } catch (err) {
        errEl.textContent = err.message || 'Could not upload avatar.';
        errEl.hidden = false;
      }
    });

    $('pf-avatar-reset').addEventListener('click', async () => {
      const errEl = $('profile-error');
      errEl.hidden = true;
      try {
        const res = await apiJson('/api/public/avatar', { method: 'POST', body: { clear: true } });
        if (res.profile) State.profile = res.profile;
        $('pf-avatar-preview').src = State.profile.avatarUrl;
        renderProfile();
        showToast(State.lang === 'vi' ? 'Đã chuyển về avatar osu!.' : 'Switched back to osu! avatar.');
      } catch (err) {
        errEl.textContent = err.message || 'Could not reset avatar.';
        errEl.hidden = false;
      }
    });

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
        const prevOsuId = State.profile.osuUserId;
        const res = await apiJson('/api/public/profile', {
          method: 'POST',
          body: {
            displayName: $('pf-name').value.trim(),
            age: $('pf-age').value.trim(),
            schoolEn: $('pf-school-en').value.trim(),
            schoolVi: $('pf-school-vi').value.trim(),
            discord: $('pf-discord').value.trim(),
            telegramUrl: $('pf-telegram').value.trim(),
            githubUrl: $('pf-github').value.trim(),
            osuUserId: $('pf-osu').value.trim(),
            bioEn: $('pf-bio-en').value.trim(),
            bioVi: $('pf-bio-vi').value.trim(),
            themeAccent: State.selectedThemeDraft,
          },
        });
        if (res.profile) State.profile = res.profile;
        renderProfile();
        closeModal('profile-modal');
        showToast(State.lang === 'vi' ? 'Đã lưu giới thiệu.' : 'Intro saved.');
        if (State.profile.osuUserId !== prevOsuId) loadOsu(true);
      } catch (err) {
        errEl.textContent = err.message || 'Could not save profile.';
        errEl.hidden = false;
      } finally {
        $('profile-save-btn').disabled = false;
      }
    });

    $('about-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = $('about-error');
      errEl.hidden = true;
      $('about-save-btn').disabled = true;
      try {
        const res = await apiJson('/api/public/profile', {
          method: 'POST',
          body: { aboutBio: $('ab-bio-input').value.trim() },
        });
        if (res.profile) State.profile = res.profile;
        renderProfile();
        closeModal('about-modal');
        showToast(State.lang === 'vi' ? 'Đã lưu phần About me.' : 'About me saved.');
      } catch (err) {
        errEl.textContent = err.message || 'Could not save.';
        errEl.hidden = false;
      } finally {
        $('about-save-btn').disabled = false;
      }
    });

    $('aov-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = $('aov-error');
      errEl.hidden = true;
      $('aov-save-btn').disabled = true;
      try {
        const res = await apiJson('/api/public/profile', {
          method: 'POST',
          body: {
            aovTitle: $('aov-title-input').value.trim(),
            aovKicker: $('aov-kicker-input').value.trim(),
            aovBio: $('aov-bio-input').value.trim(),
            aovTags: $('aov-tags-input').value,
            aovFooter: $('aov-footer-input').value.trim(),
          },
        });
        if (res.profile) State.profile = res.profile;
        renderProfile();
        closeModal('aov-modal');
        showToast(State.lang === 'vi' ? 'Đã lưu thẻ Liên Quân.' : 'Liên Quân card saved.');
      } catch (err) {
        errEl.textContent = err.message || 'Could not save.';
        errEl.hidden = false;
      } finally {
        $('aov-save-btn').disabled = false;
      }
    });

    $('osu-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = $('osu-error');
      errEl.hidden = true;
      $('osu-save-btn').disabled = true;
      try {
        const prevOsuId = State.profile.osuUserId;
        const res = await apiJson('/api/public/profile', {
          method: 'POST',
          body: {
            osuUserId: $('osu-id-input').value.trim(),
            osuKicker: $('osu-kicker-input').value.trim(),
            osuBio: $('osu-bio-input').value.trim(),
            osuTags: $('osu-tags-input').value,
          },
        });
        if (res.profile) State.profile = res.profile;
        renderProfile();
        closeModal('osu-modal');
        showToast(State.lang === 'vi' ? 'Đã lưu thẻ osu!.' : 'osu! card saved.');
        if (State.profile.osuUserId !== prevOsuId) loadOsu(true);
      } catch (err) {
        errEl.textContent = err.message || 'Could not save.';
        errEl.hidden = false;
      } finally {
        $('osu-save-btn').disabled = false;
      }
    });

    // Custom Game Card CRUD
    $('cg-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = $('cg-error');
      errEl.hidden = true;
      $('cg-save-btn').disabled = true;
      try {
        const id = $('cg-id').value.trim() || `game_${Date.now()}`;
        const entry = {
          id,
          title: $('cg-title').value.trim(),
          kicker: $('cg-kicker').value.trim(),
          bio: $('cg-bio').value.trim(),
          tags: $('cg-tags').value,
          color: State.selectedGameColor,
          linkUrl: $('cg-link').value.trim(),
          linkLabel: $('cg-link-label').value.trim(),
          footer: $('cg-footer').value.trim(),
        };
        const cur = Array.isArray(State.profile.customGames) ? [...State.profile.customGames] : [];
        const idx = cur.findIndex((g) => g.id === id);
        if (idx >= 0) cur[idx] = entry;
        else cur.push(entry);
        const res = await apiJson('/api/public/profile', { method: 'POST', body: { customGames: cur } });
        if (res.profile) State.profile = res.profile;
        renderProfile();
        renderGameTabs();
        closeModal('custom-game-modal');
        showToast(State.lang === 'vi' ? 'Đã lưu thẻ game.' : 'Game card saved.');
      } catch (err) {
        errEl.textContent = err.message || 'Could not save game card.';
        errEl.hidden = false;
      } finally {
        $('cg-save-btn').disabled = false;
      }
    });

    $('cg-delete-btn').addEventListener('click', async () => {
      const id = $('cg-id').value.trim();
      if (!id) return;
      try {
        const next = (State.profile.customGames || []).filter((g) => g.id !== id);
        const res = await apiJson('/api/public/profile', { method: 'POST', body: { customGames: next } });
        if (res.profile) State.profile = res.profile;
        renderProfile();
        renderGameTabs();
        closeModal('custom-game-modal');
        showToast(State.lang === 'vi' ? 'Đã xóa thẻ game.' : 'Game card deleted.');
      } catch (err) {
        showToast(err.message || 'Delete failed.');
      }
    });

    // Custom Project CRUD
    $('proj-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = $('proj-error');
      errEl.hidden = true;
      $('proj-save-btn').disabled = true;
      try {
        const id = $('proj-id').value.trim() || `proj_${Date.now()}`;
        const entry = {
          id,
          title: $('proj-title').value.trim(),
          kind: $('proj-kind').value.trim(),
          desc: $('proj-desc').value.trim(),
          tags: $('proj-tags').value,
          meta: $('proj-meta').value.trim(),
          linkUrl: $('proj-link').value.trim(),
          repoUrl: $('proj-repo').value.trim(),
          color: State.selectedProjColor,
        };
        const cur = Array.isArray(State.profile.customProjects) ? [...State.profile.customProjects] : [];
        const idx = cur.findIndex((x) => x.id === id);
        if (idx >= 0) cur[idx] = entry;
        else cur.push(entry);
        const res = await apiJson('/api/public/profile', { method: 'POST', body: { customProjects: cur } });
        if (res.profile) State.profile = res.profile;
        renderProfile();
        closeModal('project-modal');
        showToast(State.lang === 'vi' ? 'Đã lưu dự án.' : 'Project saved.');
      } catch (err) {
        errEl.textContent = err.message || 'Could not save project.';
        errEl.hidden = false;
      } finally {
        $('proj-save-btn').disabled = false;
      }
    });

    $('proj-delete-btn').addEventListener('click', async () => {
      const id = $('proj-id').value.trim();
      if (!id) return;
      try {
        const next = (State.profile.customProjects || []).filter((x) => x.id !== id);
        const res = await apiJson('/api/public/profile', { method: 'POST', body: { customProjects: next } });
        if (res.profile) State.profile = res.profile;
        renderProfile();
        closeModal('project-modal');
        showToast(State.lang === 'vi' ? 'Đã xóa dự án.' : 'Project deleted.');
      } catch (err) {
        showToast(err.message || 'Delete failed.');
      }
    });

    // Memory Upload: File picker + Drag & Drop + Ctrl+V Paste
    $('mem-file-input').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (file) await processSelectedMemoryFile(file);
    });

    const dropZone = $('mem-upload-zone');
    if (dropZone) {
      ['dragenter', 'dragover'].forEach((evt) => {
        dropZone.addEventListener(evt, (e) => {
          e.preventDefault();
          dropZone.classList.add('is-dragover');
        });
      });
      ['dragleave', 'drop'].forEach((evt) => {
        dropZone.addEventListener(evt, (e) => {
          e.preventDefault();
          dropZone.classList.remove('is-dragover');
        });
      });
      dropZone.addEventListener('drop', async (e) => {
        const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (file) await processSelectedMemoryFile(file);
      });
    }

    document.addEventListener('paste', async (e) => {
      const memModal = $('memory-modal');
      if (!memModal || memModal.hidden) return;
      const items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      for (const item of items) {
        if (item.type && item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            await processSelectedMemoryFile(file);
            break;
          }
        }
      }
    });

    document.querySelectorAll('#mem-game-chips .mini-chip').forEach((chip) => {
      chip.addEventListener('click', () => { $('mem-game').value = chip.dataset.game || ''; });
    });

    $('memory-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = $('memory-error');
      errEl.hidden = true;
      if (!State.editingMemoryId && !State.pendingImageDataUrl) {
        errEl.textContent = State.lang === 'vi' ? 'Vui lòng chọn hoặc dán (Ctrl+V) 1 tấm ảnh.' : 'Please choose or paste a screenshot.';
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
          pinned: $('mem-pinned').checked,
        };
        if (State.pendingImageDataUrl) body.imageDataUrl = State.pendingImageDataUrl;
        const res = await apiJson('/api/public/memories', { method: 'POST', body });
        if (Array.isArray(res.memories)) State.memories = res.memories;
        if (typeof res.totalMemories === 'number') State.totalMemories = res.totalMemories;
        State.hasMoreMemories = Boolean(res.hasMoreMemories);
        if (res.gameCounts) State.gameCounts = res.gameCounts;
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

    // Lightbox actions: Share / Prev / Next / Swipe / 1:1 Zoom / Pin / Edit / Delete
    $('lb-share-btn')?.addEventListener('click', async () => {
      const item = State.activeLightboxItem;
      if (!item || !item.id) return;
      const shareUrl = `${window.location.origin}/?m=${encodeURIComponent(item.id)}`;
      try {
        await navigator.clipboard.writeText(shareUrl);
        showToast(t('memLinkCopied'));
      } catch {
        showToast(shareUrl);
      }
    });

    $('guestbook-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const errEl = $('guestbook-error');
      const btn = $('gb-submit-btn');
      if (errEl) errEl.hidden = true;
      const nickname = ($('gb-nickname')?.value || '').trim();
      const message = ($('gb-message')?.value || '').trim();
      const website = ($('gb-website')?.value || '').trim();
      if (!nickname || !message) return;
      if (btn) btn.disabled = true;
      try {
        const res = await apiJson('/api/public/guestbook', {
          method: 'POST',
          body: { nickname, message, website },
        });
        if (Array.isArray(res.items)) State.guestbook = res.items;
        if ($('gb-message')) $('gb-message').value = '';
        renderGuestbook();
        showToast(t('guestbookSent'));
      } catch (err) {
        if (errEl) {
          errEl.textContent = err.message || 'Could not post note.';
          errEl.hidden = false;
        }
      } finally {
        if (btn) btn.disabled = false;
      }
    });

    $('lb-prev-btn').addEventListener('click', () => stepLightbox(-1));
    $('lb-next-btn').addEventListener('click', () => stepLightbox(1));
    $('lb-zoom-btn').addEventListener('click', () => {
      const wrap = $('lb-media-wrap');
      if (wrap) wrap.classList.toggle('is-zoomed');
    });
    $('lb-img').addEventListener('click', () => {
      const wrap = $('lb-media-wrap');
      if (wrap) wrap.classList.toggle('is-zoomed');
    });

    let touchStartX = 0;
    const lbWrap = $('lb-media-wrap');
    if (lbWrap) {
      lbWrap.addEventListener('touchstart', (e) => {
        if (e.touches && e.touches[0]) touchStartX = e.touches[0].clientX;
      }, { passive: true });
      lbWrap.addEventListener('touchend', (e) => {
        if (!touchStartX || !e.changedTouches || !e.changedTouches[0]) return;
        const dx = e.changedTouches[0].clientX - touchStartX;
        touchStartX = 0;
        if (Math.abs(dx) > 48) stepLightbox(dx > 0 ? -1 : 1);
      }, { passive: true });
    }

    $('lb-pin-btn').addEventListener('click', async () => {
      const item = State.activeLightboxItem;
      if (!item) return;
      try {
        const res = await apiJson('/api/public/memories/pin', {
          method: 'POST',
          body: { id: item.id, pinned: !item.pinned },
        });
        if (Array.isArray(res.memories)) State.memories = res.memories;
        if (typeof res.totalMemories === 'number') State.totalMemories = res.totalMemories;
        if (res.gameCounts) State.gameCounts = res.gameCounts;
        State.activeLightboxList = getFilteredMemories();
        const nextIdx = State.activeLightboxList.findIndex((x) => x.id === item.id);
        if (nextIdx >= 0) State.activeLightboxIndex = nextIdx;
        renderMemories();
        renderActiveLightbox();
        showToast(res.pinned
          ? (State.lang === 'vi' ? 'Đã ghim lên đầu.' : 'Pinned to top.')
          : (State.lang === 'vi' ? 'Đã bỏ ghim.' : 'Unpinned.'));
      } catch (err) {
        showToast(err.message || 'Pin failed.');
      }
    });

    $('btn-mem-open-crop')?.addEventListener('click', () => {
      const src = State.originalImageSource || State.pendingImageDataUrl || $('mem-preview-img').src;
      if (src) CropController.open(src, { mode: 'modal', defaultRatio: 1.6 });
    });
    $('btn-mem-reset-crop')?.addEventListener('click', () => {
      if (!State.originalImageSource) return;
      State.pendingImageDataUrl = State.originalImageSource.startsWith('data:') ? State.originalImageSource : '';
      State.isImageCropped = false;
      $('mem-preview-img').src = State.originalImageSource;
      syncMemImageTools(true);
      showToast(State.lang === 'vi' ? 'Đã khôi phục ảnh gốc.' : 'Restored original image.');
    });
    $('btn-mem-change-file')?.addEventListener('click', () => {
      $('mem-file-input')?.click();
    });

    $('lb-crop-btn')?.addEventListener('click', () => {
      const item = State.activeLightboxItem;
      if (!item) return;
      if (!State.isOwner) {
        openModal('owner-modal');
        return;
      }
      CropController.open(memImgSrc(item), { mode: 'direct', directItem: item, defaultRatio: 1.6 });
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
        const res = await apiJson('/api/public/memories/delete', { method: 'POST', body: { id: item.id } });
        if (Array.isArray(res.memories)) State.memories = res.memories;
        else State.memories = State.memories.filter((m) => m.id !== item.id);
        if (typeof res.totalMemories === 'number') State.totalMemories = res.totalMemories;
        State.hasMoreMemories = Boolean(res.hasMoreMemories);
        if (res.gameCounts) State.gameCounts = res.gameCounts;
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
        if (e.target === overlay) closeModal(overlay.id);
      });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        document.querySelectorAll('.modal-overlay').forEach((el) => {
          if (!el.hidden) closeModal(el.id);
        });
        return;
      }
      const lb = $('lightbox-modal');
      if (lb && !lb.hidden) {
        if (e.key === 'ArrowLeft') { e.preventDefault(); stepLightbox(-1); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); stepLightbox(1); }
      }
    });
  }

  function boot() {
    const hydrated = hydrateFromBootData();
    State.myReactions = loadMyReactions();
    try {
      const savedLang = localStorage.getItem(LANG_STORAGE);
      if (savedLang === 'vi' || savedLang === 'en') State.lang = savedLang;
      const savedKey = localStorage.getItem(KEY_STORAGE) || '';
      if (savedKey) verifyOwnerKey(savedKey, true);
    } catch (_e) {}

    applyLanguage();
    applyOwnerUi();
    renderNowPlaying();
    renderRelease();
    renderVeloDeskPreview('calendar');
    renderGuestbook();
    if (State.osu) renderOsu();
    bindEvents();
    bindTileSpotlights();
    startBackdropShapes();
    setupScrollEffects();

    // Auto-open Lightbox if URL carries ?m=<id> deep-link
    try {
      const mParam = new URLSearchParams(window.location.search).get('m');
      if (mParam) {
        const list = State.memories || [];
        const idx = list.findIndex((x) => x.id === mParam);
        if (idx >= 0) {
          openLightbox(list, idx);
        } else if (State.deepMemory && State.deepMemory.id === mParam) {
          openLightbox([State.deepMemory], 0);
        }
      }
    } catch {}

    // If edge-hydrated, still refresh osu! if missing; otherwise load live API
    if (!hydrated) {
      loadPortfolio(false);
    }
    if (!State.osu) {
      loadOsu(false);
    }
    startNowPlayingPolling();
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
