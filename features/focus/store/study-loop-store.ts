import { createCompletionSound } from "./completion-sound";
import { defaults, loadTimerSettings, saveTimerSettings, loopConfig, validSettings, type TimerSettings } from "../storage/timer-settings";
import {
  createInitialState,
  getRemainingTime,
  pause,
  reset,
  resume,
  selectPhase,
  start,
  tick,
  type LoopConfig,
  type LoopState,
} from "../engine";
import { loadLoopState, saveLoopState } from "../storage/loop-storage";

import { saveHistoryRecord, type LoopCompletion, type CompletedSession, type FocusSession, type SessionSubject } from "../storage/session-history";

export function createStudyLoopStore(config?: LoopConfig, sound = createCompletionSound()) {
  const initialState = createInitialState(config);
  const serverSnapshot = {
    state: initialState,
    settings: defaults,
    session: null as FocusSession | null,
    remainingMs: initialState.remainingMs,
    isHydrated: false,
    storageError: false,
  };

  let settings = defaults;
  let nextConfig = config;
  function prepareSound() {
    if (settings.sound) sound.prepare();
  }

  let snapshot = serverSnapshot;
  let session: FocusSession | null = null;
  const pending: (CompletedSession | LoopCompletion)[] = [];
  const listeners = new Set<() => void>();
  let interval: number | undefined;

  function syncClock() {
    const running = listeners.size > 0 && snapshot.state.status === "running";
    if (running && interval === undefined) {
      interval = window.setInterval(updateClock, 250);
      document.addEventListener("visibilitychange", updateClock);
    } else if (!running && interval !== undefined) {
      window.clearInterval(interval);
      interval = undefined;
      document.removeEventListener("visibilitychange", updateClock);
    }
  }

  function publish(state: LoopState, now: number, storageError: boolean) {
    const remainingMs = getRemainingTime(state, now);
    if (
      snapshot.isHydrated &&
      snapshot.state === state &&
      snapshot.settings === settings &&
      snapshot.remainingMs === remainingMs &&
      snapshot.storageError === storageError
    ) return;

    snapshot = { state, settings, session, remainingMs, isHydrated: true, storageError };
    syncClock();
    for (const notify of listeners) notify();
  }

  function persistTransition(previous: LoopState, state: LoopState, subject: SessionSubject | null, now: number) {
    const phase = previous.phases[previous.phaseIndex];
    if (previous.status === "running" && previous.deadline !== null && previous.deadline <= now && phase.type === "focus" &&
        (state.status === "ready" || state.status === "completed")) {
      // Old saves have no session ID. Replaying the same expired deadline must be idempotent.
      pending.push({
        ...(session ?? { id: `legacy-${previous.deadline}-${previous.phaseIndex}`, subject: null }),
        duration: phase.duration,
        completedAt: previous.deadline,
      });
    }
    if (previous.status === "running" && previous.deadline !== null && !previous.skippedPhase && state.status === "completed") {
      const id = session?.id ?? `legacy-${previous.deadline}-${previous.phaseIndex}`;
      pending.push({ id, completedAt: previous.deadline });
    }
    const finalPhase = previous.phaseIndex === previous.phases.length - 1;
    if (state.status === "running" && (phase.type === "focus" || finalPhase) && !session) {
      session = { id: crypto.randomUUID(), subject };
    } else if (state.status !== "running" && state.status !== "paused") {
      session = null;
    }

    // Archive first so a reload between writes can replay completion using the same key.
    while (pending.length) {
      if (!saveHistoryRecord(pending[0])) return false;
      pending.shift();
    }
    return saveLoopState(state, session);
  }

  function transition(reduce: (state: LoopState, now: number) => LoopState, subject: SessionSubject | null = null) {
    if (!snapshot.isHydrated) return;
    const now = Date.now();
    const state = reduce(snapshot.state, now);
    if (settings.sound && snapshot.state.status === "running" &&
        getRemainingTime(snapshot.state, now) === 0 &&
        snapshot.state.phases[snapshot.state.phaseIndex].type === "focus" &&
        (state.status === "ready" || state.status === "completed")) sound.play();
    const storageError = state === snapshot.state
      ? snapshot.storageError
      : !persistTransition(snapshot.state, state, subject, now);
    publish(state, now, storageError);
  }

  function updateClock() {
    transition(tick);
  }

  function subscribe(notify: () => void) {
    listeners.add(notify);
    if (listeners.size === 1) {
      // A restored timer may need a user gesture before the browser permits audio.
      document.addEventListener("click", prepareSound);
      document.addEventListener("keydown", prepareSound);
      if (snapshot.isHydrated) {
        updateClock();
        syncClock();
      } else {
        const saved = loadLoopState();
        const now = Date.now();
        const preferences = loadTimerSettings();
        if (preferences) {
          settings = preferences;
          nextConfig = loopConfig(settings);
        }
        const previous = preferences && (!saved.state || saved.state.status === "idle")
          ? createInitialState(nextConfig) : saved.state ?? initialState;
        session = saved.session ?? null;
        const state = tick(previous, now);
        publish(state, now, state === previous ? saved.storageError : !persistTransition(previous, state, null, now));
      }
    }
    return () => {
      listeners.delete(notify);
      if (!listeners.size) {
        document.removeEventListener("click", prepareSound);
        document.removeEventListener("keydown", prepareSound);
        sound.close();
      }
      syncClock();
    };
  }

  return {
    subscribe,
    getSnapshot: () => snapshot,
    getServerSnapshot: () => serverSnapshot,
    updateSettings: (next: TimerSettings): string | null => {
      if (!snapshot.isHydrated || !validSettings(next)) return "Enter valid whole numbers for each timer setting.";
      if (!saveTimerSettings(next)) return "Your timer settings could not be saved on this device.";
      settings = next;
      nextConfig = loopConfig(next);
      if (next.sound) prepareSound();
      else sound.close();
      const state = snapshot.state.status === "idle" ? createInitialState(nextConfig) : snapshot.state;
      publish(state, Date.now(), snapshot.storageError);
      return null;
    },
    start: (subject: SessionSubject | null = null) => transition(start, subject),
    selectPhase: (index: number) => {
      updateClock();
      transition(state => selectPhase(state, index));
    },
    pause: () => transition(pause),
    resume: () => transition(resume),
    reset: () => {
      if (snapshot.state.status !== "idle") transition(state => nextConfig ? createInitialState(nextConfig) : reset(state));
    },
  };
}
