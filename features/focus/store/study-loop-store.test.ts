import { readHistory } from "../storage/session-history";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createStudyLoopStore } from "./study-loop-store";

const config = { focusDuration: 2000, breakDuration: 1000, repetitions: 2, includeFinalBreak: false };
const data = new Map<string, string>();
const storage = {
  get length() { return data.size; },
  key: (i: number) => Array.from(data.keys())[i] ?? null,
  getItem: vi.fn((key: string) => data.get(key) ?? null),
  setItem: vi.fn((key: string, value: string) => { data.set(key, value); }),
};

describe("Study Loop store", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(0);
    data.clear();
    vi.clearAllMocks();
    vi.stubGlobal("window", Object.assign(new EventTarget(), { localStorage: storage, setInterval, clearInterval }));
    vi.stubGlobal("document", new EventTarget());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("keeps the server snapshot stable and waits for subscription to read storage", () => {
    vi.stubGlobal("window", undefined);
    const store = createStudyLoopStore(config);
    const initial = store.getServerSnapshot();
    store.start();
    expect(store.getSnapshot()).toBe(initial);
    expect(store.getServerSnapshot()).toBe(initial);
    expect(storage.getItem).not.toHaveBeenCalled();
  });

  it("shares one clock, skips redundant writes, and cleans up on last unsubscribe", () => {
    const store = createStudyLoopStore(config);
    const first = store.subscribe(vi.fn());
    const second = store.subscribe(vi.fn());
    store.reset();
    expect(storage.setItem).not.toHaveBeenCalled();
    store.start();
    const running = store.getSnapshot();
    document.dispatchEvent(new Event("visibilitychange"));
    expect(store.getSnapshot()).toBe(running);
    vi.advanceTimersByTime(999);
    expect(store.getSnapshot()).toBe(running);
    vi.advanceTimersByTime(1);
    expect(store.getSnapshot().remainingMs).toBe(1000);
    expect(store.getTransitionSnapshot()).toBe(running);
    expect(storage.setItem).toHaveBeenCalledTimes(1);
    first();
    expect(vi.getTimerCount()).toBe(1);
    second();
    expect(vi.getTimerCount()).toBe(0);
    vi.setSystemTime(10_000);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(store.getSnapshot().state.status).toBe("running");
    const unsubscribe = store.subscribe(vi.fn());
    expect(store.getSnapshot().state.status).toBe("ready");
    expect(vi.getTimerCount()).toBe(0);
    expect(storage.getItem).toHaveBeenCalledTimes(2);
    unsubscribe();
  });

  it("restores the deadline on refresh and saves an expired phase exactly once", () => {
    const store = createStudyLoopStore(config);
    const leave = store.subscribe(vi.fn());
    store.start();
    leave();
    vi.setSystemTime(500);
    const refreshed = createStudyLoopStore(config);
    const leaveAgain = refreshed.subscribe(vi.fn());
    expect(refreshed.getSnapshot().remainingMs).toBe(1500);
    leaveAgain();
    vi.setSystemTime(10_000);
    const expired = createStudyLoopStore(config);
    const finish = expired.subscribe(vi.fn());
    expect(expired.getSnapshot().state).toMatchObject({ status: "ready", phaseIndex: 1 });
    expect(storage.setItem).toHaveBeenCalledTimes(3);
    finish();
  });

  it("archives only completed focus phases across pause, reload, breaks and resets", () => {
    const store = createStudyLoopStore(config);
    const leave = store.subscribe(vi.fn());
    const subject = { id: "art", name: "Art" };
    store.start(subject);
    vi.advanceTimersByTime(500);
    store.pause();
    vi.advanceTimersByTime(1000);
    store.resume();
    leave();
    vi.setSystemTime(8000);
    const refreshed = createStudyLoopStore(config);
    const finish = refreshed.subscribe(vi.fn());
    expect(readHistory()?.sessions).toMatchObject([{ subject, completedAt: 3000, duration: 2000 }]);
    refreshed.start();
    vi.advanceTimersByTime(1000);
    refreshed.start(subject);
    refreshed.reset();
    expect(readHistory()?.sessions).toHaveLength(1);
    expect(readHistory()?.loopEnds).toEqual([]);
    finish();
  });

  it.each([false, true])("archives a full loop once, including final break = %s", includeFinalBreak => {
    const store = createStudyLoopStore({ ...config, repetitions: 1, includeFinalBreak });
    const leave = store.subscribe(vi.fn());
    store.start();
    vi.advanceTimersByTime(2000);
    if (includeFinalBreak) {
      expect(readHistory()?.loopEnds).toEqual([]);
      store.start();
    }
    const running = data.get("plos:study-loop")!;
    leave();
    vi.setSystemTime(5000);
    for (let i = 0; i < 2; i++) {
      data.set("plos:study-loop", running);
      createStudyLoopStore(config).subscribe(vi.fn())();
    }
    expect(readHistory()?.sessions).toHaveLength(1);
    expect(readHistory()?.loopEnds).toEqual([includeFinalBreak ? 3000 : 2000]);
  });

  it("restores timer preferences and preserves an active loop until reset", () => {
    const store = createStudyLoopStore();
    const leave = store.subscribe(vi.fn());
    const settings = { focusMinutes: 25, breakMinutes: 5, repetitions: 2, sound: false };
    expect(store.updateSettings(settings)).toBeNull();
    expect(store.getSnapshot().state.phases.map(p => p.duration)).toEqual([1500000, 300000, 1500000]);
    store.start();
    const running = store.getSnapshot().state;
    expect(store.updateSettings({ ...settings, repetitions: 1 })).toBeNull();
    expect(store.getSnapshot().state).toBe(running);
    leave();
    const restored = createStudyLoopStore();
    const finish = restored.subscribe(vi.fn());
    expect(restored.getSnapshot().state).toEqual(running);
    restored.reset();
    expect(restored.getSnapshot().state.phases).toHaveLength(1);
    finish();
  });

  it("plays the enabled sound on focus expiry and skips breaks and resets", () => {
    const audio = { prepare: vi.fn(), play: vi.fn(), close: vi.fn() };
    const store = createStudyLoopStore(undefined, audio);
    const leave = store.subscribe(vi.fn());
    const settings = { focusMinutes: 1, breakMinutes: 1, repetitions: 2, sound: true };
    store.updateSettings(settings);
    store.start();
    vi.advanceTimersByTime(60000);
    expect(audio.play).toHaveBeenCalledTimes(1);
    store.start();
    vi.advanceTimersByTime(60000);
    store.updateSettings({ ...settings, sound: false });
    store.start();
    vi.advanceTimersByTime(60000);
    store.reset();
    expect(audio.play).toHaveBeenCalledTimes(1);
    leave();
  });

  it("jumps to a full, manually started phase without archiving skipped time", () => {
    const sound = { prepare: vi.fn(), play: vi.fn(), close: vi.fn() };
    const store = createStudyLoopStore(config, sound);
    const leave = store.subscribe(vi.fn());
    store.start();
    vi.advanceTimersByTime(500);
    store.selectPhase(1);
    expect(store.getSnapshot().state).toMatchObject({ status: "ready", remainingMs: 1000, deadline: null });
    store.selectPhase(2);
    leave();
    const restored = createStudyLoopStore(config, sound);
    const finish = restored.subscribe(vi.fn());
    expect(restored.getSnapshot().state.phaseIndex).toBe(2);
    restored.start();
    vi.advanceTimersByTime(2000);
    expect(readHistory()?.sessions).toHaveLength(1);
    expect(readHistory()?.loopEnds).toEqual([]);
    finish();
  });

  it("restores and completes a scheduled focus once without counting a study loop", () => {
    const store = createStudyLoopStore(config);
    const leave = store.subscribe(vi.fn());
    store.start();
    expect(store.startPlanned("p1", { id: "art", name: "Art" }, 1)).toBeNull();
    store.pause();
    store.resume();
    const running = data.get("plos:study-loop")!;
    leave();
    vi.setSystemTime(70_000);
    for (let i = 0; i < 2; i++) {
      data.set("plos:study-loop", running);
      const restored = createStudyLoopStore(config);
      const finish = restored.subscribe(vi.fn());
      expect(restored.getSnapshot().state.status).toBe("completed");
      expect(restored.startPlanned("p1", { id: "art", name: "Art" }, 1)).toBeTruthy();
      restored.reset();
      expect(restored.getSnapshot().state.phases[0].duration).toBe(config.focusDuration);
      finish();
    }
    expect(readHistory()).toMatchObject({ sessions: [{ plannedSessionId: "p1", duration: 60000, subject: { id: "art" } }], loopEnds: [] });
    expect(readHistory()?.sessions).toHaveLength(1);
  });

  it("preserves the existing timer if a replacement cannot be saved", () => {
    const store = createStudyLoopStore(config);
    const leave = store.subscribe(vi.fn());
    store.start();
    const running = store.getSnapshot().state;
    storage.setItem.mockImplementationOnce(() => { throw Error("Quota exceeded"); });
    expect(store.startPlanned("p2", { id: "art", name: "Art" }, 5)).toBeTruthy();
    expect(store.getSnapshot().state).toBe(running);
    expect(readHistory()?.sessions).toHaveLength(0);
    leave();
  });

  it("keeps the planned subject across breaks and credits completion only at the end", () => {
    const store = createStudyLoopStore(config);
    const leave = store.subscribe(vi.fn());
    const phases = [{ type: "focus", duration: 60000 }, { type: "break", duration: 60000 }, { type: "focus", duration: 60000 }] as const;
    store.startPlanned("p", { id: "art", name: "Art" }, 3, phases);
    vi.advanceTimersByTime(60000);
    expect(readHistory()?.sessions[0].plannedSessionId).toBeUndefined();
    expect(store.getSnapshot().state.status).toBe("ready");
    leave();
    const restored = createStudyLoopStore(config);
    const finish = restored.subscribe(vi.fn());
    expect(restored.getSnapshot().session?.plannedSessionId).toBe("p");
    restored.start();
    vi.advanceTimersByTime(60000);
    restored.start();
    vi.advanceTimersByTime(60000);
    const sessions = readHistory()!.sessions;
    expect(sessions).toHaveLength(2);
    expect(sessions.map(item => item.subject?.id)).toEqual(["art", "art"]);
    expect(sessions.filter(item => item.plannedSessionId === "p")).toHaveLength(1);
    expect(readHistory()?.loopEnds).toEqual([]);
    finish();
  });

  it("reports storage failures while keeping actions usable and clears the error on success", () => {
    storage.getItem.mockImplementationOnce(() => { throw Error("Access denied"); });
    const store = createStudyLoopStore(config);
    const leave = store.subscribe(vi.fn());
    expect(store.getSnapshot().storageError).toBe(true);
    store.start();
    expect(store.getSnapshot().storageError).toBe(false);
    storage.setItem.mockImplementationOnce(() => { throw Error("Quota exceeded"); });
    store.pause();
    expect(store.getSnapshot()).toMatchObject({ storageError: true, state: { status: "paused" } });
    store.resume();
    expect(store.getSnapshot()).toMatchObject({ storageError: false, state: { status: "running" } });
    leave();
  });

  const automatic = { focusMinutes: 50, breakMinutes: 10, repetitions: 2, sound: false, autoAdvance: true };
  const minute = 60_000;
  const art = { id: "art", name: "Art" };

  it("continues from the original deadline, preserves the subject and stops at loop end", () => {
    const store = createStudyLoopStore();
    const leave = store.subscribe(vi.fn());
    store.updateSettings(automatic);
    store.start(art);
    vi.setSystemTime(52 * minute);
    store.refresh();
    expect(store.getSnapshot()).toMatchObject({
      remainingMs: 8 * minute, state: { status: "running", phaseIndex: 1, deadline: 60 * minute },
    });
    leave();

    vi.setSystemTime(61 * minute);
    const restored = createStudyLoopStore();
    const stop = restored.subscribe(vi.fn());
    expect(restored.getSnapshot()).toMatchObject({
      remainingMs: 49 * minute, state: { status: "running", phaseIndex: 2 }, session: { subject: art },
    });
    vi.setSystemTime(110 * minute);
    restored.refresh();
    expect(restored.getSnapshot().state.status).toBe("completed");
    expect(readHistory()).toMatchObject({
      sessions: [{ subject: art, completedAt: 110 * minute }, { subject: art, completedAt: 50 * minute }],
      loopEnds: [110 * minute],
    });
    expect(vi.getTimerCount()).toBe(0);
    stop();
  });

  it("catches up a scheduled loop once after a long absence", () => {
    const store = createStudyLoopStore();
    const leave = store.subscribe(vi.fn());
    store.updateSettings(automatic);
    store.startPlanned("p", art, 3, [
      { type: "focus", duration: minute }, { type: "break", duration: minute }, { type: "focus", duration: minute },
    ]);
    leave();
    vi.setSystemTime(4 * minute);
    const restored = createStudyLoopStore();
    const stop = restored.subscribe(vi.fn());
    restored.refresh();
    expect(restored.getSnapshot().state.status).toBe("completed");
    const history = readHistory()!;
    expect(history.sessions.map(item => item.plannedSessionId)).toEqual(["p", undefined]);
    expect(history.sessions.map(item => item.completedAt)).toEqual([3 * minute, minute]);
    expect(history.loopEnds).toEqual([]);
    stop();
  });

  it("waits after manual selection and respects disabling auto-advance mid-loop", () => {
    const store = createStudyLoopStore();
    const leave = store.subscribe(vi.fn());
    store.updateSettings(automatic);
    store.start(art);
    store.selectPhase(1);
    expect(store.getSnapshot().state.status).toBe("ready");
    store.start();
    store.updateSettings({ ...automatic, autoAdvance: false });
    vi.setSystemTime(10 * minute);
    store.refresh();
    expect(store.getSnapshot().state).toMatchObject({ status: "ready", phaseIndex: 2 });
    expect(readHistory()?.sessions).toEqual([]);
    leave();
  });

  it("keeps fractional deadlines after pause and refreshes immediately on visibility changes", () => {
    const store = createStudyLoopStore(config);
    const notify = vi.fn();
    const leave = store.subscribe(notify);
    store.start();
    vi.advanceTimersByTime(325);
    store.pause();
    expect(store.getSnapshot().remainingMs).toBe(1675);
    vi.advanceTimersByTime(100);
    store.resume();
    vi.advanceTimersByTime(675);
    expect(store.getSnapshot().remainingMs).toBe(1000);
    Object.assign(document, { hidden: true });
    document.dispatchEvent(new Event("visibilitychange"));
    vi.advanceTimersByTime(350);
    Object.assign(document, { hidden: false });
    document.dispatchEvent(new Event("visibilitychange"));
    expect(store.getSnapshot().remainingMs).toBe(650);
    vi.advanceTimersByTime(649);
    expect(store.getSnapshot().state.status).toBe("running");
    vi.advanceTimersByTime(1);
    expect(store.getSnapshot().state.status).toBe("ready");
    expect(readHistory()?.sessions[0].completedAt).toBe(2100);
    leave();
  });

  it("does not refresh hidden displays between deadlines or duplicate native expiry events", () => {
    Object.assign(document, { hidden: true });
    const store = createStudyLoopStore();
    const notify = vi.fn();
    const leave = store.subscribe(notify);
    store.updateSettings(automatic);
    store.start(art);
    notify.mockClear();
    vi.advanceTimersByTime(50 * minute - 1);
    expect(notify).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    store.refresh();
    expect(notify).toHaveBeenCalledOnce();
    expect(store.getSnapshot().state).toMatchObject({ phaseIndex: 1, deadline: 60 * minute });
    vi.advanceTimersByTime(60 * minute);
    expect(notify).toHaveBeenCalledTimes(3);
    expect(readHistory()?.sessions).toHaveLength(2);
    expect(vi.getTimerCount()).toBe(0);
    leave();
  });
});
