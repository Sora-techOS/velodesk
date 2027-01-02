use reqwest::blocking::Client;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, LogicalSize, Manager, Size, WindowEvent};
use tauri_plugin_notification::NotificationExt;
use tauri_plugin_opener::OpenerExt;
use tauri_plugin_updater::UpdaterExt;

static IS_QUITTING: AtomicBool = AtomicBool::new(false);
static IS_WINDOW_HIDDEN: AtomicBool = AtomicBool::new(false);
static IS_DESKTOP_LYRICS_VISIBLE: AtomicBool = AtomicBool::new(false);
static IS_DESKTOP_LYRICS_LOCKED: AtomicBool = AtomicBool::new(true);
static SUSPEND_SEQ: AtomicU64 = AtomicU64::new(0);
static ACTIVE_AUDIO_HINT: std::sync::OnceLock<Mutex<String>> = std::sync::OnceLock::new();

const MAX_QUICK_DROP_BYTES: usize = 25 * 1024 * 1024;
const EXPLORER_MENU_REG_KEY: &str = r"Software\Classes\*\shell\VeloDeskSendToPhone";
const EXPLORER_MENU_CMD_KEY: &str = r"Software\Classes\*\shell\VeloDeskSendToPhone\command";
const DEFAULT_CLOUD_URL: &str = "https://gkietsosad.pages.dev";

fn active_audio_hint_cell() -> &'static Mutex<String> {
    ACTIVE_AUDIO_HINT.get_or_init(|| Mutex::new("spotify".to_string()))
}

fn set_active_audio_hint(hint: &str) {
    if let Ok(mut guard) = active_audio_hint_cell().lock() {
        *guard = hint.to_ascii_lowercase();
    }
}

fn get_active_audio_hint() -> String {
    active_audio_hint_cell()
        .lock()
        .map(|g| g.clone())
        .unwrap_or_else(|_| "spotify".to_string())
}

const DEFAULT_WINDOW_WIDTH: f64 = 1180.0;
const DEFAULT_WINDOW_HEIGHT: f64 = 700.0;
const MIN_WINDOW_WIDTH: f64 = 780.0;
const MIN_WINDOW_HEIGHT: f64 = 520.0;

fn clamp_initial_window_size(work_w: f64, work_h: f64) -> (f64, f64) {
    let max_w = (work_w - 32.0).max(MIN_WINDOW_WIDTH);
    let max_h = (work_h - 48.0).max(MIN_WINDOW_HEIGHT);
    (
        DEFAULT_WINDOW_WIDTH.min(max_w).round(),
        DEFAULT_WINDOW_HEIGHT.min(max_h).round(),
    )
}

const WINDOWS_TO_UNIX_EPOCH_TICKS: i64 = 116_444_736_000_000_000;

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct SpotifyPayload {
    found: bool,
    playing: bool,
    track: String,
    artist: String,
    album: String,
    source: String,
    thumbnail: String,
    position_ms: u64,
    duration_ms: u64,
    captured_at_ms: u64,
    can_seek: bool,
    volume: f32,
    muted: bool,
    osu_running: bool,
    osu_beatmap: String,
}

