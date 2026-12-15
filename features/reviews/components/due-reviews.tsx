"use client";

import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { localDay, subscribeDay } from "../../goals/daily-goal";
import { useSubjects } from "../../subjects/hooks/use-subjects";
import { changeReview } from "../../subjects/storage/subject-storage";
import { nextInterval, ratings, type Rating, type ReviewItem } from "../schedule";

const serverDay = () => "";

function ReviewCard({ item, subjectId, subjectName }: {
  item: ReviewItem; subjectId: string; subjectName: string;
}) {
  const [revealed, setRevealed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function rate(rating: Rating) {
    setError(changeReview(subjectId, { type: "rate", id: item.id, due: item.due, rating }));
  }

  return (
    <li className="space-y-3 p-5">
      <p className="text-xs text-muted">{subjectName} · Due <time dateTime={item.due}>{item.due}</time></p>
      <p className="whitespace-pre-wrap wrap-anywhere font-medium">{item.prompt}</p>
      {revealed ? <>
        <p className="whitespace-pre-wrap wrap-anywhere rounded-lg bg-background px-4 py-3 text-sm">{item.answer}</p>
        <div role="group" aria-label="How well did you remember?" className="flex flex-wrap gap-2">
          {ratings.map(rating => {
            const days = nextInterval(item.interval, rating);
            return <button key={rating} type="button" onClick={() => rate(rating)}
              className="rounded-lg border border-border px-3 py-2 text-sm hover:bg-primary/20">
              {rating} · {days} {days === 1 ? "day" : "days"}
            </button>;
          })}
        </div>
      </> : <button type="button" onClick={() => setRevealed(true)}
        className="rounded-lg bg-primary/20 px-4 py-2 text-sm font-medium">Show answer</button>}
      {error && <p role="alert" className="text-sm form-error">{error}</p>}
    </li>
  );
}

export function DueReviews() {
  const subjects = useSubjects();
  const today = useSyncExternalStore(subscribeDay, localDay, serverDay);
  const due = subjects?.flatMap(subject => (subject.reviews ?? [])
    .filter(item => item.due <= today)
    .map(item => ({ item, subject })))
    .sort((a, b) => a.item.due.localeCompare(b.item.due));

  return (
    <section aria-labelledby="due-reviews" className="space-y-4">
      <div className="flex items-baseline justify-between gap-4">
        <h3 id="due-reviews" className="text-xl font-medium tracking-tight">Reviews due</h3>
        <Link href="/subjects#review-items" className="text-sm underline underline-offset-4">Add review items</Link>
      </div>
      {subjects === null ? <p role="alert">Your review items could not be read.</p>
        : !due || !today ? <p role="status">Loading reviews…</p>
        : due.length === 0 ? <p className="rounded-xl border border-border bg-surface p-5 text-sm text-muted">No reviews due today.</p>
        : <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
            {due.map(({ item, subject }) => <ReviewCard key={item.id} item={item} subjectId={subject.id} subjectName={subject.name} />)}
          </ul>}
    </section>
  );
}
