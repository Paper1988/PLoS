import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { changeSubject, parseSubjects, readSubjects, subscribeSubjects } from "./subject-storage";

const data = new Map<string, string>();
beforeEach(() => {
  data.clear();
  vi.stubGlobal("window", Object.assign(new EventTarget(), {
    localStorage: { getItem: (key: string) => data.get(key), setItem: data.set.bind(data) },
  }));
});
afterEach(() => { vi.unstubAllGlobals(); });

it("edits and deletes by stable ID, notifying only subscribed listeners", () => {
  const notify = vi.fn();
  const stop = subscribeSubjects(notify);
  expect(changeSubject({ type: "add", name: "  Art  " })).toBeNull();
  const [art] = parseSubjects(readSubjects())!;
  expect(art.name).toBe("Art");
  changeSubject({ type: "add", name: "Biology" });
  changeSubject({ type: "edit", id: art.id, name: "History" });
  expect(parseSubjects(readSubjects())![0]).toEqual({ id: art.id, name: "History" });
  stop();
  changeSubject({ type: "delete", id: art.id });
  expect(parseSubjects(readSubjects())!.map(subject => subject.name)).toEqual(["Biology"]);
  expect(notify).toHaveBeenCalledTimes(3);
});

it("rejects blank names and preserves unreadable records", () => {
  expect(changeSubject({ type: "add", name: "  " })).toBeTruthy();
  expect(data.size).toBe(0);
  data.set("plos:subjects:v1", "invalid");
  expect(changeSubject({ type: "add", name: "Music" })).toBeTruthy();
  expect(readSubjects()).toBe("invalid");
});

it("reports a failed write without notifying subscribers of a change", () => {
  vi.spyOn(window.localStorage, "setItem").mockImplementation(() => { throw Error("Quota exceeded"); });
  const notify = vi.fn();
  const stop = subscribeSubjects(notify);
  expect(changeSubject({ type: "add", name: "Biology" })).toBeTruthy();
  expect(notify).not.toHaveBeenCalled();
  expect(parseSubjects(readSubjects())).toEqual([]);
  stop();
});

it("keeps a recurring target across day changes and subject edits", () => {
  vi.useFakeTimers();
  try {
    vi.setSystemTime(new Date(2026, 11, 13, 23, 59));
    changeSubject({ type: "add", name: "Music", targetMinutes: 20 });
    const [{ id }] = parseSubjects(readSubjects())!;
    expect(changeSubject({ type: "progress", id, day: "2026-12-13", minutes: 25 })).toBeNull();
    changeSubject({ type: "edit", id, name: "Piano", targetMinutes: 30 });
    expect(parseSubjects(readSubjects())![0].progress?.minutes).toBe(25);
    vi.setSystemTime(new Date(2026, 11, 14, 0, 1));
    expect(changeSubject({ type: "progress", id, day: "2026-12-13", minutes: 40 })).toBeTruthy();
    expect(changeSubject({ type: "progress", id, day: "2026-12-14", minutes: 3 })).toBeNull();
    expect(parseSubjects(readSubjects())![0]).toMatchObject({
      targetMinutes: 30, progress: { day: "2026-12-14", minutes: 3 },
    });
    changeSubject({ type: "edit", id, name: "Piano", targetMinutes: null });
    expect(parseSubjects(readSubjects())![0]).toEqual({ id, name: "Piano" });
  } finally {
    vi.useRealTimers();
  }
});

it("rejects invalid targets without changing existing records", () => {
  changeSubject({ type: "add", name: "Music" });
  const [{ id }] = parseSubjects(readSubjects())!;
  for (const targetMinutes of [0, -1, 1.5, Infinity]) {
    expect(changeSubject({ type: "edit", id, name: "Music", targetMinutes })).toBeTruthy();
  }
  expect(parseSubjects(readSubjects())![0]).toEqual({ id, name: "Music" });
});
