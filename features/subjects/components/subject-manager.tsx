"use client";

import { listMotion } from "@/lib/list-motion";

import { useRef, useState, type FormEvent } from "react";
import { BookOpen, Pencil, Plus, Trash2 } from "lucide-react";
import {
  changeSubject,
  type Subject,
} from "../storage/subject-storage";

import { useSubjects } from "../hooks/use-subjects";
const iconButton = "rounded-lg p-2.5 text-muted hover:bg-background hover:text-foreground";

export function SubjectManager() {
  const subjects = useSubjects();
  const [target, setTarget] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const pending = subjects?.find(subject => subject.id === deleteId);
  const cards = pending?.reviews?.length ?? 0;

  function resetForm() {
    setEditing(null);
    setName("");
    setTarget("");
    setError(null);
    input.current?.focus();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const targetMinutes = target === "" ? null : Number(target);
    const message = changeSubject(editing === null
      ? { type: "add", name, targetMinutes }
      : { type: "edit", id: editing, name, targetMinutes });
    if (message) setError(message);
    else resetForm();
  }

  function edit(subject: Subject) {
    setEditing(subject.id);
    setName(subject.name);
    setTarget(subject.targetMinutes?.toString() ?? "");
    setError(null);
    input.current?.focus();
  }

  function requestDelete(subject: Subject) {
    setDeleteId(subject.id);
    setDeleteError(null);
    dialog.current?.showModal();
  }

  function confirmDelete() {
    if (!pending) return;
    const message = changeSubject({ type: "delete", id: pending.id });
    if (message) {
      setDeleteError(message);
      return;
    }
    dialog.current?.close();
    if (editing === pending.id) resetForm();
  }

  return (
    <div className="space-y-6">
      <form onSubmit={submit} className="space-y-4 rounded-2xl border border-border bg-surface p-6">
        <label key={editing} htmlFor="subject-name" className="motion-enter block text-sm font-medium">
          {editing === null ? "Subject name" : "Edit subject name"}
        </label>
        <div className="flex flex-wrap gap-3">
          <input ref={input} id="subject-name" required value={name}
            onChange={event => { setName(event.target.value); setError(null); }}
            placeholder="e.g. Mathematics"
            className="min-w-0 basis-48 grow rounded-xl border border-border px-4 py-2.5 text-sm focus:outline-primary"
          />
        </div>
        <label htmlFor="daily-target" className="block text-sm font-medium">
          Daily target in minutes <span className="font-normal text-muted">(optional)</span>
        </label>
        <div className="flex flex-wrap gap-3">
          <input id="daily-target" type="number" min="1" step="1" value={target}
            onChange={event => setTarget(event.target.value)}
            className="w-28 rounded-xl border border-border px-4 py-2.5 text-sm focus:outline-primary"
          />
          <button type="submit" disabled={!subjects}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-foreground px-4 py-2.5 text-sm font-medium text-background hover:opacity-85 disabled:opacity-50">
            {editing === null && <Plus size={16} />}
            {editing === null ? "Add subject" : "Save changes"}
          </button>
          {editing !== null && <button type="button" onClick={resetForm} className="rounded-lg px-2 text-sm">Cancel</button>}
        </div>
        {error && <p role="alert" className="text-sm form-error">{error}</p>}
      </form>

      {subjects === undefined ? <p role="status" className="text-sm text-muted">Loading subjects…</p>
        : subjects === null ? <p role="alert">Your saved subjects could not be read on this device.</p>
        : subjects.length === 0 ? (
          <div className="motion-enter rounded-2xl border border-border bg-surface px-6 py-10 text-center">
            <BookOpen aria-hidden="true" className="mx-auto mb-3 text-muted" strokeWidth={1.5} />
            <p className="text-sm text-muted">No subjects yet.</p>
          </div>
        ) : (
          <ul ref={listMotion} aria-label="Your subjects" className="motion-list divide-y divide-border rounded-2xl border border-border bg-surface">
            {subjects.map(subject => (
              <li key={subject.id} className="flex items-center gap-3 px-4 py-3 sm:px-6">
                <span className="rounded-lg bg-primary/20 p-2"><BookOpen size={18} aria-hidden="true" /></span>
                <span key={JSON.stringify([subject.name, subject.targetMinutes])} className="motion-enter min-w-0 flex-1 wrap-anywhere font-medium">{subject.name}
                  {subject.targetMinutes && <span className="block text-xs font-normal text-muted">{subject.targetMinutes} min daily</span>}
                </span>
                <button type="button" aria-label={`Edit ${subject.name}`} onClick={() => edit(subject)} className={iconButton}>
                  <Pencil size={16} />
                </button>
                <button type="button" aria-label={`Delete ${subject.name}`} onClick={() => requestDelete(subject)} className={iconButton}>
                  <Trash2 size={16} />
                </button>
              </li>
            ))}
          </ul>
        )}

      <dialog ref={dialog} aria-labelledby="subject-delete-title" aria-describedby="subject-delete-description"
        onClose={() => setDeleteId(null)}
        className="fixed inset-0 m-auto max-h-[90dvh] w-[min(26rem,calc(100%-2rem))] overflow-auto rounded-2xl border border-border bg-surface p-6 text-foreground shadow-xl backdrop:bg-black/40">
        <h3 id="subject-delete-title" className="text-xl font-medium">Delete subject?</h3>
        <p id="subject-delete-description" className="mt-3 wrap-anywhere text-sm leading-6 text-muted">
          {pending ? <>This will permanently delete <strong className="font-medium text-foreground">“{pending.name}”</strong>
            {cards > 0 && ` and its ${cards} review ${cards === 1 ? "card" : "cards"}`}.</>
            : "This subject is no longer available."}
        </p>
        {deleteError && <p role="alert" className="mt-3 text-sm form-error">{deleteError}</p>}
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" className="rounded-lg px-3 text-sm" onClick={() => dialog.current?.close()}>Cancel</button>
          <button type="button" disabled={!pending} onClick={confirmDelete}
            className="rounded-xl bg-foreground px-4 py-2.5 text-sm font-medium text-background hover:opacity-85 disabled:opacity-40">
            Delete subject
          </button>
        </div>
      </dialog>
    </div>
  );
}
