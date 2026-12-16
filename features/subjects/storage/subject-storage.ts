import { workspaceStorage } from "../../../lib/storage";
import { isReviewItem, nextReview, type Rating, type ReviewItem } from "../../reviews/schedule";
import { localDay } from "../../goals/daily-goal";

export interface Subject {
  readonly id: string;
  readonly name: string;
  readonly reviews?: readonly ReviewItem[];
  readonly targetMinutes?: number;
  readonly progress?: { readonly day: string; readonly minutes: number; readonly trackedMinutes?: number };
}

const KEY = "plos:subjects:v1";
const CHANGED = "plos:subjects-changed";

export function readSubjects(): string | null {
  try {
    return workspaceStorage().getItem(KEY) ?? "[]";
  } catch {
    return null;
  }
}

export function parseSubjects(raw: string | null): Subject[] | null {
  if (raw === null) return null;
  try {
    const list: unknown = JSON.parse(raw);
    if (!Array.isArray(list)) return null;
    const ids = new Set<string>();
    for (const item of list) {
      if (!item || typeof item.id !== "string" || !item.id ||
          typeof item.name !== "string" || !item.name.trim() || ids.has(item.id)) {
        return null;
      }
      if (item.targetMinutes !== undefined &&
          (!Number.isSafeInteger(item.targetMinutes) || item.targetMinutes <= 0)) return null;
      if (item.progress !== undefined &&
          (!item.progress || !item.targetMinutes || typeof item.progress.day !== "string" ||
           !/^\d{4}-\d{2}-\d{2}$/.test(item.progress.day) ||
           (item.progress.trackedMinutes !== undefined && (!Number.isSafeInteger(item.progress.trackedMinutes) ||
             item.progress.trackedMinutes < 0)) ||
           !Number.isSafeInteger(item.progress.minutes) || item.progress.minutes < 0)) return null;
      if (item.reviews !== undefined && (!Array.isArray(item.reviews) ||
          !item.reviews.every(isReviewItem) ||
          new Set(item.reviews.map((review: ReviewItem) => review.id)).size !== item.reviews.length)) return null;
      ids.add(item.id);
    }
    return list;
  } catch {
    return null;
  }
}

export function subscribeSubjects(notify: () => void) {
  function onStorage(event: StorageEvent) {
    if (event.key === KEY || event.key === null) notify();
  }

  window.addEventListener("storage", onStorage);
  window.addEventListener(CHANGED, notify);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(CHANGED, notify);
  };
}

type Change =
  | { type: "add"; name: string; targetMinutes?: number | null }
  | { type: "edit"; id: string; name: string; targetMinutes?: number | null }
  | { type: "progress"; id: string; day: string; minutes: number; trackedMinutes?: number }
  | { type: "delete"; id: string };

export function changeSubject(change: Change): string | null {
  const subjects = parseSubjects(readSubjects());
  if (!subjects) return "Your saved subjects could not be read.";

  if (change.type !== "add" && !subjects.some(subject => subject.id === change.id)) {
    return "This subject has already been deleted.";
  }

  let next: Subject[];
  if (change.type === "delete") {
    next = subjects.filter(subject => subject.id !== change.id);
  } else if (change.type === "progress") {
    const subject = subjects.find(item => item.id === change.id);
    if (!subject?.targetMinutes) return "Set a daily target for this subject first.";
    if (change.day !== localDay()) return "The day has changed. Enter today's progress again.";
    if (!Number.isSafeInteger(change.minutes) || change.minutes < 0) {
      return "Enter a whole number of minutes, zero or more.";
    }
    if (change.trackedMinutes !== undefined &&
        (!Number.isSafeInteger(change.trackedMinutes) || change.trackedMinutes < 0)) {
      return "The recorded focus time could not be read.";
    }
    const progress = { day: change.day, minutes: change.minutes, trackedMinutes: change.trackedMinutes };
    next = subjects.map(item => item.id === change.id ? { ...item, progress } : item);
  } else {
    const name = change.name.trim();
    if (!name) return "Enter a subject name.";
    const target = change.targetMinutes;
    if (target != null && (!Number.isSafeInteger(target) || target <= 0)) {
      return "Enter a daily target in whole minutes greater than zero.";
    }
    if (change.type === "add") {
      next = [...subjects, { id: crypto.randomUUID(), name, targetMinutes: target ?? undefined }];
    } else {
      next = subjects.map(subject => {
        if (subject.id !== change.id) return subject;
        if (target === null) return { ...subject, name, targetMinutes: undefined, progress: undefined };
        return { ...subject, name, targetMinutes: target ?? subject.targetMinutes };
      });
    }
  }

  return saveSubjects(next);
}

