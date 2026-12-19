use rusqlite::{Connection, OpenFlags, TransactionBehavior, params};
use serde::Serialize;
use std::{
    collections::BTreeMap,
    fs,
    io::Write,
    path::{Path, PathBuf},
    sync::atomic::{AtomicBool, Ordering},
};
use tauri::{Emitter, Manager, WebviewWindow};

type Records = BTreeMap<String, String>;
type Changes = BTreeMap<String, Option<String>>;
type Result<T> = std::result::Result<T, String>;

#[derive(Serialize, Debug)]
pub struct Snapshot {
    revision: String,
    entries: Records,
}

pub(crate) fn directory(window: &WebviewWindow) -> Result<PathBuf> {
    let root = window
        .app_handle()
        .path()
        .app_data_dir()
        .map_err(|_| "path")?;
    Ok(if cfg!(debug_assertions) {
        root.join("dev")
    } else {
        root
    })
}

pub(crate) fn main_only(window: &WebviewWindow) -> Result<()> {
    if window.label() != "main" {
        return Err("workspace-only".into());
    }
    Ok(())
}

fn db_error(error: rusqlite::Error) -> String {
    log::error!("SQLite storage: {error}");
    "database".into()
}

fn connect(dir: &Path, create: bool) -> Result<Connection> {
    let mut flags = OpenFlags::SQLITE_OPEN_READ_WRITE;
    if create {
        flags |= OpenFlags::SQLITE_OPEN_CREATE;
    }
    let conn = Connection::open_with_flags(dir.join("plos.db"), flags).map_err(db_error)?;
    conn.busy_timeout(std::time::Duration::from_secs(5))
        .map_err(db_error)?;
    Ok(conn)
}

fn version(conn: &Connection) -> Result<i64> {
    conn.query_row("PRAGMA user_version", [], |r| r.get(0))
        .map_err(db_error)
}

fn read_snapshot(conn: &Connection) -> Result<Snapshot> {
    let revision = conn
        .query_row("SELECT revision FROM metadata WHERE id=1", [], |r| r.get(0))
        .map_err(db_error)?;
    let mut stmt = conn
        .prepare("SELECT key,value FROM records")
        .map_err(db_error)?;
    let entries = stmt
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))
        .map_err(db_error)?
        .collect::<rusqlite::Result<Records>>()
        .map_err(db_error)?;
    Ok(Snapshot { revision, entries })
}

