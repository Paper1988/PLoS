import { validPhases } from "../../planner/recommendation";
import { createCompletionSound } from "./completion-sound";
import { defaults, loadTimerSettings, saveTimerSettings, loopConfig, validSettings, type TimerSettings } from "../storage/timer-settings";
import {
  createInitialState,
  getRemainingTime,
  pause,
  DEFAULT_LOOP_CONFIG,
  resume,
  selectPhase,
  start,
  tick,
  type StudyPhase,
  type LoopConfig,
  type LoopState,
} from "../engine";
import { loadLoopState, saveLoopState } from "../storage/loop-storage";

import { readHistory, saveHistoryRecord, type LoopCompletion, type CompletedSession, type FocusSession, type SessionSubject } from "../storage/session-history";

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
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let transitionSnapshot = serverSnapshot;

  function syncClock() {
    clearTimeout(timeout);
    const { state } = snapshot;
    if (!listeners.size || state.status !== "running" || state.deadline === null) return;
    // Align to the next displayed second, including fractional seconds after a pause.
    // A hidden workspace only needs the deadline as a fallback to the native tick.
    const left = Math.max(0, state.deadline - Date.now());
    const delay = document.hidden ? left : left % 1000 || Math.min(left, 1000);
    timeout = setTimeout(updateClock, Math.min(delay, 2_147_483_647));
  }

  function publish(state: LoopState, now: number, storageError: boolean) {
    const remainingMs = getRemainingTime(state, now);
    const changed = !snapshot.isHydrated || snapshot.state !== state ||
      snapshot.settings !== settings || snapshot.storageError !== storageError || snapshot.session !== session;
    if (!changed && snapshot.remainingMs === remainingMs) {
      syncClock();
      return;
    }

    snapshot = { state, settings, session, remainingMs, isHydrated: true, storageError };
    if (changed) transitionSnapshot = snapshot;
    syncClock();
    for (const notify of listeners) notify();
  }

  function recordTransition(previous: LoopState, state: LoopState, subject: SessionSubject | null, now: number) {
    const phase = previous.phases[previous.phaseIndex];
    if (previous.status === "running" && previous.deadline !== null && previous.deadline <= now && phase.type === "focus" &&
        (state.status === "ready" || state.status === "completed")) {
      // Old saves have no session ID. Replaying the same expired deadline must be idempotent.
      pending.push({
        ...(session ?? { id: `legacy-${previous.deadline}-${previous.phaseIndex}`, subject: null }),
        // Only the last fully earned focus marks the whole plan complete.
        plannedSessionId: state.status === "completed" && !previous.skippedPhase ? session?.plannedSessionId : undefined,
        duration: phase.duration,
        completedAt: previous.deadline,
      });
    }
    if (previous.status === "running" && previous.deadline !== null && !previous.skippedPhase && !session?.plannedSessionId && state.status === "completed") {
      const id = session?.id ?? `legacy-${previous.deadline}-${previous.phaseIndex}`;
      pending.push({ id, completedAt: previous.deadline });
    }
    // Only natural expiry can auto-start. Selecting a phase still waits for Start.
    if (settings.autoAdvance && previous.status === "running" && previous.deadline !== null &&
        previous.deadline <= now && state.status === "ready") {
      session = { ...session, id: crypto.randomUUID(), subject: session?.subject ?? null };
      return start(state, previous.deadline);
    }

    const finalPhase = previous.phaseIndex === previous.phases.length - 1;
    if (session?.plannedSessionId && state.status !== "idle" && state.status !== "completed") {
      if (state.status === "running" && previous.status === "ready") {
        session = { ...session, id: crypto.randomUUID() };
      }
    } else if (state.status === "running" && (phase.type === "focus" || finalPhase) && !session) {
      session = { id: crypto.randomUUID(), subject };
    } else if (state.status !== "running" && state.status !== "paused") {
      session = null;
    }

    return state;
  }

  function persist(state: LoopState) {
    // Archive first so a reload between writes can replay completion using the same key.
    while (pending.length) {
      if (!saveHistoryRecord(pending[0])) return false;
      pending.shift();
    }
    return saveLoopState(state, session);
  }

  function applyTransition(previous: LoopState, next: LoopState, now: number,
    subject: SessionSubject | null, storageError: boolean) {
    if (previous === next) return publish(previous, now, storageError);

    // Catch up after throttling or reload without publishing intermediate phases.
    let state = recordTransition(previous, next, subject, now);
    while (state.status === "running" && state.deadline !== null && state.deadline <= now) {
      state = recordTransition(state, tick(state, now), null, now);
    }
    publish(state, now, !persist(state));
  }

  function transition(reduce: (state: LoopState, now: number) => LoopState, subject: SessionSubject | null = null) {
    if (!snapshot.isHydrated) return;
    const now = Date.now();
    const previous = snapshot.state;
    const state = reduce(previous, now);
    if (settings.sound && previous.status === "running" &&
        getRemainingTime(previous, now) === 0 &&
        previous.phases[previous.phaseIndex].type === "focus" &&
        (state.status === "ready" || state.status === "completed")) sound.play();
    applyTransition(previous, state, now, subject, snapshot.storageError);
  }

  function updateClock() {
    transition(tick);
  }

  function subscribe(notify: () => void) {
    listeners.add(notify);
    if (listeners.size === 1) {
      // A restored timer may need a user gesture before the browser permits audio.
      document.addEventListener("visibilitychange", updateClock);
      document.addEventListener("click", prepareSound);
      document.addEventListener("keydown", prepareSound);
      if (snapshot.isHydrated) {
        updateClock();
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
        applyTransition(previous, tick(previous, now), now, null, saved.storageError);
      }
    }
    return () => {
      listeners.delete(notify);
      if (!listeners.size) {
        document.removeEventListener("visibilitychange", updateClock);
        document.removeEventListener("click", prepareSound);
        document.removeEventListener("keydown", prepareSound);
        sound.close();
      }
      syncClock();
    };
  }

  return {
    subscribe,
    refresh: updateClock,
    getSnapshot: () => snapshot,
    getTransitionSnapshot: () => transitionSnapshot,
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
    startPlanned: (planId: string, subject: SessionSubject, minutes: number, phases?: readonly StudyPhase[]): string | null => {
      const duration = minutes * 60_000;
      if (!snapshot.isHydrated || !Number.isSafeInteger(duration) || duration <= 0 ||
          (phases !== undefined && !validPhases(phases, minutes))) {
        return "This session could not be started.";
      }
      updateClock();
      const history = readHistory();
      if (!history || pending.length) return "Your session history could not be accessed.";
      if (history.sessions.some(item => item.plannedSessionId === planId)) return "This session is already complete.";
      if (session?.plannedSessionId === planId) return null;

      const now = Date.now();
      const single = createInitialState({
        ...DEFAULT_LOOP_CONFIG, focusDuration: duration, repetitions: 1, includeFinalBreak: false,
      });
      const state = start(phases ? { ...single, phases, remainingMs: phases[0].duration } : single, now);
      const planned = { id: phases && phases.length > 1 ? crypto.randomUUID() : `plan-${planId}`, subject, plannedSessionId: planId };
      // Commit the replacement before discarding the current timer in memory.
      if (!saveLoopState(state, planned)) return "Your scheduled timer could not be saved.";
      session = planned;
      prepareSound();
      publish(state, now, false);
      return null;
    },
    selectPhase: (index: number) => {
      updateClock();
      transition(state => selectPhase(state, index));
    },
    pause: () => transition(pause),
    resume: () => transition(resume),
    reset: () => {
      if (snapshot.state.status !== "idle") transition(() => createInitialState(nextConfig));
    },
  };
}