function saveSubjects(next: Subject[]) {
  try {
    workspaceStorage().setItem(KEY, JSON.stringify(next));
  } catch {
    return "Your change could not be saved on this device. Please try again.";
  }
  window.dispatchEvent(new Event(CHANGED));
  return null;
}

type ReviewChange =
  | { type: "add"; prompt: string; answer: string }
  | { type: "edit"; id: string; prompt: string; answer: string }
  | { type: "delete"; id: string }
  | { type: "rate"; id: string; due: string; rating: Rating };

export function changeReview(subjectId: string, change: ReviewChange): string | null {
  const subjects = parseSubjects(readSubjects());
  if (!subjects) return "Your saved review items could not be read.";
  const subject = subjects.find(item => item.id === subjectId);
  if (!subject) return "Choose an existing subject.";

  const items = subject.reviews ?? [];
  const today = localDay();
  let reviews: ReviewItem[];
  if (change.type !== "add" && !items.some(item => item.id === change.id)) {
    return "This review item has already been removed.";
  }
  if (change.type === "delete") {
    reviews = items.filter(item => item.id !== change.id);
  } else if (change.type === "add" || change.type === "edit") {
    const prompt = change.prompt.trim();
    const answer = change.answer.trim();
    if (!prompt || !answer) return "Enter both a prompt and an answer.";
    reviews = change.type === "add"
      ? [...items, { id: crypto.randomUUID(), prompt, answer, due: today, interval: 0 }]
      : items.map(item => item.id === change.id ? { ...item, prompt, answer } : item);
  } else {
    const current = items.find(item => item.id === change.id);
    if (!current || current.due !== change.due || current.due > today) {
      return "This item is no longer due for review.";
    }
    const schedule = nextReview(today, current.interval, change.rating);
    reviews = items.map(item => item.id === current.id ? { ...item, ...schedule } : item);
  }
  return saveSubjects(subjects.map(item => item.id === subjectId ? { ...item, reviews } : item));
}

export function importReviews(subjectId: string, cards: readonly Pick<ReviewItem, "prompt" | "answer">[]) {
  const subjects = parseSubjects(readSubjects());
  if (!subjects) return "Your saved subjects could not be read.";
  const target = subjects.find(subject => subject.id === subjectId);
  if (!target) return "Choose an existing subject.";
  if (!cards.length) return "No new cards to import.";

  // Recheck against current storage in case another window changed the deck after preview.
  const existing = target.reviews ?? [];
  const seen = new Set(existing.map(item => JSON.stringify([item.prompt.trim(), item.answer.trim()])));
  const today = localDay();
  const reviews = [...existing];
  for (const card of cards) {
    const prompt = card.prompt.trim();
    const answer = card.answer.trim();
    if (!prompt || !answer) return "Every card needs a question and an answer.";
    const key = JSON.stringify([prompt, answer]);
    if (seen.has(key)) return "The deck changed. Reopen the preview to check for duplicates.";
    seen.add(key);
    reviews.push({ id: crypto.randomUUID(), prompt, answer, due: today, interval: 0 });
  }
  return saveSubjects(subjects.map(subject => subject === target ? { ...subject, reviews } : subject));
}