// Import exactly once. A committed, empty workspace is different from an uninitialized one.
fn open(dir: &Path, legacy: Option<Records>) -> Result<Option<Snapshot>> {
    let path = dir.join("plos.db");
    let backup = dir.join("pre-sqlite-v1.json");
    let exists = path.try_exists().map_err(|_| "path")?;
    if !exists && legacy.is_none() && !backup.try_exists().map_err(|_| "path")? {
        return Ok(None);
    }
    if legacy.is_some() {
        fs::create_dir_all(dir).map_err(|_| "path")?;
    }
    let mut conn = connect(dir, legacy.is_some())?;
    let tx = conn
        .transaction_with_behavior(TransactionBehavior::Immediate)
        .map_err(db_error)?;
    let integrity: String = tx
        .query_row("PRAGMA quick_check(1)", [], |r| r.get(0))
        .map_err(db_error)?;
    if integrity != "ok" {
        return Err("integrity".into());
    }
    match version(&tx)? {
        1 => return read_snapshot(&tx).map(Some),
        0 => {
            let tables: i64 = tx
                .query_row("SELECT count(*) FROM sqlite_schema", [], |r| r.get(0))
                .map_err(db_error)?;
            if tables != 0 {
                return Err("unknown-schema".into());
            }
        }
        _ => return Err("unsupported-schema".into()),
    }
    let Some(records) = legacy else {
        return Ok(None);
    };
    if records.keys().any(|key| !key.starts_with("plos:")) {
        return Err("invalid-key".into());
    }

    // Never overwrite a prior recovery copy, including after an interrupted import.
    if backup.try_exists().map_err(|_| "backup")? {
        let saved = fs::read(&backup).map_err(|_| "backup")?;
        if serde_json::from_slice::<Records>(&saved).map_err(|_| "backup")? != records {
            return Err("legacy-changed".into());
        }
    } else if !records.is_empty() {
        let mut file = tempfile::NamedTempFile::new_in(dir).map_err(|_| "backup")?;
        serde_json::to_writer(&mut file, &records).map_err(|_| "backup")?;
        file.flush().map_err(|_| "backup")?;
        file.as_file().sync_all().map_err(|_| "backup")?;
        file.persist_noclobber(backup).map_err(|_| "backup")?;
    }

    tx.execute_batch("CREATE TABLE records(key TEXT PRIMARY KEY NOT NULL CHECK(substr(key,1,5)='plos:'), value TEXT NOT NULL);
        CREATE TABLE metadata(id INTEGER PRIMARY KEY CHECK(id=1), revision TEXT NOT NULL);
        INSERT INTO metadata VALUES(1,lower(hex(randomblob(16))));").map_err(db_error)?;
    {
        let mut insert = tx
            .prepare("INSERT INTO records VALUES(?1,?2)")
            .map_err(db_error)?;
        for (key, value) in &records {
            insert.execute(params![key, value]).map_err(db_error)?;
        }
    }
    let snapshot = read_snapshot(&tx)?;
    if snapshot.entries != records {
        return Err("verification".into());
    }
    tx.execute_batch("PRAGMA user_version=1")
        .map_err(db_error)?;
    tx.commit().map_err(db_error)?;
    Ok(Some(snapshot))
}

fn apply(dir: &Path, expected: &str, revision: &str, changes: Changes) -> Result<()> {
    if revision.is_empty() || revision == expected {
        return Err("revision".into());
    }
    let mut conn = connect(dir, false)?;
    let tx = conn
        .transaction_with_behavior(TransactionBehavior::Immediate)
        .map_err(db_error)?;
    if version(&tx)? != 1 {
        return Err("unsupported-schema".into());
    }
    let current: String = tx
        .query_row("SELECT revision FROM metadata WHERE id=1", [], |r| r.get(0))
        .map_err(db_error)?;
    // A committed transaction may be retried after a lost IPC acknowledgement.
    if current == revision {
        return Ok(());
    }
    if current != expected {
        return Err("conflict".into());
    }
    {
        let mut upsert = tx
            .prepare(
                "INSERT INTO records VALUES(?1,?2)
             ON CONFLICT(key) DO UPDATE SET value=excluded.value",
            )
            .map_err(db_error)?;
        let mut delete = tx
            .prepare("DELETE FROM records WHERE key=?1")
            .map_err(db_error)?;
        for (key, value) in changes {
            if !key.starts_with("plos:") {
                return Err("invalid-key".into());
            }
            if let Some(raw) = value {
                upsert.execute(params![key, raw]).map_err(db_error)?;
            } else {
                delete.execute([key]).map_err(db_error)?;
            }
        }
    }
    tx.execute("UPDATE metadata SET revision=?1 WHERE id=1", [revision])
        .map_err(db_error)?;
    tx.commit().map_err(db_error)
}

#[tauri::command]
pub async fn storage_open(
    window: WebviewWindow,
    legacy: Option<Records>,
) -> Result<Option<Snapshot>> {
    main_only(&window)?;
    open(&directory(&window)?, legacy)
}

#[tauri::command]
pub async fn storage_apply(
    window: WebviewWindow,
    expected: String,
    revision: String,
    changes: Changes,
) -> Result<()> {
    main_only(&window)?;
    let theme = changes.get("plos:appearance:v1").cloned();
    apply(&directory(&window)?, &expected, &revision, changes)?;
    if let Some(theme) = theme {
        let _ = window.emit_to("floating", "storage-theme", theme);
    }
    Ok(())
}

#[tauri::command]
pub async fn storage_theme(window: WebviewWindow) -> Result<Option<String>> {
    use rusqlite::OptionalExtension;
    connect(&directory(&window)?, false)?
        .query_row(
            "SELECT value FROM records WHERE key='plos:appearance:v1'",
            [],
            |r| r.get(0),
        )
        .optional()
        .map_err(db_error)
}

// Keep the write lock through replacement so a second process cannot change
// the timer between verifying the backup and installing the signed bundle.
#[cfg(target_os = "macos")]
pub(crate) fn with_update_backup<T>(dir: &Path, install: impl FnOnce() -> Result<T>) -> Result<T> {
    let mut conn = connect(dir, false)?;
    let tx = conn
        .transaction_with_behavior(TransactionBehavior::Immediate)
        .map_err(db_error)?;
    if version(&tx)? != 1 {
        return Err("schema".into());
    }
    let current = read_snapshot(&tx)?;
    if let Some(raw) = current.entries.get("plos:study-loop") {
        let timer: serde_json::Value = serde_json::from_str(raw).map_err(|_| "timer")?;
        if !matches!(
            timer["state"]["status"].as_str(),
            Some("idle" | "ready" | "completed")
        ) {
            return Err("timer".into());
        }
    }
    let temp = tempfile::NamedTempFile::new_in(dir).map_err(|_| "backup")?;
    // A separate reader sees the committed snapshot under our RESERVED lock.
    connect(dir, false)?
        .execute("VACUUM INTO ?1", [temp.path().to_str().ok_or("path")?])
        .map_err(db_error)?;
    {
        let copy = Connection::open_with_flags(temp.path(), OpenFlags::SQLITE_OPEN_READ_ONLY)
            .map_err(db_error)?;
        let check: String = copy
            .query_row("PRAGMA integrity_check", [], |row| row.get(0))
            .map_err(db_error)?;
        let saved = read_snapshot(&copy)?;
        if check != "ok"
            || version(&copy)? != 1
            || saved.revision != current.revision
            || saved.entries != current.entries
        {
            return Err("backup".into());
        }
    }
    temp.as_file().sync_all().map_err(|_| "backup")?;
    temp.persist(dir.join(format!("pre-update-{}.db", env!("CARGO_PKG_VERSION"))))
        .map_err(|_| "backup")?;
    install()
}

#[derive(Default)]
pub struct QuitGuard(pub AtomicBool);

#[tauri::command]
pub fn storage_guard(window: WebviewWindow, enabled: bool) -> Result<()> {
    main_only(&window)?;
    window
        .state::<QuitGuard>()
        .0
        .store(enabled, Ordering::Release);
    if !enabled {
        window.app_handle().exit(0);
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[cfg(target_os = "macos")]
    #[test]
    fn update_requires_a_verified_snapshot_and_an_inactive_timer() {
        let dir = tempdir().unwrap();
        let path = dir.path();
        let initial = open(path, Some(fixture())).unwrap().unwrap();
        with_update_backup(path, || Ok(())).unwrap();
        let file = path.join(format!("pre-update-{}.db", env!("CARGO_PKG_VERSION")));
        assert_eq!(
            read_snapshot(&Connection::open(&file).unwrap())
                .unwrap()
                .entries,
            fixture()
        );
        let mut revision = initial.revision;
        for status in ["running", "paused"] {
            let value = serde_json::json!({"state":{"status":status}}).to_string();
            apply(
                path,
                &revision,
                status,
                Changes::from([("plos:study-loop".into(), Some(value))]),
            )
            .unwrap();
            revision = status.into();
            assert_eq!(
                with_update_backup::<()>(path, || panic!()).unwrap_err(),
                "timer"
            );
        }
        assert_eq!(
            read_snapshot(&Connection::open(file).unwrap())
                .unwrap()
                .entries,
            fixture()
        );
    }

    fn fixture() -> Records {
        Records::from([
            (
                "plos:subjects:v1".into(),
                r#"[{"id":"s","name":"中文 📝"}]"#.into(),
            ),
            ("plos:appearance:v1".into(), "dark".into()),
        ])
    }

    #[test]
    fn migrates_once_and_never_repopulates_deleted_records() {
        let dir = tempdir().unwrap();
        let path = dir.path();
        assert!(open(path, None).unwrap().is_none());
        let initial = open(path, Some(fixture())).unwrap().unwrap();
        assert_eq!(initial.entries, fixture());
        let saved = fs::read(path.join("pre-sqlite-v1.json")).unwrap();
        assert_eq!(
            serde_json::from_slice::<Records>(&saved).unwrap(),
            fixture()
        );
        let changes = fixture().into_keys().map(|key| (key, None)).collect();
        apply(path, &initial.revision, "second", changes).unwrap();
        for data in [None, Some(fixture())] {
            let reopened = open(path, data).unwrap().unwrap();
            assert!(reopened.entries.is_empty());
            assert_eq!(reopened.revision, "second");
        }
    }

    #[test]
    fn new_install_is_initialized_even_without_legacy_keys() {
        let dir = tempdir().unwrap();
        let new = open(dir.path(), Some(Records::new())).unwrap().unwrap();
        assert!(new.entries.is_empty());
        assert!(open(dir.path(), None).unwrap().is_some());
        assert!(!dir.path().join("pre-sqlite-v1.json").exists());
    }

    #[test]
    fn failed_snapshot_never_marks_migration_complete() {
        let dir = tempdir().unwrap();
        let path = dir.path();
        let backup = path.join("pre-sqlite-v1.json");
        fs::write(&backup, b"invalid").unwrap();
        assert!(open(path, Some(fixture())).is_err());
        assert_eq!(fs::read(&backup).unwrap(), b"invalid");
        assert_eq!(version(&connect(path, false).unwrap()).unwrap(), 0);
        fs::write(&backup, serde_json::to_vec(&fixture()).unwrap()).unwrap();
        assert!(open(path, Some(Records::new())).is_err());
        assert_eq!(
            open(path, Some(fixture())).unwrap().unwrap().entries,
            fixture()
        );
    }

    #[test]
    fn a_failed_import_can_retry_after_a_transaction_rollback() {
        let dir = tempdir().unwrap();
        let path = dir.path();
        let mut conn = connect(path, true).unwrap();
        {
            let tx = conn.transaction().unwrap();
            tx.execute_batch("CREATE TABLE records(key TEXT); INSERT INTO records VALUES('partial'); PRAGMA user_version=1;").unwrap();
            // Drop before commit to simulate an interrupted migration.
        }
        assert!(open(path, None).unwrap().is_none());
        assert_eq!(
            open(path, Some(fixture())).unwrap().unwrap().entries,
            fixture()
        );
    }

    #[test]
    fn atomic_changes_reject_stale_writers_and_retry_the_same_batch() {
        let dir = tempdir().unwrap();
        let path = dir.path();
        let initial = open(path, Some(fixture())).unwrap().unwrap();
        let conn = connect(path, false).unwrap();
        conn.execute_batch("CREATE TRIGGER abort_update BEFORE UPDATE ON records BEGIN SELECT RAISE(ABORT, 'test'); END;").unwrap();
        let changes = Changes::from([
            ("plos:appearance:v1".into(), None),
            ("plos:subjects:v1".into(), Some("[]".into())),
        ]);
        assert!(apply(path, &initial.revision, "next", changes.clone()).is_err());
        let after = open(path, None).unwrap().unwrap();
        assert_eq!(after.entries, fixture());
        assert_eq!(after.revision, initial.revision);
        conn.execute_batch("DROP TRIGGER abort_update").unwrap();
        for _ in 0..2 {
            apply(path, &initial.revision, "next", changes.clone()).unwrap();
        }
        assert!(apply(path, &initial.revision, "stale", changes).is_err());
        assert_eq!(
            open(path, None).unwrap().unwrap().entries,
            Records::from([("plos:subjects:v1".into(), "[]".into())])
        );
    }

    #[test]
    fn refuses_to_reset_damaged_unknown_or_newer_databases() {
        let dir = tempdir().unwrap();
        let file = dir.path().join("plos.db");
        fs::write(&file, b"not a SQLite database").unwrap();
        assert!(open(dir.path(), None).is_err());
        assert_eq!(fs::read(file).unwrap(), b"not a SQLite database");
        for sql in [
            "PRAGMA user_version=77",
            "CREATE TABLE another_app(id)",
            "PRAGMA user_version=1",
        ] {
            let dir = tempdir().unwrap();
            connect(dir.path(), true)
                .unwrap()
                .execute_batch(sql)
                .unwrap();
            assert!(open(dir.path(), Some(fixture())).is_err());
        }
    }
}
