mod backup;
mod cards;
mod desktop;
mod storage;
#[cfg(target_os = "macos")]
mod updates;
use tauri::{Emitter, Manager};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    #[cfg(target_os = "macos")]
    let builder = builder
        .manage(updates::Pending::default())
        .plugin(tauri_plugin_updater::Builder::new().build());
    builder
        .manage(storage::QuitGuard::default())
        .invoke_handler(tauri::generate_handler![
            #[cfg(target_os = "macos")]
            updates::update_check,
            #[cfg(target_os = "macos")]
            updates::update_download,
            #[cfg(target_os = "macos")]
            updates::update_install,
            storage::storage_open,
            storage::storage_apply,
            storage::storage_theme,
            storage::storage_guard,
            backup::save_backup,
            backup::open_backup,
            cards::open_card_csv,
            desktop::sync_timer,
            desktop::timer_view,
            desktop::timer_window
        ])
        .plugin(tauri_plugin_notification::init())
        .on_page_load(|webview, payload| {
            // A fresh document has no pending writes and no quit listener yet.
            if webview.label() == "main"
                && matches!(payload.event(), tauri::webview::PageLoadEvent::Started)
            {
                webview
                    .state::<storage::QuitGuard>()
                    .0
                    .store(false, std::sync::atomic::Ordering::Release);
            }
        })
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
            if let tauri::RunEvent::ExitRequested { api, .. } = &_event
                && _app
                    .state::<storage::QuitGuard>()
                    .0
                    .load(std::sync::atomic::Ordering::Acquire)
                && let Some(main) = _app.get_webview_window("main")
                && main.emit_to("main", "storage-quit", ()).is_ok()
            {
                api.prevent_exit();
            }
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Reopen { .. } = _event
                && let Some(window) = _app.get_webview_window("main")
            {
                desktop::reveal(&window);
            }
        });
}
