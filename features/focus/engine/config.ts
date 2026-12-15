import type { LoopConfig } from "./types";

export const DEFAULT_LOOP_CONFIG: LoopConfig = {
  focusDuration: 50 * 60 * 1000,
  breakDuration: 10 * 60 * 1000,
  repetitions: 4,
  includeFinalBreak: false,
};

export function validateConfig(config: LoopConfig): void {
  if (
    !Number.isSafeInteger(config.focusDuration) ||
    config.focusDuration <= 0
  ) {
    throw new RangeError("Invalid focus duration.");
  }

  if (
    !Number.isSafeInteger(config.breakDuration) ||
    config.breakDuration <= 0
  ) {
    throw new RangeError("Invalid break duration.");
  }

  if (
    !Number.isSafeInteger(config.repetitions) ||
    config.repetitions <= 0
  ) {
    throw new RangeError("Invalid repetition count.");
  }
}
