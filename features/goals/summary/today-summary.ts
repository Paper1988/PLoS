import type { StudyHistory } from "../../focus/storage/session-history";
import type { Subject } from "../../subjects/storage/subject-storage";
import { localDay } from "../daily-goal";

export function summarizeDay(history: StudyHistory, day: string) {
  let focusMs = 0;
  const subjectMs = new Map<string, number>();
  for (const session of history.sessions) {
    if (localDay(new Date(session.completedAt)) !== day) continue;
    focusMs += session.duration;
    if (session.subject) {
      const id = session.subject.id;
      subjectMs.set(id, (subjectMs.get(id) ?? 0) + session.duration);
    }
  }
  const completedLoops = history.loopEnds.filter(time => localDay(new Date(time)) === day).length;
  return { focusMs, subjectMs, completedLoops };
}

export function goalMinutes(subject: Subject, day: string, trackedMinutes: number) {
  const entry = subject.progress;
  if (!entry || entry.day !== day) return trackedMinutes;
  // Older manual totals may already include time recorded by the timer.
  if (entry.trackedMinutes === undefined) return Math.max(entry.minutes, trackedMinutes);
  return Math.max(0, entry.minutes + trackedMinutes - entry.trackedMinutes);
}

export function formatFocusTime(ms: number) {
  if (ms > 0 && ms < 60_000) return "<1m";
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 60) return `${minutes}m`;
  const remainder = minutes % 60;
  return `${Math.floor(minutes / 60)}h${remainder ? ` ${remainder}m` : ""}`;
}
