"use client";

import { workspaceStorage } from "../../lib/storage";
import { useSyncExternalStore } from "react";
import { appearanceKey } from "@/config/appearance";

const changed = "plos:appearance-changed";

function getTheme() {
  const value = document.documentElement.dataset.theme;
  return value === "light" || value === "dark" ? value : "system";
}

export function applyTheme(value: string | null) {
  if (value === "light" || value === "dark") document.documentElement.dataset.theme = value;
  else delete document.documentElement.dataset.theme;
}

function subscribe(notify: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key !== appearanceKey && event.key !== null) return;
    applyTheme(event.newValue);
    notify();
  }
  window.addEventListener("storage", onStorage);
  window.addEventListener(changed, notify);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(changed, notify);
  };
}

export function chooseTheme(value: string) {
  applyTheme(value);
  try {
    if (value === "system") workspaceStorage().removeItem(appearanceKey);
    else workspaceStorage().setItem(appearanceKey, value);
  } catch { /* Keep the selection for the current visit. */ }
  window.dispatchEvent(new Event(changed));
}

export function useAppearance() {
  return useSyncExternalStore(subscribe, getTheme, () => "system" as const);
}
