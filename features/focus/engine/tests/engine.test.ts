import { describe, expect, it } from "vitest";

import {
  createInitialState,
  getRemainingTime,
  start,
  pause,
  resume,
  tick,
  reset,
} from "../engine";

describe("Study Loop Engine", () => {
  it("creates seven default phases", () => {
    const state = createInitialState();

    expect(state.phases).toHaveLength(7);
    expect(state.status).toBe("idle");
    expect(state.remainingMs).toBe(3_000_000);
  });

  it("starts a focus session", () => {
    const state = start(createInitialState(), 0);

    expect(state.status).toBe("running");
    expect(state.deadline).toBe(3_000_000);
  });

  it("calculates remaining time correctly", () => {
    const state = start(createInitialState(), 0);

    expect(getRemainingTime(state, 60_000))
      .toBe(2_940_000);
  });

  it("pauses and resumes correctly", () => {
    let state = start(createInitialState(), 0);

    state = pause(state, 60_000);

    expect(state.status).toBe("paused");
    expect(state.remainingMs).toBe(2_940_000);
    expect(state.deadline).toBeNull();

    state = resume(state, 120_000);

    expect(state.status).toBe("running");
    expect(state.deadline).toBe(3_060_000);
  });

  it("transitions to a break when focus ends", () => {
    let state = start(createInitialState(), 0);

    state = tick(state, 3_000_000);

    expect(state.status).toBe("ready");
    expect(state.phaseIndex).toBe(1);
    expect(state.phases[1].type).toBe("break");
    expect(state.remainingMs).toBe(600_000);
  });

  it("completes the entire loop", () => {
    let state = createInitialState();
    let now = 0;

    for (const phase of state.phases) {
      state = start(state, now);
      now += phase.duration;
      state = tick(state, now);
    }

    expect(state.status).toBe("completed");
    expect(state.remainingMs).toBe(0);
  });

  it("ignores invalid state transitions", () => {
    const state = createInitialState();

    expect(pause(state, 0)).toBe(state);
    expect(resume(state, 0)).toBe(state);
  });

  it("resets an active loop", () => {
    const state = start(createInitialState(), 0);

    expect(reset(state)).toEqual(createInitialState());
  });
});
