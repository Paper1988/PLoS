import { invoke } from "@tauri-apps/api/core";
import { desktopStorage, type DesktopStorage } from "../../lib/storage";
import type { LoopStatus } from "../focus/engine";

const key = "plos:updates:v1";
const defaults = { check: true, download: true, onQuit: true };
type Preferences = typeof defaults;
type Phase = "idle" | "checking" | "current" | "available" | "downloading" | "ready" | "installing" | "error";
type Snapshot = {
  phase: Phase;
  preferences: Preferences;
  version?: string;
  notes?: string;
  checked?: number;
  error?: string;
};
type Release = { version: string; notes?: string };
const native = {
  check: () => invoke<Release | null>("update_check"),
  download: (version: string) => invoke<void>("update_download", { version }),
  install: async (version: string, restart: boolean) => {
    document.body.inert = true;
    try {
      await invoke<void>("update_install", { version, restart });
    } catch (error) {
      document.body.inert = false;
      throw error;
    }
  },
};
const initial: Snapshot = { phase: "idle", preferences: defaults };
export const activeTimer = (status: LoopStatus) => status === "running" || status === "paused";

export function createUpdates(api = native) {
  let snapshot = initial;
  let storage: DesktopStorage | undefined;
  let timer: (() => LoopStatus) | undefined;
  const listeners = new Set<() => void>();
  function publish(patch: Partial<Snapshot>) {
    snapshot = { ...snapshot, ...patch };
    listeners.forEach(notify => notify());
  }

  async function download() {
    const { version, phase } = snapshot;
    if (!version || phase !== "available") return;
    publish({ phase: "downloading", error: undefined });
    try {
      await api.download(version);
      publish({ phase: "ready" });
    } catch {
      publish({ phase: "available", error: "Download or signature verification failed. Try again." });
    }
  }

  async function check() {
    if (!storage || !["idle", "current", "error", "available"].includes(snapshot.phase)) return;
    publish({ phase: "checking", error: undefined });
    try {
      const release = await api.check();
      publish({ phase: release ? "available" : "current", checked: Date.now(),
        version: release?.version, notes: release?.notes });
      if (release && snapshot.preferences.download) await download();
    } catch (error) {
      publish({ phase: "error", error: error === "manifest"
        ? "The update file is unavailable. Try again later or check GitHub Releases."
        : "Could not reach the update service. Check your connection and try again." });
    }
  }

  function connect(store: DesktopStorage, status: () => LoopStatus) {
    storage = store;
    timer = status;
    let preferences = defaults;
    try {
      const saved = JSON.parse(store.getItem(key) ?? "null");
      if (saved && Object.keys(defaults).every(k => typeof saved[k] === "boolean")) preferences = saved;
    } catch { /* Invalid preferences never block the workspace. */ }
    publish({ preferences });
    function automatic() {
      if (snapshot.preferences.check) void check();
    }
    automatic();
    const interval = setInterval(automatic, 6 * 60 * 60 * 1000);
    return () => {
      clearInterval(interval);
      timer = undefined;
      storage = undefined;
    };
  }

  function toggle(name: keyof Preferences) {
    const preferences = { ...snapshot.preferences, [name]: !snapshot.preferences[name] };
    try {
      storage?.setItem(key, JSON.stringify(preferences));
      publish({ preferences });
    } catch {
      publish({ error: "Could not save update preferences." });
    }
  }

  // Return true when the updater owns shutdown. An explicit Quit during a
  // session still follows the normal save-and-quit path, without installing.
  async function install(restart: boolean) {
    const { phase, version, preferences } = snapshot;
    if (phase === "installing") return true;
    if (phase !== "ready" || !version || !storage || !timer || activeTimer(timer()) ||
        (!restart && !preferences.onQuit)) return false;
    publish({ phase: "installing", error: undefined });
    try {
      await storage.flush();
      if (storage.dirty || !timer || activeTimer(timer())) {
        publish({ phase: "ready" });
        return false;
      }
      await api.install(version, restart);
      return true;
    } catch {
      publish({ phase: "ready", error: "Update stopped. Check storage and app permissions, then try again." });
      return false;
    }
  }

  return {
    connect, check, download, install, toggle,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    getSnapshot: () => snapshot,
    getServerSnapshot: () => initial,
  };
}

export const updates = createUpdates();
export function connectUpdates(status: () => LoopStatus) {
  const store = desktopStorage();
  if (store && /Mac/.test(navigator.platform)) return updates.connect(store, status);
}
