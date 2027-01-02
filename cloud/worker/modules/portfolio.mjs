export const PORTFOLIO_ASSET_REV = '3.8.0';

export const PORTFOLIO_CSP = "default-src 'self'; img-src 'self' data: blob: https://a.ppy.sh https://assets.ppy.sh; media-src 'self' https://b.ppy.sh; style-src 'self' 'unsafe-inline'; script-src 'self'; font-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

export const DEFAULT_PUBLIC_PROFILE = {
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
};

const VALID_THEME_ACCENTS = new Set(['lavender', 'sakura', 'amber', 'ice', 'mono']);
const VALID_CARD_COLORS = new Set(['#a48dff', '#ff66ab', '#f2a23a', '#5cc8ff', '#4ade80', '#fb7185']);
const OSU_CACHE_TTL_MS = 15 * 60 * 1000;
const OSU_BEATMAP_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const RELEASE_CACHE_TTL_MS = 60 * 60 * 1000;
const NOW_PLAYING_TTL_MS = 3 * 60 * 1000;
const MAX_PUBLIC_MEMORIES = 120;
const MAX_PUBLIC_IMAGE_BYTES = 4.8 * 1024 * 1024;
const INLINE_MEMORY_MAX_CHARS = 700_000;
const MEMORY_CHUNK_CHARS = 600_000;
const MAX_PUBLIC_AVATAR_BYTES = 260 * 1024;
const AUTH_WINDOW_MS = 10 * 60 * 1000;
const AUTH_MAX_FAILS = 8;

const OSU_FALLBACK_SEED = {
  userId: '30514999',
  username: 'elainababe',
  profileUrl: 'https://osu.ppy.sh/users/30514999',
  avatarUrl: 'https://a.ppy.sh/30514999',
  globalRank: 137586,
  pp: 4657.86,
  accuracy: 97.81,
  playcount: 1214,
  level: 70.17,
  countSS: 29,
  countS: 49,
  countA: 250,
  rankHistory: [],
  ppHistory: [],
  rankDelta: 0,
  ppDelta: 0,
  fetchedAt: Date.parse('2026-12-31T21:44:13Z'),
  topPlays: [
    {
      beatmapId: 5258382,
      beatmapsetId: 2401111,
      title: 'Power of the Dragonflame',
      artist: 'Rhapsody',
      version: "Uri's Extreme",
      stars: 7.09,
      pp: 356.48,
      rank: 'A',
      mods: ['HD'],
      coverUrl: 'https://assets.ppy.sh/beatmaps/2401111/covers/card.jpg',
      previewUrl: 'https://b.ppy.sh/preview/2401111.mp3',
      url: 'https://osu.ppy.sh/beatmaps/5258382',
    },
  ],
};

const VELODESK_FALLBACK_RELEASE = {
  version: '3.6.1',
  tagName: 'v3.6.1',
  publishedAt: '2027-01-02T02:55:00Z',
  exeName: 'VeloDesk_3.6.1_x64-setup.exe',
  exeSizeMb: 4.5,
  apkName: 'AyakaDesk.apk',
  apkSizeMb: 0,
  downloads: 0,
  downloadUrl: 'https://github.com/Sora-techOS/velodesk/releases/latest',
  apkDownloadUrl: 'https://github.com/Sora-techOS/velodesk/releases/latest/download/AyakaDesk.apk',
  releaseUrl: 'https://github.com/Sora-techOS/velodesk/releases/latest',
  fetchedAt: 0,
};

const VALID_REACTIONS = ['🔥', '❤️', '👑', '🎯'];
const REACTION_WINDOW_MS = 60 * 1000;
const REACTION_MAX_PER_WINDOW = 25;
const GUESTBOOK_COOLDOWN_MS = 45 * 1000;
const GUESTBOOK_MAX_PER_DAY = 5;
const GUESTBOOK_MAX_ROWS = 150;
const GUESTBOOK_LINK_RE = /(?:https?:\/\/|www\.|discord\.gg\/|t\.me\/|\b[a-z0-9-]+\.(?:com|net|org|io|dev|xyz|me|gg|vn|ru|top|click)\b)/i;

let portfolioSchemaReady = false;
const authFailureBuckets = new Map();
const reactionBuckets = new Map();

function cleanString(value, maxLength) {
  return typeof value === 'string' ? value.slice(0, maxLength) : '';
}

function cleanId(value) {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value) ? value : '';
}

function cleanMultilineText(raw, maxLen) {
  return typeof raw === 'string'
    ? raw.replace(/\r\n/g, '\n').trim().slice(0, maxLen)
    : '';
}

export function normalizeTelegramUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^@?[A-Za-z0-9_]{4,32}$/.test(s)) {
    return `https://t.me/${s.replace(/^@/, '')}`;
  }
  const tmeMatch = s.match(/^(?:https?:\/\/)?(?:www\.)?t\.me\/([A-Za-z0-9_]{4,32})\/?$/i);
  if (tmeMatch) return `https://t.me/${tmeMatch[1]}`;
  return '';
}

export function sanitizeDiscordValue(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const inviteMatch = s.match(/^(?:https?:\/\/)?(?:www\.)?(discord\.gg|discord\.com\/(?:users|invite))\/([A-Za-z0-9_-]+)\/?$/i);
  if (inviteMatch) return `https://${inviteMatch[1].toLowerCase()}/${inviteMatch[2]}`;
  if (s.includes(':') || s.includes('/')) return '';
  return cleanString(s.replace(/^@/, ''), 40);
}

export function cleanHttpsUrl(raw, maxLen = 300) {
  const s = String(raw || '').trim();
  if (!s) return '';
  try {
    const u = new URL(s);
    if (u.protocol !== 'https:' || u.username || u.password) return '';
    return u.toString().slice(0, maxLen);
  } catch {
    return '';
  }
}

export function sanitizeTagList(raw, fallbackList = []) {
  if (raw === undefined) {
    return Array.isArray(fallbackList)
      ? fallbackList.map((item) => cleanString(String(item || '').replace(/\s+/g, ' ').trim(), 40)).filter(Boolean).slice(0, 10)
      : [];
  }
  const parts = Array.isArray(raw)
    ? raw
    : (typeof raw === 'string' ? raw.split(/[,;\n]+/) : []);
  const out = [];
  const seen = new Set();
  for (const part of parts) {
    const tag = cleanString(String(part || '').replace(/\s+/g, ' ').trim(), 40);
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    out.push(tag);
    if (out.length >= 10) break;
  }
  return out;
}

export function sanitizeCustomGames(raw, fallbackList = []) {
  if (raw === undefined) {
    return Array.isArray(fallbackList) ? fallbackList.slice(0, 12) : [];
  }
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const title = cleanString(String(entry.title || '').trim(), 60);
    if (!title) continue;
    const id = cleanId(entry.id) || `game_${out.length + 1}_${title.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 20)}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const colorRaw = String(entry.color || '').trim().toLowerCase();
    out.push({
      id,
      title,
      kicker: cleanString(String(entry.kicker || '').trim(), 80),
      bio: cleanMultilineText(String(entry.bio || ''), 600),
      tags: sanitizeTagList(entry.tags, []),
      color: VALID_CARD_COLORS.has(colorRaw) ? colorRaw : '#5cc8ff',
      linkUrl: cleanHttpsUrl(entry.linkUrl || '', 300),
      linkLabel: cleanString(String(entry.linkLabel || '').trim(), 40),
      footer: cleanString(String(entry.footer || '').trim(), 80),
    });
    if (out.length >= 12) break;
  }
  return out;
}

export function sanitizeCustomProjects(raw, fallbackList = []) {
  if (raw === undefined) {
    return Array.isArray(fallbackList) ? fallbackList.slice(0, 12) : [];
  }
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const title = cleanString(String(entry.title || '').trim(), 60);
    if (!title) continue;
    const id = cleanId(entry.id) || `proj_${out.length + 1}_${title.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 20)}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const colorRaw = String(entry.color || '').trim().toLowerCase();
    out.push({
      id,
      title,
      kind: cleanString(String(entry.kind || '').trim(), 80),
      desc: cleanMultilineText(String(entry.desc || ''), 500),
      tags: sanitizeTagList(entry.tags, []),
      meta: cleanString(String(entry.meta || '').trim(), 80),
      linkUrl: cleanHttpsUrl(entry.linkUrl || '', 300),
      linkLabel: cleanString(String(entry.linkLabel || '').trim(), 40),
      repoUrl: cleanHttpsUrl(entry.repoUrl || '', 300),
      color: VALID_CARD_COLORS.has(colorRaw) ? colorRaw : '#a48dff',
    });
    if (out.length >= 12) break;
  }
  return out;
}

