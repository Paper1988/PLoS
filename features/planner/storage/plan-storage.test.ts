import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createPlanStore, readPlan, removeSession, saveSession } from "./plan-storage";

const data = new Map<string, string>();
const sample = { subjectId: "math", day: "2026-12-13", time: "09:00", minutes: 45 };
beforeEach(() => {
  data.clear();
  data.set("plos:subjects:v1", JSON.stringify([{ id: "math", name: "Mathematics" }]));
  vi.stubGlobal("window", Object.assign(new EventTarget(), { localStorage: {
    get length() { return data.size; },
    key: (index: number) => Array.from(data.keys())[index] ?? null,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: data.set.bind(data),
    removeItem: data.delete.bind(data),
  } }));
});
afterEach(() => { vi.unstubAllGlobals(); });

it("orders sessions by local date and time, and persists rescheduling and removal", () => {
  const store = createPlanStore();
  const notify = vi.fn();
  const stop = store.subscribe(notify);
  expect(saveSession({ ...sample, day: "2026-12-14" })).toBeNull();
  expect(saveSession({ ...sample, time: "14:00" })).toBeNull();
  expect(saveSession(sample)).toBeNull();
  const sessions = store.getSnapshot()!;
  expect(sessions.map(s => s.time)).toEqual(["09:00", "14:00", "09:00"]);
  expect(saveSession({ ...sample, minutes: 60 }, sessions[0].id)).toBeNull();
  expect(readPlan()![0]).toMatchObject({ id: sessions[0].id, minutes: 60 });
  expect(removeSession(sessions[0].id)).toBeNull();
  expect(saveSession(sample, sessions[0].id)).toBeTruthy();
  stop();
  const calls = notify.mock.calls.length;
  saveSession(sample);
  expect(notify).toHaveBeenCalledTimes(calls);
});

it("rejects missing subjects, invalid dates, times, and fractional minutes", () => {
  for (const change of [{ subjectId: "gone" }, { day: "2026-02-30" }, { time: "24:00" }, { minutes: 1.5 }]) {
    expect(saveSession({ ...sample, ...change })).toBeTruthy();
  }
  expect(readPlan()).toEqual([]);
});
