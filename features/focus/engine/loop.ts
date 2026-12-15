import { validateConfig } from "./config";
import type { LoopConfig, StudyPhase } from "./types";

export function createLoop(
  config: LoopConfig,
): readonly StudyPhase[] {
  validateConfig(config);

  const phases: StudyPhase[] = [];

  for (let i = 0; i < config.repetitions; i++) {
    phases.push({
      type: "focus",
      duration: config.focusDuration,
    });

    const isLast = i === config.repetitions - 1;

    if (!isLast || config.includeFinalBreak) {
      phases.push({
        type: "break",
        duration: config.breakDuration,
      });
    }
  }

  return phases;
}
