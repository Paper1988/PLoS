"use client";

import { Pencil, Trash2 } from "lucide-react";
import type { ReviewItem } from "../schedule";
import { useState, type FormEvent } from "react";
import { useSubjects } from "../../subjects/hooks/use-subjects";
import { changeReview } from "../../subjects/storage/subject-storage";

const field = "mt-2 block w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm";

function ReviewForm({ subjectId, item, onClose }: {
  subjectId: string; item?: ReviewItem; onClose?: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const content = { prompt: String(fields.get("prompt")), answer: String(fields.get("answer")) };
    const message = changeReview(subjectId, item
      ? { type: "edit", id: item.id, ...content }
      : { type: "add", ...content });
    setError(message);
    if (!message) {
      form.reset();
      onClose?.();
    }
  }
  return (
    <form onSubmit={save} className="w-full space-y-4">
      <label className="block text-sm font-medium">Prompt
        <textarea className={field} rows={2} required name="prompt" defaultValue={item?.prompt} />
      </label>
      <label className="block text-sm font-medium">Answer
        <textarea className={field} rows={2} required name="answer" defaultValue={item?.answer} />
      </label>
      <div className="flex gap-3">
        <button className="rounded-xl bg-foreground px-4 py-2.5 text-sm font-medium text-background">
          {item ? "Save changes" : "Add review item"}
        </button>
        {onClose && <button type="button" onClick={onClose} className="rounded-lg px-3 text-sm">Cancel</button>}
      </div>
      {error && <p role="alert" className="text-sm form-error">{error}</p>}
    </form>
  );
}

function ReviewRow({ subjectId, item }: { subjectId: string; item: ReviewItem }) {
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  function remove() {
    if (window.confirm(`Delete the review item “${item.prompt}”?`)) {
      setError(changeReview(subjectId, { type: "delete", id: item.id }));
    }
  }
  return (
    <li className="py-3 text-sm">
      {editing ? <ReviewForm subjectId={subjectId} item={item} onClose={() => setEditing(false)} />
        : <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <p className="whitespace-pre-wrap wrap-anywhere">{item.prompt}</p>
              <p className="text-xs text-muted">Due <time dateTime={item.due}>{item.due}</time></p>
            </div>
            <button type="button" aria-label={`Edit review: ${item.prompt}`} onClick={() => setEditing(true)}
              className="rounded-lg p-2.5 text-muted hover:text-foreground"><Pencil size={16} /></button>
            <button type="button" aria-label={`Delete review: ${item.prompt}`} onClick={remove}
              className="rounded-lg p-2.5 text-muted hover:text-foreground"><Trash2 size={16} /></button>
          </div>}
      {error && <p role="alert" className="text-sm form-error">{error}</p>}
    </li>
  );
}

export function ReviewLibrary() {
  const subjects = useSubjects();
  const [selection, setSelection] = useState("");
  const subject = subjects?.find(item => item.id === selection) ?? subjects?.[0];
  return (
    <section id="review-items" className="scroll-mt-20 space-y-4">
      <h3 className="text-xl font-medium tracking-tight">Review items</h3>
      {subjects === null ? <p role="alert">Your review items could not be read.</p>
        : subjects === undefined ? <p role="status">Loading review items…</p>
        : !subject ? <p className="text-sm text-muted">Add a subject above to create review items.</p>
        : <div className="space-y-5 rounded-2xl border border-border bg-surface p-6">
            <label className="block text-sm font-medium">Review subject
              <select className={field} value={subject.id} onChange={event => setSelection(event.target.value)}>
                {subjects.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <ReviewForm key={subject.id} subjectId={subject.id} />
            {!!subject.reviews?.length && <ul aria-label="Saved review items" className="divide-y divide-border border-t border-border">
              {subject.reviews.map(item => <ReviewRow key={item.id} subjectId={subject.id} item={item} />)}
            </ul>}
          </div>}
    </section>
  );
}
