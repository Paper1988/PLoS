"use client";

import { useMemo, useSyncExternalStore } from "react";
import { parseSubjects, readSubjects, subscribeSubjects } from "../storage/subject-storage";

const serverSnapshot = () => undefined;

export function useSubjects() {
  const raw = useSyncExternalStore<string | null | undefined>(
    subscribeSubjects, readSubjects, serverSnapshot,
  );
  return useMemo(() => raw === undefined ? undefined : parseSubjects(raw), [raw]);
}
