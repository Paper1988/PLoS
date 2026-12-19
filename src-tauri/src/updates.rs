use crate::storage::{self, QuitGuard, main_only};
use serde::Serialize;
use std::{
    io::Write,
    sync::{Mutex, atomic::Ordering},
    time::Duration,
};
use tauri::{Manager, WebviewWindow};
use tauri_plugin_updater::{Update, UpdaterExt};

#[derive(Default)]
pub struct Pending(Mutex<Option<(Update, Option<tempfile::NamedTempFile>)>>);

#[derive(Serialize)]
pub struct Release {
    version: String,
    notes: Option<String>,
}

fn failure(error: impl std::fmt::Display) -> String {
    log::warn!("Desktop updater: {error}");
    "updater".into()
}

#[derive(serde::Deserialize)]
struct GithubRelease {
    tag_name: String,
    assets: Vec<GithubAsset>,
}

#[derive(serde::Deserialize)]
struct GithubAsset {
    name: String,
}

impl GithubRelease {
    fn predates_updater(&self) -> bool {
        let Ok(version) = self
            .tag_name
            .trim_start_matches('v')
            .parse::<semver::Version>()
        else {
            return false;
        };
        version < semver::Version::new(0, 3, 0)
            && version.pre.is_empty()
            && !self.assets.iter().any(|asset| asset.name == "latest.json")
    }
}

// Tauri groups all non-success HTTP statuses into ReleaseNotFound. Only
// accept a confirmed legacy release without a manifest as "no update".
async fn confirm_legacy_release() -> Result<(), String> {
    let release = reqwest::Client::builder()
        .user_agent(concat!("PLoS/", env!("CARGO_PKG_VERSION")))
        .timeout(Duration::from_secs(10))
        .build()
        .map_err(failure)?
        .get("https://api.github.com/repos/Paper1988/PLoS/releases/latest")
        .send()
        .await
        .map_err(failure)?
        .error_for_status()
        .map_err(failure)?
        .json::<GithubRelease>()
        .await
        .map_err(failure)?;
    if release.predates_updater() {
        Ok(())
    } else {
        Err("manifest".into())
    }
}

#[tauri::command]
pub async fn update_check(window: WebviewWindow) -> Result<Option<Release>, String> {
    main_only(&window)?;
    let updater = window
        .app_handle()
        .updater_builder()
        .timeout(Duration::from_secs(20))
        .build()
        .map_err(failure)?;
    let update = match updater.check().await {
        Ok(update) => update,
        Err(tauri_plugin_updater::Error::ReleaseNotFound) => {
            confirm_legacy_release().await?;
            None
        }
        Err(error) => return Err(failure(error)),
    };
    let info = update.as_ref().map(|item| Release {
        version: item.version.clone(),
        notes: item.body.clone(),
    });
    *window.state::<Pending>().0.lock().map_err(failure)? = update.map(|item| (item, None));
    Ok(info)
}

#[tauri::command]
pub async fn update_download(window: WebviewWindow, version: String) -> Result<(), String> {
    main_only(&window)?;
    let pending = window.state::<Pending>();
    let mut update = pending
        .0
        .lock()
        .map_err(failure)?
        .as_ref()
        .filter(|(item, _)| item.version == version)
        .ok_or("stale")?
        .0
        .clone();
    update.timeout = Some(Duration::from_secs(300));
    let bytes = update.download(|_, _| {}, || {}).await.map_err(failure)?;
    let mut file = tempfile::NamedTempFile::new().map_err(failure)?;
    file.write_all(&bytes).map_err(failure)?;
    let mut guard = pending.0.lock().map_err(failure)?;
    let entry = guard
        .as_mut()
        .filter(|(item, _)| item.signature == update.signature)
        .ok_or("stale")?;
    entry.1 = Some(file);
    Ok(())
}

#[tauri::command]
pub async fn update_install(
    window: WebviewWindow,
    version: String,
    restart: bool,
) -> Result<(), String> {
    main_only(&window)?;
    // Never replace a development executable, even when a release is available.
    if cfg!(debug_assertions)
        || !std::env::current_exe()
            .map_err(failure)?
            .ends_with("Contents/MacOS/app")
    {
        return Err("bundle".into());
    }
    let pending = window.state::<Pending>();
    let mut guard = pending.0.lock().map_err(failure)?;
    let (item, file) = guard
        .as_ref()
        .filter(|(item, _)| item.version == version)
        .ok_or("stale")?;
    let bytes = std::fs::read(file.as_ref().ok_or("missing")?.path()).map_err(failure)?;
    storage::with_update_backup(&storage::directory(&window)?, || {
        // The plugin re-verifies both the signature and signed version here.
        item.install(bytes).map_err(failure)
    })?;
    *guard = None;
    window
        .state::<QuitGuard>()
        .0
        .store(false, Ordering::Release);
    if restart {
        window.app_handle().request_restart();
    } else {
        window.app_handle().exit(0);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_legacy_releases_can_omit_the_manifest() {
        let mut release = GithubRelease {
            tag_name: "v0.2.1".into(),
            assets: vec![GithubAsset {
                name: "PLOS_0.2.1_aarch64.dmg".into(),
            }],
        };
        assert!(release.predates_updater());
        for tag in ["v0.3.0", "v0.3.1", "v0.10.0", "invalid", "v0.3.0-beta.1"] {
            release.tag_name = tag.into();
            assert!(!release.predates_updater());
        }
        release.tag_name = "v0.2.1".into();
        release.assets.push(GithubAsset {
            name: "latest.json".into(),
        });
        assert!(!release.predates_updater());
    }
}
