import { workspaceStorage } from "../../../lib/storage";

export interface SessionSubject {
  readonly id: string;
  readonly name: string;
}

export interface FocusSession {
  readonly plannedSessionId?: string;
  readonly id: string;
  readonly subject: SessionSubject | null;
}

export interface CompletedSession extends FocusSession {
  readonly completedAt: number;
  readonly duration: number;
}

const PREFIX = "plos:focus-session:v1:";
export interface LoopCompletion {
  readonly id: string;
  readonly completedAt: number;
}

export interface StudyHistory {
  readonly sessions: CompletedSession[];
  readonly loopEnds: number[];
}

const LOOP_PREFIX = "plos:completed-loop:v1:";
const CHANGED = "plos:focus-session-saved";

export function isFocusSession(value: unknown): value is FocusSession {
  if (!value || typeof value !== "object") return false;
  const session = value as FocusSession;
  return typeof session.id === "string" && session.id.length > 0 &&
    (session.plannedSessionId === undefined || typeof session.plannedSessionId === "string") &&
    (session.subject === null || (typeof session.subject?.id === "string" &&
      typeof session.subject.name === "string"));
}

export function saveHistoryRecord(record: CompletedSession | LoopCompletion) {
  try {
    const prefix = "duration" in record ? PREFIX : LOOP_PREFIX;
    workspaceStorage().setItem(prefix + record.id, JSON.stringify(record));
    window.dispatchEvent(new Event(CHANGED));
    return true;
  } catch {
    return false;
  }
}

export function readHistory(): StudyHistory | null {
  try {
    const sessions: CompletedSession[] = [];
    const loopEnds: number[] = [];
    const storage = workspaceStorage();
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key || (!key.startsWith(PREFIX) && !key.startsWith(LOOP_PREFIX))) continue;
      const raw = storage.getItem(key);
      if (raw === null) continue;
      const session: CompletedSession = JSON.parse(raw);
      if (!session || !Number.isFinite(new Date(session.completedAt).getTime()) ||
          typeof session.completedAt !== "number") return null;
      if (key.startsWith(LOOP_PREFIX)) {
        loopEnds.push(session.completedAt);
        continue;
      }

      if (!isFocusSession(session) || !Number.isSafeInteger(session.duration) || session.duration <= 0) return null;
      sessions.push(session);
    }
    return { sessions: sessions.sort((a, b) => b.completedAt - a.completedAt), loopEnds };
  } catch {
    return null;
  }
}

export function createHistoryStore() {
  let snapshot: StudyHistory | null | undefined;
  function subscribe(notify: () => void) {
    function refresh() {
      snapshot = readHistory();
      notify();
    }
    function onStorage(event: StorageEvent) {
      if (event.key === null || event.key.startsWith(PREFIX) || event.key.startsWith(LOOP_PREFIX)) refresh();
    }
    window.addEventListener(CHANGED, refresh);
    window.addEventListener("storage", onStorage);
    refresh();
    return () => {
      window.removeEventListener(CHANGED, refresh);
      window.removeEventListener("storage", onStorage);
    };
  }
  return { subscribe, getSnapshot: () => snapshot, getServerSnapshot: () => undefined };
}
