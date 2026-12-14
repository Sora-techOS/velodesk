use base64::{engine::general_purpose::STANDARD as BASE64, Engine as _};
use serde::{Deserialize, Serialize};
use std::process::Command;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use std::time::Duration;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, PhysicalPosition, PhysicalSize, Size, Position, WindowEvent};
use tauri_plugin_notification::NotificationExt;
use tauri_plugin_opener::OpenerExt;

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x08000000;

static IS_QUITTING: AtomicBool = AtomicBool::new(false);

#[derive(Default)]
struct MiniState {
    active: bool,
    saved_size: Option<PhysicalSize<u32>>,
    saved_pos: Option<PhysicalPosition<i32>>,
}

#[derive(Clone, Serialize, Deserialize)]
struct SpotifyPayload {
    playing: bool,
    track: String,
    artist: String,
    thumbnail: String,
}

#[derive(Deserialize)]
struct SmtcRaw {
    found: Option<bool>,
    playing: Option<bool>,
    title: Option<String>,
    artist: Option<String>,
    thumbnail: Option<String>,
}

fn encode_ps_utf16(script: &str) -> String {
    let utf16: Vec<u8> = script
        .encode_utf16()
        .flat_map(|u| u.to_le_bytes())
        .collect();
    BASE64.encode(utf16)
}

fn run_hidden_powershell(encoded_cmd: &str) -> Option<String> {
    let mut cmd = Command::new("powershell");
    cmd.args([
        "-NoProfile",
        "-NonInteractive",
        "-EncodedCommand",
        encoded_cmd,
    ]);
    #[cfg(target_os = "windows")]
    cmd.creation_flags(CREATE_NO_WINDOW);

    let output = cmd.output().ok()?;
    if !output.status.success() {
        return None;
    }
    Some(String::from_utf8_lossy(&output.stdout).to_string())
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
fn set_mini_mode(app: AppHandle, state: tauri::State<'_, Mutex<MiniState>>, flag: bool) -> Result<(), String> {
    let win = app
        .get_webview_window("main")
        .ok_or_else(|| "Main window not found".to_string())?;

    let mut ms = state.lock().map_err(|e| e.to_string())?;
    if ms.active == flag {
        return Ok(());
    }
    ms.active = flag;

    if flag {
        ms.saved_size = win.inner_size().ok();
        ms.saved_pos = win.outer_position().ok();
        let _ = win.unmaximize();
        let _ = win.set_min_size(Some(Size::Logical(LogicalSize::new(360.0, 70.0))));
        let _ = win.set_size(Size::Logical(LogicalSize::new(380.0, 75.0)));
        let _ = win.set_always_on_top(true);

        if let Ok(Some(monitor)) = win.primary_monitor() {
            let scale = monitor.scale_factor();
            let wa = monitor.work_area();
            let x = (wa.position.x as f64 / scale) + (wa.size.width as f64 / scale) - 396.0;
            let y = (wa.position.y as f64 / scale) + (wa.size.height as f64 / scale) - 92.0;
            let _ = win.set_position(Position::Logical(LogicalPosition::new(x, y)));
        }
        let _ = win.show();
    } else {
        let _ = win.set_always_on_top(false);
        let _ = win.set_min_size(Some(Size::Logical(LogicalSize::new(800.0, 560.0))));
        if let Some(sz) = ms.saved_size {
            let _ = win.set_size(Size::Physical(PhysicalSize::new(
                sz.width.max(800),
                sz.height.max(560),
            )));
        } else {
            let _ = win.set_size(Size::Logical(LogicalSize::new(1360.0, 840.0)));
        }
        if let Some(pos) = ms.saved_pos {
            let _ = win.set_position(Position::Physical(pos));
        }
        let _ = win.show();
        let _ = win.set_focus();
    }

    Ok(())
}

#[tauri::command]
fn send_media_key(action: String) {
    let vk: Option<u8> = match action.as_str() {
        "prev" => Some(0xB1),
        "playpause" => Some(0xB3),
        "next" => Some(0xB0),
        _ => None,
    };
    if let Some(code) = vk {
        std::thread::spawn(move || {
            let ps = format!(
                r#"
$code = @"
using System;
using System.Runtime.InteropServices;
public class MediaKey {{
  [DllImport("user32.dll")]
  public static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);
}}
"@
Add-Type -TypeDefinition $code -ErrorAction SilentlyContinue
[MediaKey]::keybd_event({0}, 0, 0, [UIntPtr]::Zero)
[MediaKey]::keybd_event({0}, 0, 2, [UIntPtr]::Zero)
"#,
                code
            );
            let enc = encode_ps_utf16(&ps);
            let _ = run_hidden_powershell(&enc);
        });
    }
}

