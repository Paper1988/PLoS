import { workspaceStorage } from "../../../lib/storage";
import { DEFAULT_LOOP_CONFIG, type LoopConfig } from "../engine";

export interface TimerSettings {
  focusMinutes: number;
  breakMinutes: number;
  repetitions: number;
  sound: boolean;
  autoAdvance?: boolean;
  timerNotifications?: boolean;
  planNotifications?: boolean;
  reviewNotifications?: boolean;
}

const KEY = "plos:timer-settings:v1";
export const MAX_MINUTES = 1440;
export const MAX_SESSIONS = 100;
export const defaults: TimerSettings = {
  focusMinutes: DEFAULT_LOOP_CONFIG.focusDuration / 60_000,
  breakMinutes: DEFAULT_LOOP_CONFIG.breakDuration / 60_000,
  repetitions: DEFAULT_LOOP_CONFIG.repetitions,
  sound: false,
  autoAdvance: false,
};

function inRange(value: number, max: number) {
  return Number.isInteger(value) && value >= 1 && value <= max;
}

export function validSettings(value: unknown): value is TimerSettings {
  if (!value || typeof value !== "object") return false;
  const settings = value as TimerSettings;
  return inRange(settings.focusMinutes, MAX_MINUTES) && inRange(settings.breakMinutes, MAX_MINUTES) &&
    inRange(settings.repetitions, MAX_SESSIONS) && typeof settings.sound === "boolean" &&
    [settings.autoAdvance, settings.timerNotifications, settings.planNotifications, settings.reviewNotifications]
      .every(flag => flag === undefined || typeof flag === "boolean");
}

export function loadTimerSettings(): TimerSettings | null {
  try {
    const saved = JSON.parse(workspaceStorage().getItem(KEY) ?? "null");
    return validSettings(saved) ? saved : null;
  } catch {
    return null;
  }
}

export function saveTimerSettings(settings: TimerSettings) {
  try {
    workspaceStorage().setItem(KEY, JSON.stringify(settings));
    return true;
  } catch {
    return false;
  }
}

export function loopConfig(settings: TimerSettings): LoopConfig {
  return { focusDuration: settings.focusMinutes * 60_000, breakDuration: settings.breakMinutes * 60_000,
    repetitions: settings.repetitions, includeFinalBreak: false };
}
