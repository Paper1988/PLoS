import { expect, it } from "vitest";
import { formatFocusTime, goalMinutes, summarizeDay } from "./today-summary";

it("counts local completion dates, including unassigned sessions and old history", () => {
  const today = new Date(2026, 11, 13).getTime();
  const subject = { id: "bio", name: "Biology" };
  const history = {
    loopEnds: [today - 1, today],
    sessions: [
      { id: "1", subject, duration: 60_000, completedAt: today - 1 },
      { id: "2", subject, duration: 45_000, completedAt: today },
      { id: "3", subject, duration: 45_000, completedAt: today + 1 },
      { id: "4", subject: null, duration: 30_000, completedAt: today + 2 },
    ],
  };
  const summary = summarizeDay(history, "2026-12-13");
  expect(summary.focusMs).toBe(120_000);
  expect(summary.subjectMs.get("bio")).toBe(90_000);
  expect(summary.completedLoops).toBe(1);
  expect(formatFocusTime(summary.focusMs)).toBe("2m");
});

it("preserves manual corrections and credits subsequent whole minutes", () => {
  const subject = { id: "bio", name: "Biology", progress: { day: "2026-12-13", minutes: 7, trackedMinutes: 10 } };
  expect(goalMinutes(subject, "2026-12-13", 12)).toBe(9);
  expect(goalMinutes(subject, "2026-12-14", 1)).toBe(1);
  expect(goalMinutes({ ...subject, progress: { ...subject.progress, trackedMinutes: undefined } }, "2026-12-13", 10)).toBe(10);
});
