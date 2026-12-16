import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { sendNotification } from "@tauri-apps/plugin-notification";
import type { LoopStatus } from "../focus/engine";
import type { SessionSubject } from "../focus/storage/session-history";
import type { createStudyLoopStore } from "../focus/store/study-loop-store";
import { checkReminders } from "./reminders";

type Store = ReturnType<typeof createStudyLoopStore>;

export function controlTimer(store: Store, expected: LoopStatus | "tick", selected?: SessionSubject) {
  store.refresh();
  const { state } = store.getSnapshot();
  // A delayed Pause must never start a newly ready phase.
  if (state.status !== expected) return;
  switch (state.status) {
    case "running": return store.pause();
    case "paused": return store.resume();
    case "completed": return store.reset();
    default: return store.start(selected && state.phases[state.phaseIndex].type === "focus"
      ? { id: selected.id, name: selected.name } : null);
  }
}

export function connectDesktop(store: Store, selected?: SessionSubject) {
  let closed = false;
  const listening = listen<LoopStatus | "tick">("timer-control", ({ payload }) => {
    if (!closed) controlTimer(store, payload, selected);
  });
  let previous: ReturnType<Store["getSnapshot"]> | undefined;
  let interval: number | undefined;
  function remind() {
    const { settings, session } = store.getSnapshot();
    checkReminders(settings, session?.plannedSessionId, new Date(),
      (title, body) => sendNotification({ title, body }));
  }
  function sync() {
    const snapshot = store.getSnapshot();
    const { state, settings } = snapshot;
    if (!snapshot.isHydrated || (previous?.state === state && previous.settings === settings)) return;
    if (previous?.settings !== settings) {
      window.clearInterval(interval);
      if (settings.planNotifications || settings.reviewNotifications) {
        remind();
        interval = window.setInterval(remind, 30_000);
      }
    }
    previous = snapshot;
    const phase = state.phases[state.phaseIndex];
    void invoke("sync_timer", { timer: {
      status: state.status, deadline: state.deadline, remainingMs: state.remainingMs,
      autoAdvance: !!settings.autoAdvance && state.phaseIndex + 1 < state.phases.length,
      duration: phase.duration, focus: phase.type === "focus", notify: settings.timerNotifications ?? true,
    } }).catch(error => console.error("Could not sync the desktop timer", error));
  }
  const unsubscribe = store.subscribe(sync);
  sync();
  return () => {
    closed = true;
    unsubscribe();
    window.clearInterval(interval);
    void listening.then(unlisten => unlisten());
  };
}
