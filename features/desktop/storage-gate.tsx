"use client";

import { updates } from "./updates";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { useEffect, useState, type ReactNode } from "react";
import { applyTheme } from "../../components/layout/use-appearance";
import { appearanceKey } from "../../config/appearance";
import { desktopStorage, flushStorage, installStorage } from "../../lib/storage";
import { createDesktopStorage, openWorkspace, type Database } from "./sqlite";

const db: Database = {
  open: legacy => invoke("storage_open", { legacy }),
  apply: (expected, revision, changes) => invoke("storage_apply", { expected, revision, changes }),
};

// One connection handshake per document, including React Strict Mode remounts.
let startup: Promise<void> | undefined;
const changed = "plos:storage-error";
let failed = false;

async function initialize() {
  if (!isTauri()) return;
  const snapshot = await openWorkspace(db, () => window.localStorage);
  const store = createDesktopStorage(db, snapshot, error => {
    failed = error;
    window.dispatchEvent(new Event(changed));
  });
  installStorage(store);
  applyTheme(store.getItem(appearanceKey));
  await listen("storage-quit", async () => {
    try {
      if (await updates.install(false)) return;
      await store.flush();
      if (!store.dirty) await invoke("storage_guard", { enabled: false });
    } catch {
      await invoke("timer_window", { action: "main" });
    }
  });
  window.addEventListener("beforeunload", event => {
    if (store.dirty) event.preventDefault();
  });
  await invoke("storage_guard", { enabled: true });
}

export function StorageGate({ children }: { children: ReactNode }) {
  const [state, setState] = useState<"opening" | "ready" | "blocked">("opening");
  const [unsaved, setUnsaved] = useState(false);
  useEffect(() => {
    let live = true;
    const refresh = () => setUnsaved(failed);
    window.addEventListener(changed, refresh);
    startup ??= initialize();
    void startup.then(() => {
      if (live) { refresh(); setState("ready"); }
    }, () => {
      if (live) setState("blocked");
    });
    return () => {
      live = false;
      window.removeEventListener(changed, refresh);
    };
  }, []);

  if (state === "opening") return <p role="status" className="m-auto text-sm text-muted">Opening PLōS…</p>;
  if (state === "blocked") return (
    <main className="m-auto max-w-md space-y-4 p-6">
      <h1 className="text-xl font-medium">Could not open your study data</h1>
      <p role="alert" className="text-sm text-muted">
        PLōS stopped before opening an empty workspace. Your original data was not cleared.
        Check available disk space and permissions, close other copies of PLōS, then retry.
      </p>
      <button className="rounded-xl bg-foreground px-4 py-2 text-background" onClick={() => location.reload()}>Retry</button>
    </main>
  );

  function discard() {
    if (desktopStorage()?.dirty && window.confirm("Discard unsaved changes and reopen the last saved workspace? Export a backup first.")) {
      // Explicitly reopen the database instead of overwriting a newer revision.
      location.reload();
    }
  }

  return <>
    {unsaved && <div role="alert" className="sticky top-0 z-50 flex flex-wrap items-center gap-3 bg-foreground px-5 py-3 text-sm text-background">
      <span>Changes are not saved. Keep PLōS open and export a backup in Settings before reloading.</span>
      <button className="underline" onClick={() => void flushStorage().catch(() => {})}>Retry save</button>
      <button className="underline" onClick={discard}>Reload saved data</button>
    </div>}
    {children}
  </>;
}
