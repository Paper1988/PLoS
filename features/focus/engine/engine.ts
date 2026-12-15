import { DEFAULT_LOOP_CONFIG } from "./config";
import { createLoop } from "./loop";
import type { LoopConfig, LoopState } from "./types";

export function createInitialState(
  config: LoopConfig = DEFAULT_LOOP_CONFIG,
): LoopState {
  const phases = createLoop(config);

  return {
    status: "idle",
    skippedPhase: false,
    phases,
    phaseIndex: 0,
    remainingMs: phases[0].duration,
    deadline: null,
  };
}

export function getRemainingTime(
  state: LoopState,
  now: number,
): number {
  if (
    state.status !== "running" ||
    state.deadline === null
  ) {
    return state.remainingMs;
  }

  return Math.max(
    0,
    Math.min(state.remainingMs, state.deadline - now),
  );
}

export function start(
  state: LoopState,
  now: number,
): LoopState {
  if (
    state.status !== "idle" &&
    state.status !== "ready" &&
    state.status !== "paused"
  ) {
    return state;
  }

  return {
    ...state,
    status: "running",
    deadline: now + state.remainingMs,
  };
}

export function tick(
  state: LoopState,
  now: number,
): LoopState {
  if (state.status !== "running") {
    return state;
  }

  if (getRemainingTime(state, now) > 0) {
    return state;
  }

  const nextIndex = state.phaseIndex + 1;

  if (nextIndex >= state.phases.length) {
    return {
      ...state,
      status: "completed",
      remainingMs: 0,
      deadline: null,
    };
  }

  return {
    ...state,
    status: "ready",
    phaseIndex: nextIndex,
    remainingMs: state.phases[nextIndex].duration,
    deadline: null,
  };
}

export function pause(
  state: LoopState,
  now: number,
): LoopState {
  if (state.status !== "running") {
    return state;
  }

  const remainingMs = getRemainingTime(state, now);

  if (remainingMs === 0) {
    return tick(state, now);
  }

  return {
    ...state,
    status: "paused",
    remainingMs,
    deadline: null,
  };
}

export function resume(
  state: LoopState,
  now: number,
): LoopState {
  if (state.status !== "paused") {
    return state;
  }

  return start(state, now);
}

export function reset(state: LoopState): LoopState {
  return {
    ...state,
    status: "idle",
    skippedPhase: false,
    phaseIndex: 0,
    remainingMs: state.phases[0].duration,
    deadline: null,
  };
}

export function selectPhase(state: LoopState, index: number): LoopState {
  if (state.status === "completed" || index === state.phaseIndex ||
      !Number.isInteger(index) || index < 0 || index >= state.phases.length) return state;
  return {
    ...state, phaseIndex: index, remainingMs: state.phases[index].duration,
    status: "ready", deadline: null, skippedPhase: index !== 0,
  };
}
