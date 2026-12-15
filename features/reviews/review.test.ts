import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { nextReview } from "./schedule";
import { changeReview, changeSubject, parseSubjects, readSubjects } from "../subjects/storage/subject-storage";

const data = new Map<string, string>();
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 30, 23, 45));
  data.clear();
  vi.stubGlobal("window", Object.assign(new EventTarget(), {
    localStorage: { getItem: (key: string) => data.get(key), setItem: data.set.bind(data) },
  }));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it("schedules calendar days from recall, with longer intervals after repeated success", () => {
  expect(nextReview("2026-12-30", 0, "Remembered")).toEqual({ interval: 3, due: "2027-01-02" });
  expect(nextReview("2027-01-02", 3, "Remembered").interval).toBe(6);
  expect(nextReview("2027-01-02", 3, "Easy").interval).toBe(9);
  expect(nextReview("2027-01-02", 9, "Forgot").interval).toBe(1);
  expect(nextReview("2027-01-02", 200, "Easy").interval).toBe(365);
});

it("keeps subject reviews through renames and target removal, and rejects repeat grading", () => {
  changeSubject({ type: "add", name: "Art", targetMinutes: 5 });
  const subject = () => parseSubjects(readSubjects())![0];
  const { id } = subject();
  expect(changeReview(id, { type: "add", prompt: "  ", answer: "Blue" })).toBeTruthy();
  expect(changeReview(id, { type: "add", prompt: " Name a primary color ", answer: "Blue" })).toBeNull();
  changeSubject({ type: "edit", id, name: "Fine art", targetMinutes: null });
  const [item] = subject().reviews!;
  expect(item.due).toBe("2026-12-30");
  vi.setSystemTime(new Date(2027, 0, 3));
  const grade = { type: "rate", id: item.id, due: item.due, rating: "Easy" } as const;
  expect(changeReview(id, grade)).toBeNull();
  expect(subject().reviews![0].due).toBe("2027-01-10");
  expect(changeReview(id, grade)).toBeTruthy();
});

it("edits only card content and removes only the selected card", () => {
  changeSubject({ type: "add", name: "Music" });
  const subject = () => parseSubjects(readSubjects())![0];
  const { id } = subject();
  changeReview(id, { type: "add", prompt: "Old prompt", answer: "Old answer" });
  changeReview(id, { type: "add", prompt: "Other", answer: "Other answer" });
  const [card, other] = subject().reviews!;
  changeReview(id, { type: "rate", id: card.id, due: card.due, rating: "Easy" });
  const [graded] = subject().reviews!;
  expect(changeReview(id, { type: "edit", id: card.id, prompt: " ", answer: "A" })).toBeTruthy();
  expect(subject().reviews).toEqual([graded, other]);
  expect(changeReview(id, { type: "edit", id: card.id, prompt: " New prompt ", answer: "New answer" })).toBeNull();
  expect(subject().reviews).toEqual([{ ...graded, prompt: "New prompt", answer: "New answer" }, other]);
  expect(changeReview(id, { type: "delete", id: card.id })).toBeNull();
  expect(subject().reviews).toEqual([other]);
  expect(changeReview(id, { type: "edit", id: card.id, prompt: "Q", answer: "A" })).toBeTruthy();
});
