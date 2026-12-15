"use client";

import { useState, useSyncExternalStore } from "react";
import type { LoopConfig } from "../engine";
import { createStudyLoopStore } from "../store/study-loop-store";

export function useStudyLoop(config?: LoopConfig) {
  const [store] = useState(() => createStudyLoopStore(config));
  const snapshot = useSyncExternalStore(
    store.subscribe,
    store.getSnapshot,
    store.getServerSnapshot,
  );
  const { state, remainingMs } = snapshot;
  const currentPhase = state.phases[state.phaseIndex];

  return {
    ...snapshot,
    currentPhase,
    progress: Math.max(0, Math.min(1, 1 - remainingMs / currentPhase.duration)),
    isRunning: state.status === "running",
    isPaused: state.status === "paused",
    isCompleted: state.status === "completed",
    updateSettings: store.updateSettings,
    start: store.start,
    startPlanned: store.startPlanned,
    selectPhase: store.selectPhase,
    pause: store.pause,
    resume: store.resume,
    reset: store.reset,
  };
}