impl Default for SpotifyPayload {
    fn default() -> Self {
        Self {
            found: false,
            playing: false,
            track: String::new(),
            artist: String::new(),
            album: String::new(),
            source: "Spotify".to_string(),
            thumbnail: String::new(),
            position_ms: 0,
            duration_ms: 0,
            captured_at_ms: 0,
            can_seek: false,
            volume: 1.0,
            muted: false,
            osu_running: false,
            osu_beatmap: String::new(),
        }
    }
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
struct DesktopLyricsState {
    visible: bool,
    locked: bool,
}

fn current_desktop_lyrics_state() -> DesktopLyricsState {
    DesktopLyricsState {
        visible: IS_DESKTOP_LYRICS_VISIBLE.load(Ordering::SeqCst),
        locked: IS_DESKTOP_LYRICS_LOCKED.load(Ordering::SeqCst),
    }
}

#[derive(Default)]
struct SpotifyState(Arc<Mutex<SpotifyPayload>>);

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct LyricsLookupResult {
    found: bool,
    instrumental: bool,
    synced_lyrics: String,
    plain_lyrics: String,
    track_name: String,
    artist_name: String,
    duration: f64,
    source: String,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct LrcLibRecord {
    track_name: Option<String>,
    artist_name: Option<String>,
    duration: Option<f64>,
    instrumental: Option<bool>,
    synced_lyrics: Option<String>,
    plain_lyrics: Option<String>,
}

fn unix_now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn compute_smtc_position_ms(
    pos_ticks: i64,
    duration_ticks: i64,
    last_updated_ticks: i64,
    now_unix_ms: u64,
    playing: bool,
) -> u64 {
    let base_ms = (pos_ticks / 10_000).max(0) as u64;
    let duration_ms = (duration_ticks / 10_000).max(0) as u64;
    let mut est_ms = base_ms;

    if playing && last_updated_ticks > WINDOWS_TO_UNIX_EPOCH_TICKS {
        let now_win_ticks =
            (now_unix_ms as i64).saturating_mul(10_000).saturating_add(WINDOWS_TO_UNIX_EPOCH_TICKS);
        let elapsed_ticks = now_win_ticks.saturating_sub(last_updated_ticks);
        if elapsed_ticks > 0 {
            let elapsed_ms = (elapsed_ticks / 10_000) as u64;
            if elapsed_ms < 3_600_000 {
                est_ms = base_ms.saturating_add(elapsed_ms);
            }
        }
    }

    if duration_ms > 0 {
        est_ms.min(duration_ms)
    } else {
        est_ms
    }
}

#[derive(Default)]
struct TimelineTracker {
    track_key: String,
    last_raw_pos_ms: u64,
    anchor_pos_ms: u64,
    anchor_instant: Option<Instant>,
    was_playing: bool,
}

impl TimelineTracker {
    fn resolve(
        &mut self,
        track_key: &str,
        raw_pos_ticks: i64,
        duration_ticks: i64,
        last_updated_ticks: i64,
        now_unix_ms: u64,
        playing: bool,
    ) -> u64 {
        let raw_pos_ms = (raw_pos_ticks / 10_000).max(0) as u64;
        let duration_ms = (duration_ticks / 10_000).max(0) as u64;

        if last_updated_ticks > WINDOWS_TO_UNIX_EPOCH_TICKS {
            let computed = compute_smtc_position_ms(
                raw_pos_ticks,
                duration_ticks,
                last_updated_ticks,
                now_unix_ms,
                playing,
            );
            self.track_key = track_key.to_string();
            self.last_raw_pos_ms = raw_pos_ms;
            self.anchor_pos_ms = computed;
            self.anchor_instant = Some(Instant::now());
            self.was_playing = playing;
            return computed;
        }

        let now = Instant::now();
        if self.track_key != track_key
            || self.anchor_instant.is_none()
            || self.last_raw_pos_ms != raw_pos_ms
            || self.was_playing != playing
        {
            self.track_key = track_key.to_string();
            self.last_raw_pos_ms = raw_pos_ms;
            self.anchor_pos_ms = raw_pos_ms;
            self.anchor_instant = Some(now);
            self.was_playing = playing;
        }

        let mut est_ms = self.anchor_pos_ms;
        if playing {
            if let Some(inst) = self.anchor_instant {
                est_ms = est_ms.saturating_add(now.duration_since(inst).as_millis() as u64);
            }
        }
        if duration_ms > 0 {
            est_ms.min(duration_ms)
        } else {
            est_ms
        }
    }
}

fn strip_paren_suffixes(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    let chars: Vec<char> = input.chars().collect();
    let mut i = 0;
    while i < chars.len() {
        let ch = chars[i];
        let close = match ch {
            '(' => Some(')'),
            '[' => Some(']'),
            '（' => Some('）'),
            '【' => Some('】'),
            _ => None,
        };
        if let Some(close_ch) = close {
            let mut j = i + 1;
            while j < chars.len() && chars[j] != close_ch {
                j += 1;
            }
            if j < chars.len() {
                let inner: String = chars[i + 1..j].iter().collect();
                let lower = inner.to_ascii_lowercase();
                let preserve = lower.contains("remix")
                    || lower.contains("sped up")
                    || lower.contains("slowed");
                let noisy = !preserve
                    && (lower.contains("remaster")
                        || lower.contains("feat.")
                        || lower.contains("feat ")
                        || lower.contains("ft.")
                        || lower.contains("from \"")
                        || lower.contains("from '")
                        || lower.contains("official")
                        || lower.contains("visualizer")
                        || lower.contains("audio")
                        || lower.contains("lyric")
                        || lower.contains("music video")
                        || lower.contains(" mv")
                        || lower == "mv"
                        || lower.contains("version")
                        || lower.contains("ver.")
                        || lower.contains("edit")
                        || lower.contains("mono")
                        || lower.contains("stereo")
                        || lower.contains("deluxe")
                        || lower.contains("bonus")
                        || lower.contains("anniversary")
                        || lower.contains("live")
                        || lower.contains("soundtrack")
                        || lower.contains("ost")
                        || inner.contains("主题曲")
                        || inner.contains("主題曲")
                        || inner.contains("片尾曲")
                        || inner.contains("插曲")
                        || inner.contains("推广曲")
                        || inner.contains("推廣曲")
                        || inner.contains("影视")
                        || inner.contains("影視")
                        || inner.contains("伴奏")
                        || inner.contains("版"));
                if noisy {
                    i = j + 1;
                    continue;
                }
            }
        }
        out.push(ch);
        i += 1;
    }
    out.split_whitespace().collect::<Vec<_>>().join(" ")
}

fn clean_spotify_track_and_artist(track: &str, artist: &str) -> (String, String) {
    let mut t = strip_paren_suffixes(track.trim());
    for sep in [" - ", " — ", " – ", " | "] {
        if let Some((head, tail)) = t.split_once(sep) {
            let tail_low = tail.to_ascii_lowercase();
            let preserve = tail_low.contains("remix")
                || tail_low.contains("sped up")
                || tail_low.contains("slowed");
            if !preserve
                && (tail_low.contains("remaster")
                    || tail_low.contains("from \"")
                    || tail_low.contains("from '")
                    || tail_low.contains("official")
                    || tail_low.contains("visualizer")
                    || tail_low.contains("audio")
                    || tail_low.contains("lyric")
                    || tail_low.contains("music video")
                    || tail_low.trim() == "mv"
                    || tail_low.contains("radio edit")
                    || tail_low.contains("single")
                    || tail_low.contains("ver.")
                    || tail_low.contains("version")
                    || tail_low.contains("live")
                    || tail_low.contains("acoustic")
                    || tail_low.contains("mono")
                    || tail_low.contains("stereo")
                    || tail_low.contains("deluxe")
                    || tail_low.contains("anniversary")
                    || tail_low.contains("ost")
                    || tail_low.contains("soundtrack")
                    || tail_low.contains("mix")
                    || tail_low.contains("202")
                    || tail_low.contains("201")
                    || tail_low.contains("200")
                    || tail_low.contains("199"))
            {
                t = head.trim().to_string();
                break;
            }
        }
    }
    if t.is_empty() {
        t = track.trim().to_string();
    }

    let primary_artist = artist
        .split([',', ';', '、', '/'])
        .next()
        .unwrap_or(artist)
        .split(" feat. ")
        .next()
        .unwrap_or(artist)
        .split(" ft. ")
        .next()
        .unwrap_or(artist)
        .split(" & ")
        .next()
        .unwrap_or(artist)
        .trim()
        .to_string();
    let a = if primary_artist.is_empty() {
        artist.trim().to_string()
    } else {
        primary_artist
    };
    (t, a)
}

fn fold_char(c: char) -> char {
    match c {
        'à' | 'á' | 'ạ' | 'ả' | 'ã' | 'â' | 'ầ' | 'ấ' | 'ậ' | 'ẩ' | 'ẫ' | 'ă' | 'ằ' | 'ắ' | 'ặ'
        | 'ẳ' | 'ẵ' | 'À' | 'Á' | 'Ạ' | 'Ả' | 'Ã' | 'Â' | 'Ầ' | 'Ấ' | 'Ậ' | 'Ẩ' | 'Ẫ' | 'Ă'
        | 'Ằ' | 'Ắ' | 'Ặ' | 'Ẳ' | 'Ẵ' => 'a',
        'è' | 'é' | 'ẹ' | 'ẻ' | 'ẽ' | 'ê' | 'ề' | 'ế' | 'ệ' | 'ể' | 'ễ' | 'È' | 'É' | 'Ẹ' | 'Ẻ'
        | 'Ẽ' | 'Ê' | 'Ề' | 'Ế' | 'Ệ' | 'Ể' | 'Ễ' => 'e',
        'ì' | 'í' | 'ị' | 'ỉ' | 'ĩ' | 'Ì' | 'Í' | 'Ị' | 'Ỉ' | 'Ĩ' => 'i',
        'ò' | 'ó' | 'ọ' | 'ỏ' | 'õ' | 'ô' | 'ồ' | 'ố' | 'ộ' | 'ổ' | 'ỗ' | 'ơ' | 'ờ' | 'ớ' | 'ợ'
        | 'ở' | 'ỡ' | 'Ò' | 'Ó' | 'Ọ' | 'Ỏ' | 'Õ' | 'Ô' | 'Ồ' | 'Ố' | 'Ộ' | 'Ổ' | 'Ỗ' | 'Ơ'
        | 'Ờ' | 'Ớ' | 'Ợ' | 'Ở' | 'Ỡ' => 'o',
        'ù' | 'ú' | 'ụ' | 'ủ' | 'ũ' | 'ư' | 'ừ' | 'ứ' | 'ự' | 'ử' | 'ữ' | 'Ù' | 'Ú' | 'Ụ' | 'Ủ'
        | 'Ũ' | 'Ư' | 'Ừ' | 'Ứ' | 'Ự' | 'Ử' | 'Ữ' => 'u',
        'ỳ' | 'ý' | 'ỵ' | 'ỷ' | 'ỹ' | 'Ỳ' | 'Ý' | 'Ỵ' | 'Ỷ' | 'Ỹ' => 'y',
        'đ' | 'Đ' => 'd',
        // Common Traditional -> Simplified Chinese characters in C-pop titles & artists
        '倫' => '伦', '陳' => '陈', '張' => '张', '鄧' => '邓', '傑' => '杰', '學' => '学',
        '愛' => '爱', '聽' => '听', '說' => '说', '氣' => '气', '賓' => '宾', '員' => '员',
        '語' => '语', '風' => '风', '雲' => '云', '夢' => '梦', '戀' => '恋', '淚' => '泪',
        '傷' => '伤', '過' => '过', '時' => '时', '間' => '间', '還' => '还', '這' => '这',
        '個' => '个', '們' => '们', '來' => '来', '會' => '会', '對' => '对', '開' => '开',
        '關' => '关', '電' => '电', '話' => '话', '長' => '长', '東' => '东', '車' => '车',
        '馬' => '马', '鳥' => '鸟', '魚' => '鱼', '龍' => '龙', '華' => '华', '國' => '国',
        '體' => '体', '點' => '点', '裡' => '里', '後' => '后', '發' => '发', '樂' => '乐',
        '詞' => '词', '聲' => '声', '響' => '响', '紅' => '红', '綠' => '绿', '藍' => '蓝',
        '黃' => '黄', '銀' => '银', '門' => '门', '問' => '问', '聞' => '闻', '閃' => '闪',
        '陽' => '阳', '陰' => '阴', '難' => '难', '霧' => '雾', '靜' => '静', '順' => '顺',
        '願' => '愿', '顏' => '颜', '飛' => '飞', '驚' => '惊', '鮮' => '鲜', '齊' => '齐',
        '誰' => '谁', '讓' => '让', '別' => '别', '為' => '为', '無' => '无', '與' => '与',
        '給' => '给', '錯' => '错', '認' => '认', '見' => '见', '覺' => '觉', '親' => '亲',
        '記' => '记', '畫' => '画', '遠' => '远', '離' => '离', '歲' => '岁', '邊' => '边',
        '轉' => '转', '輕' => '轻', '總' => '总', '經' => '经', '線' => '线', '結' => '结',
        '絕' => '绝', '終' => '终', '續' => '续', '約' => '约', '紙' => '纸', '擁' => '拥',
        '歡' => '欢', '實' => '实', '寫' => '写', '寶' => '宝', '將' => '将', '應' => '应',
        '戰' => '战', '戶' => '户', '舊' => '旧', '書' => '书', '當' => '当', '種' => '种',
        '稱' => '称', '變' => '变', '請' => '请', '許' => '许', '讀' => '读', '謝' => '谢',
        '講' => '讲', '證' => '证', '識' => '识', '態' => '态', '懷' => '怀', '雙' => '双',
        '兩' => '两', '單' => '单', '幾' => '几', '廣' => '广', '慶' => '庆', '歸' => '归',
        '殘' => '残', '熱' => '热', '燈' => '灯', '煙' => '烟', '獨' => '独', '現' => '现',
        '環' => '环', '盡' => '尽', '眾' => '众', '葉' => '叶', '藥' => '药', '視' => '视',
        '觸' => '触', '詩' => '诗', '試' => '试', '滿' => '满', '漁' => '渔', '溫' => '温',
        '滅' => '灭', '濕' => '湿', '爛' => '烂', '燦' => '灿', '靈' => '灵', '萬' => '万',
        '麗' => '丽', '義' => '义', '烏' => '乌', '習' => '习', '買' => '买', '亂' => '乱',
        '亞' => '亚', '產' => '产', '僅' => '仅', '從' => '从', '優' => '优', '傳' => '传',
        '傾' => '倾', '備' => '备', '偽' => '伪', '價' => '价', '兒' => '儿', '兌' => '兑',
        '黨' => '党', '興' => '兴', '養' => '养', '軍' => '军', '農' => '农', '準' => '准',
        '涼' => '凉', '蘇' => '苏', '蕭' => '萧', '鄭' => '郑', '劉' => '刘', '趙' => '赵',
        '楊' => '杨', '孫' => '孙', '韓' => '韩', '羅' => '罗', '鐘' => '钟', '鍾' => '钟',
        '韋' => '韦', '譚' => '谭', '盧' => '卢', '莊' => '庄', '鄒' => '邹', '龐' => '庞',
        '顧' => '顾', '賴' => '赖',
        _ => c,
    }
}

fn normalize_cmp(s: &str) -> String {
    s.chars()
        .filter(|c| !c.is_whitespace() && !c.is_ascii_punctuation() && !"·・（）【】「」『』《》〈〉，。！？、；：".contains(*c))
        .map(fold_char)
        .flat_map(|c| c.to_lowercase())
        .collect::<String>()
}

fn is_cjk_char(c: char) -> bool {
    matches!(c as u32, 0x3400..=0x4DBF | 0x4E00..=0x9FFF | 0x3040..=0x30FF | 0xAC00..=0xD7AF)
}

fn cjk_overlap_ratio(a: &str, b: &str) -> f64 {
    let ca: Vec<char> = a.chars().filter(|c| is_cjk_char(*c)).collect();
    let cb: Vec<char> = b.chars().filter(|c| is_cjk_char(*c)).collect();
    if ca.is_empty() || cb.is_empty() {
        return 0.0;
    }
    let mut matched = 0usize;
    for ch in &ca {
        if cb.contains(ch) {
            matched += 1;
        }
    }
    matched as f64 / ca.len().max(cb.len()) as f64
}

fn pick_best_lrclib_candidate(
    candidates: &[LrcLibRecord],
    clean_track: &str,
    primary_artist: &str,
    duration_sec: u64,
) -> Option<LrcLibRecord> {
    let want_track = normalize_cmp(clean_track);
    let want_artist = normalize_cmp(primary_artist);

    let mut best: Option<(i64, &LrcLibRecord)> = None;
    for rec in candidates {
        let has_synced = rec
            .synced_lyrics
            .as_deref()
            .map(|s| !s.trim().is_empty())
            .unwrap_or(false);
        let has_plain = rec
            .plain_lyrics
            .as_deref()
            .map(|s| !s.trim().is_empty())
            .unwrap_or(false);
        let is_inst = rec.instrumental.unwrap_or(false);
        if !has_synced && !has_plain && !is_inst {
            continue;
        }

        let mut score: i64 = 0;
        if has_synced {
            score += 100;
        } else if is_inst {
            score += 60;
        } else if has_plain {
            score += 20;
        }

        let rec_track = normalize_cmp(rec.track_name.as_deref().unwrap_or(""));
        if !want_track.is_empty() && !rec_track.is_empty() {
            if rec_track == want_track {
                score += 60;
            } else if rec_track.contains(&want_track) || want_track.contains(&rec_track) {
                score += 34;
            } else if cjk_overlap_ratio(&rec_track, &want_track) >= 0.66 {
                score += 32;
            }
        }

        let rec_artist = normalize_cmp(rec.artist_name.as_deref().unwrap_or(""));
        if !want_artist.is_empty() && !rec_artist.is_empty() {
            if rec_artist == want_artist {
                score += 50;
            } else if rec_artist.contains(&want_artist) || want_artist.contains(&rec_artist) {
                score += 28;
            } else if cjk_overlap_ratio(&rec_artist, &want_artist) >= 0.66 {
                score += 28;
            }
        }

        if duration_sec > 0 {
            if let Some(rec_dur) = rec.duration {
                if rec_dur > 0.0 {
                    let diff = (rec_dur - duration_sec as f64).abs();
                    if diff <= 1.5 {
                        score += 95;
                    } else if diff <= 3.5 {
                        score += 65;
                    } else if diff <= 6.0 {
                        score += 20;
                    } else if diff <= 12.0 {
                        score -= (diff * 7.0) as i64;
                    } else {
                        score -= 240;
                    }
                }
            }
        }

        if best.map_or(true, |(best_score, _)| score > best_score) {
            best = Some((score, rec));
        }
    }

    best.map(|(_, rec)| rec.clone())
}

fn lrclib_record_to_result(rec: LrcLibRecord, source: &str) -> LyricsLookupResult {
    LyricsLookupResult {
        found: true,
        instrumental: rec.instrumental.unwrap_or(false),
        synced_lyrics: rec.synced_lyrics.unwrap_or_default(),
        plain_lyrics: rec.plain_lyrics.unwrap_or_default(),
        track_name: rec.track_name.unwrap_or_default(),
        artist_name: rec.artist_name.unwrap_or_default(),
        duration: rec.duration.unwrap_or(0.0),
        source: source.to_string(),
    }
}

#[derive(Clone, Default)]
struct TelegramConfig {
    bot_token: String,
    allowed_chat_id: String,
}

#[derive(Default)]
struct TelegramState(Arc<Mutex<TelegramConfig>>);

#[derive(Clone, Debug, Deserialize, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
struct TelegramCloudSettings {
    cloud_url: String,
    chat_id: String,
    consent: bool,
}

#[derive(Deserialize)]
struct TelegramApiResponse<T> {
    ok: bool,
    result: Option<T>,
}

#[derive(Deserialize)]
struct TelegramUpdate {
    update_id: i64,
    message: Option<TelegramMessage>,
}

#[derive(Deserialize)]
struct TelegramMessage {
    chat: TelegramChat,
    text: Option<String>,
}

#[derive(Deserialize)]
struct TelegramChat {
    id: i64,
    #[serde(rename = "type")]
    kind: String,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct TelegramCommandEvent {
    update_id: i64,
    command: String,
    argument: String,
}

fn is_valid_telegram_token(token: &str) -> bool {
    let Some((bot_id, secret)) = token.split_once(':') else {
        return false;
    };
    !bot_id.is_empty()
        && bot_id.chars().all(|ch| ch.is_ascii_digit())
        && !secret.is_empty()
        && secret
            .chars()
            .all(|ch| ch.is_ascii_alphanumeric() || ch == '_' || ch == '-')
        && token.len() <= 256
}

fn parse_telegram_command(text: &str) -> Option<(String, String)> {
    let text = text.trim();
    if !text.starts_with('/') {
        return (!text.is_empty()).then(|| ("message".to_string(), text.to_string()));
    }

    let mut parts = text.splitn(2, char::is_whitespace);
    let command = parts.next()?.split('@').next()?.to_ascii_lowercase();
    let argument = parts.next().unwrap_or("").trim().to_string();
    let command = match command.as_str() {
        "/start" | "/help" => "help",
        "/today" => "today",
        "/add" => "add",
        "/task" => "task",
        "/notes" => "notes",
        "/taskfromnote" => "taskfromnote",
        "/eventfromnote" => "eventfromnote",
        "/event" => "event",
        "/done" => "done",
        _ => "help",
    };
    Some((command.to_string(), argument))
}

fn is_authorized_telegram_chat(kind: &str, chat_id: i64, allowed_chat_id: &str) -> bool {
    kind == "private" && chat_id.to_string() == allowed_chat_id
}

fn emit_telegram_status(app: &AppHandle, status: &str) {
    let _ = app.emit("telegram-status", status.to_string());
}

fn send_telegram_text(client: &Client, config: &TelegramConfig, text: &str) -> bool {
    let url = format!(
        "https://api.telegram.org/bot{}/sendMessage",
        config.bot_token
    );
    let response = client
        .post(url)
        .json(&serde_json::json!({
            "chat_id": config.allowed_chat_id,
            "text": text,
        }))
        .send();

    match response {
        Ok(response) if response.status().is_success() => response
            .json::<TelegramApiResponse<serde_json::Value>>()
            .map(|result| result.ok)
            .unwrap_or(false),
        _ => false,
    }
}

fn spawn_telegram_poller(app: AppHandle, shared_config: Arc<Mutex<TelegramConfig>>) {
    thread::spawn(move || {
        let client = match Client::builder()
            .connect_timeout(Duration::from_secs(10))
            .timeout(Duration::from_secs(35))
            .build()
        {
            Ok(client) => client,
            Err(_) => {
                emit_telegram_status(&app, "Không thể khởi tạo kết nối Telegram.");
                return;
            }
        };
        let mut offset = 0_i64;
        let mut active_token = String::new();

        loop {
            let config = match shared_config.lock() {
                Ok(config) => config.clone(),
                Err(_) => {
                    emit_telegram_status(&app, "Không thể đọc cấu hình Telegram.");
                    thread::sleep(Duration::from_secs(5));
                    continue;
                }
            };

            if config.bot_token.is_empty() || config.allowed_chat_id.is_empty() {
                if !active_token.is_empty() {
                    emit_telegram_status(&app, "Telegram Bot đã ngắt kết nối.");
                    active_token.clear();
                    offset = 0;
                }
                thread::sleep(Duration::from_millis(500));
                continue;
            }

            if active_token != config.bot_token {
                active_token.clone_from(&config.bot_token);
                offset = 0;
                emit_telegram_status(&app, "Đang kết nối Telegram Bot...");
            }

            let offset_query = offset.to_string();
            let url = format!(
                "https://api.telegram.org/bot{}/getUpdates",
                config.bot_token
            );
            let response = client
                .get(url)
                .query(&[
                    ("timeout", "25"),
                    ("offset", offset_query.as_str()),
                    ("allowed_updates", "[\"message\"]"),
                ])
                .send();

            let response = match response {
                Ok(response) => response,
                Err(_) => {
                    emit_telegram_status(&app, "Không thể kết nối Telegram; sẽ thử lại.");
                    thread::sleep(Duration::from_secs(5));
                    continue;
                }
            };

            let status_code = response.status().as_u16();
            if !response.status().is_success() {
                let message = if status_code == 401 {
                    "Bot token không hợp lệ. Hãy kiểm tra lại trong cài đặt."
                } else if status_code == 409 {
                    "Telegram Bot đang được một webhook khác sử dụng."
                } else {
                    "Telegram tạm thời không phản hồi; sẽ thử lại."
                };
                emit_telegram_status(&app, message);
                thread::sleep(Duration::from_secs(10));
                continue;
            }

            let updates = match response.json::<TelegramApiResponse<Vec<TelegramUpdate>>>() {
                Ok(result) if result.ok => result.result.unwrap_or_default(),
                _ => {
                    emit_telegram_status(&app, "Phản hồi từ Telegram không hợp lệ; sẽ thử lại.");
                    thread::sleep(Duration::from_secs(5));
                    continue;
                }
            };

            emit_telegram_status(&app, "Telegram Bot đã kết nối.");
            for update in updates {
                offset = update.update_id.saturating_add(1);
                let Some(message) = update.message else {
                    continue;
                };
                if !is_authorized_telegram_chat(
                    &message.chat.kind,
                    message.chat.id,
                    &config.allowed_chat_id,
                ) {
                    continue;
                }
                let Some(text) = message.text else {
                    continue;
                };
                let Some((command, argument)) = parse_telegram_command(&text) else {
                    continue;
                };

                let still_authorized = shared_config
                    .lock()
                    .map(|current| {
                        current.bot_token == config.bot_token
                            && current.allowed_chat_id == config.allowed_chat_id
                    })
                    .unwrap_or(false);
                if !still_authorized {
                    continue;
                }

                let _ = app.emit(
                    "telegram-command",
                    TelegramCommandEvent {
                        update_id: update.update_id,
                        command,
                        argument,
                    },
                );
            }
        }
    });
}

#[tauri::command]
fn configure_telegram(
    state: tauri::State<'_, TelegramState>,
    bot_token: String,
    allowed_chat_id: String,
) -> Result<(), String> {
    if bot_token.is_empty() && allowed_chat_id.is_empty() {
        let mut config = state.0.lock().map_err(|e| e.to_string())?;
        *config = TelegramConfig::default();
        return Ok(());
    }
    if !is_valid_telegram_token(&bot_token) {
        return Err("Bot token không đúng định dạng.".into());
    }
    let chat_id = allowed_chat_id
        .parse::<i64>()
        .map_err(|_| "Chat ID phải là số nguyên dương.".to_string())?;
    if chat_id <= 0 {
        return Err("Chỉ hỗ trợ Chat ID cá nhân dương.".into());
    }

    let mut config = state.0.lock().map_err(|e| e.to_string())?;
    config.bot_token = bot_token;
    config.allowed_chat_id = allowed_chat_id;
    Ok(())
}

#[tauri::command]
fn send_telegram_message(
    app: AppHandle,
    state: tauri::State<'_, TelegramState>,
    text: String,
) -> Result<(), String> {
    let text = text.trim().to_string();
    if text.is_empty() || text.chars().count() > 4096 {
        return Err("Tin nhắn Telegram phải có từ 1 đến 4096 ký tự.".into());
    }
    let config = state.0.lock().map_err(|e| e.to_string())?.clone();
    if config.bot_token.is_empty() || config.allowed_chat_id.is_empty() {
        return Err("Telegram Bot chưa được cấu hình.".into());
    }

    thread::spawn(move || {
        let client = match Client::builder()
            .connect_timeout(Duration::from_secs(10))
            .timeout(Duration::from_secs(35))
            .build()
        {
            Ok(client) => client,
            Err(_) => {
                emit_telegram_status(&app, "Không thể khởi tạo kết nối Telegram.");
                return;
            }
        };
        if send_telegram_text(&client, &config, &text) {
            emit_telegram_status(&app, "Telegram Bot đã kết nối.");
        } else {
            emit_telegram_status(&app, "Không gửi được tin nhắn Telegram.");
        }
    });
    Ok(())
}

#[tauri::command]
fn get_cloud_sync_secret() -> Result<Option<String>, String> {
    let entry = keyring::Entry::new("com.velodesk.app", "cloud-sync-secret")
        .map_err(|error| error.to_string())?;
    match entry.get_password() {
        Ok(secret) => Ok(Some(secret)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(error) => Err(error.to_string()),
    }
}

#[tauri::command]
fn set_cloud_sync_secret(secret: String) -> Result<(), String> {
    if secret.len() < 32 || secret.len() > 256 {
        return Err("Cloud sync key must be between 32 and 256 characters.".into());
    }
    let entry = keyring::Entry::new("com.velodesk.app", "cloud-sync-secret")
        .map_err(|error| error.to_string())?;
    entry
        .set_password(&secret)
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn delete_cloud_sync_secret() -> Result<(), String> {
    let entry = keyring::Entry::new("com.velodesk.app", "cloud-sync-secret")
        .map_err(|error| error.to_string())?;
    match entry.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(error) => Err(error.to_string()),
    }
}

fn validate_telegram_cloud_settings(settings: &TelegramCloudSettings) -> Result<(), String> {
    let url = reqwest::Url::parse(&settings.cloud_url)
        .map_err(|_| "Worker URL không hợp lệ.".to_string())?;
    if url.scheme() != "https"
        || !url.username().is_empty()
        || url.password().is_some()
        || url.query().is_some()
        || url.fragment().is_some()
    {
        return Err("Worker URL phải là HTTPS hợp lệ, không chứa thông tin đăng nhập.".into());
    }
    if !settings.chat_id.is_empty()
        && (settings.chat_id.len() > 19
            || !settings
                .chat_id
                .chars()
                .next()
                .map_or(false, |c| ('1'..='9').contains(&c))
            || !settings.chat_id.chars().all(|c| c.is_ascii_digit()))
    {
        return Err("Chat ID phải là số dương của cuộc trò chuyện riêng.".into());
    }
    Ok(())
}

fn read_telegram_cloud_settings(path: &Path) -> Result<Option<TelegramCloudSettings>, String> {
    let contents = match fs::read(path) {
        Ok(contents) => contents,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(error) => return Err(error.to_string()),
    };
    let settings: TelegramCloudSettings =
        serde_json::from_slice(&contents).map_err(|error| error.to_string())?;
    validate_telegram_cloud_settings(&settings)?;
    Ok(Some(settings))
}

fn write_telegram_cloud_settings(
    path: &Path,
    settings: &TelegramCloudSettings,
) -> Result<(), String> {
    validate_telegram_cloud_settings(settings)?;
    let parent = path
        .parent()
        .ok_or_else(|| "Không xác định được thư mục lưu cài đặt.".to_string())?;
    fs::create_dir_all(parent).map_err(|error| error.to_string())?;
    let temp_path = path.with_extension("json.tmp");
    let contents = serde_json::to_vec(settings).map_err(|error| error.to_string())?;
    fs::write(&temp_path, contents).map_err(|error| error.to_string())?;
    if let Err(error) = fs::rename(&temp_path, path) {
        let _ = fs::remove_file(&temp_path);
        return Err(error.to_string());
    }
    Ok(())
}

fn remove_telegram_cloud_settings_file(path: &Path) -> Result<(), String> {
    match fs::remove_file(path) {
        Ok(()) => Ok(()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(error.to_string()),
    }
}

fn telegram_cloud_settings_path(app: &AppHandle) -> Result<PathBuf, String> {
    app.path()
        .app_config_dir()
        .map(|dir| dir.join("telegram-cloud-settings.json"))
        .map_err(|error| error.to_string())
}

#[tauri::command]
fn get_telegram_cloud_settings(app: AppHandle) -> Result<Option<TelegramCloudSettings>, String> {
    read_telegram_cloud_settings(&telegram_cloud_settings_path(&app)?)
}

#[tauri::command]
fn set_telegram_cloud_settings(
    app: AppHandle,
    settings: TelegramCloudSettings,
) -> Result<(), String> {
    write_telegram_cloud_settings(&telegram_cloud_settings_path(&app)?, &settings)
}

#[tauri::command]
fn delete_telegram_cloud_settings(app: AppHandle) -> Result<(), String> {
    remove_telegram_cloud_settings_file(&telegram_cloud_settings_path(&app)?)
}

#[tauri::command]
fn open_external(app: AppHandle, url: String) -> Result<(), String> {
    if url.starts_with("http://") || url.starts_with("https://") {
        app.opener()
            .open_url(url, None::<&str>)
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
fn show_notification(app: AppHandle, title: String, body: String) -> Result<(), String> {
    let notif_title = if title.is_empty() {
        "VeloDesk".to_string()
    } else {
        title
    };
    app.notification()
        .builder()
        .title(notif_title)
        .body(body)
        .show()
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn get_spotify_snapshot(state: tauri::State<'_, SpotifyState>) -> Result<SpotifyPayload, String> {
    state
        .0
        .lock()
        .map(|s| s.clone())
        .map_err(|e| e.to_string())
}

#[cfg(target_os = "windows")]
mod win_audio {
    use super::get_active_audio_hint;
    use windows::core::Interface;
    use windows::Win32::Media::Audio::Endpoints::{IAudioEndpointVolume, IAudioMeterInformation};
    use windows::Win32::Media::Audio::{
        eConsole, eRender, IAudioSessionControl2, IAudioSessionManager2, IMMDevice,
        IMMDeviceEnumerator, ISimpleAudioVolume, MMDeviceEnumerator,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoTaskMemFree, CLSCTX_ALL, COINIT_MULTITHREADED,
    };

    fn ensure_com() {
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        }
    }

    fn default_render_device() -> Option<IMMDevice> {
        ensure_com();
        unsafe {
            let enumerator: IMMDeviceEnumerator =
                CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL).ok()?;
            enumerator.GetDefaultAudioEndpoint(eRender, eConsole).ok()
        }
    }

    fn read_pwstr_and_free(ptr: windows::core::PWSTR) -> String {
        if ptr.0.is_null() {
            return String::new();
        }
        let mut len = 0usize;
        unsafe {
            while len < 1024 && *ptr.0.add(len) != 0 {
                len += 1;
            }
            let slice = std::slice::from_raw_parts(ptr.0, len);
            let s = String::from_utf16_lossy(slice);
            CoTaskMemFree(Some(ptr.0 as *const _));
            s
        }
    }

    fn session_matches_hint(session_id_lower: &str, hint_lower: &str) -> bool {
        if hint_lower.is_empty() || hint_lower.contains("spotify") {
            return session_id_lower.contains("spotify");
        }
        for token in ["chrome", "msedge", "edge", "firefox", "brave", "opera", "vivaldi", "vlc", "foobar", "musicbee", "applemusic", "itunes", "soundcloud"] {
            if hint_lower.contains(token) && session_id_lower.contains(token) {
                return true;
            }
        }
        let clean_hint = hint_lower.trim_end_matches(".exe");
        !clean_hint.is_empty() && session_id_lower.contains(clean_hint)
    }

    fn spotify_session_volumes(device: &IMMDevice) -> Vec<ISimpleAudioVolume> {
        let hint = get_active_audio_hint();
        let mut out = Vec::new();
        let mut spotify_fallback = Vec::new();
        unsafe {
            let Ok(mgr) = device.Activate::<IAudioSessionManager2>(CLSCTX_ALL, None) else {
                return out;
            };
            let Ok(enumerator) = mgr.GetSessionEnumerator() else {
                return out;
            };
            let Ok(count) = enumerator.GetCount() else {
                return out;
            };
            for i in 0..count {
                let Ok(ctrl) = enumerator.GetSession(i) else {
                    continue;
                };
                let Ok(ctrl2) = ctrl.cast::<IAudioSessionControl2>() else {
                    continue;
                };
                let Ok(id_pwstr) = ctrl2.GetSessionIdentifier() else {
                    continue;
                };
                let id_lower = read_pwstr_and_free(id_pwstr).to_ascii_lowercase();
                if session_matches_hint(&id_lower, &hint) {
                    if let Ok(vol) = ctrl.cast::<ISimpleAudioVolume>() {
                        out.push(vol);
                    }
                } else if id_lower.contains("spotify") {
                    if let Ok(vol) = ctrl.cast::<ISimpleAudioVolume>() {
                        spotify_fallback.push(vol);
                    }
                }
            }
        }
        if !out.is_empty() {
            out
        } else {
            spotify_fallback
        }
    }

    pub fn get_spotify_audio_peak() -> f32 {
        let Some(device) = default_render_device() else {
            return 0.0;
        };
        let hint = get_active_audio_hint();
        let mut max_peak: f32 = 0.0;
        unsafe {
            let Ok(mgr) = device.Activate::<IAudioSessionManager2>(CLSCTX_ALL, None) else {
                return 0.0;
            };
            let Ok(enumerator) = mgr.GetSessionEnumerator() else {
                return 0.0;
            };
            let Ok(count) = enumerator.GetCount() else {
                return 0.0;
            };
            for i in 0..count {
                let Ok(ctrl) = enumerator.GetSession(i) else {
                    continue;
                };
                let Ok(ctrl2) = ctrl.cast::<IAudioSessionControl2>() else {
                    continue;
                };
                let Ok(id_pwstr) = ctrl2.GetSessionIdentifier() else {
                    continue;
                };
                let id_lower = read_pwstr_and_free(id_pwstr).to_ascii_lowercase();
                if session_matches_hint(&id_lower, &hint) {
                    if let Ok(meter) = ctrl.cast::<IAudioMeterInformation>() {
                        if let Ok(peak) = meter.GetPeakValue() {
                            if peak.is_finite() {
                                max_peak = max_peak.max(peak.clamp(0.0, 1.0));
                            }
                        }
                    }
                }
            }
        }
        max_peak
    }

    pub fn get_volume_and_mute() -> (f32, bool) {
        let Some(device) = default_render_device() else {
            return (1.0, false);
        };
        let sessions = spotify_session_volumes(&device);
        if let Some(first) = sessions.first() {
            unsafe {
                let vol = first.GetMasterVolume().unwrap_or(1.0).clamp(0.0, 1.0);
                let muted = first.GetMute().map(|b| b.as_bool()).unwrap_or(false);
                return (vol, muted);
            }
        }
        unsafe {
            if let Ok(ep) = device.Activate::<IAudioEndpointVolume>(CLSCTX_ALL, None) {
                let vol = ep.GetMasterVolumeLevelScalar().unwrap_or(1.0).clamp(0.0, 1.0);
                let muted = ep.GetMute().map(|b| b.as_bool()).unwrap_or(false);
                return (vol, muted);
            }
        }
        (1.0, false)
    }

    pub fn set_volume(level: f32) -> Result<f32, String> {
        let clamped = if level.is_finite() {
            level.clamp(0.0, 1.0)
        } else {
            1.0
        };
        let device = default_render_device()
            .ok_or_else(|| "Không truy cập được thiết bị âm thanh Windows.".to_string())?;
        let sessions = spotify_session_volumes(&device);
        if !sessions.is_empty() {
            for vol in &sessions {
                unsafe {
                    vol.SetMasterVolume(clamped, std::ptr::null())
                        .map_err(|e| e.to_string())?;
                    if clamped > 0.001 {
                        if vol.GetMute().map(|b| b.as_bool()).unwrap_or(false) {
                            let _ = vol.SetMute(false, std::ptr::null());
                        }
                    }
                }
            }
            return Ok(clamped);
        }
        unsafe {
            let ep = device
                .Activate::<IAudioEndpointVolume>(CLSCTX_ALL, None)
                .map_err(|e| e.to_string())?;
            ep.SetMasterVolumeLevelScalar(clamped, std::ptr::null())
                .map_err(|e| e.to_string())?;
            if clamped > 0.001 {
                if ep.GetMute().map(|b| b.as_bool()).unwrap_or(false) {
                    let _ = ep.SetMute(false, std::ptr::null());
                }
            }
        }
        Ok(clamped)
    }

    pub fn toggle_mute() -> Result<bool, String> {
        let device = default_render_device()
            .ok_or_else(|| "Không truy cập được thiết bị âm thanh Windows.".to_string())?;
        let sessions = spotify_session_volumes(&device);
        if let Some(first) = sessions.first() {
            unsafe {
                let current = first.GetMute().map(|b| b.as_bool()).unwrap_or(false);
                let next = !current;
                for vol in &sessions {
                    vol.SetMute(next, std::ptr::null())
                        .map_err(|e| e.to_string())?;
                }
                return Ok(next);
            }
        }
        unsafe {
            let ep = device
                .Activate::<IAudioEndpointVolume>(CLSCTX_ALL, None)
                .map_err(|e| e.to_string())?;
            let current = ep.GetMute().map(|b| b.as_bool()).unwrap_or(false);
            let next = !current;
            ep.SetMute(next, std::ptr::null())
                .map_err(|e| e.to_string())?;
            Ok(next)
        }
    }
}

fn normalize_external_media_track(
    raw_track: &str,
    raw_artist: &str,
    raw_album: &str,
    app_id: &str,
) -> (String, String, String) {
    let app_lower = app_id.to_ascii_lowercase();
    let track_lower = raw_track.to_ascii_lowercase();
    let album_lower = raw_album.to_ascii_lowercase();
    let artist_lower = raw_artist.to_ascii_lowercase();

    let source = if app_lower.contains("spotify") {
        "Spotify"
    } else if app_lower.contains("soundcloud")
        || track_lower.contains("soundcloud")
        || album_lower.contains("soundcloud")
        || artist_lower.contains("soundcloud")
    {
        "SoundCloud"
    } else if track_lower.ends_with(" - youtube music")
        || track_lower.ends_with(" - youtube")
        || album_lower.contains("youtube")
        || artist_lower.ends_with(" - topic")
    {
        "YouTube"
    } else if app_lower.contains("applemusic") || app_lower.contains("itunes") {
        "Apple Music"
    } else if ["chrome", "msedge", "edge", "firefox", "brave", "opera", "vivaldi"]
        .iter()
        .any(|b| app_lower.contains(b))
    {
        "Browser"
    } else {
        "Media"
    };

    let mut track = raw_track.trim().to_string();
    let mut artist = raw_artist.trim().to_string();

    if source != "Spotify" {
        for suffix in [
            " - YouTube Music",
            " - YouTube",
            " | YouTube",
            " | SoundCloud",
            " - SoundCloud",
            " (Official Music Video)",
            " (Official Video)",
            " (Official Audio)",
            " [Official Music Video]",
            " [Official Video]",
            " [Official Audio]",
            " [Official MV]",
            " (Official MV)",
        ] {
            let t_low = track.to_lowercase();
            let s_low = suffix.to_lowercase();
            if t_low.ends_with(&s_low) {
                let new_len = track.len().saturating_sub(suffix.len());
                if track.is_char_boundary(new_len) {
                    track.truncate(new_len);
                    track = track.trim().to_string();
                }
            }
        }
        if artist.to_lowercase().ends_with(" - topic") {
            let new_len = artist.len().saturating_sub(" - Topic".len());
            if artist.is_char_boundary(new_len) {
                artist.truncate(new_len);
                artist = artist.trim().to_string();
            }
        }
        if artist.is_empty() {
            if let Some((left, right)) = track.split_once(" - ") {
                let l = left.trim();
                let r = right.trim();
                if !l.is_empty() && !r.is_empty() {
                    artist = l.to_string();
                    track = r.to_string();
                }
            }
        }
    }

    (track, artist, source.to_string())
}

fn parse_osu_window_title(title: &str) -> Option<String> {
    let trimmed = title.trim();
    for prefix in ["osu!  - ", "osu! - "] {
        if let Some(rest) = trimmed.strip_prefix(prefix) {
            let bm = rest.trim();
            if !bm.is_empty() {
                return Some(bm.chars().take(120).collect());
            }
        }
    }
    None
}

#[cfg(target_os = "windows")]
mod win_osu {
    use super::parse_osu_window_title;
    use windows::Win32::Foundation::{CloseHandle, HWND, LPARAM};
    use windows::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W,
        TH32CS_SNAPPROCESS,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetWindowTextW, GetWindowThreadProcessId,
    };
    use windows::core::BOOL;

    struct SearchCtx {
        pid: u32,
        beatmap: String,
    }

    unsafe extern "system" fn enum_cb(hwnd: HWND, lparam: LPARAM) -> BOOL {
        let ctx = &mut *(lparam.0 as *mut SearchCtx);
        let mut win_pid: u32 = 0;
        GetWindowThreadProcessId(hwnd, Some(&mut win_pid));
        if win_pid != ctx.pid {
            return BOOL(1);
        }
        let mut buf = [0u16; 512];
        let len = GetWindowTextW(hwnd, &mut buf);
        if len > 0 {
            let title = String::from_utf16_lossy(&buf[..len as usize]);
            if title.starts_with("osu!") {
                if let Some(bm) = parse_osu_window_title(&title) {
                    ctx.beatmap = bm;
                    return BOOL(0);
                }
            }
        }
        BOOL(1)
    }

    pub fn detect_osu() -> (bool, String) {
        let mut osu_pid: Option<u32> = None;
        unsafe {
            let Ok(snap) = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0) else {
                return (false, String::new());
            };
            let mut entry = PROCESSENTRY32W::default();
            entry.dwSize = std::mem::size_of::<PROCESSENTRY32W>() as u32;
            if Process32FirstW(snap, &mut entry).is_ok() {
                loop {
                    let end = entry.szExeFile.iter().position(|&c| c == 0).unwrap_or(entry.szExeFile.len());
                    let exe = String::from_utf16_lossy(&entry.szExeFile[..end]);
                    if exe.eq_ignore_ascii_case("osu!.exe") {
                        osu_pid = Some(entry.th32ProcessID);
                        break;
                    }
                    if Process32NextW(snap, &mut entry).is_err() {
                        break;
                    }
                }
            }
            let _ = CloseHandle(snap);
            let Some(pid) = osu_pid else {
                return (false, String::new());
            };
            let mut ctx = SearchCtx {
                pid,
                beatmap: String::new(),
            };
            let _ = EnumWindows(Some(enum_cb), LPARAM(&mut ctx as *mut SearchCtx as isize));
            (true, ctx.beatmap)
        }
    }
}

#[cfg(target_os = "windows")]
mod winrt_spotify {
    use super::{
        normalize_external_media_track, set_active_audio_hint, unix_now_ms, win_audio,
        SpotifyPayload, TimelineTracker,
    };
    use windows::Media::Control::{
        GlobalSystemMediaTransportControlsSession,
        GlobalSystemMediaTransportControlsSessionManager,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus,
    };
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        keybd_event, KEYBD_EVENT_FLAGS, KEYEVENTF_KEYUP, VIRTUAL_KEY,
    };

    pub fn request_manager() -> Option<GlobalSystemMediaTransportControlsSessionManager> {
        GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
            .ok()?
            .join()
            .ok()
    }

    pub fn find_best_media_session(
        manager: &GlobalSystemMediaTransportControlsSessionManager,
    ) -> Option<(GlobalSystemMediaTransportControlsSession, String)> {
        let sessions = manager.GetSessions().ok()?;
        let count = sessions.Size().ok()?;
        let mut best: Option<(i32, GlobalSystemMediaTransportControlsSession, String)> = None;
        for i in 0..count {
            if let Ok(session) = sessions.GetAt(i) {
                let app_id = session
                    .SourceAppUserModelId()
                    .map(|s| s.to_string())
                    .unwrap_or_default();
                let is_spotify = app_id.to_ascii_lowercase().contains("spotify");
                let is_playing = session
                    .GetPlaybackInfo()
                    .ok()
                    .and_then(|info| info.PlaybackStatus().ok())
                    == Some(GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing);
                let score = match (is_spotify, is_playing) {
                    (true, true) => 100,
                    (false, true) => 80,
                    (true, false) => 40,
                    (false, false) => 30,
                };
                if best.as_ref().map(|b| score > b.0).unwrap_or(true) {
                    best = Some((score, session, app_id));
                }
            }
        }
        best.map(|(_, s, id)| (s, id))
    }

    pub fn poll_once(
        cached_mgr: &mut Option<GlobalSystemMediaTransportControlsSessionManager>,
        timeline: &mut TimelineTracker,
    ) -> SpotifyPayload {
        if cached_mgr.is_none() {
            *cached_mgr = request_manager();
        }
        let Some(mgr) = cached_mgr.as_ref() else {
            return SpotifyPayload::default();
        };

        let (session, app_id) = match find_best_media_session(mgr) {
            Some(pair) => pair,
            None => {
                *cached_mgr = request_manager();
                let Some(fresh_mgr) = cached_mgr.as_ref() else {
                    return SpotifyPayload::default();
                };
                match find_best_media_session(fresh_mgr) {
                    Some(pair) => pair,
                    None => return SpotifyPayload::default(),
                }
            }
        };

        let playback_status = session
            .GetPlaybackInfo()
            .ok()
            .and_then(|info| info.PlaybackStatus().ok())
            .unwrap_or(GlobalSystemMediaTransportControlsSessionPlaybackStatus::Closed);
        let playing =
            playback_status == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing;

        let Ok(props) = session
            .TryGetMediaPropertiesAsync()
            .and_then(|op| op.join())
        else {
            return SpotifyPayload::default();
        };

        let raw_track = props.Title().map(|s| s.to_string()).unwrap_or_default();
        if raw_track.trim().is_empty() {
            return SpotifyPayload::default();
        }
        let raw_artist = props.Artist().map(|s| s.to_string()).unwrap_or_default();
        let album = props.AlbumTitle().map(|s| s.to_string()).unwrap_or_default();
        let (track, artist, source) =
            normalize_external_media_track(&raw_track, &raw_artist, &album, &app_id);
        set_active_audio_hint(&app_id);
        let track_key = format!("{source}\n{track}\n{artist}");

        let now_ms = unix_now_ms();
        let (pos_ticks, end_ticks, last_updated_ticks) = match session.GetTimelineProperties() {
            Ok(tp) => {
                let p = tp.Position().map(|t| t.Duration).unwrap_or(0);
                let e = tp.EndTime().map(|t| t.Duration).unwrap_or(0);
                let u = tp.LastUpdatedTime().map(|d| d.UniversalTime).unwrap_or(0);
                (p, e, u)
            }
            Err(_) => (0, 0, 0),
        };
        let duration_ms = (end_ticks / 10_000).max(0) as u64;
        let position_ms = timeline.resolve(
            &track_key,
            pos_ticks,
            end_ticks,
            last_updated_ticks,
            now_ms,
            playing,
        );
        let (volume, muted) = win_audio::get_volume_and_mute();

        SpotifyPayload {
            found: true,
            playing,
            track,
            artist,
            album,
            source,
            thumbnail: String::new(),
            position_ms,
            duration_ms,
            captured_at_ms: now_ms,
            can_seek: duration_ms > 0,
            volume,
            muted,
            osu_running: false,
            osu_beatmap: String::new(),
        }
    }

    pub fn send_action(action: &str) -> bool {
        if let Some(mgr) = request_manager() {
            if let Some((session, _)) = find_best_media_session(&mgr) {
                let ok = match action {
                    "prev" => session.TrySkipPreviousAsync().ok().and_then(|op| op.join().ok()),
                    "next" => session.TrySkipNextAsync().ok().and_then(|op| op.join().ok()),
                    "playpause" => session
                        .TryTogglePlayPauseAsync()
                        .ok()
                        .and_then(|op| op.join().ok()),
                    "play" => session.TryPlayAsync().ok().and_then(|op| op.join().ok()),
                    "pause" => session.TryPauseAsync().ok().and_then(|op| op.join().ok()),
                    _ => None,
                };
                if ok.unwrap_or(false) {
                    return true;
                }
            }
        }

        let vk: Option<u8> = match action {
            "prev" => Some(0xB1),
            "playpause" | "play" | "pause" => Some(0xB3),
            "next" => Some(0xB0),
            _ => None,
        };
        if let Some(code) = vk {
            unsafe {
                keybd_event(code, 0, KEYBD_EVENT_FLAGS(0), 0);
                keybd_event(code, 0, KEYEVENTF_KEYUP, 0);
            }
            let _ = VIRTUAL_KEY(code as u16);
            return true;
        }
        false
    }

    pub fn seek_to(position_ms: u64) -> Result<bool, String> {
        let mgr = request_manager().ok_or_else(|| "Không truy cập được Windows Media Session.".to_string())?;
        let (session, _) = find_best_media_session(&mgr)
            .ok_or_else(|| "Không tìm thấy phiên phát nhạc đang mở.".to_string())?;
        let ticks = (position_ms as i64).saturating_mul(10_000);
        session
            .TryChangePlaybackPositionAsync(ticks)
            .map_err(|e| e.to_string())?
            .join()
            .map_err(|e| e.to_string())
    }
}

fn decode_standard_base64(input: &str) -> Result<Vec<u8>, String> {
    let mut out = Vec::with_capacity(input.len() * 3 / 4);
    let mut buf: u32 = 0;
    let mut bits: u32 = 0;
    for b in input.bytes() {
        if b.is_ascii_whitespace() {
            continue;
        }
        if b == b'=' {
            break;
        }
        let val = match b {
            b'A'..=b'Z' => b - b'A',
            b'a'..=b'z' => b - b'a' + 26,
            b'0'..=b'9' => b - b'0' + 52,
            b'+' => 62,
            b'/' => 63,
            _ => return Err("Dữ liệu base64 không hợp lệ.".into()),
        } as u32;
        buf = (buf << 6) | val;
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            out.push(((buf >> bits) & 0xFF) as u8);
        }
    }
    Ok(out)
}

fn velodesk_downloads_dir() -> Result<PathBuf, String> {
    let home = std::env::var("USERPROFILE")
        .or_else(|_| std::env::var("HOME"))
        .map_err(|_| "Không xác định được thư mục người dùng.".to_string())?;
    let dir = PathBuf::from(home).join("Downloads").join("VeloDesk");
    fs::create_dir_all(&dir).map_err(|e| format!("Không tạo được thư mục lưu: {e}"))?;
    Ok(dir)
}

fn sanitize_drop_filename(raw: &str) -> String {
    let cleaned: String = raw
        .trim()
        .chars()
        .map(|c| {
            if matches!(c, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*') || (c as u32) < 32 {
                '_'
            } else {
                c
            }
        })
        .collect();
    let trimmed = cleaned.trim_matches(|c| c == '.' || c == ' ');
    if trimmed.is_empty() {
        format!("drop_{}.bin", unix_now_ms())
    } else {
        trimmed.chars().take(160).collect()
    }
}

#[tauri::command]
fn copy_text_native(text: String) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        use windows::Win32::Foundation::HANDLE;
        use windows::Win32::System::DataExchange::{
            CloseClipboard, EmptyClipboard, OpenClipboard, SetClipboardData,
        };
        use windows::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalUnlock, GMEM_MOVEABLE};
        let utf16: Vec<u16> = text.encode_utf16().chain(std::iter::once(0)).collect();
        let byte_len = utf16.len() * std::mem::size_of::<u16>();
        unsafe {
            OpenClipboard(None).map_err(|e| format!("Không mở được Clipboard: {e}"))?;
            let result = (|| -> Result<(), String> {
                EmptyClipboard().map_err(|e| format!("Không xóa được Clipboard: {e}"))?;
                let hmem = GlobalAlloc(GMEM_MOVEABLE, byte_len)
                    .map_err(|e| format!("Không cấp phát được bộ nhớ Clipboard: {e}"))?;
                let ptr = GlobalLock(hmem) as *mut u16;
                if ptr.is_null() {
                    return Err("Không khóa được vùng nhớ Clipboard.".into());
                }
                std::ptr::copy_nonoverlapping(utf16.as_ptr(), ptr, utf16.len());
                let _ = GlobalUnlock(hmem);
                // CF_UNICODETEXT = 13
                SetClipboardData(13, Some(HANDLE(hmem.0)))
                    .map_err(|e| format!("Không ghi được vào Clipboard: {e}"))?;
                Ok(())
            })();
            let _ = CloseClipboard();
            result
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = text;
        Ok(())
    }
}

