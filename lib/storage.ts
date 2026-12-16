// Domain code stays synchronous. Only the main desktop workspace installs a
// SQLite-backed snapshot, before any timer or feature store can subscribe.
export type WorkspaceStorage = Pick<Storage, "length" | "key" | "getItem" | "setItem" | "removeItem">;
export type Changes = Record<string, string | null>;

export interface DesktopStorage extends WorkspaceStorage {
  flush(): Promise<void>;
  replace(changes: Changes): Promise<void>;
  readonly dirty: boolean;
}

let desktop: DesktopStorage | undefined;

export function installStorage(store: DesktopStorage) {
  desktop = store;
}

export function workspaceStorage(): WorkspaceStorage {
  if (desktop) return desktop;
  if ("__TAURI_INTERNALS__" in window) throw new Error("Desktop storage is not ready.");
  return window.localStorage;
}

export async function flushStorage() {
  await desktop?.flush();
}

export function desktopStorage() {
  return desktop;
}
