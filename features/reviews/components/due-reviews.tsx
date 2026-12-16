"use client";

import Link from "next/link";
import { useSyncExternalStore } from "react";
import { localDay, subscribeDay } from "../../goals/daily-goal";
import { useSubjects } from "../../subjects/hooks/use-subjects";
import { reviewCards } from "../library";
import { ReviewSession } from "./review-session";

const serverDay = () => "";

export function DueReviews() {
  const subjects = useSubjects();
  const today = useSyncExternalStore(subscribeDay, localDay, serverDay);
  const due = reviewCards(subjects ?? []).filter(card => card.item.due <= today);
  const counts = new Map<string, number>();
  for (const card of due) counts.set(card.subjectId, (counts.get(card.subjectId) ?? 0) + 1);

  return (
    <section aria-labelledby="due-reviews" className="space-y-4">
      <div className="flex items-baseline justify-between gap-4">
        <h3 id="due-reviews" className="text-xl font-medium tracking-tight">Reviews due</h3>
        <Link href="/reviews" className="text-sm underline underline-offset-4">Open reviews</Link>
      </div>
      {subjects === null ? <p role="alert">Your review items could not be read.</p>
        : !subjects || !today ? <p role="status">Loading reviews…</p>
        : <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-surface p-5">
            <div className="min-w-0 flex-1 basis-44">
              <p className="motion-enter font-medium" key={due.length}>
                {due.length ? `${due.length} ${due.length === 1 ? "card" : "cards"} ready` : "No reviews due today."}
              </p>
              {due.length > 0 && <p className="mt-1 wrap-anywhere text-sm text-muted">
                {subjects.filter(subject => counts.has(subject.id)).map(subject =>
                  `${subject.name} (${counts.get(subject.id)})`).join(" · ")}
              </p>}
            </div>
            <ReviewSession cards={due} />
          </div>}
    </section>
  );
}
