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
