import { expect, it } from "vitest";
import { focusInsights } from "./focus-insights";

function session(day: number, minutes: number, name: string | null = "Biology") {
  return {
    id: String(day), completedAt: new Date(2026, 11, day, 0, 0).getTime(),
    duration: minutes * 60_000, subject: name ? { id: "bio", name } : null,
  };
}

it("fills local calendar days and groups renamed and unassigned sessions in the selected period", () => {
  const sessions = [session(6, 30), session(7, 20), session(13, 15, "Ecology"), session(13, 5, null), session(14, 90)];
  const week = focusInsights(sessions, "2026-12-13", 7);
  expect(week.total).toBe(40 * 60_000);
  expect(week.days.map(row => row.duration / 60_000)).toEqual([20, 0, 0, 0, 0, 0, 20]);
  expect(week.subjects).toEqual([
    { id: "bio", name: "Ecology", duration: 35 * 60_000 },
    { id: null, name: "No subject", duration: 5 * 60_000 },
  ]);
  const month = focusInsights(sessions, "2026-12-13", 30);
  expect(month.days[0].day).toBe("2026-11-14");
  expect(month.total).toBe(70 * 60_000);
});

it("provides zero-filled history across the year boundary", () => {
  const summary = focusInsights([], "2027-01-02", 7);
  expect(summary.days[0].day).toBe("2026-12-27");
  expect(summary.days).toHaveLength(7);
  expect(summary.total).toBe(0);
  expect(summary.subjects).toEqual([]);
});

it("compares adjacent ranges and counts loops independently of focus sessions", () => {
  const records = [session(-1, 50), session(0, 20), session(6, 10), session(7, 30),
    session(7, 5, null), session(13, 15), session(14, 100)];
  const loops = [6, 7, 13, 14].map(day => session(day, 1).completedAt);
  const result = focusInsights(records, "2026-12-13", 7, loops);
  expect(result).toMatchObject({
    total: 50 * 60_000, previousTotal: 30 * 60_000, sessions: 3, activeDays: 2, completedLoops: 2,
  });
  expect(result.days[0]).toMatchObject({
    sessions: 2, subjects: [{ name: "Biology", duration: 30 * 60_000 }, { name: "No subject", duration: 5 * 60_000 }],
  });
  expect(result.days[1]).toMatchObject({ duration: 0, sessions: 0, subjects: [] });
});

it("keeps leap day and separates subjects that share a name", () => {
  const day = new Date(2024, 1, 29, 23, 59).getTime();
  const records = ["a", "b"].map(id => ({
    id, completedAt: day, duration: 60000, subject: { id, name: "Math" },
  }));
  const result = focusInsights(records, "2024-03-01", 30);
  expect(result.days[28].day).toBe("2024-02-29");
  expect(result.subjects).toHaveLength(2);
  expect(result.activeDays).toBe(1);
  expect(result.previousTotal).toBe(0);
});
