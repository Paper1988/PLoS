import { workspaceStorage } from "../../../lib/storage";
import { isFocusSession, type FocusSession } from "./session-history";
import type { LoopState, LoopStatus } from "../engine";

const STORAGE_KEY = "plos:study-loop";
const STORAGE_VERSION = 1;

interface StoredLoop {
  session?: FocusSession | null;
  version: number;
  state: LoopState;
}

const VALID_STATUSES: readonly LoopStatus[] = [
  "idle",
  "running",
  "paused",
  "ready",
  "completed",
];

export function isLoopState(value: unknown): value is LoopState {
  if (!value || typeof value !== "object") {
    return false;
  }

  const state = value as LoopState;

  return (
    VALID_STATUSES.includes(state.status) &&
    Array.isArray(state.phases) &&
    state.phases.length > 0 &&
    state.phases.every(
      (phase) =>
        phase &&
        (phase.type === "focus" || phase.type === "break") &&
        Number.isSafeInteger(phase.duration) &&
        phase.duration > 0,
    ) &&
    Number.isInteger(state.phaseIndex) &&
    state.phaseIndex >= 0 &&
    state.phaseIndex < state.phases.length &&
    Number.isFinite(state.remainingMs) &&
    state.remainingMs >= 0 &&
    state.remainingMs <= state.phases[state.phaseIndex].duration &&
    (state.status === "running"
      ? typeof state.deadline === "number" &&
        Number.isFinite(state.deadline)
      : state.deadline === null)
  );
}

export function loadLoopState(): { state: LoopState | null; session?: FocusSession | null; storageError: boolean } {
  let raw: string | null;
  try {
    raw = workspaceStorage().getItem(STORAGE_KEY);
  } catch {
    return { state: null, storageError: true };
  }

  if (!raw) return { state: null, storageError: false };

  try {
    const stored = JSON.parse(raw) as StoredLoop;

    if (
      stored.version !== STORAGE_VERSION ||
      !isLoopState(stored.state)
    ) {
      return { state: null, storageError: false };
    }

    return { state: stored.state, session: isFocusSession(stored.session) ? stored.session : null, storageError: false };
  } catch {
    return { state: null, storageError: false };
  }
}

export function saveLoopState(state: LoopState, session: FocusSession | null = null): boolean {
  try {
    const data: StoredLoop = {
      version: STORAGE_VERSION,
      state,
      session,
    };

    workspaceStorage().setItem(
      STORAGE_KEY,
      JSON.stringify(data),
    );

    return true;
  } catch {
    return false;
  }
}

export function clearLoopState(): boolean {
  try {
    workspaceStorage().removeItem(STORAGE_KEY);

    return true;
  } catch {
    return false;
  }
}
