import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { sendNotification } from "@tauri-apps/plugin-notification";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { createStudyLoopStore } from "../focus/store/study-loop-store";
import { defaults, validSettings } from "../focus/storage/timer-settings";
import { connectDesktop, controlTimer } from "./bridge";
import { checkReminders } from "./reminders";

vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(async () => undefined) }));
vi.mock("@tauri-apps/api/event", () => ({ listen: vi.fn() }));
vi.mock("@tauri-apps/plugin-notification", () => ({ sendNotification: vi.fn() }));

const data = new Map<string, string>();
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 16, 9));
  vi.stubGlobal("window", Object.assign(new EventTarget(), {
    setInterval, clearInterval, localStorage: {
      get length() { return data.size; },
      key: (index: number) => [...data.keys()][index] ?? null,
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => data.set(key, value),
    },
  }));
  vi.stubGlobal("document", new EventTarget());
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  data.clear();
});

it("only sends transitions, ignores late controls and unregisters the native listener", async () => {
  const unlisten = vi.fn();
  vi.mocked(listen).mockResolvedValue(unlisten);
  const store = createStudyLoopStore({ focusDuration: 2000, breakDuration: 1000, repetitions: 2, includeFinalBreak: false });
  const disconnect = connectDesktop(store);
  controlTimer(store, "idle", { id: "m", name: "Math" });
  vi.advanceTimersByTime(1000);
  expect(invoke).toHaveBeenCalledTimes(2);
  expect(store.getSnapshot().session?.subject?.name).toBe("Math");
  controlTimer(store, "running");
  expect(store.getSnapshot().state.status).toBe("paused");
  controlTimer(store, "paused");
  vi.setSystemTime(Date.now() + 5000);
  controlTimer(store, "running");
  controlTimer(store, "tick");
  expect(store.getSnapshot().state.status).toBe("ready");
  expect([...data.keys()].filter(key => key.startsWith("plos:focus-session"))).toHaveLength(1);
  controlTimer(store, "ready");
  expect(store.getSnapshot().state.phaseIndex).toBe(1);
  disconnect();
  await Promise.resolve();
  expect(unlisten).toHaveBeenCalledOnce();
  expect(vi.getTimerCount()).toBe(0);
});

it("sends one daily review and one reminder per upcoming plan, excluding active and completed sessions", () => {
  const today = "2026-12-16";
  data.set("plos:subjects:v1", JSON.stringify([{ id: "m", name: "Math",
    reviews: [{ id: "q", prompt: "1+1", answer: "2", due: today, interval: 0 }] }]));
  for (const id of ["next", "active", "done"]) {
    data.set("plos:planned-session:v1:" + id, JSON.stringify({
      id, day: today, time: "09:05", minutes: 15, subjectName: "Math", subjectId: "m",
    }));
  }
  data.set("plos:focus-session:v1:d", JSON.stringify({
    id: "d", plannedSessionId: "done", subject: null, duration: 1000, completedAt: Date.now(),
  }));
  const settings = { ...defaults, planNotifications: true, reviewNotifications: true };
  const send = vi.fn();
  checkReminders(defaults, undefined, new Date(), send);
  checkReminders(settings, "active", new Date(Date.now() - 1000), send);
  expect(send).not.toHaveBeenCalled();
  checkReminders(settings, "active", new Date(), send);
  checkReminders(settings, "active", new Date(), send);
  expect(send.mock.calls).toEqual([
    ["Reviews due", "1 card is ready to review."], ["Study session soon", "Math · 09:05"],
  ]);
  expect(validSettings(defaults)).toBe(true);
  expect(validSettings({ ...defaults, timerNotifications: "yes" })).toBe(false);
});

it("reschedules edited plans and removes reminder alarms on disconnect", () => {
  vi.mocked(listen).mockResolvedValue(vi.fn());
  const store = createStudyLoopStore();
  const disconnect = connectDesktop(store);
  store.updateSettings({ ...defaults, planNotifications: true });
  expect(vi.getTimerCount()).toBe(0);
  const plan = { id: "p", day: "2026-12-16", minutes: 15, subjectName: "Math", subjectId: "m" };
  function schedule(time: string) {
    data.set("plos:planned-session:v1:p", JSON.stringify({ ...plan, time }));
    window.dispatchEvent(new Event("plos:planned-session-changed"));
  }
  schedule("09:06");
  schedule("09:07");
  expect(vi.getTimerCount()).toBe(1);
  vi.advanceTimersByTime(119999);
  expect(sendNotification).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(sendNotification).toHaveBeenCalledExactlyOnceWith({ title: "Study session soon", body: "Math · 09:07" });
  schedule("10:00");
  disconnect();
  schedule("09:05");
  expect(vi.getTimerCount()).toBe(0);
  expect(sendNotification).toHaveBeenCalledOnce();
});

it("arms the review reminder for local 9 AM without polling overnight", () => {
  vi.mocked(listen).mockResolvedValue(vi.fn());
  vi.setSystemTime(new Date(2026, 11, 15, 21));
  const store = createStudyLoopStore();
  const disconnect = connectDesktop(store);
  data.set("plos:subjects:v1", JSON.stringify([{ id: "m", name: "Math",
    reviews: [{ id: "q", prompt: "1+1", answer: "2", due: "2026-12-16", interval: 0 }] }]));
  store.updateSettings({ ...defaults, reviewNotifications: true });
  expect(vi.getTimerCount()).toBe(1);
  vi.advanceTimersByTime(12 * 3600_000 - 1);
  expect(sendNotification).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(sendNotification).toHaveBeenCalledOnce();
  store.updateSettings(defaults);
  expect(vi.getTimerCount()).toBe(0);
  disconnect();
});