fn encode_standard_base64(bytes: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(((bytes.len() + 2) / 3) * 4);
    for chunk in bytes.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = if chunk.len() > 1 { chunk[1] as u32 } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as u32 } else { 0 };
        let n = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((n >> 18) & 0x3F) as usize] as char);
        out.push(TABLE[((n >> 12) & 0x3F) as usize] as char);
        out.push(if chunk.len() > 1 { TABLE[((n >> 6) & 0x3F) as usize] as char } else { '=' });
        out.push(if chunk.len() > 2 { TABLE[(n & 0x3F) as usize] as char } else { '=' });
    }
    out
}

fn cf_dib_to_bmp_bytes(dib: &[u8]) -> Option<Vec<u8>> {
    if dib.len() < 40 {
        return None;
    }
    let header_size = u32::from_le_bytes([dib[0], dib[1], dib[2], dib[3]]);
    let bit_count = u16::from_le_bytes([dib[14], dib[15]]);
    let clr_used = u32::from_le_bytes([dib[32], dib[33], dib[34], dib[35]]);
    let palette_entries = if clr_used > 0 {
        clr_used
    } else if bit_count <= 8 {
        1u32 << bit_count
    } else {
        0
    };
    let palette_bytes = palette_entries.saturating_mul(4);
    let compression = u32::from_le_bytes([dib[16], dib[17], dib[18], dib[19]]);
    let extra_masks = if header_size == 40 && compression == 3 { 12 } else { 0 };
    let data_offset = 14u32
        .saturating_add(header_size)
        .saturating_add(extra_masks)
        .saturating_add(palette_bytes);
    let total_size = 14u32.saturating_add(dib.len() as u32);
    let mut bmp = Vec::with_capacity(14 + dib.len());
    bmp.extend_from_slice(b"BM");
    bmp.extend_from_slice(&total_size.to_le_bytes());
    bmp.extend_from_slice(&0u32.to_le_bytes());
    bmp.extend_from_slice(&data_offset.to_le_bytes());
    bmp.extend_from_slice(dib);
    Some(bmp)
}

