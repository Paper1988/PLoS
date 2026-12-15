use rfd::AsyncFileDialog;
use std::{io::Write, path::Path};
use tauri::WebviewWindow;

fn is_backup(path: &Path) -> bool {
    path.extension()
        .is_some_and(|ext| ext.eq_ignore_ascii_case("plos"))
}

fn write_backup(path: &Path, text: &str) -> Result<(), ()> {
    if !is_backup(path) {
        return Err(());
    }
    // Keep an existing backup intact if writing the replacement fails.
    let mut temp = tempfile::NamedTempFile::new_in(path.parent().ok_or(())?).map_err(|_| ())?;
    temp.write_all(text.as_bytes()).map_err(|_| ())?;
    temp.as_file().sync_all().map_err(|_| ())?;
    temp.persist(path).map_err(|_| ())?;
    Ok(())
}

#[tauri::command]
pub async fn save_backup(window: WebviewWindow, text: String) -> Result<bool, ()> {
    let Some(file) = AsyncFileDialog::new()
        .set_parent(&window)
        .add_filter("PLōS backup", &["plos"])
        .set_file_name("PLoS.plos")
        .save_file()
        .await
    else {
        return Ok(false);
    };
    let mut path = file.path().to_path_buf();
    if path.extension().is_none() {
        path.set_extension("plos");
        // The dialog did not confirm replacement of the suffixed path.
        if path.exists() {
            return Err(());
        }
    }
    write_backup(&path, &text)?;
    Ok(true)
}

#[tauri::command]
pub async fn open_backup(window: WebviewWindow) -> Result<Option<(String, String)>, ()> {
    let Some(file) = AsyncFileDialog::new()
        .set_parent(&window)
        .add_filter("PLōS backup", &["plos"])
        .pick_file()
        .await
    else {
        return Ok(None);
    };
    let path = file.path().to_path_buf();
    if !is_backup(&path) || !path.is_file() {
        return Err(());
    }
    let name = path.file_name().ok_or(())?.to_string_lossy().into_owned();
    let text = std::fs::read_to_string(&path).map_err(|_| ())?;
    Ok(Some((name, text)))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn saves_unicode_and_only_replaces_backup_files() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("學習.PLOS");
        write_backup(&path, "first").unwrap();
        write_backup(&path, "複習").unwrap();
        assert_eq!(std::fs::read_to_string(path).unwrap(), "複習");
        let other = dir.path().join("other.txt");
        assert!(write_backup(&other, "bad").is_err());
        assert!(!other.exists());
    }
}
