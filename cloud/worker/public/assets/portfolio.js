'use strict';

(() => {
  const LANG_STORAGE = 'gkiet_lang';
  const KEY_STORAGE = 'vd_pwa_sync_key';

  const I18N = {
    en: {
      navIntro: 'Intro',
      navAbout: 'About',
      ownerBtn: 'Sign in',
      ownerActive: 'Owner',
      addAge: '+ Add age',
      addDiscord: '+ Discord',
      addTelegram: '+ Telegram',
      editProfile: 'Edit intro',
      veloKind: 'Desktop & Cloud Ecosystem · Tauri v2 + Rust',
      veloDesc: 'Personalized study planner, native Spotify lyrics stage, offline KaTeX exercise bank, and 24/7 cloud assistant synced between Windows and Android.',
      downloadBtn: 'Download .exe',
      mobilePwaBtn: 'Mobile PWA',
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
      profileBioHint: 'Write freely in either box — if only one is filled, it shows across both EN/VI. Leave any optional field blank to hide it.',
      aboutModalTitle: 'About me intro',
      aboutBioLabel: 'Intro text (leave blank to hide)',
      aovModalTitle: 'Customize Liên Quân card',
      osuModalTitle: 'Customize osu! card',
      cardTitleLabel: 'Card title',
      cardKickerLabel: 'Top subtitle (optional)',
      cardBioLabel: 'Your intro / description',
      cardTagsLabel: 'Tags (comma-separated, shown exactly as typed)',
      cardFooterLabel: 'Footer note (optional)',
      cancelBtn: 'Cancel',
      saveBtn: 'Save',
      aovSettingsTip: 'Customize Liên Quân card',
      osuSettingsTip: 'Customize osu! card',
      unlockToEditAov: 'Unlock Owner Mode to customize the Liên Quân card.',
      unlockToEditOsu: 'Unlock Owner Mode to customize the osu! card.',
      unlockToEditAbout: 'Unlock Owner Mode to edit About me.',
      postMemoryBtn: '+ Post memory',
      refreshBtn: 'Refresh',
      viewGalleryBtn: 'View gallery',
      topPlaysLabel: 'TOP PP PLAYS',
      memoriesHeading: 'GAME MEMORIES & PROFILES',
      allGames: 'All',
      ownerModalTitle: 'Owner Mode',
      ownerModalNote: 'Enter your VeloDesk Cloud Sync Key to edit your profile, add Discord/Telegram, refresh live osu! stats, and upload game memories with AI auto-detection.',
      unlockBtn: 'Unlock Owner Mode',
      ownerActiveNote: 'Owner Mode is active on this browser. Edit your intro, upload screenshots, or lock when done.',
      lockBtn: 'Lock Owner Mode',
      pickShotLabel: 'Choose a game screenshot',
      pickShotHint: 'AI detects the game automatically & compresses to crisp WebP',
      ageUnit: 'y/o',
      emptyPublic: 'No screenshots posted in this game tab yet.',
      emptyOwner: 'Upload your first screenshot — AI will detect the game automatically.',
      detecting: 'AI is detecting the game...',
      detectedPrefix: 'Detected:',
      copiedDiscord: 'Copied Discord:',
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
      addAge: '+ Thêm tuổi',
      addDiscord: '+ Discord',
      addTelegram: '+ Telegram',
      editProfile: 'Sửa giới thiệu',
      veloKind: 'Hệ sinh thái Desktop & Cloud · Tauri v2 + Rust',
      veloDesc: 'Ứng dụng lịch học cá nhân, màn hình lyrics Spotify nền động, kho bài tập KaTeX offline và trợ lý 24/7 đồng bộ giữa Windows & Android.',
      downloadBtn: 'Tải về .exe',
      mobilePwaBtn: 'Bản Mobile PWA',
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
      profileBioHint: 'Viết tự do ở 1 trong 2 ô — nếu chỉ điền 1 ô sẽ tự hiện cho cả EN/VI. Để trống ô nào thì sẽ ẩn ô đó.',
      aboutModalTitle: 'Lời giới thiệu About me',
      aboutBioLabel: 'Nội dung tự viết (để trống để ẩn)',
      aovModalTitle: 'Tùy chỉnh thẻ Liên Quân',
      osuModalTitle: 'Tùy chỉnh thẻ osu!',
      cardTitleLabel: 'Tiêu đề thẻ',
      cardKickerLabel: 'Dòng phụ góc trên (tùy chọn)',
      cardBioLabel: 'Giới thiệu / mô tả tự viết',
      cardTagsLabel: 'Thẻ tag (cách nhau bằng dấu phẩy, giữ nguyên chữ bạn gõ)',
      cardFooterLabel: 'Ghi chú góc dưới trái (tùy chọn)',
      cancelBtn: 'Hủy',
      saveBtn: 'Lưu',
      aovSettingsTip: 'Tùy chỉnh thẻ Liên Quân',
      osuSettingsTip: 'Tùy chỉnh thẻ osu!',
      unlockToEditAov: 'Mở khóa Chủ nhà để chỉnh sửa thẻ Liên Quân.',
      unlockToEditOsu: 'Mở khóa Chủ nhà để chỉnh sửa thẻ osu!.',
      unlockToEditAbout: 'Mở khóa Chủ nhà để sửa giới thiệu About me.',
      postMemoryBtn: '+ Đăng kỷ niệm',
      refreshBtn: 'Làm mới',
      viewGalleryBtn: 'Xem ảnh',
      topPlaysLabel: 'TOP PP PLAYS',
      memoriesHeading: 'KỶ NIỆM & ẢNH PROFILE GAME',
      allGames: 'Tất cả',
      ownerModalTitle: 'Chế độ Chủ nhà',
      ownerModalNote: 'Nhập Cloud Sync Key của VeloDesk để sửa giới thiệu, thêm Discord/Telegram, làm mới osu! và đăng ảnh kỷ niệm game.',
      unlockBtn: 'Mở khóa Chủ nhà',
      ownerActiveNote: 'Đang bật chế độ Chủ nhà trên trình duyệt này. Bạn có thể sửa hồ sơ, đăng ảnh và xóa kỷ niệm ngay.',
      lockBtn: 'Khóa lại',
      pickShotLabel: 'Chọn ảnh chụp màn hình game',
      pickShotHint: 'AI tự nhận diện game & nén gọn chuẩn WebP sắc nét',
      ageUnit: 'tuổi',
      emptyPublic: 'Chưa có ảnh kỷ niệm nào trong mục game này.',
      emptyOwner: 'Tải lên tấm ảnh đầu tiên — AI sẽ tự nhận diện tên game cho bạn.',
      detecting: 'AI đang nhận diện game...',
      detectedPrefix: 'Đã nhận diện:',
      copiedDiscord: 'Đã sao chép Discord:',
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

  function applyLanguage() {
    document.documentElement.lang = State.lang;
    const btn = $('btn-lang-toggle');
    if (btn) btn.textContent = State.lang.toUpperCase();
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key === 'ownerBtn') el.textContent = State.isOwner ? t('ownerActive') : t('ownerBtn');
      else el.textContent = t(key);
    });
    renderProfile();
    renderGameTabs();
    renderMemories();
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
    const aovCount = State.memories.filter((m) => String(m.game || '').trim() === 'Liên Quân Mobile').length;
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

  function renderProfile() {
    const p = State.profile;
    $('profile-name').textContent = p.displayName || 'gkiet';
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

    // Discord (URL or copyable handle)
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

    // Telegram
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

    // GitHub & osu!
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

    // About me section freeform intro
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

    // osu! customizable card fields (keep kicker unhidden so button stays top-right)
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

    // Liên Quân customizable card fields (keep kicker unhidden so button stays top-right)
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
  }

  function renderOsu() {
    const o = State.osu;
    if (!o) return;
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
    return [...base, ...extras].map((name) => ({ name, count: counts.get(name) || 0 }));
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
    if (heading) heading.textContent = filter === '__all__' ? t('memoriesHeading') : filter.toUpperCase();
    const countEl = $('memories-count');
    if (countEl) countEl.textContent = State.lang === 'vi' ? `${items.length} mục` : `${items.length} items`;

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
        addBtn.className = 'r2-btn r2-btn-sm r2-btn-primary';
        addBtn.textContent = t('postMemoryBtn');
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

  function openModal(id) { const el = $(id); if (el) el.hidden = false; }
  function closeModal(id) { const el = $(id); if (el) el.hidden = true; }

  function openLightbox(item) {
    State.activeLightboxItem = item;
    $('lb-game').textContent = item.game || 'Game';
    $('lb-title').textContent = item.title || '';
    $('lb-img').src = item.imageData;
    $('lb-img').alt = item.title || '';
    const bd = $('lb-badge');
    if (item.badge) { bd.textContent = item.badge; bd.hidden = false; } else bd.hidden = true;
    $('lb-date').textContent = fmtDateShort(item.createdAt);
    const cap = $('lb-caption');
    if (item.caption) { cap.textContent = item.caption; cap.hidden = false; } else cap.hidden = true;
    const lnk = $('lb-link');
    if (item.linkUrl) { lnk.href = item.linkUrl; lnk.hidden = false; } else lnk.hidden = true;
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
          canvas.getContext('2d').drawImage(img, 0, 0, w, h);
          let out = canvas.toDataURL('image/webp', 0.85);
          if (!out.startsWith('data:image/webp')) out = canvas.toDataURL('image/jpeg', 0.85);
          if (out.length > 1250000) out = canvas.toDataURL('image/jpeg', 0.72);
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
      const data = await apiJson(forceRefresh ? '/api/public/osu?refresh=1' : '/api/public/osu');
      if (data.osu) {
        State.osu = data.osu;
        renderOsu();
        renderGameTabs();
      }
    } catch (_e) {}
  }

  /* Ambient osu!-inspired geometric canvas (circles, triangles, diamonds, crosses) */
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

    $('btn-filter-aov').addEventListener('click', () => {
      const aovCount = State.memories.filter((m) => String(m.game || '').trim() === 'Liên Quân Mobile').length;
      if (!aovCount && State.isOwner) {
        openMemoryModal(null, 'Liên Quân Mobile');
        return;
      }
      State.activeGameFilter = 'Liên Quân Mobile';
      renderGameTabs();
      renderMemories();
      const target = $('memories-panel');
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    $('btn-owner-toggle').addEventListener('click', () => openModal('owner-modal'));
    $('owner-open-profile-btn').addEventListener('click', () => { closeModal('owner-modal'); openProfileModal(); });
    $('owner-open-memory-btn').addEventListener('click', () => { closeModal('owner-modal'); openMemoryModal(); });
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
            discord: $('pf-discord').value.trim(),
            telegramUrl: $('pf-telegram').value.trim(),
            githubUrl: $('pf-github').value.trim(),
            osuUserId: $('pf-osu').value.trim(),
            bioEn: $('pf-bio-en').value.trim(),
            bioVi: $('pf-bio-vi').value.trim(),
          },
        });
        if (res.profile) State.profile = res.profile;
        renderProfile();
        closeModal('profile-modal');
        showToast(State.lang === 'vi' ? 'Đã lưu giới thiệu.' : 'Intro saved.');
        loadOsu(true);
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
          if (!$('mem-title').value.trim() && det.suggestedTitle) $('mem-title').value = det.suggestedTitle;
          if (!$('mem-badge').value.trim() && det.suggestedBadge) $('mem-badge').value = det.suggestedBadge;
        } catch {
          st.hidden = true;
        }
      } catch (err) {
        errEl.textContent = err.message || 'Could not load screenshot.';
        errEl.hidden = false;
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
      overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.hidden = true; });
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') document.querySelectorAll('.modal-overlay').forEach((el) => { el.hidden = true; });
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
    startBackdropShapes();
    setupScrollEffects();
    loadPortfolio();
    loadOsu(false);
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
