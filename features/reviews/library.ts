import type { Subject } from "../subjects/storage/subject-storage";
import { localDay } from "../goals/daily-goal";

export function reviewCards(subjects: readonly Subject[]) {
  return subjects.flatMap(subject => (subject.reviews ?? []).map(item => ({
    key: JSON.stringify([subject.id, item.id]),
    subjectId: subject.id, subjectName: subject.name, item,
  }))).sort((a, b) => a.item.due.localeCompare(b.item.due));
}

export type Card = ReturnType<typeof reviewCards>[number];

export function filterCards(cards: readonly Card[], subjectId: string, search: string) {
  const query = search.trim().toLocaleLowerCase();
  return cards.filter(({ subjectId: id, subjectName, item }) =>
    (!subjectId || subjectId === id) &&
    (!query || [item.prompt, item.answer, subjectName].some(text => text.toLocaleLowerCase().includes(query))));
}

export function reviewWeek(cards: readonly Card[], today: string) {
  const counts = new Map<string, number>();
  for (const { item } of cards) {
    const day = item.due < today ? today : item.due;
    counts.set(day, (counts.get(day) ?? 0) + 1);
  }
  const date = new Date(today + "T12:00:00");
  return Array.from({ length: 7 }, () => {
    const day = localDay(date);
    const label = date.toLocaleDateString("en", { weekday: "short" });
    date.setDate(date.getDate() + 1);
    return { day, label, count: counts.get(day) ?? 0 };
  });
}
