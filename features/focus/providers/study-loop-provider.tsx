"use client";

import {
  createContext,
  useContext,
  useSyncExternalStore,
  type ReactNode,
} from "react";

import { useStudyLoop } from "../hooks/use-study-loop";

type StudyLoopContextValue = ReturnType<typeof useStudyLoop>;

const StudyLoopContext =
  createContext<StudyLoopContextValue | null>(null);

export function StudyLoopProvider({
  children,
}: {
  children: ReactNode;
}) {
  const loop = useStudyLoop();

  return (
    <StudyLoopContext.Provider value={loop}>
      {children}
    </StudyLoopContext.Provider>
  );
}

export function useStudyLoopContext(): StudyLoopContextValue {
  const context = useContext(StudyLoopContext);

  if (!context) {
    throw new Error(
      "useStudyLoopContext must be used within StudyLoopProvider.",
    );
  }

  return context;
}

// Only displays subscribe to the clock. Settings and Planner observe transitions.
export function useCountdown() {
  const loop = useStudyLoopContext();
  const { store } = loop;
  const { remainingMs } = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  const progress = Math.max(0, Math.min(1, 1 - remainingMs / loop.currentPhase.duration));
  return { ...loop, remainingMs, progress };
}
