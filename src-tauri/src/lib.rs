mod backup;
mod cards;
mod desktop;
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            backup::save_backup,
            backup::open_backup,
            cards::open_card_csv,
            desktop::sync_timer,
            desktop::timer_view,
            desktop::timer_window
        ])
        .plugin(tauri_plugin_notification::init())
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = event
                && window.label() == "main"
                && window.hide().is_ok()
            {
                api.prevent_close();
            }
        })
        .setup(|app| {
            desktop::setup(app)?;
            if cfg!(debug_assertions) {
                app.handle().plugin(
                    tauri_plugin_log::Builder::default()
                        .level(log::LevelFilter::Info)
                        .build(),
                )?;
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|_app, _event| {
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Reopen { .. } = _event
                && let Some(window) = _app.get_webview_window("main")
            {
                desktop::reveal(&window);
            }
        });
}