export function sanitizePublicProfile(input, fallback = DEFAULT_PUBLIC_PROFILE) {
  const src = input && typeof input === 'object' ? input : {};
  const pick = (key) => (src[key] !== undefined ? src[key] : fallback[key]);
  const osuRaw = String(pick('osuUserId') ?? '30514999').trim();
  const osuUserId = /^\d{1,12}$/.test(osuRaw) ? osuRaw : '30514999';
  const themeRaw = String(pick('themeAccent') ?? 'lavender').trim().toLowerCase();
  const themeAccent = VALID_THEME_ACCENTS.has(themeRaw) ? themeRaw : 'lavender';
  const customAvatar = Boolean(pick('customAvatar'));
  const avatarVersion = Math.max(0, Math.floor(Number(pick('avatarVersion')) || 0));
  const avatarUrl = customAvatar && avatarVersion > 0
    ? `/api/public/avatar/image?v=${avatarVersion}`
    : `https://a.ppy.sh/${osuUserId}`;

  return {
    displayName: cleanString(String(pick('displayName') ?? '').trim(), 40) || 'gkiet',
    schoolEn: cleanString(String(pick('schoolEn') ?? '').trim(), 120),
    schoolVi: cleanString(String(pick('schoolVi') ?? '').trim(), 120),
    age: cleanString(String(pick('age') ?? '').trim(), 16),
    bioEn: cleanMultilineText(String(pick('bioEn') ?? ''), 600),
    bioVi: cleanMultilineText(String(pick('bioVi') ?? ''), 600),
    aboutBio: cleanMultilineText(String(pick('aboutBio') ?? ''), 600),
    githubUrl: cleanHttpsUrl(pick('githubUrl'), 200),
    discord: sanitizeDiscordValue(pick('discord')),
    telegramUrl: normalizeTelegramUrl(pick('telegramUrl')),
    osuUserId,
    osuKicker: cleanString(String(pick('osuKicker') ?? '').trim(), 80),
    osuBio: cleanMultilineText(String(pick('osuBio') ?? ''), 500),
    osuTags: sanitizeTagList(src.osuTags, fallback.osuTags),
    aovKicker: cleanString(String(pick('aovKicker') ?? '').trim(), 80),
    aovTitle: cleanString(String(pick('aovTitle') ?? '').trim(), 60) || 'Liên Quân',
    aovBio: cleanMultilineText(String(pick('aovBio') ?? ''), 600),
    aovTags: sanitizeTagList(src.aovTags, fallback.aovTags),
    aovFooter: cleanString(String(pick('aovFooter') ?? '').trim(), 80),
    aovIgn: cleanString(String(src.aovIgn !== undefined ? src.aovIgn : '').trim(), 60),
    themeAccent,
    customAvatar,
    avatarVersion,
    customGames: sanitizeCustomGames(src.customGames, fallback.customGames),
    customProjects: sanitizeCustomProjects(src.customProjects, fallback.customProjects),
    avatarUrl,
  };
}

export function decodeOsuMods(bitmask) {
  const mask = Number(bitmask) || 0;
  const table = [
    [1, 'NF'],
    [2, 'EZ'],
    [8, 'HD'],
    [16, 'HR'],
    [32, 'SD'],
    [64, 'DT'],
    [256, 'HT'],
    [512, 'NC'],
    [1024, 'FL'],
    [4096, 'SO'],
    [16384, 'PF'],
  ];
  const mods = [];
  for (const [flag, name] of table) {
    if ((mask & flag) === flag) mods.push(name);
  }
  const out = [];
  for (const m of mods) {
    if (m === 'DT' && mods.includes('NC')) continue;
    if (m === 'SD' && mods.includes('PF')) continue;
    out.push(m);
  }
  return out;
}

export function extractOsuHistorySeries(history, maxPoints = 24) {
  if (!Array.isArray(history) || !history.length) {
    return { rankHistory: [], ppHistory: [], rankDelta: 0, ppDelta: 0 };
  }
  const valid = history
    .map((item) => ({
      rank: Number(item?.pp_rank) || 0,
      pp: Number(item?.pp_raw) || 0,
      ts: item?.timestamp ? Date.parse(item.timestamp) : 0,
    }))
    .filter((pt) => pt.rank > 0 || pt.pp > 0);
  if (!valid.length) {
    return { rankHistory: [], ppHistory: [], rankDelta: 0, ppDelta: 0 };
  }
  const sampled = [];
  if (valid.length <= maxPoints) {
    sampled.push(...valid);
  } else {
    const step = (valid.length - 1) / (maxPoints - 1);
    for (let i = 0; i < maxPoints; i += 1) {
      sampled.push(valid[Math.round(i * step)]);
    }
  }
  const first = sampled[0];
  const last = sampled[sampled.length - 1];
  const rankDelta = first.rank > 0 && last.rank > 0 ? Math.round(first.rank - last.rank) : 0;
  const ppDelta = Number((last.pp - first.pp).toFixed(1));
  return {
    rankHistory: sampled.map((p) => Math.round(p.rank)),
    ppHistory: sampled.map((p) => Number(p.pp.toFixed(1))),
    rankDelta,
    ppDelta,
  };
}

export function decodeDataUrlBinary(dataUrl) {
  if (typeof dataUrl !== 'string') return null;
  const match = dataUrl.trim().match(/^data:(image\/(?:webp|jpeg|jpg|png));base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) return null;
  const mime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  const b64 = match[2].replace(/\s+/g, '');
  try {
    const binaryStr = atob(b64);
    const bytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i += 1) {
      bytes[i] = binaryStr.charCodeAt(i);
    }
    return { mime, bytes };
  } catch {
    return null;
  }
}

export function parsePublicImageDataUrl(dataUrl, maxBytes = MAX_PUBLIC_IMAGE_BYTES) {
  if (typeof dataUrl !== 'string') return null;
  const match = dataUrl.trim().match(/^data:(image\/(?:webp|jpeg|jpg|png));base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) return null;
  const mime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  const b64 = match[2].replace(/\s+/g, '');
  const approxBytes = Math.floor((b64.length * 3) / 4);
  if (!approxBytes) return null;
  if (approxBytes > maxBytes) return { tooLarge: true };
  return { dataUrl: `data:${mime};base64,${b64}`, mime, bytes: approxBytes };
}

async function fetchWithTimeout(url, init = {}, ms = 4500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function ensurePortfolioTables(env) {
  if (portfolioSchemaReady || !env?.DB || typeof env.DB.prepare !== 'function') return;
  try {
    await env.DB.prepare(
      'CREATE TABLE IF NOT EXISTS public_kv (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at INTEGER NOT NULL)'
    ).run();
    await env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS public_memories (id TEXT PRIMARY KEY, game TEXT NOT NULL, title TEXT NOT NULL, badge TEXT NOT NULL DEFAULT '', caption TEXT NOT NULL DEFAULT '', link_url TEXT NOT NULL DEFAULT '', image_data TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)"
    ).run();
    await env.DB.prepare(
      'CREATE TABLE IF NOT EXISTS public_memory_chunks (memory_id TEXT NOT NULL, chunk_index INTEGER NOT NULL, data_chunk TEXT NOT NULL, PRIMARY KEY (memory_id, chunk_index))'
    ).run();
    await env.DB.prepare(
      'CREATE INDEX IF NOT EXISTS idx_public_memories_created ON public_memories(created_at DESC)'
    ).run();
    await env.DB.prepare(
      'CREATE TABLE IF NOT EXISTS public_reactions (memory_id TEXT NOT NULL, emoji TEXT NOT NULL, ip_hash TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (memory_id, emoji, ip_hash))'
    ).run();
    await env.DB.prepare(
      'CREATE INDEX IF NOT EXISTS idx_public_reactions_mem ON public_reactions(memory_id)'
    ).run();
    await env.DB.prepare(
      'CREATE TABLE IF NOT EXISTS public_guestbook (id TEXT PRIMARY KEY, nickname TEXT NOT NULL, message TEXT NOT NULL, pinned INTEGER NOT NULL DEFAULT 0, ip_hash TEXT NOT NULL, created_at INTEGER NOT NULL)'
    ).run();
    await env.DB.prepare(
      'CREATE INDEX IF NOT EXISTS idx_public_guestbook_sort ON public_guestbook(pinned DESC, created_at DESC)'
    ).run();
    portfolioSchemaReady = true;
  } catch {
    // Allow mock DBs without DDL support or pre-migrated schemas to continue cleanly.
  }
}