fn spawn_spotify_poller(app: AppHandle) {
    let smtc_script = r#"
$ProgressPreference = 'SilentlyContinue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType=WindowsRuntime]
$null = [Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType=WindowsRuntime]

$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
})[0]

function Await($WinRtTask, $ResultType) {
  $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)
  $netTask = $asTask.Invoke($null, @($WinRtTask))
  $netTask.Wait(-1) | Out-Null
  $netTask.Result
}

try {
  $mgr = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
  $sp = $mgr.GetSessions() | Where-Object { $_.SourceAppUserModelId -match 'Spotify' } | Select-Object -First 1
  if (-not $sp) {
    Write-Output '{"found":false,"playing":false}'
    exit 0
  }
  $pb = $sp.GetPlaybackInfo()
  $status = $pb.PlaybackStatus.ToString()
  $props = Await ($sp.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
  $thumb = ""
  if ($props.Thumbnail -and ($status -eq 'Playing')) {
    try {
      $ras = Await ($props.Thumbnail.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
      $netStream = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($ras)
      $ms = New-Object System.IO.MemoryStream
      $netStream.CopyTo($ms)
      $bytes = $ms.ToArray()
      if ($bytes.Length -gt 0) {
        $thumb = "data:image/png;base64," + [Convert]::ToBase64String($bytes)
      }
      $ms.Dispose()
      $netStream.Dispose()
    } catch {}
  }
  @{
    found = $true
    playing = ($status -eq 'Playing')
    title = [string]$props.Title
    artist = [string]$props.Artist
    thumbnail = $thumb
  } | ConvertTo-Json -Compress
} catch {
  Write-Output '{"found":false,"playing":false}'
}
"#;
    let encoded = encode_ps_utf16(smtc_script);

    std::thread::spawn(move || loop {
        let payload = match run_hidden_powershell(&encoded) {
            Some(out) => {
                let last_line = out.trim().lines().last().unwrap_or("");
                match serde_json::from_str::<SmtcRaw>(last_line) {
                    Ok(raw) if raw.found.unwrap_or(false) && raw.playing.unwrap_or(false) => {
                        let title = raw.title.unwrap_or_default();
                        if title.is_empty() {
                            SpotifyPayload {
                                playing: false,
                                track: "Spotify đang tạm dừng".into(),
                                artist: "".into(),
                                thumbnail: "".into(),
                            }
                        } else {
                            SpotifyPayload {
                                playing: true,
                                track: title,
                                artist: raw.artist.unwrap_or_else(|| "Spotify".into()),
                                thumbnail: raw.thumbnail.unwrap_or_default(),
                            }
                        }
                    }
                    _ => SpotifyPayload {
                        playing: false,
                        track: "Spotify đang tạm dừng".into(),
                        artist: "".into(),
                        thumbnail: "".into(),
                    },
                }
            }
            None => SpotifyPayload {
                playing: false,
                track: "Spotify đang tạm dừng".into(),
                artist: "".into(),
                thumbnail: "".into(),
            },
        };

        let _ = app.emit("spotify-update", payload);
        std::thread::sleep(Duration::from_secs(2));
    });
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(Mutex::new(MiniState::default()))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_autostart::init(
            tauri_plugin_autostart::MacosLauncher::LaunchAgent,
            None,
        ))
        .invoke_handler(tauri::generate_handler![
            open_external,
            show_notification,
            set_mini_mode,
            send_media_key
        ])
        .setup(|app| {
            #[cfg(not(debug_assertions))]
            {
                use tauri_plugin_autostart::ManagerExt;
                let _ = app.autolaunch().enable();
            }

            let show_item = MenuItem::with_id(app, "show", "Mở lại", true, None::<&str>)?;
            let quit_item = MenuItem::with_id(app, "quit", "Thoát hẳn", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_item, &quit_item])?;

            let mut tray_builder = TrayIconBuilder::new()
                .menu(&menu)
                .tooltip("VeloDesk")
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => {
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.show();
                            let _ = win.set_focus();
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
                            let _ = win.show();
                            let _ = win.set_focus();
                        }
                    }
                });

            if let Some(icon) = app.default_window_icon().cloned() {
                tray_builder = tray_builder.icon(icon);
            }
            let _tray = tray_builder.build(app)?;

            if let Some(win) = app.get_webview_window("main") {
                let _ = win.show();
                let _ = win.set_focus();
            }

            spawn_spotify_poller(app.handle().clone());
            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                if !IS_QUITTING.load(Ordering::SeqCst) {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running VeloDesk");
}
