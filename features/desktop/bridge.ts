import { updates } from "./updates";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { sendNotification } from "@tauri-apps/plugin-notification";
import type { LoopStatus } from "../focus/engine";
import type { SessionSubject } from "../focus/storage/session-history";
import type { createStudyLoopStore } from "../focus/store/study-loop-store";
import { subscribePlanChanges } from "../planner/storage/plan-storage";
import { subscribeSubjects } from "../subjects/storage/subject-storage";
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
    if (!closed && updates.getSnapshot().phase !== "installing") controlTimer(store, payload, selected);
  });
  let previous: ReturnType<Store["getSnapshot"]> | undefined;
  let alarm: ReturnType<typeof setTimeout> | undefined;
  function remind() {
    clearTimeout(alarm);
    const { settings, session } = store.getSnapshot();
    if (closed || (!settings.planNotifications && !settings.reviewNotifications)) return;
    const next = checkReminders(settings, session?.plannedSessionId, new Date(),
      (title, body) => sendNotification({ title, body }));
    if (Number.isFinite(next)) {
      alarm = setTimeout(remind, Math.min(2_147_483_647, Math.max(0, next - Date.now())));
    }
  }
  const stopPlans = subscribePlanChanges(remind);
  const stopSubjects = subscribeSubjects(remind);
  window.addEventListener("focus", remind);
  function sync() {
    const snapshot = store.getSnapshot();
    const { state, settings } = snapshot;
    if (!snapshot.isHydrated || (previous?.state === state && previous.settings === settings)) return;
    if (previous?.settings !== settings || previous.session?.plannedSessionId !== snapshot.session?.plannedSessionId) {
      remind();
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
    clearTimeout(alarm);
    stopPlans();
    stopSubjects();
    window.removeEventListener("focus", remind);
    void listening.then(unlisten => unlisten());
  };
}
