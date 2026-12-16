import { expect, it } from "vitest";
import { filterCards, reviewCards, reviewWeek } from "./library";

const card = { id: "c", prompt: "Name a color", answer: "Blue", interval: 3, due: "2027-01-02" };
const subjects = [
  { id: "a", name: "Art", reviews: [card, { ...card, id: "d", due: "2026-12-31" }] },
  { id: "b", name: "Chinese", reviews: [{ ...card, answer: "藍色", due: "2026-10-01" }] },
];

it("keeps subject-scoped IDs distinct and returns the most overdue card first", () => {
  const cards = reviewCards(subjects);
  expect(new Set(cards.map(entry => entry.key)).size).toBe(3);
  expect(cards.map(entry => entry.item.due)).toEqual(["2026-10-01", "2026-12-31", "2027-01-02"]);
  expect(subjects[0].reviews[0]).toBe(card);
});

it("searches question, answer and subject within the chosen scope", () => {
  const cards = reviewCards(subjects);
  expect(filterCards(cards, "", " 藍色 ")).toEqual([cards[0]]);
  expect(filterCards(cards, "a", " 藍色 ")).toEqual([]);
  expect(filterCards(cards, "", "ART")).toHaveLength(2);
  expect(filterCards(cards, "b", "color")).toHaveLength(1);
});

it("groups overdue cards into today and fills seven local dates across New Year", () => {
  const week = reviewWeek(reviewCards(subjects), "2026-12-31");
  expect(week.map(day => day.count)).toEqual([2, 0, 1, 0, 0, 0, 0]);
  expect(week[6].day).toBe("2027-01-06");
});
