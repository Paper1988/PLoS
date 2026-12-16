use serde::{Deserialize, Serialize};
use std::{
    sync::{Mutex, mpsc},
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tauri::{
    AppHandle, Emitter, Manager, State, WebviewWindow,
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::TrayIconBuilder,
};
use tauri_plugin_notification::NotificationExt;

#[derive(Clone, Copy, Serialize, Deserialize, PartialEq, Debug)]
#[serde(rename_all = "lowercase")]
enum Status {
    Idle,
    Running,
    Paused,
    Ready,
    Completed,
}

#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Timer {
    status: Status,
    deadline: Option<u64>,
    remaining_ms: u64,
    duration: u64,
    focus: bool,
    notify: bool,
    auto_advance: bool,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct View {
    status: Status,
    remaining_ms: u64,
    duration: u64,
    focus: bool,
    action: &'static str,
}

impl Timer {
    fn view(&self, now: u64) -> View {
        let remaining_ms = match (self.status, self.deadline) {
            (Status::Running, Some(end)) => end.saturating_sub(now).min(self.remaining_ms),
            _ => self.remaining_ms,
        };
        let action = match self.status {
            Status::Running => "Pause",
            Status::Paused => "Resume",
            Status::Completed => "New loop",
            _ if self.focus => "Start focus",
            _ => "Start break",
        };
        View {
            status: self.status,
            remaining_ms,
            duration: self.duration,
            focus: self.focus,
            action,
        }
    }
}

impl View {
    fn title(&self) -> String {
        let seconds = self.remaining_ms.div_ceil(1000);
        let clock = if seconds >= 3600 {
            format!(
                "{:02}:{:02}:{:02}",
                seconds / 3600,
                seconds / 60 % 60,
                seconds % 60
            )
        } else {
            format!("{:02}:{:02}", seconds / 60, seconds % 60)
        };
        match self.status {
            Status::Idle => "PLōS".into(),
            Status::Completed => "✓ Done".into(),
            Status::Paused => format!("Ⅱ {clock}"),
            Status::Ready => self.action.to_string(),
            Status::Running => format!("{} {clock}", if self.focus { "Focus" } else { "Break" }),
        }
    }
}

type Latest = Mutex<Option<Timer>>;
type FloatingPosition = Mutex<Option<tauri::PhysicalPosition<i32>>>;

#[tauri::command]
pub fn sync_timer(
    window: WebviewWindow,
    timer: Timer,
    sender: State<mpsc::Sender<Timer>>,
) -> Result<(), ()> {
    if window.label() != "main" {
        return Err(());
    }
    sender.send(timer).map_err(|_| ())
}

#[tauri::command]
pub fn timer_view(latest: State<Latest>) -> Option<View> {
    latest.lock().unwrap().as_ref().map(|timer| timer.view(now_ms()))
}

pub fn reveal(window: &WebviewWindow) {
    let _ = window.unminimize();
    let _ = window.show();
    let _ = window.set_focus();
}

#[tauri::command]
pub async fn timer_window(app: AppHandle, action: String) -> Result<(), ()> {
    match action.as_str() {
        "main" => reveal(&app.get_webview_window("main").ok_or(())?),
        "show" => {
            let window = match app.get_webview_window("floating") {
                Some(window) => window,
                None => {
                    let config = app.config().app.windows.iter()
                        .find(|w| w.label == "floating").ok_or(())?;
                    let window = tauri::WebviewWindowBuilder::from_config(&app, config)
                        .and_then(|builder| builder.build()).map_err(|_| ())?;
                    // Keep the last drag position without retaining the WebView.
                    let saved = *app.state::<FloatingPosition>().lock().unwrap();
                    if let Some(pos) = saved
                        && let Ok(Some(_)) = window.monitor_from_point(pos.x.into(), pos.y.into())
                    {
                        let _ = window.set_position(pos);
                    }
                    window
                }
            };
            reveal(&window);
        }
        "hide" => {
            let window = app.get_webview_window("floating").ok_or(())?;
            let position = window.outer_position().ok();
            *app.state::<FloatingPosition>().lock().unwrap() = position;
            window.destroy().map_err(|_| ())?;
        }
        _ => return Err(()),
    }
    Ok(())
}

fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as u64
}

// AppKit tracks an open menu in its own run loop. Queue updates on the main
// dispatch queue so the clock never blocks waiting for the menu to close.
#[cfg(target_os = "macos")]
fn update_menu_item(item: &MenuItem<tauri::Wry>, text: String) {
    let item = item.clone();
    dispatch2::DispatchQueue::main().exec_async(move || {
        let _ = item.set_text(text);
    });
}

