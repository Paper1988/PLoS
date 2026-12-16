import type { Changes, DesktopStorage, WorkspaceStorage } from "../../lib/storage";
import { validateWorkspace } from "../backup/backup";

export interface Snapshot {
  revision: string;
  entries: Record<string, string>;
}

export interface Database {
  open(legacy: Snapshot["entries"] | null): Promise<Snapshot | null>;
  apply(expected: string, revision: string, changes: Changes): Promise<void>;
}

export async function openWorkspace(db: Database, legacy: () => WorkspaceStorage) {
  const current = await db.open(null);
  if (current) {
    validateWorkspace(current.entries);
    return current;
  }

  // Only touch WebView storage on the first upgrade. A read failure must not
  // become an empty import or clear the original data.
  const storage = legacy();
  const entries: Snapshot["entries"] = {};
  const length = storage.length;
  for (let i = 0; i < length; i++) {
    const key = storage.key(i);
    if (key === null) throw new Error("Legacy storage changed while reading.");
    if (!key.startsWith("plos:")) continue;
    const value = storage.getItem(key);
    if (value === null) throw new Error("Legacy record unavailable.");
    entries[key] = value;
  }
  if (storage.length !== length) throw new Error("Legacy storage changed while reading.");
  validateWorkspace(entries);
  const imported = await db.open(entries);
  if (!imported) throw new Error("Migration did not complete.");
  validateWorkspace(imported.entries);
  return imported;
}

export function createDesktopStorage(
  db: Database, snapshot: Snapshot, onFailure: (failed: boolean) => void,
): DesktopStorage {
  const data = new Map(Object.entries(snapshot.entries));
  let keys: string[] | undefined;
  let revision = snapshot.revision;
  let pending: Changes = {};
  let batch: { revision: string; changes: Changes } | undefined;
  let writing: Promise<void> | undefined;
  let replacing = false;
  let failed = false;

  function flush(): Promise<void> {
    if (writing) return writing;
    if (!batch && !Object.keys(pending).length) return Promise.resolve();
    // A timer transition writes history and the next deadline in the same turn.
    // Release the writer in the same microtask that observes the empty queue.
    writing = Promise.resolve().then(async () => {
      try {
        while (batch || Object.keys(pending).length) {
          if (!batch) {
            batch = { revision: crypto.randomUUID(), changes: pending };
            pending = {};
          }
          await db.apply(revision, batch.revision, batch.changes);
          revision = batch.revision;
          batch = undefined;
        }
        if (failed) onFailure(false);
        failed = false;
      } catch (error) {
        failed = true;
        onFailure(true);
        throw error;
      } finally {
        writing = undefined;
      }
    });
    return writing;
  }

  function change(key: string, value: string | null) {
    if (replacing || failed) throw new Error("Storage is unavailable.");
    if ((data.get(key) ?? null) === value) return;
    if (!data.has(key) || value === null) keys = undefined;
    if (value === null) data.delete(key);
    else data.set(key, value);
    pending[key] = value;
    // Errors keep the exact failed batch for an idempotent retry and are
    // surfaced by the workspace, including for background timer writes.
    void flush().catch(() => {});
  }

  return {
    get length() { return data.size; },
    key(index) { return (keys ??= Array.from(data.keys()))[index] ?? null; },
    getItem: key => data.get(key) ?? null,
    setItem: change,
    removeItem: key => change(key, null),
    get dirty() { return !!writing || !!batch || Object.keys(pending).length > 0 || replacing; },
    flush,
    async replace(changes) {
      if (replacing) throw new Error("Restore in progress.");
      replacing = true;
      try {
        await flush();
        const next = crypto.randomUUID();
        await db.apply(revision, next, changes);
        revision = next;
        keys = undefined;
        for (const [key, value] of Object.entries(changes)) {
          if (value === null) data.delete(key);
          else data.set(key, value);
        }
      } finally {
        replacing = false;
      }
    },
  };
}
