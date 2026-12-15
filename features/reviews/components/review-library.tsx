"use client";

import { useState, type FormEvent } from "react";
import { useSubjects } from "../../subjects/hooks/use-subjects";
import { changeReview } from "../../subjects/storage/subject-storage";

const field = "mt-2 block w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm";

export function ReviewLibrary() {
  const subjects = useSubjects();
  const [selection, setSelection] = useState("");
  const [error, setError] = useState<string | null>(null);
  const subject = subjects?.find(item => item.id === selection) ?? subjects?.[0];

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!subject) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const message = changeReview(subject.id, {
      type: "add", prompt: String(fields.get("prompt")), answer: String(fields.get("answer")),
    });
    setError(message);
    if (!message) form.reset();
  }

  return (
    <section id="review-items" className="scroll-mt-20 space-y-4">
      <h3 className="text-xl font-medium tracking-tight">Review items</h3>
      {subjects === null ? <p role="alert">Your review items could not be read.</p>
        : subjects === undefined ? <p role="status">Loading review items…</p>
        : !subject ? <p className="text-sm text-muted">Add a subject above to create review items.</p>
        : <div className="space-y-5 rounded-2xl border border-border bg-surface p-6">
            <label className="block text-sm font-medium">Review subject
              <select className={field} value={subject.id} onChange={event => { setSelection(event.target.value); setError(null); }}>
                {subjects.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <form key={subject.id} onSubmit={add} className="space-y-4">
              <label className="block text-sm font-medium">Prompt
                <textarea className={field} rows={2} required name="prompt" />
              </label>
              <label className="block text-sm font-medium">Answer
                <textarea className={field} rows={2} required name="answer" />
              </label>
              <button className="rounded-xl bg-foreground px-4 py-2.5 text-sm font-medium text-background">Add review item</button>
              {error && <p role="alert" className="text-sm form-error">{error}</p>}
            </form>
            {!!subject.reviews?.length && <ul aria-label="Saved review items" className="divide-y divide-border border-t border-border">
              {subject.reviews.map(item => <li key={item.id} className="flex flex-wrap items-baseline justify-between gap-2 py-3 text-sm">
                <span className="min-w-0 wrap-anywhere">{item.prompt}</span>
                <span className="text-xs text-muted">Due <time dateTime={item.due}>{item.due}</time></span>
              </li>)}
            </ul>}
          </div>}
    </section>
  );
}