async function hashVisitorIp(ip, env) {
  const salt = String(env?.TELEGRAM_WEBHOOK_SECRET || 'gkiet-local');
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${ip}::velodesk-pub-v1::${salt}`));
  return Array.from(new Uint8Array(buf)).slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function checkReactionRateLimit(ipHash, nowMs = Date.now()) {
  const bucket = reactionBuckets.get(ipHash) || [];
  const recent = bucket.filter((ts) => (nowMs - ts) < REACTION_WINDOW_MS);
  if (recent.length >= REACTION_MAX_PER_WINDOW) return false;
  recent.push(nowMs);
  reactionBuckets.set(ipHash, recent);
  if (reactionBuckets.size > 1024) {
    const first = reactionBuckets.keys().next().value;
    if (first) reactionBuckets.delete(first);
  }
  return true;
}

async function loadReactionCountsMap(env) {
  const map = new Map();
  if (!env?.DB || typeof env.DB.prepare !== 'function') return map;
  try {
    const res = await env.DB.prepare(
      'SELECT memory_id, emoji, COUNT(*) AS cnt FROM public_reactions GROUP BY memory_id, emoji'
    ).all();
    const rows = Array.isArray(res?.results) ? res.results : [];
    for (const r of rows) {
      if (!r || !r.memory_id || !VALID_REACTIONS.includes(r.emoji)) continue;
      const cnt = Number(r.cnt) || 0;
      if (cnt <= 0) continue;
      const mid = String(r.memory_id);
      if (!map.has(mid)) map.set(mid, {});
      map.get(mid)[r.emoji] = cnt;
    }
  } catch {
    // Gracefully skip on minimal mocks without reactions table.
  }
  return map;
}

async function loadMemoryReactions(env, memoryId) {
  const out = {};
  if (!env?.DB || typeof env.DB.prepare !== 'function') return out;
  try {
    const res = await env.DB.prepare(
      'SELECT emoji, COUNT(*) AS cnt FROM public_reactions WHERE memory_id = ? GROUP BY emoji'
    ).bind(memoryId).all();
    const rows = Array.isArray(res?.results) ? res.results : [];
    for (const r of rows) {
      if (!r || !VALID_REACTIONS.includes(r.emoji)) continue;
      const cnt = Number(r.cnt) || 0;
      if (cnt > 0) out[r.emoji] = cnt;
    }
  } catch {
    // Ignore on minimal mocks.
  }
  return out;
}

async function getSinglePublicMemoryMeta(env, id) {
  if (!id || !env?.DB || typeof env.DB.prepare !== 'function') return null;
  try {
    const [row, pinnedIds, reactions] = await Promise.all([
      env.DB.prepare(
        'SELECT id, game, title, badge, caption, link_url, created_at, updated_at FROM public_memories WHERE id = ?'
      ).bind(id).first(),
      loadPinnedIds(env),
      loadMemoryReactions(env, id),
    ]);
    if (!row || !row.id) return null;
    const updatedAt = Number(row.updated_at) || Number(row.created_at) || 0;
    const memId = String(row.id);
    return {
      id: memId,
      game: String(row.game || 'Other').trim() || 'Other',
      title: row.title || '',
      badge: row.badge || '',
      caption: row.caption || '',
      linkUrl: row.link_url || '',
      pinned: pinnedIds.includes(memId),
      reactions,
      imageUrl: `/api/public/memories/${encodeURIComponent(memId)}/image?v=${updatedAt}`,
      createdAt: Number(row.created_at) || 0,
      updatedAt,
    };
  } catch {
    return null;
  }
}

export async function listPublicGuestbook(env, limit = 30) {
  if (!env?.DB || typeof env.DB.prepare !== 'function') return [];
  try {
    const safeLimit = Math.min(60, Math.max(1, Number(limit) || 30));
    const res = await env.DB.prepare(
      'SELECT id, nickname, message, pinned, created_at FROM public_guestbook ORDER BY pinned DESC, created_at DESC LIMIT ?'
    ).bind(safeLimit).all();
    const rows = Array.isArray(res?.results) ? res.results : [];
    return rows.map((r) => ({
      id: String(r.id || ''),
      nickname: String(r.nickname || ''),
      message: String(r.message || ''),
      pinned: Boolean(r.pinned),
      createdAt: Number(r.created_at) || 0,
    }));
  } catch {
    return [];
  }
}

function purgePortfolioEdgeCache(request, ctx, memoryId = '') {
  try {
    const edgeCache = globalThis.caches?.default;
    if (!edgeCache || typeof edgeCache.delete !== 'function') return;
    const origin = new URL(request.url).origin;
    const tasks = [edgeCache.delete(new Request(`${origin}/`, { method: 'GET' })).catch(() => false)];
    if (memoryId) {
      tasks.push(edgeCache.delete(new Request(`${origin}/?m=${encodeURIComponent(memoryId)}`, { method: 'GET' })).catch(() => false));
    }
    const p = Promise.all(tasks);
    if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(p);
  } catch {
    // Edge cache unavailable in local Node test runtime.
  }
}

async function readPublicKv(env, key) {
  if (!env?.DB || typeof env.DB.prepare !== 'function') return null;
  try {
    const row = await env.DB.prepare('SELECT value, updated_at FROM public_kv WHERE key = ?').bind(key).first();
    if (!row || !row.value) return null;
    return { value: JSON.parse(row.value), updatedAt: Number(row.updated_at) || 0 };
  } catch {
    return null;
  }
}

async function writePublicKv(env, key, value, nowMs = Date.now()) {
  if (!env?.DB || typeof env.DB.prepare !== 'function') return;
  await env.DB.prepare(
    'INSERT INTO public_kv (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at'
  ).bind(key, JSON.stringify(value), nowMs).run();
}

export async function loadPublicProfile(env) {
  const saved = await readPublicKv(env, 'profile');
  return sanitizePublicProfile(saved?.value || {}, DEFAULT_PUBLIC_PROFILE);
}

async function loadPinnedIds(env) {
  const saved = await readPublicKv(env, 'pinned_memories');
  const list = Array.isArray(saved?.value) ? saved.value : [];
  return list.map((id) => cleanId(id)).filter(Boolean).slice(0, 24);
}

async function storeMemoryImageChunks(env, id, dataUrl, mime) {
  if (!dataUrl || dataUrl.length <= INLINE_MEMORY_MAX_CHARS) {
    try {
      await env.DB.prepare('DELETE FROM public_memory_chunks WHERE memory_id = ?').bind(id).run();
    } catch {}
    return dataUrl;
  }
  const chunks = [];
  for (let off = 0; off < dataUrl.length; off += MEMORY_CHUNK_CHARS) {
    chunks.push(dataUrl.slice(off, off + MEMORY_CHUNK_CHARS));
  }
  await env.DB.prepare('DELETE FROM public_memory_chunks WHERE memory_id = ?').bind(id).run().catch(() => {});
  const stmts = chunks.map((chunk, idx) =>
    env.DB.prepare(
      'INSERT INTO public_memory_chunks (memory_id, chunk_index, data_chunk) VALUES (?, ?, ?)'
    ).bind(id, idx, chunk)
  );
  if (typeof env.DB.batch === 'function') {
    for (let i = 0; i < stmts.length; i += 2) {
      await env.DB.batch(stmts.slice(i, i + 2));
    }
  } else {
    for (const st of stmts) await st.run();
  }
  return `__CHUNKED__:${mime}:${chunks.length}`;
}

async function resolveMemoryDataUrl(env, id, rawImageData) {
  const s = String(rawImageData || '');
  if (!s.startsWith('__CHUNKED__:')) return s;
  try {
    const res = await env.DB.prepare(
      'SELECT data_chunk FROM public_memory_chunks WHERE memory_id = ? ORDER BY chunk_index ASC'
    ).bind(id).all();
    const rows = Array.isArray(res?.results) ? res.results : [];
    if (!rows.length) return '';
    return rows.map((r) => String(r.data_chunk || '')).join('');
  } catch {
    return '';
  }
}

export async function loadPublicNowPlaying(env) {
  const saved = await readPublicKv(env, 'now_playing');
  const val = saved?.value;
  if (!val || typeof val !== 'object') return null;
  const isPlaying = Boolean(val.isPlaying && val.track);
  const osuRunning = Boolean(val.osuRunning);
  if (!isPlaying && !osuRunning) return null;
  const updatedAt = Number(val.updatedAt || saved.updatedAt) || 0;
  if (!updatedAt || (Date.now() - updatedAt) > NOW_PLAYING_TTL_MS) return null;
  return {
    track: isPlaying ? cleanString(String(val.track || '').trim(), 120) : '',
    artist: isPlaying ? cleanString(String(val.artist || '').trim(), 100) : '',
    album: isPlaying ? cleanString(String(val.album || '').trim(), 100) : '',
    isPlaying,
    source: cleanString(String(val.source || 'Spotify').trim(), 32) || 'Spotify',
    lyricLine: isPlaying ? cleanString(String(val.lyricLine || '').trim(), 140) : '',
    osuRunning,
    osuBeatmap: osuRunning ? cleanString(String(val.osuBeatmap || '').trim(), 120) : '',
    updatedAt,
  };
}

export async function listPublicMemoriesMeta(env, opts = {}) {
  const limit = Math.min(60, Math.max(1, Number(opts.limit) || 24));
  const offset = Math.max(0, Number(opts.offset) || 0);
  const gameFilter = cleanString(String(opts.game || '').trim(), 60);

  if (!env?.DB || typeof env.DB.prepare !== 'function') {
    return { items: [], total: 0, filteredTotal: 0, hasMore: false, gameCounts: {}, pinnedIds: [] };
  }
  try {
    const [res, pinnedIds, reactionMap] = await Promise.all([
      env.DB.prepare(
        'SELECT id, game, title, badge, caption, link_url, created_at, updated_at FROM public_memories ORDER BY created_at DESC LIMIT ?'
      ).bind(MAX_PUBLIC_MEMORIES).all(),
      loadPinnedIds(env),
      loadReactionCountsMap(env),
    ]);
    const pinnedSet = new Set(pinnedIds);
    const rows = Array.isArray(res?.results) ? res.results : [];
    const gameCounts = {};
    const allItems = rows.map((r) => {
      const gameName = String(r.game || 'Other').trim() || 'Other';
      gameCounts[gameName] = (gameCounts[gameName] || 0) + 1;
      const updatedAt = Number(r.updated_at) || Number(r.created_at) || 0;
      const id = String(r.id || '');
      return {
        id,
        game: gameName,
        title: r.title || '',
        badge: r.badge || '',
        caption: r.caption || '',
        linkUrl: r.link_url || '',
        pinned: pinnedSet.has(id),
        reactions: reactionMap.get(id) || {},
        imageUrl: `/api/public/memories/${encodeURIComponent(id)}/image?v=${updatedAt}`,
        createdAt: Number(r.created_at) || 0,
        updatedAt,
      };
    });

    allItems.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.createdAt - a.createdAt;
    });

    const filtered = gameFilter
      ? allItems.filter((item) => item.game === gameFilter)
      : allItems;
    const page = filtered.slice(offset, offset + limit);
    return {
      items: page,
      total: allItems.length,
      filteredTotal: filtered.length,
      hasMore: (offset + page.length) < filtered.length,
      gameCounts,
      pinnedIds,
    };
  } catch {
    return { items: [], total: 0, filteredTotal: 0, hasMore: false, gameCounts: {}, pinnedIds: [] };
  }
}

async function fetchLiveOsuProfile(userId = '30514999', env = null) {
  const cleanIdStr = /^\d{1,12}$/.test(String(userId || '')) ? String(userId) : '30514999';
  const [updRes, histRes, hiRes, cachedBmEntry] = await Promise.all([
    fetchWithTimeout(`https://osutrack-api.ameo.dev/update?user=${cleanIdStr}&mode=0`, { method: 'POST' }, 4500).catch(() => null),
    fetchWithTimeout(`https://osutrack-api.ameo.dev/stats_history?user=${cleanIdStr}&mode=0`, {}, 4500),
    fetchWithTimeout(`https://osutrack-api.ameo.dev/hiscores?user=${cleanIdStr}&mode=0`, {}, 4500),
    env ? readPublicKv(env, 'osu_bm_cache') : Promise.resolve(null),
  ]);

  let username = cleanIdStr === '30514999' ? 'elainababe' : `user_${cleanIdStr}`;
  if (updRes && updRes.ok) {
    const updJson = await updRes.json().catch(() => null);
    if (updJson && typeof updJson.username === 'string' && updJson.username.trim()) {
      username = updJson.username.trim();
    }
  }
  if (!histRes.ok) throw new Error(`osutrack stats failed (${histRes.status})`);
  const history = await histRes.json();
  const latest = Array.isArray(history) && history.length ? history[history.length - 1] : null;
  if (!latest) throw new Error('osutrack stats empty');

  const series = extractOsuHistorySeries(history, 24);

  const rawHiscores = hiRes.ok ? await hiRes.json().catch(() => []) : [];
  const topRaw = Array.isArray(rawHiscores)
    ? [...rawHiscores]
      .filter((x) => x && x.beatmap_id)
      .sort((a, b) => (Number(b.pp) || 0) - (Number(a.pp) || 0))
      .slice(0, 6)
    : [];

  const bmCache = (cachedBmEntry?.value && typeof cachedBmEntry.value === 'object') ? { ...cachedBmEntry.value } : {};
  const setMetaCache = new Map();
  let bmCacheDirty = false;
  const nowMs = Date.now();

  const fetchOsuDirectSet = async (beatmapsetId) => {
    if (!beatmapsetId) return null;
    if (setMetaCache.has(beatmapsetId)) return setMetaCache.get(beatmapsetId);
    try {
      const sRes = await fetchWithTimeout(
        `https://osu.direct/api/v2/s/${beatmapsetId}`,
        { headers: { 'user-agent': 'VeloDeskPortfolio/3.6 (+https://github.com/Sora-techOS/velodesk)' } },
        2800
      );
      if (sRes.ok) {
        const sJson = await sRes.json();
        setMetaCache.set(beatmapsetId, sJson);
        return sJson;
      }
    } catch {
      // Ignore fallback set lookup errors.
    }
    setMetaCache.set(beatmapsetId, null);
    return null;
  };

  const topPlays = await Promise.all(topRaw.map(async (item) => {
    const beatmapId = Number(item.beatmap_id);
    const cacheKey = String(beatmapId);
    const hit = bmCache[cacheKey];
    let title = `Beatmap #${beatmapId}`;
    let artist = '';
    let version = '';
    let stars = 0;
    let beatmapsetId = 0;
    let coverUrl = '';
    let previewUrl = '';

    if (hit && Number(hit.beatmapsetId) > 0 && (nowMs - (Number(hit.cachedAt) || 0)) < OSU_BEATMAP_CACHE_TTL_MS) {
      title = hit.title || title;
      artist = hit.artist || '';
      version = hit.version || '';
      stars = Number(hit.stars) || 0;
      beatmapsetId = Number(hit.beatmapsetId) || 0;
      coverUrl = hit.coverUrl || '';
      previewUrl = hit.previewUrl || `https://b.ppy.sh/preview/${beatmapsetId}.mp3`;
    } else {
      try {
        const bmRes = await fetchWithTimeout(
          `https://catboy.best/api/v2/b/${beatmapId}`,
          { headers: { 'user-agent': 'VeloDeskPortfolio/3.6 (+https://github.com/Sora-techOS/velodesk)' } },
          2600
        );
        if (bmRes.ok) {
          const bm = await bmRes.json();
          title = cleanString(String(bm?.set?.title || title), 120);
          artist = cleanString(String(bm?.set?.artist || ''), 100);
          version = cleanString(String(bm?.version || ''), 80);
          stars = Number(bm?.difficulty_rating) || 0;
          beatmapsetId = Number(bm?.beatmapset_id || bm?.set?.id) || 0;
        }
      } catch {
        // Fallback to compact osu.direct mirror below.
      }

      if (!beatmapsetId) {
        try {
          const dRes = await fetchWithTimeout(
            `https://osu.direct/api/v2/b/${beatmapId}`,
            { headers: { 'user-agent': 'VeloDeskPortfolio/3.6 (+https://github.com/Sora-techOS/velodesk)' } },
            2800
          );
          if (dRes.ok) {
            const dbm = await dRes.json();
            version = cleanString(String(dbm?.version || version), 80);
            stars = Number(dbm?.difficulty_rating) || stars;
            beatmapsetId = Number(dbm?.beatmapset_id || dbm?.beatmapset?.id) || 0;
            if (dbm?.beatmapset?.title) title = cleanString(String(dbm.beatmapset.title), 120);
            if (dbm?.beatmapset?.artist) artist = cleanString(String(dbm.beatmapset.artist), 100);
            if (beatmapsetId > 0 && (!artist || title === `Beatmap #${beatmapId}`)) {
              const sJson = await fetchOsuDirectSet(beatmapsetId);
              if (sJson) {
                title = cleanString(String(sJson.title || title), 120);
                artist = cleanString(String(sJson.artist || artist), 100);
              }
            }
          }
        } catch {
          // Keep minimal play entry if both mirrors time out.
        }
      }

      if (beatmapsetId > 0) {
        coverUrl = `https://assets.ppy.sh/beatmaps/${beatmapsetId}/covers/card.jpg`;
        previewUrl = `https://b.ppy.sh/preview/${beatmapsetId}.mp3`;
        bmCache[cacheKey] = {
          title,
          artist,
          version,
          stars: Number(stars.toFixed(2)),
          beatmapsetId,
          coverUrl,
          previewUrl,
          cachedAt: nowMs,
        };
        bmCacheDirty = true;
      }
    }

    return {
      beatmapId,
      beatmapsetId,
      title,
      artist,
      version,
      stars: Number(stars.toFixed(2)),
      pp: Number((Number(item.pp) || 0).toFixed(2)),
      rank: String(item.rank || 'A').toUpperCase(),
      mods: decodeOsuMods(item.mods),
      coverUrl,
      previewUrl,
      url: `https://osu.ppy.sh/beatmaps/${beatmapId}`,
    };
  }));

  if (bmCacheDirty && env) {
    const keys = Object.keys(bmCache);
    if (keys.length > 48) {
      keys.sort((a, b) => (Number(bmCache[b]?.cachedAt) || 0) - (Number(bmCache[a]?.cachedAt) || 0));
      for (const staleKey of keys.slice(48)) delete bmCache[staleKey];
    }
    await writePublicKv(env, 'osu_bm_cache', bmCache, nowMs).catch(() => {});
  }

  return {
    userId: cleanIdStr,
    username,
    profileUrl: `https://osu.ppy.sh/users/${cleanIdStr}`,
    avatarUrl: `https://a.ppy.sh/${cleanIdStr}`,
    globalRank: Number(latest.pp_rank) || 0,
    pp: Number((Number(latest.pp_raw) || 0).toFixed(2)),
    accuracy: Number((Number(latest.accuracy) || 0).toFixed(2)),
    playcount: Number(latest.playcount) || 0,
    level: Number((Number(latest.level) || 0).toFixed(2)),
    countSS: Number(latest.count_rank_ss) || 0,
    countS: Number(latest.count_rank_s) || 0,
    countA: Number(latest.count_rank_a) || 0,
    rankHistory: series.rankHistory,
    ppHistory: series.ppHistory,
    rankDelta: series.rankDelta,
    ppDelta: series.ppDelta,
    topPlays,
    fetchedAt: nowMs,
  };
}

