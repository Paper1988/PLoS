import { expect, it, vi } from "vitest";
import { installStorage } from "../../lib/storage";
import { createStudyLoopStore } from "../focus/store/study-loop-store";
import { readHistory } from "../focus/storage/session-history";
import { createDesktopStorage, openWorkspace, type Database } from "./sqlite";

const records = {
  "plos:subjects:v1": JSON.stringify([{
    id: "m", name: "語言", targetMinutes: 20,
    progress: { day: "2026-12-16", minutes: 5 },
    reviews: [{ id: "r", prompt: "你好", answer: "Hello", due: "2027-01-01", interval: 16 }],
  }]),
  "plos:study-loop": JSON.stringify({
    version: 1, session: { id: "timer", subject: { id: "m", name: "語言" } },
    state: { status: "running", phaseIndex: 0, remainingMs: 1000, deadline: 1000, phases: [{ type: "focus", duration: 1000 }] },
  }),
  "plos:timer-settings:v1": JSON.stringify({ focusMinutes: 50, breakMinutes: 10, repetitions: 4, sound: false }),
  "plos:desktop-reminders:v1": JSON.stringify({ day: "2026-12-16", ids: ["reviews"] }),
  "plos:appearance:v1": "dark",
};

function legacy(entries: Record<string, string>) {
  const keys = Object.keys(entries);
  return {
    length: keys.length, key: (i: number) => keys[i] ?? null,
    getItem: (key: string) => entries[key] ?? null, setItem: vi.fn(), removeItem: vi.fn(),
  };
}

function database() {
  const open = vi.fn<Database["open"]>(async data => data && { entries: data, revision: "first" });
  const apply = vi.fn<Database["apply"]>(async () => {});
  return { open, apply };
}

it("migrates PLōS keys without pausing deadlines, clearing originals or copying unrelated keys", async () => {
  const db = database();
  const old = legacy({ unrelated: "secret", ...records });
  expect((await openWorkspace(db, () => old)).entries).toEqual(records);
  expect(db.open.mock.calls).toEqual([[null], [records]]);
  expect(old.removeItem).not.toHaveBeenCalled();
  expect(old.setItem).not.toHaveBeenCalled();
});

it("never reads legacy data after an intentional deletion or an SQLite error", async () => {
  const db = database();
  const read = vi.fn(() => legacy(records));
  db.open.mockResolvedValueOnce({ entries: {}, revision: "existing" });
  expect((await openWorkspace(db, read)).entries).toEqual({});
  db.open.mockRejectedValueOnce(new Error("locked"));
  await expect(openWorkspace(db, read)).rejects.toThrow("locked");
  expect(read).not.toHaveBeenCalled();
});

it("does not initialize SQLite from a partial read or malformed study records", async () => {
  const db = database();
  await expect(openWorkspace(db, () => { throw new Error("unavailable"); })).rejects.toThrow();
  await expect(openWorkspace(db, () => legacy({ "plos:subjects:v1": "broken" }))).rejects.toThrow();
  await expect(openWorkspace(db, () => ({ ...legacy(records), getItem: () => null }))).rejects.toThrow();
  expect(db.open.mock.calls).toEqual([[null], [null], [null]]);
});

it("batches synchronous changes and serializes later updates behind the first acknowledgement", async () => {
  const db = database();
  const first = Promise.withResolvers<void>();
  db.apply.mockReturnValueOnce(first.promise);
  const store = createDesktopStorage(db, { entries: {}, revision: "zero" }, vi.fn());
  store.setItem("plos:a", "1");
  store.setItem("plos:b", "2");
  await Promise.resolve();
  expect(db.apply).toHaveBeenCalledOnce();
  store.setItem("plos:a", "3");
  store.removeItem("plos:b");
  expect(store.getItem("plos:a")).toBe("3");
  expect(store.length).toBe(1);
  first.resolve();
  await store.flush();
  const calls = db.apply.mock.calls;
  expect(calls).toEqual([
    ["zero", expect.any(String), { "plos:a": "1", "plos:b": "2" }],
    [calls[0][1], expect.any(String), { "plos:a": "3", "plos:b": null }],
  ]);
  store.setItem("plos:a", "3");
  await store.flush();
  expect(db.apply).toHaveBeenCalledTimes(2);
  expect(store.dirty).toBe(false);
});

it("keeps an unacknowledged transaction for retry with the same revision token", async () => {
  const db = database();
  const failure = vi.fn();
  const store = createDesktopStorage(db, { entries: {}, revision: "old" }, failure);
  db.apply.mockRejectedValueOnce(new Error("disk full"));
  store.setItem("plos:test", "pending");
  await expect(store.flush()).rejects.toThrow();
  expect(store.dirty).toBe(true);
  expect(store.getItem("plos:test")).toBe("pending");
  expect(() => store.setItem("plos:test", "new")).toThrow();
  await store.flush();
  expect(db.apply.mock.calls[0]).toEqual(db.apply.mock.calls[1]);
  expect(failure.mock.calls).toEqual([[true], [false]]);
  expect(store.dirty).toBe(false);
});

it("only updates the in-memory view after a confirmed atomic restore", async () => {
  const db = database();
  const store = createDesktopStorage(db, { entries: records, revision: "old" }, vi.fn());
  const changes = { "plos:subjects:v1": "[]", "plos:study-loop": null };
  db.apply.mockRejectedValueOnce(new Error("conflict"));
  await expect(store.replace(changes)).rejects.toThrow("conflict");
  expect(store.getItem("plos:subjects:v1")).toBe(records["plos:subjects:v1"]);
  const saving = store.replace(changes);
  expect(() => store.setItem("plos:subjects:v1", "[]")).toThrow();
  await saving;
  expect(store.getItem("plos:study-loop")).toBeNull();
  expect(store.getItem("plos:subjects:v1")).toBe("[]");
});

it("archives an expired migrated timer and its loop as one transaction, exactly once across reloads", async () => {
  vi.stubGlobal("document", new EventTarget());
  vi.stubGlobal("window", new EventTarget());
  try {
    let committed = { revision: "old", entries: { ...records } as Record<string, string> };
    const db = database();
    db.apply.mockImplementation(async (expected, revision, changes) => {
      expect(expected).toBe(committed.revision);
      const entries = { ...committed.entries };
      for (const [key, raw] of Object.entries(changes)) {
        if (raw === null) delete entries[key];
        else entries[key] = raw;
      }
      committed = { revision, entries };
    });
    for (let i = 0; i < 2; i++) {
      const store = createDesktopStorage(db, committed, vi.fn());
      installStorage(store);
      const loop = createStudyLoopStore();
      const leave = loop.subscribe(vi.fn());
      expect(loop.getSnapshot().state.status).toBe("completed");
      await store.flush();
      expect(readHistory()).toMatchObject({ sessions: [{ id: "timer", completedAt: 1000 }], loopEnds: [1000] });
      leave();
    }
    expect(db.apply).toHaveBeenCalledOnce();
    expect(Object.keys(db.apply.mock.calls[0][2]).sort()).toEqual([
      "plos:completed-loop:v1:timer", "plos:focus-session:v1:timer", "plos:study-loop",
    ]);
  } finally {
    vi.unstubAllGlobals();
  }
});
