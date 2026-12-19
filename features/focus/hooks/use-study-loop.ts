"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { isTauri } from "@tauri-apps/api/core";
import { connectUpdates } from "../../desktop/updates";
import { connectDesktop } from "../../desktop/bridge";
import { useSubjects } from "../../subjects/hooks/use-subjects";
import type { LoopConfig } from "../engine";
import { createStudyLoopStore } from "../store/study-loop-store";

export function useStudyLoop(config?: LoopConfig) {
  const [store] = useState(() => createStudyLoopStore(config));
  const [subjectId, setSubjectId] = useState("");
  const subjects = useSubjects();
  const selected = subjects?.find(subject => subject.id === subjectId);
  const snapshot = useSyncExternalStore(
    store.subscribe,
    store.getTransitionSnapshot,
    store.getServerSnapshot,
  );
  useEffect(() => {
    if (isTauri()) return connectDesktop(store, selected);
  }, [store, selected]);
  useEffect(() => {
    if (snapshot.isHydrated && isTauri()) return connectUpdates(() => store.getSnapshot().state.status);
  }, [snapshot.isHydrated, store]);
  const { state } = snapshot;
  const currentPhase = state.phases[state.phaseIndex];

  return {
    state, settings: snapshot.settings, session: snapshot.session,
    isHydrated: snapshot.isHydrated, storageError: snapshot.storageError,
    store,
    subjects, selected, setSubjectId,
    desktop: snapshot.isHydrated && isTauri(),
    currentPhase,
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
