export type PhaseType = "focus" | "break";

export type LoopStatus =
  | "idle"
  | "running"
  | "paused"
  | "ready"
  | "completed";

export interface LoopConfig {
  readonly focusDuration: number;
  readonly breakDuration: number;
  readonly repetitions: number;
  readonly includeFinalBreak: boolean;
}

export interface StudyPhase {
  readonly type: PhaseType;
  readonly duration: number;
}

export interface LoopState {
  readonly skippedPhase?: boolean;
  readonly status: LoopStatus;
  readonly phases: readonly StudyPhase[];
  readonly phaseIndex: number;
  readonly remainingMs: number;
  readonly deadline: number | null;
}
