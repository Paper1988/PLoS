import { expect, it, vi } from "vitest";
import { exportBackup, previewBackup, restoreBackup } from "./backup";

function memory() {
  const data = new Map<string, string>();
  return {
    get length() { return data.size; },
    key: (index: number) => [...data.keys()][index] ?? null,
    getItem: (key: string) => data.get(key) ?? null,
    setItem: vi.fn((key: string, value: string) => { data.set(key, value); }),
    removeItem: (key: string) => { data.delete(key); },
  };
}

const subjects = "plos:subjects:v1";
const theme = "plos:appearance:v1";
const timer = "plos:study-loop";

it("round trips study data and replaces only owned keys after preview", () => {
  const store = memory();
  const card = { id: "c", prompt: "1+1", answer: "2", due: "2026-12-15", interval: 4 };
  const raw = JSON.stringify([{ id: "m", name: "Math", reviews: [card], targetMinutes: 20 }]);
  store.setItem(subjects, raw);
  store.setItem("other", "private");
  store.setItem("plos:planned-session:v1:p", JSON.stringify({
    id: "p", subjectId: "m", subjectName: "Math", day: "2026-12-15", time: "10:00", minutes: 30,
  }));
  store.setItem("plos:focus-session:v1:s", JSON.stringify({ id: "s", subject: null, duration: 60000, completedAt: 1 }));
  store.setItem("plos:completed-loop:v1:l", JSON.stringify({ id: "l", completedAt: 1 }));
  const file = exportBackup(store);
  expect(file).not.toContain("private");
  store.setItem(theme, "dark");
  store.setItem(subjects, "[]");
  expect(previewBackup(file).summary).toMatchObject({ names: ["Math"], reviews: 1, goals: 1, plans: 1, sessions: 1, loops: 1 });
  expect(store.getItem(subjects)).toBe("[]");
  restoreBackup(store, file);
  expect(store.getItem(subjects)).toBe(raw);
  expect(store.getItem(theme)).toBeNull();
  expect(store.getItem("other")).toBe("private");
});

it("freezes a running timer in the backup only", () => {
  const store = memory();
  const state = { status: "running", deadline: 61000, remainingMs: 60000, phaseIndex: 0,
    phases: [{ type: "focus", duration: 60000 }] };
  store.setItem(timer, JSON.stringify({ version: 1, state }));
  const file = exportBackup(store, 11000);
  expect(JSON.parse(store.getItem(timer)!).state).toEqual(state);
  restoreBackup(store, file);
  expect(JSON.parse(store.getItem(timer)!).state).toMatchObject({ status: "paused", remainingMs: 50000, deadline: null });
});

it("rejects malformed, duplicate, foreign and unsupported records before replacing anything", () => {
  const store = memory();
  store.setItem(theme, "dark");
  const file = JSON.parse(exportBackup(store));
  for (const invalid of [{ version: 2 }, { entries: [] }, { entries: [...file.entries, ...file.entries] },
    { entries: [["other", "{}"]] }, { entries: [[subjects, "[{}]"]] }, { entries: [[timer, "{}"]] }]) {
    expect(() => restoreBackup(store, JSON.stringify({ ...file, ...invalid }))).toThrow();
    expect(store.getItem(theme)).toBe("dark");
  }
});

it("rolls back deletions and partial writes if storage fills up", () => {
  const source = memory();
  source.setItem(subjects, "[]");
  source.setItem(theme, "light");
  const target = memory();
  target.setItem("plos:sidebar-width:v1", "original");
  const write = target.setItem.getMockImplementation()!;
  target.setItem.mockImplementationOnce(write).mockImplementationOnce(() => { throw new Error("quota"); });
  expect(() => restoreBackup(target, exportBackup(source))).toThrow("unchanged");
  expect(target.length).toBe(1);
  expect(target.getItem("plos:sidebar-width:v1")).toBe("original");
});