async function refreshOsuCache(env, cleanIdStr) {
  try {
    const fresh = await fetchLiveOsuProfile(cleanIdStr, env);
    await writePublicKv(env, `osu_cache_${cleanIdStr}`, fresh, Date.now()).catch(() => {});
    return fresh;
  } catch {
    return null;
  }
}

export async function getPublicOsuData(env, userId = '30514999', forceRefresh = false, ctx = null) {
  const cleanIdStr = /^\d{1,12}$/.test(String(userId || '')) ? String(userId) : '30514999';
  const cacheKey = `osu_cache_${cleanIdStr}`;
  const cached = await readPublicKv(env, cacheKey);
  const nowMs = Date.now();

  if (!forceRefresh && cached && cached.value) {
    const isFresh = (nowMs - cached.updatedAt) < OSU_CACHE_TTL_MS;
    const hasIncompletePlays = Array.isArray(cached.value.topPlays)
      && cached.value.topPlays.some((p) => !p.beatmapsetId || !p.coverUrl);
    if (isFresh && !hasIncompletePlays) return cached.value;
    if (hasIncompletePlays) {
      const healed = await refreshOsuCache(env, cleanIdStr);
      return healed || cached.value;
    }
    // Stale-While-Revalidate: return instant cached snapshot and refresh in background!
    if (ctx && typeof ctx.waitUntil === 'function') {
      ctx.waitUntil(refreshOsuCache(env, cleanIdStr));
      return cached.value;
    }
  }

  try {
    const fresh = await fetchLiveOsuProfile(cleanIdStr, env);
    await writePublicKv(env, cacheKey, fresh, Date.now()).catch(() => {});
    return fresh;
  } catch {
    if (cached && cached.value) return cached.value;
    if (cleanIdStr === '30514999') return OSU_FALLBACK_SEED;
    return {
      ...OSU_FALLBACK_SEED,
      userId: cleanIdStr,
      username: `user_${cleanIdStr}`,
      profileUrl: `https://osu.ppy.sh/users/${cleanIdStr}`,
      avatarUrl: `https://a.ppy.sh/${cleanIdStr}`,
      topPlays: [],
    };
  }
}

async function fetchLatestVeloDeskRelease() {
  const res = await fetchWithTimeout(
    'https://api.github.com/repos/Sora-techOS/velodesk/releases/latest',
    { headers: { accept: 'application/vnd.github+json', 'user-agent': 'VeloDeskPortfolio/3.6' } },
    3500
  );
  if (!res.ok) throw new Error(`github release failed (${res.status})`);
  const data = await res.json();
  const assets = Array.isArray(data?.assets) ? data.assets : [];
  const exe = assets.find((a) => typeof a?.name === 'string' && a.name.toLowerCase().endsWith('.exe')) || null;
  const apk = assets.find((a) => typeof a?.name === 'string' && a.name.toLowerCase().endsWith('.apk')) || null;
  const tagName = cleanString(String(data?.tag_name || 'v3.5.0'), 32) || 'v3.5.0';
  const version = tagName.replace(/^v/i, '') || '3.5.0';
  const totalDownloads = assets.reduce((sum, a) => sum + (Number(a?.download_count) || 0), 0);
  const exeBytes = Number(exe?.size) || 0;
  const apkBytes = Number(apk?.size) || 0;
  return {
    version,
    tagName,
    publishedAt: cleanString(String(data?.published_at || ''), 40),
    exeName: cleanString(String(exe?.name || `VeloDesk_${version}_x64-setup.exe`), 120),
    exeSizeMb: exeBytes > 0 ? Number((exeBytes / (1024 * 1024)).toFixed(1)) : 4.5,
    apkName: cleanString(String(apk?.name || 'AyakaDesk.apk'), 120),
    apkSizeMb: apkBytes > 0 ? Number((apkBytes / (1024 * 1024)).toFixed(1)) : 0,
    downloads: totalDownloads,
    downloadUrl: cleanHttpsUrl(exe?.browser_download_url || '', 300) || 'https://github.com/Sora-techOS/velodesk/releases/latest',
    apkDownloadUrl: cleanHttpsUrl(apk?.browser_download_url || '', 300) || 'https://github.com/Sora-techOS/velodesk/releases/latest/download/AyakaDesk.apk',
    releaseUrl: cleanHttpsUrl(data?.html_url || '', 300) || 'https://github.com/Sora-techOS/velodesk/releases/latest',
    fetchedAt: Date.now(),
  };
}

