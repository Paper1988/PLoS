import { localDay } from "../goals/daily-goal";

export interface ReviewItem {
  readonly id: string;
  readonly prompt: string;
  readonly answer: string;
  readonly due: string;
  readonly interval: number;
}

export const ratings = ["Forgot", "Remembered", "Easy"] as const;
export type Rating = typeof ratings[number];

export function nextInterval(previous: number, rating: Rating) {
  if (rating === "Forgot") return 1;
  if (rating === "Easy") return Math.min(365, Math.max(7, previous * 3));
  return Math.min(365, Math.max(3, previous * 2));
}

export function nextReview(day: string, previous: number, rating: Rating) {
  const interval = nextInterval(previous, rating);
  const date = new Date(day + "T12:00:00");
  date.setDate(date.getDate() + interval);
  return { interval, due: localDay(date) };
}

export function isReviewItem(value: unknown): value is ReviewItem {
  if (!value || typeof value !== "object") return false;
  const item = value as ReviewItem;
  return typeof item.id === "string" && !!item.id &&
    typeof item.prompt === "string" && !!item.prompt.trim() &&
    typeof item.answer === "string" && !!item.answer.trim() &&
    typeof item.due === "string" && /^\d{4}-\d\d-\d\d$/.test(item.due) &&
    localDay(new Date(item.due + "T12:00:00")) === item.due &&
    Number.isInteger(item.interval) && item.interval >= 0 && item.interval <= 365;
}
