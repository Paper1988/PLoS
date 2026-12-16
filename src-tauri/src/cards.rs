use rfd::AsyncFileDialog;
use tauri::WebviewWindow;

#[tauri::command]
pub async fn open_card_csv(
    window: WebviewWindow,
) -> Result<Option<(String, String)>, &'static str> {
    let Some(file) = AsyncFileDialog::new()
        .set_parent(&window)
        .add_filter("Review cards", &["csv"])
        .pick_file()
        .await
    else {
        return Ok(None);
    };
    let path = file.path();
    if !path
        .extension()
        .is_some_and(|ext| ext.eq_ignore_ascii_case("csv"))
        || !path.is_file()
    {
        return Err("Choose a .csv file.");
    }
    if path.metadata().map_err(|_| "Cannot read this file.")?.len() > 2 * 1024 * 1024 {
        return Err("Split this file into CSV files under 2 MB.");
    }
    let text = std::fs::read_to_string(path).map_err(|_| "Choose a readable UTF-8 CSV file.")?;
    Ok(Some((file.file_name(), text)))
}
