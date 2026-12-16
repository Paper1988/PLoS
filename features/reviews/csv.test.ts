import { afterEach, expect, it, vi } from "vitest";
import { importReviews } from "../subjects/storage/subject-storage";
import { localDay } from "../goals/daily-goal";
import { parseCsv, previewCsv } from "./csv";

afterEach(() => vi.unstubAllGlobals());

it("reads Excel BOM, reordered headers, quoted commas, escaped quotes and newlines", () => {
  const rows = parseCsv('\uFEFFAnswer,Question,notes\r\n"one, two","Say ""hi""\r\nagain",x\r\n');
  expect(previewCsv(rows, []).cards).toEqual([{ prompt: 'Say "hi"\nagain', answer: "one, two" }]);
  expect(parseCsv("題目,答案\n你好,Hello")).toEqual(parseCsv("\n你好,Hello"));
  expect(parseCsv("front,back\nQ,A")).toEqual(parseCsv("\nQ,A"));
});

it("reports physical lines and skips incomplete or duplicate cards", () => {
  const rows = parseCsv('prompt,answer\n"a\nb",c\n\nQ, \nX,Y\nX,Y\nOld,Answer\n1,2,3');
  const preview = previewCsv(rows, [{ prompt: "Old", answer: "Answer" }]);
  expect(preview.cards).toHaveLength(2);
  expect(preview.skipped.map(row => row.line)).toEqual([5, 7, 8, 9]);
});

it.each(["", "question,answer", 'a,"unfinished', '"x"bad,y', 'a"b,c'])("rejects malformed or empty CSV %s", value => {
  expect(() => parseCsv(value)).toThrow();
});

it("writes the entire batch once without modifying existing schedules or other subjects", () => {
  const previous = { id: "a", prompt: "old", answer: "A", due: "2027-02-20", interval: 9 };
  const other = { id: "y", name: "Other" };
  let stored = JSON.stringify([{ id: "x", name: "Math", reviews: [previous] }, other]);
  const setItem = vi.fn((_: string, value: string) => { stored = value; });
  vi.stubGlobal("window", Object.assign(new EventTarget(), { localStorage: { getItem: () => stored, setItem } }));
  const cards = previewCsv(parseCsv("a,b\nc,d"), []).cards;
  expect(importReviews("x", cards)).toBeNull();
  const [subject, unchanged] = JSON.parse(stored);
  expect(unchanged).toEqual(other);
  expect(subject.reviews[0]).toEqual(previous);
  expect(subject.reviews[1]).toMatchObject({ due: localDay(), interval: 0, prompt: "a" });
  expect(subject.reviews[1].id).not.toEqual(subject.reviews[2].id);
  expect(importReviews("x", cards)).toBeTruthy();
  expect(setItem).toHaveBeenCalledOnce();
  const before = stored;
  setItem.mockImplementationOnce(() => { throw new Error("quota"); });
  expect(importReviews("y", cards)).toBeTruthy();
  expect(stored).toBe(before);
});
