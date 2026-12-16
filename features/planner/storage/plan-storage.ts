import { workspaceStorage } from "../../../lib/storage";
import { validPhases } from "../recommendation";
import type { StudyPhase } from "../../focus/engine";
import { localDay } from "../../goals/daily-goal";
import { parseSubjects, readSubjects } from "../../subjects/storage/subject-storage";

export interface PlannedSession {
  id: string;
  subjectId: string;
  subjectName: string;
  day: string;
  time: string;
  minutes: number;
  phases?: readonly StudyPhase[];
}

type Details = Pick<PlannedSession, "subjectId" | "day" | "time" | "minutes" | "phases">;
const PREFIX = "plos:planned-session:v1:";
const CHANGED = "plos:planned-session-changed";

export function validDetails(details: Details) {
  return typeof details.subjectId === "string" && details.subjectId.length > 0 &&
    /^\d{4}-\d{2}-\d{2}$/.test(details.day) &&
    localDay(new Date(details.day + "T12:00:00")) === details.day &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(details.time) &&
    Number.isSafeInteger(details.minutes) && details.minutes > 0 &&
    (details.phases === undefined || validPhases(details.phases, details.minutes));
}

export function readPlan(): PlannedSession[] | null {
  try {
    const storage = workspaceStorage();
    const sessions: PlannedSession[] = [];
    for (let index = 0; index < storage.length; index++) {
      const key = storage.key(index);
      if (!key?.startsWith(PREFIX)) continue;
      const raw = storage.getItem(key);
      if (raw === null) continue;
      const item: PlannedSession = JSON.parse(raw);
      if (!item || typeof item.id !== "string" || key !== PREFIX + item.id ||
          typeof item.subjectName !== "string" || !validDetails(item)) return null;
      sessions.push(item);
    }
    return sessions.sort((a, b) =>
      a.day.localeCompare(b.day) || a.time.localeCompare(b.time) || a.id.localeCompare(b.id));
  } catch {
    return null;
  }
}

export function saveSession(details: Details, editingId?: string): string | null {
  if (!validDetails(details)) return "Choose a date, start time and duration in whole minutes.";
  const subjects = parseSubjects(readSubjects());
  if (!subjects) return "Your subjects could not be read.";
  const subject = subjects.find(item => item.id === details.subjectId);
  if (!subject) return "Choose an existing subject.";
  try {
    if (editingId && workspaceStorage().getItem(PREFIX + editingId) === null) {
      return "This session has already been removed.";
    }
    const id = editingId ?? crypto.randomUUID();
    const session: PlannedSession = { ...details, id, subjectName: subject.name };
    workspaceStorage().setItem(PREFIX + id, JSON.stringify(session));
    window.dispatchEvent(new Event(CHANGED));
    return null;
  } catch {
    return "Your session could not be saved on this device.";
  }
}

export function removeSession(id: string): string | null {
  try {
    workspaceStorage().removeItem(PREFIX + id);
    window.dispatchEvent(new Event(CHANGED));
    return null;
  } catch {
    return "Your session could not be removed from this device.";
  }
}

export function subscribePlanChanges(notify: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key === null || event.key.startsWith(PREFIX)) notify();
  }
  window.addEventListener(CHANGED, notify);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(CHANGED, notify);
    window.removeEventListener("storage", onStorage);
  };
}

export function createPlanStore() {
  let snapshot: PlannedSession[] | null | undefined;
  function subscribe(notify: () => void) {
    function refresh() {
      snapshot = readPlan();
      notify();
    }
    const unsubscribe = subscribePlanChanges(refresh);
    refresh();
    return unsubscribe;
  }
  return { subscribe, getSnapshot: () => snapshot, getServerSnapshot: () => undefined };
}
