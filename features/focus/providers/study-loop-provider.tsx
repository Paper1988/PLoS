"use client";

import {
  createContext,
  useContext,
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