export async function getVeloDeskRelease(env, ctx = null) {
  const cacheKey = 'velodesk_release_latest';
  const cached = await readPublicKv(env, cacheKey);
  const nowMs = Date.now();
  if (cached && cached.value) {
    if ((nowMs - cached.updatedAt) < RELEASE_CACHE_TTL_MS) return cached.value;
    if (ctx && typeof ctx.waitUntil === 'function') {
      ctx.waitUntil(
        fetchLatestVeloDeskRelease()
          .then((fresh) => writePublicKv(env, cacheKey, fresh, Date.now()))
          .catch(() => {})
      );
      return cached.value;
    }
  }
  try {
    const fresh = await fetchLatestVeloDeskRelease();
    await writePublicKv(env, cacheKey, fresh, Date.now()).catch(() => {});
    return fresh;
  } catch {
    return (cached && cached.value) || VELODESK_FALLBACK_RELEASE;
  }
}

async function detectGameFromScreenshot(env, imageDataUrl, { visionModels, extractJsonPayload }) {
  if (!env?.AI || typeof env.AI.run !== 'function') {
    return { game: '', suggestedTitle: '', suggestedBadge: '' };
  }
  const prompt = [
    'Identify the exact video game shown in this screenshot.',
    'Prefer canonical names such as: "Liên Quân Mobile", "osu!", "Valorant", "League of Legends", "Genshin Impact", "Honkai: Star Rail", "Hollow Knight", "Hades", "Stardew Valley", "Minecraft".',
    'Return ONLY a compact JSON object with keys: game, suggestedTitle, suggestedBadge.',
    'For Liên Quân Mobile / Arena of Valor loading screens, include the hero and skin name in suggestedTitle and the visible IGN or rank in suggestedBadge.',
    'Even if the game screenshot is tilted, rotated, cropped, or framed inside colored Instagram Story gradient borders, focus on the inner game card or HUD to identify the exact game (e.g. "Liên Quân Mobile"), hero/skin name in suggestedTitle, and visible IGN/rank in suggestedBadge.',
    'If unsure, return empty strings.',
  ].join(' ');

  for (const model of visionModels) {
    try {
      const result = await Promise.race([
        env.AI.run(model, {
          messages: [{
            role: 'user',
            content: [
              { type: 'text', text: prompt },
              { type: 'image_url', image_url: { url: imageDataUrl } },
            ],
          }],
          max_tokens: 180,
          temperature: 0.1,
        }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 7000)),
      ]);
      const rawText = typeof result === 'string' ? result : (result?.response || '');
      const parsed = extractJsonPayload(rawText);
      if (parsed && typeof parsed === 'object') {
        return {
          game: cleanString(String(parsed.game || '').trim(), 60),
          suggestedTitle: cleanString(String(parsed.suggestedTitle || '').trim(), 140),
          suggestedBadge: cleanString(String(parsed.suggestedBadge || '').trim(), 60),
        };
      }
    } catch {
      // Try next vision model.
    }
  }
  return { game: '', suggestedTitle: '', suggestedBadge: '' };
}

function getClientIp(request) {
  return (
    request.headers.get('cf-connecting-ip')
    || (request.headers.get('x-forwarded-for') || '').split(',')[0].trim()
    || 'local'
  );
}

function checkAuthRateLimit(ip, nowMs = Date.now()) {
  const bucket = authFailureBuckets.get(ip);
  if (!bucket) return { blocked: false, retryAfterSec: 0 };
  const recent = bucket.filter((ts) => (nowMs - ts) < AUTH_WINDOW_MS);
  if (!recent.length) {
    authFailureBuckets.delete(ip);
    return { blocked: false, retryAfterSec: 0 };
  }
  authFailureBuckets.set(ip, recent);
  if (recent.length >= AUTH_MAX_FAILS) {
    const oldest = recent[0];
    return {
      blocked: true,
      retryAfterSec: Math.max(1, Math.ceil((AUTH_WINDOW_MS - (nowMs - oldest)) / 1000)),
    };
  }
  return { blocked: false, retryAfterSec: 0 };
}

function recordAuthFailure(ip, nowMs = Date.now()) {
  const existing = authFailureBuckets.get(ip) || [];
  const recent = existing.filter((ts) => (nowMs - ts) < AUTH_WINDOW_MS);
  recent.push(nowMs);
  authFailureBuckets.set(ip, recent);
  if (authFailureBuckets.size > 512) {
    const firstKey = authFailureBuckets.keys().next().value;
    if (firstKey) authFailureBuckets.delete(firstKey);
  }
}

export function resetAuthRateLimitForTests() {
  authFailureBuckets.clear();
  reactionBuckets.clear();
}

function escapeHtmlAttr(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function safeJsonForScriptTag(obj) {
  return JSON.stringify(obj).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

export function fallbackStatusPageResponse(isHead = false) {
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#0a0a0b">
  <link rel="icon" type="image/jpeg" href="/images/sora-honda-favicon.jpg">
  <link rel="stylesheet" href="/assets/portfolio.css">
  <title>gkiet.dev — VeloDesk &amp; About</title>
  <style>@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation: none !important; transition: none !important; } }</style>
</head>
<body>
  <div id="scroll-progress"></div>
  <main>
    <section id="profile" data-reveal><h1>gkiet.dev</h1></section>
    <section id="projects" data-reveal><a href="https://github.com/Sora-techOS/velodesk/releases/latest">VeloDesk</a></section>
    <section id="games" data-reveal><a href="/app">Ayaka Mobile PWA</a></section>
  </main>
  <script src="/assets/portfolio.js" defer></script>
</body>
</html>`;
  return new Response(isHead ? null : html, {
    status: 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store',
      'content-security-policy': PORTFOLIO_CSP,
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
    },
  });
}

export function robotsTxtResponse(origin, isHead = false) {
  const body = `User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /app\nSitemap: ${origin}/sitemap.xml\n`;
  return new Response(isHead ? null : body, {
    status: 200,
    headers: {
      'content-type': 'text/plain; charset=utf-8',
      'cache-control': 'public, max-age=86400',
    },
  });
}

export function sitemapXmlResponse(origin, isHead = false) {
  const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n  <url><loc>${escapeHtmlAttr(origin)}/</loc><changefreq>weekly</changefreq><priority>1.0</priority></url>\n</urlset>\n`;
  return new Response(isHead ? null : body, {
    status: 200,
    headers: {
      'content-type': 'application/xml; charset=utf-8',
      'cache-control': 'public, max-age=86400',
    },
  });
}

