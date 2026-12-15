import type { StudyPhase } from "../focus/engine";
import { MAX_SESSIONS, type TimerSettings } from "../focus/storage/timer-settings";

const MINUTE = 60_000;

export function recommendPhases(minutes: number, settings: TimerSettings): StudyPhase[] {
  if (minutes <= 0 || !Number.isSafeInteger(minutes) || !Number.isSafeInteger(minutes * MINUTE)) return [];
  const { focusMinutes, breakMinutes } = settings;
  const count = Math.min(MAX_SESSIONS, Math.ceil((minutes + breakMinutes) / (focusMinutes + breakMinutes)),
    Math.floor((minutes + 1) / 2));
  const gaps = count - 1;
  const rest = gaps ? Math.min(breakMinutes, Math.max(1, Math.floor(minutes / (3 * gaps)))) : 0;
  const work = minutes - gaps * rest;
  const phases: StudyPhase[] = [];
  for (let i = 0; i < count; i++) {
    if (i > 0) phases.push({ type: "break", duration: rest * MINUTE });
    const length = Math.floor(work / count) + (i < work % count ? 1 : 0);
    phases.push({ type: "focus", duration: length * MINUTE });
  }
  return phases;
}

export function validPhases(phases: unknown, minutes: number): phases is StudyPhase[] {
  return Array.isArray(phases) && phases.length > 0 && phases.length <= MAX_SESSIONS * 2 - 1 &&
    phases.length % 2 === 1 && phases.every((p, i) => p && p.type === (i % 2 ? "break" : "focus") &&
      Number.isSafeInteger(p.duration) && p.duration > 0 && p.duration % MINUTE === 0) &&
    phases.reduce((total, p) => total + p.duration, 0) === minutes * MINUTE;
}

export function describePhases(phases: readonly StudyPhase[]) {
  return phases.map(p => `${p.duration / MINUTE} min ${p.type}`).join(" → ");
}
