import type { CompletedSession } from "../focus/storage/session-history";
import { localDay } from "../goals/daily-goal";

export type Period = 7 | 30;

function bySubject(sessions: readonly CompletedSession[]) {
  const subjects = new Map<string | null, { name: string; duration: number; latest: number }>();
  for (const session of sessions) {
    const id = session.subject?.id ?? null;
    const name = session.subject?.name ?? "No subject";
    const group = subjects.get(id);
    if (!group) {
      subjects.set(id, { name, duration: session.duration, latest: session.completedAt });
    } else {
      group.duration += session.duration;
      if (group.latest < session.completedAt) {
        group.latest = session.completedAt;
        group.name = name;
      }
    }
  }
  return Array.from(subjects, ([id, { name, duration }]) => ({ id, name, duration }))
    .sort((a, b) => b.duration - a.duration || a.name.localeCompare(b.name));
}

export function focusInsights(
  sessions: readonly CompletedSession[], end: string, period: Period, loopEnds: readonly number[] = [],
) {
  // Move by local calendar days so a daylight saving change never shifts the range.
  const cursor = new Date(end + "T12:00:00");
  cursor.setDate(cursor.getDate() - period * 2 + 1);
  const previousStart = localDay(cursor);
  cursor.setDate(cursor.getDate() + period);
  const start = localDay(cursor);
  const daily = new Map<string, CompletedSession[]>();
  for (let i = 0; i < period; i++) {
    daily.set(localDay(cursor), []);
    cursor.setDate(cursor.getDate() + 1);
  }

  let previousTotal = 0;
  const current: CompletedSession[] = [];
  for (const session of sessions) {
    const day = localDay(new Date(session.completedAt));
    if (day >= previousStart && day < start) previousTotal += session.duration;
    const bucket = daily.get(day);
    if (bucket) {
      bucket.push(session);
      current.push(session);
    }
  }

  const days = Array.from(daily, ([day, items]) => ({
    day,
    duration: items.reduce((sum, item) => sum + item.duration, 0),
    sessions: items.length,
    subjects: bySubject(items),
  }));
  const total = days.reduce((sum, day) => sum + day.duration, 0);
  return {
    days, total, previousTotal, subjects: bySubject(current),
    sessions: current.length,
    activeDays: days.filter(day => day.sessions > 0).length,
    completedLoops: loopEnds.filter(time => daily.has(localDay(new Date(time)))).length,
  };
}
