"use client";

import { RotateCw } from "lucide-react";
import type { Card } from "../library";
import { useState, type ReactNode } from "react";

export function Flashcard({ card, back, flip, large = false }: {
  card: Card; back: boolean; flip: () => void; large?: boolean;
}) {
  return (
    <button type="button" className="flashcard w-full rounded-2xl text-left" aria-pressed={back}
      aria-label={`${card.subjectName} · ${back ? card.item.answer : card.item.prompt} · ${back ? "Show question" : "Show answer"}`}
      onClick={flip}>
      <span className="flashcard-sheet" data-back={back}>
        {(["Question", "Answer"] as const).map((label, index) => (
          <span key={label} aria-hidden={back !== Boolean(index)}
            className={`flashcard-face ${large ? "min-h-64 p-6" : "min-h-48 p-4"}`}>
            <span className="flex min-w-0 items-center justify-between gap-3 border-b border-current/15 pb-2 text-xs">
              <span className="truncate font-medium">{card.subjectName}</span>
              <span className="shrink-0 text-[10px] font-semibold tracking-[0.14em] uppercase opacity-70">{label}</span>
            </span>
            <span className={`my-auto block w-full overflow-y-auto overscroll-contain py-4 text-center whitespace-pre-wrap wrap-anywhere ${large ? "max-h-[42dvh] text-xl sm:text-2xl" : "max-h-32 text-base"} ${!index ? "font-medium" : ""}`}>
              {index ? card.item.answer : card.item.prompt}
            </span>
            <span className="flex items-center justify-center gap-1.5 text-xs opacity-70">
              <RotateCw size={13} aria-hidden="true" />{index ? "Show question" : "Show answer"}
            </span>
          </span>
        ))}
      </span>
    </button>
  );
}

export function LibraryCard({ card, today, children }: { card: Card; today: string; children: ReactNode }) {
  const [back, setBack] = useState(false);
  const due = card.item.due;
  return (
    <li className="flex min-w-0 flex-col gap-1.5">
      <Flashcard card={card} back={back} flip={() => setBack(!back)} />
      <div className="flex items-center gap-1 px-1">
        <time dateTime={due} className="mr-auto text-xs text-muted">
          {due === today ? "Due today" : (due < today ? "Overdue · " : "Due ") + due}
        </time>
        {children}
      </div>
    </li>
  );
}
