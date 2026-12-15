import type { CompletedSession } from "../focus/storage/session-history";
import { localDay } from "../goals/daily-goal";

export type Period = 7 | 30;

export function focusInsights(sessions: readonly CompletedSession[], end: string, period: Period) {
  const cursor = new Date(end + "T12:00:00");
  cursor.setDate(cursor.getDate() - period + 1);
  const daily = new Map<string, number>();
  for (let i = 0; i < period; i++) {
    daily.set(localDay(cursor), 0);
    cursor.setDate(cursor.getDate() + 1);
  }

  const subjects = new Map<string | null, { name: string; duration: number; latest: number }>();
  let total = 0;
  for (const session of sessions) {
    const day = localDay(new Date(session.completedAt));
    const previous = daily.get(day);
    if (previous === undefined) continue;
    daily.set(day, previous + session.duration);
    total += session.duration;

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

  return {
    total,
    days: Array.from(daily, ([day, duration]) => ({ day, duration })),
    subjects: Array.from(subjects, ([id, { name, duration }]) => ({ id, name, duration }))
      .sort((a, b) => b.duration - a.duration || a.name.localeCompare(b.name)),
  };
}