export async function serveHydratedPortfolioPage(request, env, ctx, assetRes, cacheControl = 'no-cache, must-revalidate') {
  const isHead = request.method === 'HEAD';
  const url = new URL(request.url);
  const origin = `${url.protocol}//${url.host}`;
  const deepMemId = cleanId(url.searchParams.get('m') || '');
  const canUseEdgeCache = (
    request.method === 'GET'
    && cacheControl !== 'no-store'
    && !request.headers.get('authorization')
    && (url.search === '' || (deepMemId && url.search === `?m=${deepMemId}`))
  );
  const edgeCache = canUseEdgeCache ? globalThis.caches?.default : null;
  const edgeCacheKey = canUseEdgeCache
    ? new Request(`${origin}/${deepMemId ? `?m=${encodeURIComponent(deepMemId)}` : ''}`, { method: 'GET' })
    : null;

  const headers = {
    'content-type': 'text/html; charset=utf-8',
    'cache-control': cacheControl,
    'content-security-policy': PORTFOLIO_CSP,
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
  };
  if (isHead) {
    return new Response(null, { status: 200, headers });
  }

  if (edgeCache && edgeCacheKey) {
    try {
      const cachedHit = await edgeCache.match(edgeCacheKey);
      if (cachedHit) {
        return new Response(cachedHit.body, {
          status: 200,
          headers: { ...headers, 'x-edge-cache': 'HIT' },
        });
      }
    } catch {
      // Ignore cache API errors and render fresh.
    }
  }

  let html = await assetRes.text();
  try {
    await ensurePortfolioTables(env);
    const [profile, memPage, release, nowPlaying, guestbook] = await Promise.all([
      loadPublicProfile(env),
      listPublicMemoriesMeta(env, { limit: 24, offset: 0 }),
      getVeloDeskRelease(env, ctx),
      loadPublicNowPlaying(env),
      listPublicGuestbook(env, 30),
    ]);
    // Read cached osu! snapshot without blocking page TTFB if uncached
    const cachedOsu = await readPublicKv(env, `osu_cache_${profile.osuUserId || '30514999'}`);
    const osu = cachedOsu?.value || null;
    if (ctx && typeof ctx.waitUntil === 'function' && (!cachedOsu || (Date.now() - cachedOsu.updatedAt) >= OSU_CACHE_TTL_MS)) {
      ctx.waitUntil(refreshOsuCache(env, profile.osuUserId || '30514999'));
    }

    let deepMemory = null;
    if (deepMemId) {
      deepMemory = memPage.items.find((x) => x.id === deepMemId) || await getSinglePublicMemoryMeta(env, deepMemId);
    }

    const displayName = profile.displayName || 'gkiet';
    let pageTitle = `${displayName}.dev — VeloDesk & About`;
    let metaDesc = [
      profile.bioEn || profile.bioVi || profile.aboutBio || `${displayName} — VeloDesk & game archive.`,
      profile.schoolEn || profile.schoolVi || '',
    ].filter(Boolean).join(' · ').slice(0, 180);
    let ogImgUrl = `${origin}/images/og-card.png?v=${PORTFOLIO_ASSET_REV}`;
    let canonicalUrl = `${origin}/`;

    if (deepMemory) {
      pageTitle = `${deepMemory.title} · ${deepMemory.game} — ${displayName}.dev`;
      metaDesc = [
        deepMemory.badge,
        deepMemory.caption,
        `${deepMemory.game} screenshot on ${displayName}.dev`,
      ].filter(Boolean).join(' · ').slice(0, 180);
      ogImgUrl = `${origin}${deepMemory.imageUrl}`;
      canonicalUrl = `${origin}/?m=${encodeURIComponent(deepMemory.id)}`;
    }

    html = html
      .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtmlAttr(pageTitle)}</title>`)
      .replace(/<meta name="description" content="[^"]*">/i, `<meta name="description" content="${escapeHtmlAttr(metaDesc)}">`)
      .replace(/<meta property="og:title" content="[^"]*">/i, `<meta property="og:title" content="${escapeHtmlAttr(pageTitle)}">`)
      .replace(/<meta property="og:description" content="[^"]*">/i, `<meta property="og:description" content="${escapeHtmlAttr(metaDesc)}">`)
      .replace(/<meta property="og:url" content="[^"]*">/i, `<meta property="og:url" content="${escapeHtmlAttr(canonicalUrl)}">`)
      .replace(/<meta property="og:image" content="[^"]*">/i, `<meta property="og:image" content="${escapeHtmlAttr(ogImgUrl)}">`)
      .replace(/<meta name="twitter:title" content="[^"]*">/i, `<meta name="twitter:title" content="${escapeHtmlAttr(pageTitle)}">`)
      .replace(/<meta name="twitter:description" content="[^"]*">/i, `<meta name="twitter:description" content="${escapeHtmlAttr(metaDesc)}">`)
      .replace(/<meta name="twitter:image" content="[^"]*">/i, `<meta name="twitter:image" content="${escapeHtmlAttr(ogImgUrl)}">`)
      .replace(/<link rel="canonical" href="[^"]*">/i, `<link rel="canonical" href="${escapeHtmlAttr(canonicalUrl)}">`)
      .replace('href="/assets/portfolio.css"', `href="/assets/portfolio.css?v=${PORTFOLIO_ASSET_REV}"`)
      .replace('src="/assets/portfolio.js"', `src="/assets/portfolio.js?v=${PORTFOLIO_ASSET_REV}"`);

    const bootPayload = {
      profile,
      memories: memPage.items,
      totalMemories: memPage.total,
      hasMoreMemories: memPage.hasMore,
      gameCounts: memPage.gameCounts,
      osu,
      release,
      nowPlaying,
      guestbook,
      ...(deepMemory ? { deepMemory } : {}),
    };
    const bootTag = `<script type="application/json" id="boot-data">${safeJsonForScriptTag(bootPayload)}</script>`;
    html = html.replace('</body>', `  ${bootTag}\n</body>`);

    if (edgeCache && edgeCacheKey) {
      const cacheRes = new Response(html, {
        status: 200,
        headers: { ...headers, 'cache-control': 'public, max-age=0, s-maxage=30' },
      });
      const putTask = edgeCache.put(edgeCacheKey, cacheRes).catch(() => {});
      if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(putTask);
      else await putTask;
    }
  } catch {
    // Serve static HTML cleanly if D1 hydration fails.
  }

  return new Response(html, {
    status: 200,
    headers: canUseEdgeCache ? { ...headers, 'x-edge-cache': 'MISS' } : headers,
  });
}

export async function handlePublicApi(request, env, cors, ctx, deps) {
  const {
    authorizedSync,
    requireHttps,
    readJson,
    jsonResponse,
    parseDataUrlImage,
    maxPhotoRequestBytes,
    visionModels,
    extractJsonPayload,
  } = deps;

  const url = new URL(request.url);
  const path = url.pathname;
  const isGetOrHead = request.method === 'GET' || request.method === 'HEAD';
  const isHead = request.method === 'HEAD';

  await ensurePortfolioTables(env);

  // 1. Binary memory image endpoint (cacheable at edge for 1 year!)
  const memImgMatch = path.match(/^\/api\/public\/memories\/([A-Za-z0-9_-]{1,128})\/image$/);
  if (memImgMatch && isGetOrHead) {
    const id = memImgMatch[1];
    const row = await env?.DB?.prepare(
      'SELECT image_data, updated_at, created_at FROM public_memories WHERE id = ?'
    ).bind(id).first();
    if (!row || !row.image_data) {
      return new Response(null, { status: 404, headers: cors });
    }
    const ver = Number(row.updated_at || row.created_at) || 0;
    const etag = `"mem-${id}-${ver}"`;
    const baseHeaders = {
      'cache-control': 'public, max-age=31536000, immutable',
      etag,
      'x-content-type-options': 'nosniff',
      ...cors,
    };
    if (request.headers.get('if-none-match') === etag) {
      return new Response(null, { status: 304, headers: baseHeaders });
    }
    const decoded = decodeDataUrlBinary(await resolveMemoryDataUrl(env, id, row.image_data));
    if (!decoded) return new Response(null, { status: 404, headers: cors });
    const imgResp = new Response(isHead ? null : decoded.bytes, {
      status: 200,
      headers: {
        ...baseHeaders,
        'content-type': decoded.mime,
        'content-length': String(decoded.bytes.byteLength),
      },
    });
    if (!isHead) {
      try {
        const edgeCache = globalThis.caches?.default;
        if (edgeCache && typeof edgeCache.put === 'function') {
          const putP = edgeCache.put(request, imgResp.clone()).catch(() => {});
          if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(putP);
        }
      } catch {}
    }
    return imgResp;
  }

  // 2. Binary custom avatar endpoint
  if (path === '/api/public/avatar/image' && isGetOrHead) {
    const saved = await readPublicKv(env, 'custom_avatar');
    const dataUrl = saved?.value?.dataUrl;
    if (!dataUrl) return new Response(null, { status: 404, headers: cors });
    const ver = Number(saved?.value?.updatedAt || saved?.updatedAt) || 0;
    const etag = `"avatar-${ver}"`;
    const baseHeaders = {
      'cache-control': 'public, max-age=31536000, immutable',
      etag,
      'x-content-type-options': 'nosniff',
      ...cors,
    };
    if (request.headers.get('if-none-match') === etag) {
      return new Response(null, { status: 304, headers: baseHeaders });
    }
    const decoded = decodeDataUrlBinary(dataUrl);
    if (!decoded) return new Response(null, { status: 404, headers: cors });
    return new Response(isHead ? null : decoded.bytes, {
      status: 200,
      headers: {
        ...baseHeaders,
        'content-type': decoded.mime,
        'content-length': String(decoded.bytes.byteLength),
      },
    });
  }

  // 3. Lightweight portfolio metadata + paginated memories (NO raw Base64!)
  if (path === '/api/public/portfolio' && isGetOrHead) {
    if (isHead) {
      return new Response(null, {
        status: 200,
        headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...cors },
      });
    }
    const limit = Math.min(60, Math.max(1, Number(url.searchParams.get('limit')) || 24));
    const offset = Math.max(0, Number(url.searchParams.get('offset')) || 0);
    const game = cleanString(url.searchParams.get('game') || '', 60);
    const [profile, memPage, release, nowPlaying, guestbook] = await Promise.all([
      loadPublicProfile(env),
      listPublicMemoriesMeta(env, { limit, offset, game }),
      getVeloDeskRelease(env, ctx),
      loadPublicNowPlaying(env),
      offset === 0 ? listPublicGuestbook(env, 30) : Promise.resolve(null),
    ]);
    return jsonResponse({
      ok: true,
      profile,
      memories: memPage.items,
      totalMemories: memPage.total,
      filteredTotal: memPage.filteredTotal,
      hasMoreMemories: memPage.hasMore,
      gameCounts: memPage.gameCounts,
      release,
      nowPlaying,
      ...(guestbook !== null ? { guestbook } : {}),
    }, 200, cors);
  }

  // 3b. Public guestbook list
  if (path === '/api/public/guestbook' && isGetOrHead) {
    if (isHead) {
      return new Response(null, {
        status: 200,
        headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...cors },
      });
    }
    const items = await listPublicGuestbook(env, 40);
    return jsonResponse({ ok: true, items }, 200, cors);
  }

  // 3c. Public anonymous gamer reaction toggle (🔥 ❤️ 👑 🎯)
  if (path === '/api/public/memories/react' && request.method === 'POST') {
    if (!requireHttps(request) && url.hostname !== 'localhost') {
      return jsonResponse({ error: 'HTTPS required.' }, 400, cors);
    }
    let input;
    try {
      input = await readJson(request, 4096);
    } catch {
      return jsonResponse({ error: 'Invalid reaction payload.' }, 400, cors);
    }
    const id = cleanId(input?.id);
    const emoji = String(input?.emoji || '').trim();
    if (!id || !VALID_REACTIONS.includes(emoji)) {
      return jsonResponse({ error: 'Invalid memory id or emoji.' }, 400, cors);
    }
    const ipHash = await hashVisitorIp(getClientIp(request), env);
    if (!checkReactionRateLimit(ipHash)) {
      return jsonResponse({ error: 'Bạn bấm hơi nhanh rồi, thử lại sau ít giây nha.' }, 429, cors);
    }
    const exists = await env?.DB?.prepare('SELECT id FROM public_memories WHERE id = ?').bind(id).first();
    if (!exists || !exists.id) {
      return jsonResponse({ error: 'Memory not found.' }, 404, cors);
    }
    const existingReact = await env.DB.prepare(
      'SELECT 1 AS found FROM public_reactions WHERE memory_id = ? AND emoji = ? AND ip_hash = ?'
    ).bind(id, emoji, ipHash).first();
    let active = false;
    if (existingReact) {
      await env.DB.prepare(
        'DELETE FROM public_reactions WHERE memory_id = ? AND emoji = ? AND ip_hash = ?'
      ).bind(id, emoji, ipHash).run();
    } else {
      await env.DB.prepare(
        'INSERT OR IGNORE INTO public_reactions (memory_id, emoji, ip_hash, created_at) VALUES (?, ?, ?, ?)'
      ).bind(id, emoji, ipHash, Date.now()).run();
      active = true;
    }
    const reactions = await loadMemoryReactions(env, id);
    purgePortfolioEdgeCache(request, ctx, id);
    return jsonResponse({ ok: true, id, emoji, active, reactions }, 200, cors);
  }

  // 3d. Public 1-line minimalist guestbook submission
  if (path === '/api/public/guestbook' && request.method === 'POST') {
    if (!requireHttps(request) && url.hostname !== 'localhost') {
      return jsonResponse({ error: 'HTTPS required.' }, 400, cors);
    }
    let input;
    try {
      input = await readJson(request, 8192);
    } catch {
      return jsonResponse({ error: 'Invalid guestbook payload.' }, 400, cors);
    }
    if (typeof input?.website === 'string' && input.website.trim()) {
      return jsonResponse({ error: 'Spam rejected.' }, 400, cors);
    }
    const nickname = cleanString(String(input?.nickname || '').replace(/\s+/g, ' ').trim(), 28);
    const message = cleanString(String(input?.message || '').replace(/\s+/g, ' ').trim(), 180);
    if (!nickname || !message) {
      return jsonResponse({ error: 'Vui lòng nhập tên và lời nhắn ngắn.' }, 400, cors);
    }
    if (GUESTBOOK_LINK_RE.test(nickname) || GUESTBOOK_LINK_RE.test(message)) {
      return jsonResponse({ error: 'Sổ lưu bút chỉ nhận lời nhắn chữ ngắn gọn (không kèm link).' }, 400, cors);
    }
    const ipHash = await hashVisitorIp(getClientIp(request), env);
    const nowMs = Date.now();
    const rateRow = await env.DB.prepare(
      'SELECT COUNT(*) AS cnt, MAX(created_at) AS last_ts FROM public_guestbook WHERE ip_hash = ? AND created_at > ?'
    ).bind(ipHash, nowMs - 86400 * 1000).first();
    const lastTs = Number(rateRow?.last_ts) || 0;
    const dayCount = Number(rateRow?.cnt) || 0;
    if (lastTs && (nowMs - lastTs) < GUESTBOOK_COOLDOWN_MS) {
      return jsonResponse({ error: 'Bạn vừa gửi lời nhắn rồi — đợi 45 giây nữa nha.' }, 429, cors);
    }
    if (dayCount >= GUESTBOOK_MAX_PER_DAY) {
      return jsonResponse({ error: 'Đã đạt giới hạn 5 lời nhắn/ngày.' }, 429, cors);
    }
    const id = crypto.randomUUID();
    await env.DB.prepare(
      'INSERT INTO public_guestbook (id, nickname, message, pinned, ip_hash, created_at) VALUES (?, ?, ?, 0, ?, ?)'
    ).bind(id, nickname, message, ipHash, nowMs).run();
    await env.DB.prepare(
      'DELETE FROM public_guestbook WHERE pinned = 0 AND id NOT IN (SELECT id FROM public_guestbook ORDER BY pinned DESC, created_at DESC LIMIT ?)'
    ).bind(GUESTBOOK_MAX_ROWS).run().catch(() => {});
    purgePortfolioEdgeCache(request, ctx);
    const items = await listPublicGuestbook(env, 30);
    return jsonResponse({
      ok: true,
      entry: { id, nickname, message, pinned: false, createdAt: nowMs },
      items,
    }, 200, cors);
  }

  // 4. osu! live stats + rank/PP sparkline with SWR
  if (path === '/api/public/osu' && isGetOrHead) {
    if (isHead) {
      return new Response(null, {
        status: 200,
        headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...cors },
      });
    }
    const profile = await loadPublicProfile(env);
    const wantsRefresh = url.searchParams.get('refresh') === '1';
    const allowForce = wantsRefresh && authorizedSync(request, env);
    const osu = await getPublicOsuData(env, profile.osuUserId, allowForce, ctx);
    return jsonResponse({ ok: true, osu }, 200, cors);
  }

  // 5b. Live Web Now Playing / osu! status polling endpoint
  if (path === '/api/public/now-playing' && isGetOrHead) {
    if (isHead) {
      return new Response(null, {
        status: 200,
        headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...cors },
      });
    }
    const nowPlaying = await loadPublicNowPlaying(env);
    return jsonResponse({ ok: true, nowPlaying }, 200, cors);
  }

  // 5. Latest VeloDesk GitHub release (SWR 1h)
  if (path === '/api/public/velodesk-release' && isGetOrHead) {
    if (isHead) {
      return new Response(null, {
        status: 200,
        headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...cors },
      });
    }
    const release = await getVeloDeskRelease(env, ctx);
    return jsonResponse({ ok: true, release }, 200, cors);
  }

  // 6. Dedicated Owner auth verify + rate limit (zero private data exposure!)
  if (path === '/api/public/auth/verify' && request.method === 'POST') {
    if (!requireHttps(request) && url.hostname !== 'localhost') {
      return jsonResponse({ error: 'HTTPS required.' }, 400, cors);
    }
    const ip = getClientIp(request);
    const limitState = checkAuthRateLimit(ip);
    if (limitState.blocked) {
      return jsonResponse(
        { error: `Quá nhiều lần nhập sai khóa. Thử lại sau ${limitState.retryAfterSec}s.` },
        429,
        { ...cors, 'retry-after': String(limitState.retryAfterSec) }
      );
    }
    if (!authorizedSync(request, env)) {
      recordAuthFailure(ip);
      return jsonResponse({ error: 'Sync Key is invalid.' }, 401, cors);
    }
    authFailureBuckets.delete(ip);
    return jsonResponse({ ok: true }, 200, cors);
  }

  // 7. Owner-only JSON backup export
  if (path === '/api/public/backup' && request.method === 'GET') {
    if (!requireHttps(request) && url.hostname !== 'localhost') {
      return jsonResponse({ error: 'HTTPS required.' }, 400, cors);
    }
    if (!authorizedSync(request, env)) {
      return jsonResponse({ error: 'Unauthorized.' }, 401, cors);
    }
    const [profile, memPage, nowPlaying, rawImagesRes, customAvatarRow] = await Promise.all([
      loadPublicProfile(env),
      listPublicMemoriesMeta(env, { limit: MAX_PUBLIC_MEMORIES, offset: 0 }),
      loadPublicNowPlaying(env),
      env?.DB?.prepare?.('SELECT id, image_data FROM public_memories ORDER BY created_at DESC LIMIT ?')
        ?.bind(MAX_PUBLIC_MEMORIES).all?.().catch(() => null),
      readPublicKv(env, 'custom_avatar'),
    ]);
    const imageMap = new Map();
    for (const r of (Array.isArray(rawImagesRes?.results) ? rawImagesRes.results : [])) {
      if (r && r.id && r.image_data) imageMap.set(String(r.id), r.image_data);
    }
    const memoriesWithData = await Promise.all(
      memPage.items.map(async (item) => ({
        ...item,
        imageData: await resolveMemoryDataUrl(env, item.id, imageMap.get(item.id) || ''),
      }))
    );
    const customAvatarDataUrl = (customAvatarRow?.value && customAvatarRow.value.dataUrl) || '';
    const dateTag = new Date().toISOString().slice(0, 10);
    return jsonResponse({
      exportedAt: new Date().toISOString(),
      schemaVersion: 2,
      profile,
      customAvatarDataUrl,
      pinnedIds: memPage.pinnedIds,
      memories: memoriesWithData,
      nowPlaying,
    }, 200, {
      ...cors,
      'content-disposition': `attachment; filename="gkiet-portfolio-backup-${dateTag}.json"`,
    });
  }

  // All remaining mutations require HTTPS + Owner Sync Key (with rate limit protection)
  if (request.method === 'POST') {
    if (!requireHttps(request) && url.hostname !== 'localhost') {
      return jsonResponse({ error: 'HTTPS required.' }, 400, cors);
    }
    const ip = getClientIp(request);
    const limitState = checkAuthRateLimit(ip);
    if (limitState.blocked) {
      return jsonResponse(
        { error: `Quá nhiều lần xác thực thất bại. Thử lại sau ${limitState.retryAfterSec}s.` },
        429,
        { ...cors, 'retry-after': String(limitState.retryAfterSec) }
      );
    }
    if (!authorizedSync(request, env)) {
      recordAuthFailure(ip);
      return jsonResponse({ error: 'Unauthorized.' }, 401, cors);
    }
    authFailureBuckets.delete(ip);
  }

  if (path === '/api/public/profile' && request.method === 'POST') {
    let input;
    try {
      input = await readJson(request);
    } catch {
      return jsonResponse({ error: 'Invalid profile payload.' }, 400, cors);
    }
    const current = await loadPublicProfile(env);
    const profile = sanitizePublicProfile(input, current);
    await writePublicKv(env, 'profile', profile, Date.now());
    purgePortfolioEdgeCache(request, ctx);
    return jsonResponse({ ok: true, profile }, 200, cors);
  }

  if (path === '/api/public/avatar' && request.method === 'POST') {
    let input;
    try {
      input = await readJson(request, 600 * 1024);
    } catch {
      return jsonResponse({ error: 'Invalid avatar payload.' }, 400, cors);
    }
    const current = await loadPublicProfile(env);
    if (input?.clear === true) {
      const profile = sanitizePublicProfile({ customAvatar: false, avatarVersion: 0 }, current);
      await writePublicKv(env, 'profile', profile, Date.now());
      purgePortfolioEdgeCache(request, ctx);
      return jsonResponse({ ok: true, profile }, 200, cors);
    }
    const parsedImg = parsePublicImageDataUrl(input?.imageDataUrl || '', MAX_PUBLIC_AVATAR_BYTES);
    if (!parsedImg) return jsonResponse({ error: 'Unsupported avatar format (use WebP, JPEG, or PNG).' }, 400, cors);
    if (parsedImg.tooLarge) return jsonResponse({ error: 'Avatar image exceeds 260 KB limit.' }, 413, cors);
    const nowMs = Date.now();
    await writePublicKv(env, 'custom_avatar', { dataUrl: parsedImg.dataUrl, updatedAt: nowMs }, nowMs);
    const profile = sanitizePublicProfile({ customAvatar: true, avatarVersion: nowMs }, current);
    await writePublicKv(env, 'profile', profile, nowMs);
    purgePortfolioEdgeCache(request, ctx);
    return jsonResponse({ ok: true, profile }, 200, cors);
  }

  if (path === '/api/public/now-playing' && request.method === 'POST') {
    let input;
    try {
      input = await readJson(request, 16 * 1024);
    } catch {
      return jsonResponse({ error: 'Invalid now-playing payload.' }, 400, cors);
    }
    const isPlaying = Boolean(input?.isPlaying && String(input?.track || '').trim());
    const track = isPlaying ? cleanString(String(input?.track || '').trim(), 120) : '';
    const artist = isPlaying ? cleanString(String(input?.artist || '').trim(), 100) : '';
    const album = isPlaying ? cleanString(String(input?.album || '').trim(), 100) : '';
    const source = cleanString(String(input?.source || 'Spotify').trim(), 32) || 'Spotify';
    const lyricLine = isPlaying ? cleanString(String(input?.lyricLine || '').trim(), 140) : '';
    const osuRunning = Boolean(input?.osuRunning);
    const osuBeatmap = osuRunning ? cleanString(String(input?.osuBeatmap || '').trim(), 120) : '';
    const nowMs = Date.now();
    const record = {
      track,
      artist,
      album,
      isPlaying,
      source,
      lyricLine,
      osuRunning,
      osuBeatmap,
      updatedAt: nowMs,
    };
    await writePublicKv(env, 'now_playing', record, nowMs);
    purgePortfolioEdgeCache(request, ctx);
    return jsonResponse({ ok: true, nowPlaying: (isPlaying || osuRunning) ? record : null }, 200, cors);
  }

  if (path === '/api/public/detect-game' && request.method === 'POST') {
    let input;
    try {
      input = await readJson(request, maxPhotoRequestBytes);
    } catch {
      return jsonResponse({ error: 'Invalid image payload.' }, 400, cors);
    }
    const parsedImg = parseDataUrlImage(input?.imageDataUrl || '');
    if (!parsedImg || parsedImg.tooLarge) {
      return jsonResponse({ error: 'Invalid or oversized image.' }, 400, cors);
    }
    const detected = await detectGameFromScreenshot(env, parsedImg.dataUrl, { visionModels, extractJsonPayload });
    return jsonResponse({ ok: true, ...detected }, 200, cors);
  }

  if (path === '/api/public/memories' && request.method === 'POST') {
    let input;
    try {
      input = await readJson(request, 8 * 1024 * 1024);
    } catch {
      return jsonResponse({ error: 'Invalid memory payload.' }, 400, cors);
    }
    const id = cleanId(input?.id) || crypto.randomUUID();
    const game = cleanString(String(input?.game || '').trim(), 60);
    const title = cleanString(String(input?.title || '').trim(), 140);
    const badge = cleanString(String(input?.badge || '').trim(), 60);
    const caption = cleanString(String(input?.caption || '').trim(), 600);
    const linkUrl = cleanHttpsUrl(input?.linkUrl || '', 300);
    if (!game || !title) {
      return jsonResponse({ error: 'Game and title are required.' }, 400, cors);
    }

    const existing = await env.DB.prepare(
      'SELECT id, image_data, created_at FROM public_memories WHERE id = ?'
    ).bind(id).first();

    let imageData = existing?.image_data || '';
    if (input?.imageDataUrl) {
      const parsedImg = parsePublicImageDataUrl(input.imageDataUrl, MAX_PUBLIC_IMAGE_BYTES);
      if (!parsedImg) return jsonResponse({ error: 'Unsupported image format (use WebP, JPEG, or PNG).' }, 400, cors);
      if (parsedImg.tooLarge) return jsonResponse({ error: 'Compressed image exceeds 4.8 MB limit.' }, 413, cors);
      imageData = await storeMemoryImageChunks(env, id, parsedImg.dataUrl, parsedImg.mime);
    }
    if (!imageData) {
      return jsonResponse({ error: 'Screenshot image is required.' }, 400, cors);
    }

    const nowMs = Date.now();
    const createdAt = Number(existing?.created_at) || nowMs;
    await env.DB.prepare(
      'INSERT INTO public_memories (id, game, title, badge, caption, link_url, image_data, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET game = excluded.game, title = excluded.title, badge = excluded.badge, caption = excluded.caption, link_url = excluded.link_url, image_data = excluded.image_data, updated_at = excluded.updated_at'
    ).bind(id, game, title, badge, caption, linkUrl, imageData, createdAt, nowMs).run();

    await env.DB.prepare(
      'DELETE FROM public_memories WHERE id NOT IN (SELECT id FROM public_memories ORDER BY created_at DESC LIMIT ?)'
    ).bind(MAX_PUBLIC_MEMORIES).run().catch(() => {});
    await env.DB.prepare(
      'DELETE FROM public_memory_chunks WHERE memory_id NOT IN (SELECT id FROM public_memories)'
    ).run().catch(() => {});

    if (typeof input?.pinned === 'boolean') {
      const curPinned = await loadPinnedIds(env);
      const nextPinned = input.pinned
        ? [id, ...curPinned.filter((x) => x !== id)].slice(0, 24)
        : curPinned.filter((x) => x !== id);
      await writePublicKv(env, 'pinned_memories', nextPinned, nowMs).catch(() => {});
    }

    const memPage = await listPublicMemoriesMeta(env, { limit: 24, offset: 0 });
    purgePortfolioEdgeCache(request, ctx, id);
    const item = memPage.items.find((x) => x.id === id) || {
      id,
      game,
      title,
      badge,
      caption,
      linkUrl,
      pinned: memPage.pinnedIds.includes(id),
      reactions: {},
      imageUrl: `/api/public/memories/${encodeURIComponent(id)}/image?v=${nowMs}`,
      createdAt,
      updatedAt: nowMs,
    };
    return jsonResponse({
      ok: true,
      item,
      memories: memPage.items,
      totalMemories: memPage.total,
      hasMoreMemories: memPage.hasMore,
      gameCounts: memPage.gameCounts,
    }, 200, cors);
  }

  if (path === '/api/public/memories/pin' && request.method === 'POST') {
    let input;
    try {
      input = await readJson(request);
    } catch {
      return jsonResponse({ error: 'Invalid request.' }, 400, cors);
    }
    const id = cleanId(input?.id);
    if (!id) return jsonResponse({ error: 'Missing memory id.' }, 400, cors);
    const curPinned = await loadPinnedIds(env);
    const shouldPin = typeof input?.pinned === 'boolean' ? input.pinned : !curPinned.includes(id);
    const nextPinned = shouldPin
      ? [id, ...curPinned.filter((x) => x !== id)].slice(0, 24)
      : curPinned.filter((x) => x !== id);
    await writePublicKv(env, 'pinned_memories', nextPinned, Date.now());
    purgePortfolioEdgeCache(request, ctx, id);
    const memPage = await listPublicMemoriesMeta(env, { limit: 24, offset: 0 });
    return jsonResponse({
      ok: true,
      id,
      pinned: shouldPin,
      pinnedIds: nextPinned,
      memories: memPage.items,
      totalMemories: memPage.total,
      hasMoreMemories: memPage.hasMore,
      gameCounts: memPage.gameCounts,
    }, 200, cors);
  }

  if (path === '/api/public/memories/delete' && request.method === 'POST') {
    let input;
    try {
      input = await readJson(request);
    } catch {
      return jsonResponse({ error: 'Invalid request.' }, 400, cors);
    }
    const id = cleanId(input?.id);
    if (!id) return jsonResponse({ error: 'Missing memory id.' }, 400, cors);
    await env.DB.prepare('DELETE FROM public_memories WHERE id = ?').bind(id).run();
    await env.DB.prepare('DELETE FROM public_memory_chunks WHERE memory_id = ?').bind(id).run().catch(() => {});
    await env.DB.prepare('DELETE FROM public_reactions WHERE memory_id = ?').bind(id).run().catch(() => {});
    const curPinned = await loadPinnedIds(env);
    if (curPinned.includes(id)) {
      await writePublicKv(env, 'pinned_memories', curPinned.filter((x) => x !== id), Date.now()).catch(() => {});
    }
    purgePortfolioEdgeCache(request, ctx, id);
    const memPage = await listPublicMemoriesMeta(env, { limit: 24, offset: 0 });
    return jsonResponse({
      ok: true,
      id,
      memories: memPage.items,
      totalMemories: memPage.total,
      hasMoreMemories: memPage.hasMore,
      gameCounts: memPage.gameCounts,
    }, 200, cors);
  }

  if (path === '/api/public/guestbook/moderate' && request.method === 'POST') {
    let input;
    try {
      input = await readJson(request);
    } catch {
      return jsonResponse({ error: 'Invalid request.' }, 400, cors);
    }
    const id = cleanId(input?.id);
    const action = String(input?.action || '').trim().toLowerCase();
    if (!id || !['delete', 'pin', 'unpin'].includes(action)) {
      return jsonResponse({ error: 'Invalid moderation request.' }, 400, cors);
    }
    if (action === 'delete') {
      await env.DB.prepare('DELETE FROM public_guestbook WHERE id = ?').bind(id).run();
    } else {
      await env.DB.prepare('UPDATE public_guestbook SET pinned = ? WHERE id = ?').bind(action === 'pin' ? 1 : 0, id).run();
    }
    purgePortfolioEdgeCache(request, ctx);
    const items = await listPublicGuestbook(env, 30);
    return jsonResponse({ ok: true, id, action, items }, 200, cors);
  }

  return jsonResponse({ error: 'Not found.' }, 404, cors);
}
