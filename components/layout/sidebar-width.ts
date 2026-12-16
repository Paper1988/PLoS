import { workspaceStorage } from "../../lib/storage";

export const RAIL_WIDTH = 64;
export const MIN_EXPANDED = 160;
export const MAX_WIDTH = 384;
const DEFAULT = { expanded: 256, collapsed: false };
const KEY = "plos:sidebar-width:v1";

export function dragWidth(raw: number) {
  if (raw < (RAIL_WIDTH + MIN_EXPANDED) / 2) return RAIL_WIDTH;
  return Math.min(MAX_WIDTH, Math.max(MIN_EXPANDED, Math.round(raw)));
}

function createWidthStore() {
  let value = DEFAULT;
  let loaded = false;
  const listeners = new Set<() => void>();

  function subscribe(notify: () => void) {
    if (!loaded) {
      loaded = true;
      try {
        const saved = JSON.parse(workspaceStorage().getItem(KEY) ?? "null");
        if (saved && Number.isInteger(saved.expanded) && saved.expanded >= MIN_EXPANDED &&
            saved.expanded <= MAX_WIDTH && typeof saved.collapsed === "boolean") {
          value = { expanded: saved.expanded, collapsed: saved.collapsed };
        }
      } catch { /* The sidebar also works with in-memory preferences. */ }
    }
    listeners.add(notify);
    return () => { listeners.delete(notify); };
  }

  function setWidth(width: number) {
    const collapsed = width === RAIL_WIDTH;
    const expanded = collapsed ? value.expanded : width;
    if (value.collapsed === collapsed && value.expanded === expanded) return;
    value = { expanded, collapsed };
    try {
      workspaceStorage().setItem(KEY, JSON.stringify(value));
    } catch { /* Keep the current width for this workspace visit. */ }
    for (const notify of listeners) notify();
  }

  return { subscribe, getSnapshot: () => value, getServerSnapshot: () => DEFAULT, setWidth };
}

export const sidebarWidthStore = createWidthStore();