pub fn setup(app: &mut tauri::App) -> tauri::Result<()> {
    let item = |id, title| MenuItem::with_id(app, id, title, true, None::<&str>);
    let open = item("workspace", "Open PLōS")?;
    let control = item("control", "Start focus")?;
    let float = item("float", "Show floating timer")?;
    let quit = item("exit", "Quit PLōS")?;
    let divider = PredefinedMenuItem::separator(app)?;
    #[cfg(target_os = "macos")]
    let status = MenuItem::with_id(app, "status", "PLōS", false, None::<&str>)?;
    let menu = Menu::with_items(app, &[
        #[cfg(target_os = "macos")]
        &status,
        &open, &control, &float, &divider, &quit,
    ])?;
    let tray = TrayIconBuilder::with_id("timer")
        .menu(&menu)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "workspace" => {
                if let Some(main) = app.get_webview_window("main") { reveal(&main); }
            }
            "float" => {
                let app = app.clone();
                tauri::async_runtime::spawn(async move {
                    let _ = timer_window(app, "show".into()).await;
                });
            }
            "control" => {
                if let Some(view) = timer_view(app.state()) {
                    let _ = app.emit_to("main", "timer-control", view.status);
                }
            }
            "exit" => app.exit(0),
            _ => (),
        });
    #[cfg(target_os = "macos")]
    let menu_open = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(false));
    #[cfg(target_os = "macos")]
    let tray = {
        use tauri::tray::{MouseButtonState, TrayIconEvent};
        let open = menu_open.clone();
        let label = status.clone();
        tray.icon_templated(tauri::include_image!("./icons/menu-bar.png"))
            .show_menu_on_left_click(false)
            .show_menu_on_right_click(false)
            .on_tray_icon_event(move |tray, event| {
                match event {
                    TrayIconEvent::Enter { .. } => {
                        if let Some(view) = timer_view(tray.app_handle().state()) {
                            let _ = tray.set_tooltip(Some(view.title()));
                        }
                    }
                    TrayIconEvent::Click { button_state: MouseButtonState::Down, .. } => {
                        if let Some(view) = timer_view(tray.app_handle().state()) {
                            let _ = label.set_text(view.title());
                        }
                        // AppKit tracks the menu until it closes. Only redraw while visible.
                        open.store(true, std::sync::atomic::Ordering::Relaxed);
                        let _ = tray.show_menu();
                        open.store(false, std::sync::atomic::Ordering::Relaxed);
                    }
                    _ => {}
                }
            })
    };
    #[cfg(not(target_os = "macos"))]
    let tray = tray.icon(app.default_window_icon().unwrap().clone());
    let _tray = tray.build(app)?;
    let (tx, rx) = mpsc::channel::<Timer>();
    app.manage(tx);
    app.manage(Latest::default());
    app.manage(FloatingPosition::default());
    let app = app.handle().clone();
    // Only the workspace advances the loop and writes history. This clock mirrors
    // its absolute deadline even when the webview's JS timers are suspended.
    std::thread::spawn(move || {
        let Ok(mut timer) = rx.recv() else { return };
        loop {
            let view = timer.view(now_ms());
            let running = view.status == Status::Running;
            let delay = view.remaining_ms;
            let changed = app
                .state::<Latest>()
                .lock()
                .unwrap()
                .replace(timer.clone())
                .is_none_or(|old| old.status != timer.status || old.focus != timer.focus);
            if changed {
                #[cfg(target_os = "macos")]
                update_menu_item(&control, view.action.into());
                #[cfg(not(target_os = "macos"))]
                let _ = control.set_text(view.action);
            }
            #[cfg(target_os = "macos")]
            if menu_open.load(std::sync::atomic::Ordering::Relaxed) {
                update_menu_item(&status, view.title());
            }
            #[cfg(not(target_os = "macos"))]
            {
                let title = view.title();
                let _ = _tray.set_title(Some(&title));
                let _ = _tray.set_tooltip(Some(&title));
            }
            if app.get_webview_window("floating").is_some() {
                let _ = app.emit_to("floating", "timer-view", &view);
            }
            let next = if running && delay > 0 {
                let wait = (delay - 1) % 1000 + 1;
                match rx.recv_timeout(Duration::from_millis(wait)) {
                    Ok(next) => Some(next),
                    Err(mpsc::RecvTimeoutError::Timeout) => None,
                    Err(_) => break,
                }
            } else {
                None
            };
            // A JS tick may report the next state just before our timeout.
            if running && timer.deadline.is_some_and(|end| end <= now_ms()) {
                if timer.notify {
                    let title = if timer.focus {
                        "Focus complete"
                    } else {
                        "Break complete"
                    };
                    if let Err(err) = app
                        .notification()
                        .builder()
                        .title(title)
                        .body(if timer.auto_advance {
                            "The next session starts automatically."
                        } else {
                            "Open PLōS to continue when you’re ready."
                        })
                        .show()
                    {
                        log::warn!("Timer notification failed: {err}");
                    }
                }
                let _ = app.emit_to("main", "timer-control", "tick");
                if next.is_none() {
                    let Ok(updated) = rx.recv() else { break };
                    timer = updated;
                    continue;
                }
            }
            if let Some(updated) = next {
                timer = updated;
            } else if !running {
                let Ok(updated) = rx.recv() else { break };
                timer = updated;
            }
        }
    });
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn mirror_uses_wall_time_and_never_advances_the_phase() {
        let mut timer = Timer {
            status: Status::Running,
            deadline: Some(61001),
            remaining_ms: 60000,
            duration: 60000,
            focus: true,
            notify: false,
            auto_advance: false,
        };
        assert_eq!(timer.view(0).title(), "Focus 01:00");
        assert_eq!(timer.view(60000).title(), "Focus 00:02");
        assert_eq!(timer.view(90000).title(), "Focus 00:00");
        timer.status = Status::Paused;
        timer.deadline = None;
        assert_eq!(timer.view(90000).title(), "Ⅱ 01:00");
        timer.status = Status::Ready;
        timer.focus = false;
        assert_eq!(timer.view(90000).action, "Start break");
    }
}