fn guess_mime_from_path(path: &Path) -> &'static str {
    let ext = path
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    match ext.as_str() {
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "webp" => "image/webp",
        "gif" => "image/gif",
        "bmp" => "image/bmp",
        "pdf" => "application/pdf",
        "txt" | "md" | "log" | "lrc" | "ics" => "text/plain",
        "json" => "application/json",
        "zip" => "application/zip",
        "mp3" => "audio/mpeg",
        "wav" => "audio/wav",
        "mp4" => "video/mp4",
        _ => "application/octet-stream",
    }
}

fn resolve_cloud_url_for_cli() -> String {
    if let Ok(appdata) = std::env::var("APPDATA") {
        let cfg_path = PathBuf::from(appdata)
            .join("com.velodesk.app")
            .join("telegram-cloud-settings.json");
        if let Ok(Some(settings)) = read_telegram_cloud_settings(&cfg_path) {
            if !settings.cloud_url.trim().is_empty() {
                return settings.cloud_url.trim_end_matches('/').to_string();
            }
        }
    }
    DEFAULT_CLOUD_URL.to_string()
}

fn send_drop_payload_blocking(body: serde_json::Value) -> Result<(), String> {
    let secret = get_cloud_sync_secret()?
        .ok_or_else(|| "Chưa cấu hình Cloud Sync Key trong VeloDesk.".to_string())?;
    let cloud_url = resolve_cloud_url_for_cli();
    let client = Client::builder()
        .connect_timeout(Duration::from_secs(10))
        .timeout(Duration::from_secs(90))
        .build()
        .map_err(|e| e.to_string())?;
    let resp = client
        .post(format!("{cloud_url}/api/drop"))
        .bearer_auth(secret)
        .json(&body)
        .send()
        .map_err(|e| format!("Không gửi được lên Worker: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("Server trả về lỗi HTTP {}", resp.status().as_u16()));
    }
    Ok(())
}

fn send_local_file_blocking(path: &Path) -> Result<String, String> {
    if !path.is_file() {
        return Err("File không tồn tại.".into());
    }
    let meta = fs::metadata(path).map_err(|e| e.to_string())?;
    if meta.len() == 0 {
        return Err("File trống.".into());
    }
    if meta.len() as usize > MAX_QUICK_DROP_BYTES {
        return Err("File vượt quá giới hạn 25 MB.".into());
    }
    let bytes = fs::read(path).map_err(|e| format!("Không đọc được file: {e}"))?;
    let file_name = path
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("file.bin")
        .to_string();
    let mime = guess_mime_from_path(path);
    let body = serde_json::json!({
        "sender": "pc",
        "text": "",
        "fileName": file_name,
        "mimeType": mime,
        "dataBase64": encode_standard_base64(&bytes),
    });
    send_drop_payload_blocking(body)?;
    Ok(file_name)
}

#[cfg(target_os = "windows")]
enum ClipboardDropPayload {
    File(PathBuf),
    Bytes { file_name: String, mime_type: String, bytes: Vec<u8> },
    Text(String),
}

#[cfg(target_os = "windows")]
fn read_windows_clipboard_drop() -> Result<ClipboardDropPayload, String> {
    use windows::core::w;
    use windows::Win32::Foundation::HGLOBAL;
    use windows::Win32::System::DataExchange::{
        CloseClipboard, GetClipboardData, IsClipboardFormatAvailable, OpenClipboard,
        RegisterClipboardFormatW,
    };
    use windows::Win32::System::Memory::{GlobalLock, GlobalSize, GlobalUnlock};
    use windows::Win32::UI::Shell::{DragQueryFileW, HDROP};

    unsafe {
        OpenClipboard(None).map_err(|_| "Clipboard đang bận, thử lại sau 1 giây.".to_string())?;
        let res = (|| -> Result<ClipboardDropPayload, String> {
            // 1. CF_HDROP (15) — Copied file from Explorer / Downloads
            if IsClipboardFormatAvailable(15).is_ok() {
                if let Ok(handle) = GetClipboardData(15) {
                    let hdrop = HDROP(handle.0);
                    let count = DragQueryFileW(hdrop, 0xFFFFFFFF, None);
                    if count > 0 {
                        let len = DragQueryFileW(hdrop, 0, None) as usize;
                        if len > 0 {
                            let mut buf = vec![0u16; len + 1];
                            DragQueryFileW(hdrop, 0, Some(&mut buf));
                            let path_str = String::from_utf16_lossy(&buf[..len]);
                            let p = PathBuf::from(path_str.trim());
                            if p.is_file() {
                                return Ok(ClipboardDropPayload::File(p));
                            }
                        }
                    }
                }
            }

            // 2. Registered "PNG" image clipboard format
            let png_fmt = RegisterClipboardFormatW(w!("PNG"));
            if png_fmt != 0 && IsClipboardFormatAvailable(png_fmt).is_ok() {
                if let Ok(handle) = GetClipboardData(png_fmt) {
                    let hglob = HGLOBAL(handle.0);
                    let size = GlobalSize(hglob);
                    if size > 0 && size <= MAX_QUICK_DROP_BYTES {
                        let ptr = GlobalLock(hglob) as *const u8;
                        if !ptr.is_null() {
                            let bytes = std::slice::from_raw_parts(ptr, size).to_vec();
                            let _ = GlobalUnlock(hglob);
                            return Ok(ClipboardDropPayload::Bytes {
                                file_name: format!("clip_{}.png", unix_now_ms()),
                                mime_type: "image/png".to_string(),
                                bytes,
                            });
                        }
                    }
                }
            }

            // 3. CF_DIB (8) — Win+Shift+S screenshot wrapped as BMP
            if IsClipboardFormatAvailable(8).is_ok() {
                if let Ok(handle) = GetClipboardData(8) {
                    let hglob = HGLOBAL(handle.0);
                    let size = GlobalSize(hglob);
                    if size >= 40 && size + 14 <= MAX_QUICK_DROP_BYTES {
                        let ptr = GlobalLock(hglob) as *const u8;
                        if !ptr.is_null() {
                            let dib = std::slice::from_raw_parts(ptr, size);
                            let bmp = cf_dib_to_bmp_bytes(dib);
                            let _ = GlobalUnlock(hglob);
                            if let Some(bytes) = bmp {
                                return Ok(ClipboardDropPayload::Bytes {
                                    file_name: format!("screenshot_{}.bmp", unix_now_ms()),
                                    mime_type: "image/bmp".to_string(),
                                    bytes,
                                });
                            }
                        }
                    }
                }
            }

            // 4. CF_UNICODETEXT (13) — Local file path or text/URL
            if IsClipboardFormatAvailable(13).is_ok() {
                if let Ok(handle) = GetClipboardData(13) {
                    let hglob = HGLOBAL(handle.0);
                    let size = GlobalSize(hglob);
                    let ptr = GlobalLock(hglob) as *const u16;
                    if !ptr.is_null() && size >= 2 {
                        let slice = std::slice::from_raw_parts(ptr, size / 2);
                        let end = slice.iter().position(|&c| c == 0).unwrap_or(slice.len());
                        let text = String::from_utf16_lossy(&slice[..end]).trim().to_string();
                        let _ = GlobalUnlock(hglob);
                        if !text.is_empty() {
                            let unquoted = text.trim_matches('"').trim();
                            if !unquoted.contains('\n') && unquoted.len() < 400 {
                                let p = PathBuf::from(unquoted);
                                if p.is_file() {
                                    return Ok(ClipboardDropPayload::File(p));
                                }
                            }
                            return Ok(ClipboardDropPayload::Text(text.chars().take(2000).collect()));
                        }
                    }
                }
            }

            Err("Clipboard đang trống hoặc chưa hỗ trợ định dạng này.".into())
        })();
        let _ = CloseClipboard();
        res
    }
}

fn push_clipboard_to_phone_native(app: AppHandle) {
    #[cfg(target_os = "windows")]
    {
        thread::spawn(move || {
            let outcome: Result<String, String> = (|| {
                let payload = read_windows_clipboard_drop()?;
                match payload {
                    ClipboardDropPayload::File(path) => {
                        let name = send_local_file_blocking(&path)?;
                        Ok(format!("Đã gửi file: {name}"))
                    }
                    ClipboardDropPayload::Bytes { file_name, mime_type, bytes } => {
                        if bytes.len() > MAX_QUICK_DROP_BYTES {
                            return Err("Ảnh vượt quá 25 MB.".into());
                        }
                        let body = serde_json::json!({
                            "sender": "pc",
                            "text": "",
                            "fileName": file_name,
                            "mimeType": mime_type,
                            "dataBase64": encode_standard_base64(&bytes),
                        });
                        send_drop_payload_blocking(body)?;
                        Ok(format!("Đã gửi ảnh: {file_name}"))
                    }
                    ClipboardDropPayload::Text(text) => {
                        let body = serde_json::json!({
                            "sender": "pc",
                            "text": text,
                        });
                        send_drop_payload_blocking(body)?;
                        let short: String = text.chars().take(60).collect();
                        Ok(format!("Đã gửi: {short}"))
                    }
                }
            })();

            match outcome {
                Ok(msg) => {
                    let _ = app
                        .notification()
                        .builder()
                        .title("⚡ Đã gửi sang Điện thoại")
                        .body(msg.clone())
                        .show();
                    let _ = app.emit("quick-drop-pushed", serde_json::json!({ "ok": true, "message": msg }));
                }
                Err(err) => {
                    let _ = app
                        .notification()
                        .builder()
                        .title("⚠️ Chưa gửi được")
                        .body(err.clone())
                        .show();
                    let _ = app.emit("quick-drop-pushed", serde_json::json!({ "ok": false, "error": err }));
                }
            }
        });
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = app;
    }
}

fn explorer_menu_disabled_flag_path() -> Option<PathBuf> {
    std::env::var("APPDATA").ok().map(|d| {
        PathBuf::from(d)
            .join("com.velodesk.app")
            .join("explorer-menu-disabled.flag")
    })
}

#[cfg(target_os = "windows")]
fn apply_explorer_context_menu_reg(enabled: bool) -> Result<bool, String> {
    use windows::core::HSTRING;
    use windows::Win32::System::Registry::{
        RegCloseKey, RegCreateKeyExW, RegDeleteTreeW, RegSetValueExW, HKEY, HKEY_CURRENT_USER,
        KEY_WRITE, REG_OPTION_NON_VOLATILE, REG_SZ,
    };

    unsafe {
        if !enabled {
            let key_w = HSTRING::from(EXPLORER_MENU_REG_KEY);
            let _ = RegDeleteTreeW(HKEY_CURRENT_USER, &key_w);
            if let Some(flag) = explorer_menu_disabled_flag_path() {
                if let Some(parent) = flag.parent() {
                    let _ = fs::create_dir_all(parent);
                }
                let _ = fs::write(flag, b"1");
            }
            return Ok(false);
        }

        let exe_path = std::env::current_exe().map_err(|e| e.to_string())?;
        let exe_str = exe_path.to_string_lossy().to_string();
        let label = "⚡ Gửi sang Điện thoại (AyakaDesk)";
        let cmd = format!("\"{exe_str}\" --send-file \"%1\"");

        let mut hkey = HKEY::default();
        let key_w = HSTRING::from(EXPLORER_MENU_REG_KEY);
        RegCreateKeyExW(
            HKEY_CURRENT_USER,
            &key_w,
            Some(0),
            None,
            REG_OPTION_NON_VOLATILE,
            KEY_WRITE,
            None,
            &mut hkey,
            None,
        )
        .ok()
        .map_err(|e| format!("Không ghi được Registry: {e}"))?;

        let label_u16: Vec<u16> = label.encode_utf16().chain(std::iter::once(0)).collect();
        let label_bytes = std::slice::from_raw_parts(label_u16.as_ptr() as *const u8, label_u16.len() * 2);
        let _ = RegSetValueExW(hkey, None, Some(0), REG_SZ, Some(label_bytes));
        let icon_u16: Vec<u16> = exe_str.encode_utf16().chain(std::iter::once(0)).collect();
        let icon_bytes = std::slice::from_raw_parts(icon_u16.as_ptr() as *const u8, icon_u16.len() * 2);
        let icon_name = HSTRING::from("Icon");
        let _ = RegSetValueExW(hkey, &icon_name, Some(0), REG_SZ, Some(icon_bytes));
        let _ = RegCloseKey(hkey);

        let mut hcmd = HKEY::default();
        let cmd_key_w = HSTRING::from(EXPLORER_MENU_CMD_KEY);
        RegCreateKeyExW(
            HKEY_CURRENT_USER,
            &cmd_key_w,
            Some(0),
            None,
            REG_OPTION_NON_VOLATILE,
            KEY_WRITE,
            None,
            &mut hcmd,
            None,
        )
        .ok()
        .map_err(|e| format!("Không ghi được lệnh Registry: {e}"))?;
        let cmd_u16: Vec<u16> = cmd.encode_utf16().chain(std::iter::once(0)).collect();
        let cmd_bytes = std::slice::from_raw_parts(cmd_u16.as_ptr() as *const u8, cmd_u16.len() * 2);
        let _ = RegSetValueExW(hcmd, None, Some(0), REG_SZ, Some(cmd_bytes));
        let _ = RegCloseKey(hcmd);

        if let Some(flag) = explorer_menu_disabled_flag_path() {
            let _ = fs::remove_file(flag);
        }
        Ok(true)
    }
}

#[tauri::command]
fn set_explorer_context_menu(enabled: bool) -> Result<bool, String> {
    #[cfg(target_os = "windows")]
    {
        apply_explorer_context_menu_reg(enabled)
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = enabled;
        Ok(false)
    }
}

#[tauri::command]
fn get_explorer_context_menu() -> bool {
    #[cfg(target_os = "windows")]
    {
        use windows::core::HSTRING;
        use windows::Win32::System::Registry::{RegCloseKey, RegOpenKeyExW, HKEY, HKEY_CURRENT_USER, KEY_READ};
        unsafe {
            let mut hkey = HKEY::default();
            let key_w = HSTRING::from(EXPLORER_MENU_REG_KEY);
            if RegOpenKeyExW(HKEY_CURRENT_USER, &key_w, Some(0), KEY_READ, &mut hkey).is_ok() {
                let _ = RegCloseKey(hkey);
                return true;
            }
            false
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        false
    }
}

#[tauri::command]
fn push_clipboard_to_phone(app: AppHandle) {
    push_clipboard_to_phone_native(app);
}

#[tauri::command]
fn get_desktop_lyrics_state() -> DesktopLyricsState {
    current_desktop_lyrics_state()
}

#[tauri::command]
fn set_desktop_lyrics_locked(app: AppHandle, locked: bool) -> Result<DesktopLyricsState, String> {
    IS_DESKTOP_LYRICS_LOCKED.store(locked, Ordering::SeqCst);
    if let Some(win) = app.get_webview_window("desktop-lyrics") {
        let _ = win.set_ignore_cursor_events(locked);
    }
    let st = current_desktop_lyrics_state();
    let _ = app.emit("desktop-lyrics-state", st.clone());
    Ok(st)
}

#[tauri::command]
fn start_desktop_lyrics_drag(app: AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("desktop-lyrics") {
        win.start_dragging().map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn toggle_desktop_lyrics_inner(app: &AppHandle) -> Result<DesktopLyricsState, String> {
    if let Some(win) = app.get_webview_window("desktop-lyrics") {
        let currently_visible = IS_DESKTOP_LYRICS_VISIBLE.load(Ordering::SeqCst);
        if currently_visible {
            let _ = win.hide();
            IS_DESKTOP_LYRICS_VISIBLE.store(false, Ordering::SeqCst);
        } else {
            let locked = IS_DESKTOP_LYRICS_LOCKED.load(Ordering::SeqCst);
            let _ = win.set_ignore_cursor_events(locked);
            let _ = win.show();
            IS_DESKTOP_LYRICS_VISIBLE.store(true, Ordering::SeqCst);
        }
        let st = current_desktop_lyrics_state();
        let _ = app.emit("desktop-lyrics-state", st.clone());
        return Ok(st);
    }

    let win = tauri::WebviewWindowBuilder::new(
        app,
        "desktop-lyrics",
        tauri::WebviewUrl::App("desktop-lyrics.html".into()),
    )
    .title("VeloDesk Lyrics")
    .inner_size(860.0, 128.0)
    .transparent(true)
    .decorations(false)
    .always_on_top(true)
    .skip_taskbar(true)
    .resizable(false)
    .shadow(false)
    .focused(false)
    .build()
    .map_err(|e| format!("Không tạo được cửa sổ Lyrics nổi: {e}"))?;

    if let Ok(Some(monitor)) = win.primary_monitor() {
        let scale = monitor.scale_factor().max(1.0);
        let wa = monitor.work_area();
        let x = wa.position.x + ((wa.size.width as f64 - 860.0 * scale) / 2.0).round() as i32;
        let y = wa.position.y + wa.size.height as i32 - (148.0 * scale).round() as i32;
        let _ = win.set_position(tauri::Position::Physical(tauri::PhysicalPosition::new(
            x.max(wa.position.x),
            y.max(wa.position.y),
        )));
    }

    let locked = IS_DESKTOP_LYRICS_LOCKED.load(Ordering::SeqCst);
    let _ = win.set_ignore_cursor_events(locked);
    let _ = win.show();
    IS_DESKTOP_LYRICS_VISIBLE.store(true, Ordering::SeqCst);
    let st = current_desktop_lyrics_state();
    let _ = app.emit("desktop-lyrics-state", st.clone());
    Ok(st)
}

#[tauri::command]
fn toggle_desktop_lyrics(app: AppHandle) -> Result<DesktopLyricsState, String> {
    toggle_desktop_lyrics_inner(&app)
}

fn spawn_global_hotkey_listener(app: AppHandle) {
    #[cfg(target_os = "windows")]
    {
        thread::spawn(move || {
            use windows::Win32::UI::Input::KeyboardAndMouse::{
                RegisterHotKey, UnregisterHotKey, MOD_ALT, MOD_NOREPEAT, MOD_SHIFT,
            };
            use windows::Win32::UI::WindowsAndMessaging::{GetMessageW, MSG, WM_HOTKEY};

            const HK_PUSH_CLIP: i32 = 1001;
            const HK_LYRICS_LOCK: i32 = 1002;
            const VK_D: u32 = 0x44;
            const VK_L: u32 = 0x4C;
            let mods = MOD_ALT | MOD_SHIFT | MOD_NOREPEAT;

            unsafe {
                let _ = RegisterHotKey(None, HK_PUSH_CLIP, mods, VK_D);
                let _ = RegisterHotKey(None, HK_LYRICS_LOCK, mods, VK_L);
                let mut msg = MSG::default();
                while GetMessageW(&mut msg, None, 0, 0).as_bool() {
                    if msg.message == WM_HOTKEY {
                        match msg.wParam.0 as i32 {
                            HK_PUSH_CLIP => {
                                push_clipboard_to_phone_native(app.clone());
                            }
                            HK_LYRICS_LOCK => {
                                if !IS_DESKTOP_LYRICS_VISIBLE.load(Ordering::SeqCst) {
                                    let _ = toggle_desktop_lyrics_inner(&app);
                                } else {
                                    let next_lock = !IS_DESKTOP_LYRICS_LOCKED.load(Ordering::SeqCst);
                                    let _ = set_desktop_lyrics_locked(app.clone(), next_lock);
                                }
                            }
                            _ => {}
                        }
                    }
                    if IS_QUITTING.load(Ordering::Relaxed) {
                        break;
                    }
                }
                let _ = UnregisterHotKey(None, HK_PUSH_CLIP);
                let _ = UnregisterHotKey(None, HK_LYRICS_LOCK);
            }
        });
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = app;
    }
}

#[tauri::command]
fn save_quick_drop_file(file_name: String, data_base64: String) -> Result<String, String> {
    let bytes = decode_standard_base64(&data_base64)?;
    if bytes.is_empty() {
        return Err("File trống.".into());
    }
    if bytes.len() > 26 * 1024 * 1024 {
        return Err("File vượt quá giới hạn 25 MB.".into());
    }
    let dir = velodesk_downloads_dir()?;
    let safe_name = sanitize_drop_filename(&file_name);
    let mut target = dir.join(&safe_name);
    if target.exists() {
        let stem = Path::new(&safe_name)
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("drop");
        let ext = Path::new(&safe_name)
            .extension()
            .and_then(|s| s.to_str())
            .unwrap_or("");
        for idx in 1..1000 {
            let cand = if ext.is_empty() {
                format!("{stem} ({idx})")
            } else {
                format!("{stem} ({idx}).{ext}")
            };
            let next = dir.join(cand);
            if !next.exists() {
                target = next;
                break;
            }
        }
    }
    fs::write(&target, &bytes).map_err(|e| format!("Không ghi được file: {e}"))?;
    Ok(target.to_string_lossy().to_string())
}

#[tauri::command]
fn reveal_file_in_folder(path: String) -> Result<(), String> {
    let dir = velodesk_downloads_dir()?;
    let canon_dir = fs::canonicalize(&dir).map_err(|e| e.to_string())?;
    let canon_target = fs::canonicalize(Path::new(&path)).map_err(|_| "File không tồn tại.".to_string())?;
    if !canon_target.starts_with(&canon_dir) {
        return Err("Đường dẫn nằm ngoài thư mục Downloads\\VeloDesk.".into());
    }
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer.exe")
            .arg(format!("/select,{}", canon_target.to_string_lossy()))
            .spawn()
            .map_err(|e| format!("Không mở được Explorer: {e}"))?;
    }
    Ok(())
}

#[tauri::command]
async fn set_spotify_volume(
    app: AppHandle,
    state: tauri::State<'_, SpotifyState>,
    volume: f32,
) -> Result<f32, String> {
    #[cfg(target_os = "windows")]
    {
        let applied = tauri::async_runtime::spawn_blocking(move || win_audio::set_volume(volume))
            .await
            .map_err(|e| e.to_string())??;
        if let Ok(mut guard) = state.0.lock() {
            guard.volume = applied;
            if applied > 0.001 {
                guard.muted = false;
            }
            let _ = app.emit("spotify-update", guard.clone());
        }
        Ok(applied)
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (app, state);
        Ok(volume.clamp(0.0, 1.0))
    }
}

#[tauri::command]
async fn toggle_spotify_mute(
    app: AppHandle,
    state: tauri::State<'_, SpotifyState>,
) -> Result<bool, String> {
    #[cfg(target_os = "windows")]
    {
        let muted = tauri::async_runtime::spawn_blocking(win_audio::toggle_mute)
            .await
            .map_err(|e| e.to_string())??;
        if let Ok(mut guard) = state.0.lock() {
            guard.muted = muted;
            let _ = app.emit("spotify-update", guard.clone());
        }
        Ok(muted)
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (app, state);
        Ok(false)
    }
}

#[tauri::command]
fn send_media_key(action: String) {
    #[cfg(target_os = "windows")]
    {
        thread::spawn(move || {
            let _ = winrt_spotify::send_action(action.as_str());
        });
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = action;
    }
}

#[tauri::command]
async fn seek_spotify(position_ms: u64) -> Result<bool, String> {
    #[cfg(target_os = "windows")]
    {
        tauri::async_runtime::spawn_blocking(move || winrt_spotify::seek_to(position_ms))
            .await
            .map_err(|e| e.to_string())?
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = position_ms;
        Ok(false)
    }
}

#[tauri::command]
async fn fetch_synced_lyrics(
    track: String,
    artist: String,
    album: String,
    duration_sec: u64,
) -> Result<LyricsLookupResult, String> {
    let track = track.trim().to_string();
    let artist = artist.trim().to_string();
    let album = album.trim().to_string();
    if track.is_empty() {
        return Ok(LyricsLookupResult::default());
    }

    tauri::async_runtime::spawn_blocking(move || {
        let client = Client::builder()
            .user_agent(concat!("VeloDesk/", env!("CARGO_PKG_VERSION"), " (https://github.com/Sora-techOS/velodesk)"))
            .connect_timeout(Duration::from_secs(6))
            .timeout(Duration::from_secs(12))
            .build()
            .map_err(|e| e.to_string())?;

        // 1. Exact match via /api/get (verify duration proximity to avoid MV intro mismatches)
        let mut get_params: Vec<(&str, String)> = vec![("track_name", track.clone())];
        if !artist.is_empty() {
            get_params.push(("artist_name", artist.clone()));
        }
        if !album.is_empty() {
            get_params.push(("album_name", album.clone()));
        }
        if duration_sec > 0 {
            get_params.push(("duration", duration_sec.to_string()));
        }

        if let Ok(resp) = client
            .get("https://lrclib.net/api/get")
            .query(&get_params)
            .send()
        {
            if resp.status().is_success() {
                if let Ok(rec) = resp.json::<LrcLibRecord>() {
                    let has_synced = rec
                        .synced_lyrics
                        .as_deref()
                        .map(|s| !s.trim().is_empty())
                        .unwrap_or(false);
                    let dur_ok = duration_sec == 0
                        || rec
                            .duration
                            .map(|d| d > 0.0 && (d - duration_sec as f64).abs() <= 3.5)
                            .unwrap_or(true);
                    if dur_ok && (has_synced || rec.instrumental.unwrap_or(false)) {
                        return Ok(lrclib_record_to_result(rec, "lrclib-get"));
                    }
                }
            }
        }

        // 2. Merged search across track_name+artist_name AND q=<clean_track> <primary_artist>
        let (clean_track, primary_artist) = clean_spotify_track_and_artist(&track, &artist);
        let mut merged: Vec<LrcLibRecord> = Vec::new();
        if !clean_track.is_empty() && !primary_artist.is_empty() {
            if let Ok(resp) = client
                .get("https://lrclib.net/api/search")
                .query(&[
                    ("track_name", clean_track.as_str()),
                    ("artist_name", primary_artist.as_str()),
                ])
                .send()
            {
                if resp.status().is_success() {
                    if let Ok(list) = resp.json::<Vec<LrcLibRecord>>() {
                        merged.extend(list);
                    }
                }
            }
        }
        let q = if primary_artist.is_empty() {
            clean_track.clone()
        } else {
            format!("{clean_track} {primary_artist}")
        };
        if !q.is_empty() {
            if let Ok(resp) = client
                .get("https://lrclib.net/api/search")
                .query(&[("q", q)])
                .send()
            {
                if resp.status().is_success() {
                    if let Ok(list) = resp.json::<Vec<LrcLibRecord>>() {
                        merged.extend(list);
                    }
                }
            }
        }
        if !merged.is_empty() {
            if let Some(best) = pick_best_lrclib_candidate(
                &merged,
                &clean_track,
                &primary_artist,
                duration_sec,
            ) {
                return Ok(lrclib_record_to_result(best, "lrclib-search"));
            }
        }

        // 3. Fallback search by track_name only
        if !clean_track.is_empty() {
            if let Ok(resp) = client
                .get("https://lrclib.net/api/search")
                .query(&[("track_name", clean_track.clone())])
                .send()
            {
                if resp.status().is_success() {
                    if let Ok(list) = resp.json::<Vec<LrcLibRecord>>() {
                        if let Some(best) = pick_best_lrclib_candidate(
                            &list,
                            &clean_track,
                            &primary_artist,
                            duration_sec,
                        ) {
                            return Ok(lrclib_record_to_result(best, "lrclib-track"));
                        }
                    }
                }
            }
        }

        Ok(LyricsLookupResult::default())
    })
    .await
    .map_err(|e| e.to_string())?
}

fn spawn_audio_peak_poller(app: AppHandle, shared_state: Arc<Mutex<SpotifyPayload>>) {
    #[cfg(target_os = "windows")]
    {
        thread::spawn(move || {
            let mut smoothed: f32 = 0.0;
            let mut last_emitted: f32 = -1.0;

            loop {
                if IS_QUITTING.load(Ordering::Relaxed) {
                    break;
                }
                if IS_WINDOW_HIDDEN.load(Ordering::Relaxed)
                    && !IS_DESKTOP_LYRICS_VISIBLE.load(Ordering::Relaxed)
                {
                    thread::sleep(Duration::from_millis(1000));
                    continue;
                }
                let playing = shared_state
                    .lock()
                    .map(|s| s.found && s.playing)
                    .unwrap_or(false);
                if !playing {
                    if last_emitted > 0.01 {
                        smoothed = 0.0;
                        last_emitted = 0.0;
                        let _ = app.emit("spotify-audio-peak", 0.0_f32);
                    }
                    thread::sleep(Duration::from_millis(400));
                    continue;
                }

                let raw = win_audio::get_spotify_audio_peak();
                smoothed = (smoothed * 0.42 + raw * 0.58).clamp(0.0, 1.0);
                if (smoothed - last_emitted).abs() >= 0.018 || (smoothed < 0.005 && last_emitted > 0.01) {
                    let emit_val = if smoothed < 0.005 { 0.0 } else { smoothed };
                    last_emitted = emit_val;
                    let _ = app.emit("spotify-audio-peak", emit_val);
                }
                thread::sleep(Duration::from_millis(65));
            }
        });
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (app, shared_state);
    }
}

#[cfg(target_os = "windows")]
fn schedule_webview_suspend(app: AppHandle) {
    IS_WINDOW_HIDDEN.store(true, Ordering::SeqCst);
    let seq = SUSPEND_SEQ.fetch_add(1, Ordering::SeqCst) + 1;
    thread::spawn(move || {
        thread::sleep(Duration::from_secs(15));
        if IS_QUITTING.load(Ordering::SeqCst)
            || !IS_WINDOW_HIDDEN.load(Ordering::SeqCst)
            || SUSPEND_SEQ.load(Ordering::SeqCst) != seq
        {
            return;
        }
        if let Some(win) = app.get_webview_window("main") {
            let _ = win.with_webview(|webview| unsafe {
                use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2_3;
                use windows::core::Interface;
                let controller = webview.controller();
                let _ = controller.SetIsVisible(false);
                if let Ok(core) = controller.CoreWebView2() {
                    if let Ok(core3) = core.cast::<ICoreWebView2_3>() {
                        let handler = webview2_com::TrySuspendCompletedHandler::create(Box::new(
                            |_hr, _is_suspended| Ok(()),
                        ));
                        let _ = core3.TrySuspend(&handler);
                    }
                }
            });
        }
    });
}

#[cfg(not(target_os = "windows"))]
fn schedule_webview_suspend(_app: AppHandle) {
    IS_WINDOW_HIDDEN.store(true, Ordering::SeqCst);
    SUSPEND_SEQ.fetch_add(1, Ordering::SeqCst);
}

fn restore_main_window(win: &tauri::WebviewWindow) {
    IS_WINDOW_HIDDEN.store(false, Ordering::SeqCst);
    SUSPEND_SEQ.fetch_add(1, Ordering::SeqCst);
    #[cfg(target_os = "windows")]
    {
        let _ = win.with_webview(|webview| unsafe {
            use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2_3;
            use windows::core::Interface;
            let controller = webview.controller();
            if let Ok(core) = controller.CoreWebView2() {
                if let Ok(core3) = core.cast::<ICoreWebView2_3>() {
                    let _ = core3.Resume();
                }
            }
            let _ = controller.SetIsVisible(true);
        });
    }
    let _ = win.show();
    let _ = win.unminimize();
    let _ = win.set_focus();
}

fn spawn_spotify_poller(app: AppHandle, shared_state: Arc<Mutex<SpotifyPayload>>) {
    #[cfg(target_os = "windows")]
    {
        thread::spawn(move || {
            let mut cached_mgr = None;
            let mut timeline = TimelineTracker::default();
            let mut was_active = false;
            let mut last_osu_check: Option<Instant> = None;
            let mut osu_running = false;
            let mut osu_beatmap = String::new();

            loop {
                if last_osu_check
                    .map(|t| t.elapsed() >= Duration::from_secs(4))
                    .unwrap_or(true)
                {
                    let (run, bm) = win_osu::detect_osu();
                    osu_running = run;
                    osu_beatmap = bm;
                    last_osu_check = Some(Instant::now());
                }

                let mut payload = winrt_spotify::poll_once(&mut cached_mgr, &mut timeline);
                payload.osu_running = osu_running;
                payload.osu_beatmap = osu_beatmap.clone();
                let is_active = payload.found || payload.osu_running;
                if let Ok(mut guard) = shared_state.lock() {
                    *guard = payload.clone();
                }
                if is_active || was_active {
                    let _ = app.emit("spotify-update", payload);
                }
                was_active = is_active;
                thread::sleep(Duration::from_millis(if is_active { 1000 } else { 2500 }));
            }
        });
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (app, shared_state);
    }
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct UpdateCheckResult {
    available: bool,
    version: String,
    current_version: String,
    notes: String,
    date: String,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct UpdateProgressPayload {
    stage: String,
    downloaded: usize,
    total: Option<u64>,
    percent: u8,
}

#[tauri::command]
async fn check_app_update(app: AppHandle) -> Result<UpdateCheckResult, String> {
    let current_version = app.package_info().version.to_string();
    let updater = app
        .updater()
        .map_err(|e| format!("Không khởi tạo được bộ cập nhật: {e}"))?;
    match updater.check().await {
        Ok(Some(update)) => Ok(UpdateCheckResult {
            available: true,
            version: update.version,
            current_version,
            notes: update.body.unwrap_or_default(),
            date: update.date.map(|d| d.to_string()).unwrap_or_default(),
        }),
        Ok(None) => Ok(UpdateCheckResult {
            available: false,
            version: current_version.clone(),
            current_version,
            notes: String::new(),
            date: String::new(),
        }),
        Err(e) => Err(format!("Không kiểm tra được bản cập nhật: {e}")),
    }
}

#[tauri::command]
async fn install_app_update(app: AppHandle) -> Result<(), String> {
    let updater = app
        .updater()
        .map_err(|e| format!("Không khởi tạo được bộ cập nhật: {e}"))?;
    let update = updater
        .check()
        .await
        .map_err(|e| format!("Không kiểm tra được bản cập nhật: {e}"))?;
    let Some(update) = update else {
        return Err("Ứng dụng đã ở phiên bản mới nhất.".into());
    };

    let mut downloaded: usize = 0;
    let progress_app = app.clone();
    let finish_app = app.clone();

    let result = update
        .download_and_install(
            move |chunk_length, content_length| {
                downloaded += chunk_length;
                let percent = match content_length {
                    Some(total) if total > 0 => {
                        ((downloaded as f64 / total as f64) * 100.0).min(99.0) as u8
                    }
                    _ => 0,
                };
                let _ = progress_app.emit(
                    "app-update-progress",
                    UpdateProgressPayload {
                        stage: "downloading".into(),
                        downloaded,
                        total: content_length,
                        percent,
                    },
                );
            },
            move || {
                IS_QUITTING.store(true, Ordering::SeqCst);
                let _ = finish_app.emit(
                    "app-update-progress",
                    UpdateProgressPayload {
                        stage: "installing".into(),
                        downloaded: 0,
                        total: None,
                        percent: 100,
                    },
                );
            },
        )
        .await;

    if let Err(err) = result {
        IS_QUITTING.store(false, Ordering::SeqCst);
        return Err(format!("Không thể tải hoặc cài bản cập nhật: {err}"));
    }

    IS_QUITTING.store(true, Ordering::SeqCst);
    app.restart();
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let args: Vec<String> = std::env::args().collect();
    if let Some(pos) = args.iter().position(|a| a == "--send-file") {
        if let Some(raw_path) = args.get(pos + 1) {
            let target = PathBuf::from(raw_path);
            let _ = send_local_file_blocking(&target);
            return;
        }
    }

    tauri::Builder::default()
        .manage(TelegramState::default())
        .manage(SpotifyState::default())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .invoke_handler(tauri::generate_handler![
            open_external,
            show_notification,
            copy_text_native,
            save_quick_drop_file,
            reveal_file_in_folder,
            push_clipboard_to_phone,
            set_explorer_context_menu,
            get_explorer_context_menu,
            toggle_desktop_lyrics,
            set_desktop_lyrics_locked,
            get_desktop_lyrics_state,
            start_desktop_lyrics_drag,
            get_spotify_snapshot,
            send_media_key,
            set_spotify_volume,
            toggle_spotify_mute,
            seek_spotify,
            fetch_synced_lyrics,
            configure_telegram,
            send_telegram_message,
            get_cloud_sync_secret,
            set_cloud_sync_secret,
            delete_cloud_sync_secret,
            get_telegram_cloud_settings,
            set_telegram_cloud_settings,
            delete_telegram_cloud_settings,
            check_app_update,
            install_app_update
        ])
        .setup(|app| {
            #[cfg(not(debug_assertions))]
            {
                use tauri_plugin_autostart::ManagerExt;
                let _ = app.autolaunch().enable();
            }
            #[cfg(all(target_os = "windows", not(debug_assertions)))]
            {
                let disabled = explorer_menu_disabled_flag_path()
                    .map(|p| p.exists())
                    .unwrap_or(false);
                if !disabled {
                    let _ = apply_explorer_context_menu_reg(true);
                }
            }

            let push_item = MenuItem::with_id(
                app,
                "push_clipboard",
                "⚡ Bắn sang Điện thoại (Alt+Shift+D)",
                true,
                None::<&str>,
            )?;
            let show_item = MenuItem::with_id(app, "show", "Mở lại VeloDesk", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Thoát hẳn", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&push_item, &show_item, &quit_item])?;

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("VeloDesk")
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "push_clipboard" => {
                        push_clipboard_to_phone_native(app.clone());
                    }
                    "show" => {
                        if let Some(win) = app.get_webview_window("main") {
                            restore_main_window(&win);
                        }
                    }
                    "quit" => {
                        IS_QUITTING.store(true, Ordering::SeqCst);
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        if let Some(win) = tray.app_handle().get_webview_window("main") {
                            restore_main_window(&win);
                        }
                    }
                });

            if let Some(icon) = app.default_window_icon().cloned() {
                tray_builder = tray_builder.icon(icon);
            }
            let _tray = tray_builder.build(app)?;

            let telegram_config = app.state::<TelegramState>().0.clone();
            spawn_telegram_poller(app.handle().clone(), telegram_config);

            if let Some(win) = app.get_webview_window("main") {
                if let Ok(Some(monitor)) = win.primary_monitor() {
                    let scale = monitor.scale_factor().max(1.0);
                    let wa = monitor.work_area();
                    let work_w = wa.size.width as f64 / scale;
                    let work_h = wa.size.height as f64 / scale;
                    let (target_w, target_h) = clamp_initial_window_size(work_w, work_h);
                    let _ = win.set_size(Size::Logical(LogicalSize::new(target_w, target_h)));
                    let _ = win.center();
                }
                let _ = win.show();
                let _ = win.set_focus();
            }

            let spotify_state = app.state::<SpotifyState>().0.clone();
            spawn_spotify_poller(app.handle().clone(), spotify_state.clone());
            spawn_audio_peak_poller(app.handle().clone(), spotify_state);
            spawn_global_hotkey_listener(app.handle().clone());
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                if !IS_QUITTING.load(Ordering::SeqCst) {
                    api.prevent_close();
                    let _ = window.hide();
                    if window.label() == "desktop-lyrics" {
                        IS_DESKTOP_LYRICS_VISIBLE.store(false, Ordering::SeqCst);
                        let _ = window.app_handle().emit("desktop-lyrics-state", current_desktop_lyrics_state());
                    } else if window.label() == "main" {
                        schedule_webview_suspend(window.app_handle().clone());
                    }
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running VeloDesk");
}

#[cfg(test)]
mod telegram_tests {
    use super::{
        clamp_initial_window_size, is_authorized_telegram_chat, is_valid_telegram_token,
        parse_telegram_command, read_telegram_cloud_settings, remove_telegram_cloud_settings_file,
        write_telegram_cloud_settings, TelegramCloudSettings,
    };
    use std::path::PathBuf;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn temporary_settings_path() -> PathBuf {
        let unique = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("system clock is after Unix epoch")
            .as_nanos();
        std::env::temp_dir()
            .join(format!(
                "velodesk-cloud-settings-{}-{unique}",
                std::process::id()
            ))
            .join("telegram-cloud-settings.json")
    }

    #[test]
    fn persists_and_removes_telegram_cloud_settings() {
        let path = temporary_settings_path();
        let settings = TelegramCloudSettings {
            cloud_url: "https://example.workers.dev".into(),
            chat_id: "123456789".into(),
            consent: true,
        };

        assert_eq!(read_telegram_cloud_settings(&path).unwrap(), None);
        write_telegram_cloud_settings(&path, &settings).unwrap();
        assert_eq!(
            read_telegram_cloud_settings(&path).unwrap(),
            Some(settings.clone())
        );
        let updated = TelegramCloudSettings {
            consent: false,
            chat_id: String::new(),
            ..settings
        };
        write_telegram_cloud_settings(&path, &updated).unwrap();
        assert_eq!(read_telegram_cloud_settings(&path).unwrap(), Some(updated));
        remove_telegram_cloud_settings_file(&path).unwrap();
        assert_eq!(read_telegram_cloud_settings(&path).unwrap(), None);
        std::fs::remove_dir_all(path.parent().unwrap()).unwrap();
    }

    #[test]
    fn validates_bot_token_shape_without_disclosing_it() {
        assert!(is_valid_telegram_token("123456:secret_token-123"));
        assert!(!is_valid_telegram_token("not-a-token"));
        assert!(!is_valid_telegram_token("123456:secret/with/path"));
    }

    #[test]
    fn only_accepts_the_configured_private_chat() {
        assert!(is_authorized_telegram_chat("private", 123456, "123456"));
        assert!(!is_authorized_telegram_chat("group", 123456, "123456"));
        assert!(!is_authorized_telegram_chat("private", 654321, "123456"));
    }

    #[test]
    fn parses_supported_commands_and_conversational_text() {
        assert_eq!(
            parse_telegram_command("/add Đọc chương 2"),
            Some(("add".into(), "Đọc chương 2".into()))
        );
        assert_eq!(
            parse_telegram_command("/event 2026-12-15 07:30 09:00 Học bù MA006 | E34"),
            Some((
                "event".into(),
                "2026-12-15 07:30 09:00 Học bù MA006 | E34".into()
            ))
        );
        assert_eq!(
            parse_telegram_command("/task Nộp bài tập"),
            Some(("task".into(), "Nộp bài tập".into()))
        );
        assert_eq!(
            parse_telegram_command("/taskfromnote 1 15/12 | MA006"),
            Some(("taskfromnote".into(), "1 15/12 | MA006".into()))
        );
        assert_eq!(
            parse_telegram_command("/eventfromnote 1 15/12 22g30 23g30 E34"),
            Some(("eventfromnote".into(), "1 15/12 22g30 23g30 E34".into()))
        );
        assert_eq!(
            parse_telegram_command("/notes"),
            Some(("notes".into(), "".into()))
        );
        assert_eq!(
            parse_telegram_command("/today@VeloDeskBot"),
            Some(("today".into(), "".into()))
        );
        assert_eq!(
            parse_telegram_command("Sora, ghi chú giúp mình mua sữa"),
            Some(("message".into(), "Sora, ghi chú giúp mình mua sữa".into()))
        );
        assert_eq!(parse_telegram_command("  "), None);
    }

    #[test]
    fn clamps_initial_window_size_to_work_area() {
        assert_eq!(clamp_initial_window_size(1536.0, 816.0), (1180.0, 700.0));
        assert_eq!(clamp_initial_window_size(1280.0, 672.0), (1180.0, 624.0));
        assert_eq!(clamp_initial_window_size(1024.0, 600.0), (992.0, 552.0));
    }

    #[test]
    fn computes_smtc_position_and_clamps_duration() {
        use super::{compute_smtc_position_ms, WINDOWS_TO_UNIX_EPOCH_TICKS};
        let unix_now_ms: u64 = 1_798_690_000_000;
        let last_updated_ticks = (unix_now_ms as i64 - 3_500)
            .saturating_mul(10_000)
            .saturating_add(WINDOWS_TO_UNIX_EPOCH_TICKS);
        let pos = compute_smtc_position_ms(
            60_000 * 10_000,
            230_000 * 10_000,
            last_updated_ticks,
            unix_now_ms,
            true,
        );
        assert_eq!(pos, 63_500);

        let paused = compute_smtc_position_ms(
            60_000 * 10_000,
            230_000 * 10_000,
            last_updated_ticks,
            unix_now_ms,
            false,
        );
        assert_eq!(paused, 60_000);

        let clamped = compute_smtc_position_ms(
            229_000 * 10_000,
            230_000 * 10_000,
            last_updated_ticks,
            unix_now_ms,
            true,
        );
        assert_eq!(clamped, 230_000);
    }

    #[test]
    fn cleans_spotify_track_and_artist_and_picks_best_lrclib_match() {
        use super::{clean_spotify_track_and_artist, pick_best_lrclib_candidate, LrcLibRecord};
        let (t, a) = clean_spotify_track_and_artist(
            "Anytime Anywhere (From \"Sousou no Frieren\") - 2024 Remaster",
            "milet, Evan Call",
        );
        assert_eq!(t, "Anytime Anywhere");
        assert_eq!(a, "milet");

        let candidates = vec![
            LrcLibRecord {
                track_name: Some("Anytime Anywhere".into()),
                artist_name: Some("milet".into()),
                duration: Some(230.0),
                instrumental: Some(false),
                synced_lyrics: None,
                plain_lyrics: Some("plain only".into()),
            },
            LrcLibRecord {
                track_name: Some("Anytime Anywhere".into()),
                artist_name: Some("Cover Artist".into()),
                duration: Some(230.0),
                instrumental: Some(false),
                synced_lyrics: Some("[00:10.00] cover line".into()),
                plain_lyrics: None,
            },
            LrcLibRecord {
                track_name: Some("Anytime Anywhere".into()),
                artist_name: Some("milet".into()),
                duration: Some(231.0),
                instrumental: Some(false),
                synced_lyrics: Some("[00:10.00] exact match".into()),
                plain_lyrics: None,
            },
        ];
        let best = pick_best_lrclib_candidate(&candidates, "Anytime Anywhere", "milet", 230)
            .expect("should select best synced candidate");
        assert_eq!(best.synced_lyrics.as_deref(), Some("[00:10.00] exact match"));
    }

    #[test]
    fn folds_vietnamese_and_traditional_chinese_and_rejects_mv_duration() {
        use super::{
            clean_spotify_track_and_artist, normalize_cmp, pick_best_lrclib_candidate, LrcLibRecord,
        };
        assert_eq!(normalize_cmp("Sơn Tùng M-TP"), normalize_cmp("Son Tung M-TP"));
        assert_eq!(
            normalize_cmp("Chúng Ta Của Hiện Tại"),
            normalize_cmp("Chung Ta Cua Hien Tai")
        );
        assert_eq!(normalize_cmp("周杰倫"), normalize_cmp("周杰伦"));
        assert_eq!(normalize_cmp("嘉賓"), normalize_cmp("嘉宾"));

        let (t1, _) = clean_spotify_track_and_artist(
            "Chúng Ta Của Hiện Tại (Official Music Video)",
            "Sơn Tùng M-TP",
        );
        assert_eq!(t1, "Chúng Ta Của Hiện Tại");

        let (t2, _) = clean_spotify_track_and_artist("晴天（影视版）", "周杰倫");
        assert_eq!(t2, "晴天");

        let (t3, _) = clean_spotify_track_and_artist("Track Name (Remix)", "Artist");
        assert_eq!(t3, "Track Name (Remix)");

        let mv_vs_studio = vec![
            LrcLibRecord {
                track_name: Some("嘉宾".into()),
                artist_name: Some("张远".into()),
                duration: Some(334.0),
                instrumental: Some(false),
                synced_lyrics: Some("[00:45.00] mv intro late".into()),
                plain_lyrics: None,
            },
            LrcLibRecord {
                track_name: Some("嘉賓".into()),
                artist_name: Some("張遠".into()),
                duration: Some(275.0),
                instrumental: Some(false),
                synced_lyrics: Some("[00:18.00] studio accurate".into()),
                plain_lyrics: None,
            },
        ];
        let best = pick_best_lrclib_candidate(&mv_vs_studio, "嘉宾", "张远", 274)
            .expect("should prefer studio duration over MV");
        assert_eq!(best.synced_lyrics.as_deref(), Some("[00:18.00] studio accurate"));
    }

    #[test]
    fn normalizes_external_media_and_encodes_base64_and_bmp() {
        let (t1, a1, s1) = super::normalize_external_media_track(
            "Kimi no Shiranai Monogatari (Official Video) - YouTube",
            "supercell - Topic",
            "YouTube",
            "chrome.exe",
        );
        assert_eq!(s1, "YouTube");
        assert_eq!(t1, "Kimi no Shiranai Monogatari");
        assert_eq!(a1, "supercell");

        let (t2, a2, s2) = super::normalize_external_media_track(
            "Artist X - Midnight Remix | SoundCloud",
            "",
            "SoundCloud",
            "msedge.exe",
        );
        assert_eq!(s2, "SoundCloud");
        assert_eq!(t2, "Midnight Remix");
        assert_eq!(a2, "Artist X");

        assert_eq!(
            super::parse_osu_window_title("osu!  - Rhapsody - Power of the Dragonflame [Uri's Extreme]"),
            Some("Rhapsody - Power of the Dragonflame [Uri's Extreme]".to_string())
        );
        assert_eq!(super::parse_osu_window_title("osu!"), None);

        let raw = b"VeloDesk-v3.8.0!";
        let b64 = super::encode_standard_base64(raw);
        let decoded = super::decode_standard_base64(&b64).expect("base64 round-trip");
        assert_eq!(decoded, raw);

        let mut fake_dib = vec![0u8; 44];
        fake_dib[0..4].copy_from_slice(&40u32.to_le_bytes());
        fake_dib[14..16].copy_from_slice(&32u16.to_le_bytes());
        let bmp = super::cf_dib_to_bmp_bytes(&fake_dib).expect("valid DIB");
        assert_eq!(&bmp[0..2], b"BM");
        assert_eq!(bmp.len(), 14 + fake_dib.len());
    }
}
