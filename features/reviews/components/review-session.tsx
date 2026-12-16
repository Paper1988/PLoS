"use client";

import { Flashcard } from "./flashcard";
import { Check, X } from "lucide-react";
import { useRef, useState, type KeyboardEvent } from "react";
import { changeReview } from "../../subjects/storage/subject-storage";
import { nextInterval, ratings, type Rating } from "../schedule";
import type { Card } from "../library";

export const primary = "inline-flex items-center justify-center gap-2 rounded-xl bg-foreground px-4 py-2.5 text-sm font-medium text-background hover:opacity-85 disabled:opacity-40";
export const modal = "fixed inset-0 m-auto max-h-[90dvh] w-[min(36rem,calc(100%-2rem))] overflow-auto rounded-2xl border border-border bg-surface p-5 text-foreground shadow-xl backdrop:bg-black/40 sm:p-7";

function focusSection(node: HTMLDivElement | null) {
  node?.focus({ preventScroll: true });
}

export function ReviewSession({ cards }: { cards: Card[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [queue, setQueue] = useState(() => new Set<string>());
  const [results, setResults] = useState<Rating[]>([]);
  const [revealed, setRevealed] = useState("");
  const [error, setError] = useState<string | null>(null);
  const card = queue.size ? cards.find(entry => queue.has(entry.key)) : undefined;
  const showing = card && revealed === card.key;

  function begin() {
    setQueue(new Set(cards.map(entry => entry.key)));
    setResults([]);
    setRevealed("");
    setError(null);
    dialog.current?.showModal();
  }

  function rate(rating: Rating) {
    if (!card || !showing) return;
    const message = changeReview(card.subjectId, {
      type: "rate", id: card.item.id, due: card.item.due, rating,
    });
    setError(message);
    if (message) return;
    setResults(previous => [...previous, rating]);
    setRevealed("");
    dialog.current?.scrollTo(0, 0);
  }

  function shortcuts(event: KeyboardEvent<HTMLDialogElement>) {
    if (!card || event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) return;
    if (event.key === " " && !(event.target instanceof HTMLButtonElement)) {
      event.preventDefault();
      if (!event.repeat) setRevealed(showing ? "" : card.key);
    } else if (showing && ["1", "2", "3"].includes(event.key) && !event.repeat) {
      event.preventDefault();
      rate(ratings[Number(event.key) - 1]);
    }
  }

  return (
    <>
      <button className={primary} disabled={!cards.length} onClick={begin}>Start review</button>
      <dialog ref={dialog} aria-label="Review session" className={modal} onKeyDown={shortcuts}
        onClose={() => setQueue(new Set())}>
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm text-muted tabular-nums">{results.length} of {queue.size} reviewed</span>
          <button className="rounded-lg p-2 hover:bg-primary/10" aria-label="End review"
            onClick={() => dialog.current?.close()}><X size={18} /></button>
        </div>
        <div className="mt-3 h-1 overflow-hidden rounded-full bg-border">
          <div className="motion-fill h-full bg-foreground" style={{ transform: `scaleX(${results.length / (queue.size || 1)})` }} />
        </div>
        {card ? <div className="motion-enter mt-7 space-y-6 outline-none" key={card.key} tabIndex={-1} ref={focusSection}>
          <div className="space-y-3">
            <p className="flex justify-between gap-3 text-xs text-muted">
              <span>Due {card.item.due}</span><span>Space to flip</span>
            </p>
            <Flashcard card={card} large back={Boolean(showing)} flip={() => setRevealed(showing ? "" : card.key)} />
            <span aria-live="polite" className="sr-only">{showing ? card.item.answer : card.item.prompt}</span>
          </div>
          {showing ? <div className="motion-enter space-y-3 outline-none" tabIndex={-1} ref={focusSection}>
            <p className="text-sm text-muted">How well did you remember?</p>
            <div className="grid grid-cols-3 gap-2">
              {ratings.map((rating, index) => {
                const days = nextInterval(card.item.interval, rating);
                return <button key={rating} aria-keyshortcuts={String(index + 1)} onClick={() => rate(rating)}
                  className="rounded-xl border border-border px-1 py-3 text-xs font-medium hover:bg-primary/10 sm:text-sm">
                  <span className="hidden text-muted sm:inline">{index + 1} · </span>{rating}
                  <span className="mt-1 block text-xs font-normal text-muted">{days} {days === 1 ? "day" : "days"}</span>
                </button>;
              })}
            </div>
          </div> : <p className="grid min-h-24 place-items-center text-center text-sm text-muted">Recall the answer, then flip the card to rate it.</p>}
          {error && <p role="alert" className="form-error text-sm">{error}</p>}
        </div> : queue.size > 0 && <div role="status" tabIndex={-1} ref={focusSection} className="space-y-5 pt-8 text-center outline-none">
          <Check size={28} className="mx-auto" />
          <h3 className="text-2xl font-semibold tracking-tight">Session complete</h3>
          <div className="grid grid-cols-3 gap-2">{ratings.map(rating =>
            <div key={rating}><p className="text-lg font-medium">{results.filter(value => value === rating).length}</p>
              <p className="text-xs text-muted">{rating}</p></div>)}</div>
          <button className={primary} onClick={() => dialog.current?.close()}>Done</button>
        </div>}
      </dialog>
    </>
  );
}
