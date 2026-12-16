"use client";

import { CsvImport } from "./csv-import";
import { LibraryCard } from "./flashcard";
import Link from "next/link";
import { Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { listMotion } from "@/lib/list-motion";
import { localDay, subscribeDay } from "../../goals/daily-goal";
import { useSubjects } from "../../subjects/hooks/use-subjects";
import { changeReview } from "../../subjects/storage/subject-storage";
import { filterCards, reviewCards, reviewWeek, type Card } from "../library";
import { modal, primary, ReviewSession } from "./review-session";

const field = "block min-w-0 rounded-xl border border-border bg-surface px-3 py-2.5 text-sm";
const icon = "rounded-lg p-2 text-muted hover:bg-primary/10 hover:text-foreground";
const serverDay = () => "";
type Editor = { mode: "add" } | { mode: "edit" | "delete"; card: Card };

export function ReviewLibrary({ standalone = false }: { standalone?: boolean }) {
  const subjects = useSubjects();
  const today = useSyncExternalStore(subscribeDay, localDay, serverDay);
  const [selection, setSelection] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"All" | "Due" | "Upcoming">("All");
  const [notice, setNotice] = useState("");
  const [page, setPage] = useState(0);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [error, setError] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  if (subjects === null) return <p role="alert">Your review items could not be read.</p>;
  if (!subjects || !today) return <p role="status">Loading review items…</p>;

  const selected = subjects.some(subject => subject.id === selection) ? selection : "";
  const cards = filterCards(reviewCards(subjects), selected, search);
  const due = cards.filter(card => card.item.due <= today);
  const upcoming = cards.slice(due.length);
  const groups = { All: cards, Due: due, Upcoming: upcoming };
  const visible = groups[filter];
  const pageSize = 24;
  const current = Math.min(page, Math.max(0, Math.ceil(visible.length / pageSize) - 1));
  const week = reviewWeek(cards, today);
  const peak = Math.max(1, ...week.map(day => day.count));
  const editing = editor && editor.mode !== "add" ? editor.card : null;

  function open(next: Editor) {
    setError(null);
    setNotice("");
    setEditor(next);
    dialog.current?.showModal();
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) return;
    const data = new FormData(event.currentTarget);
    const content = { prompt: String(data.get("prompt")), answer: String(data.get("answer")) };
    const message = editor.mode === "add"
      ? changeReview(String(data.get("subject")), { type: "add", ...content })
      : changeReview(editor.card.subjectId, editor.mode === "delete"
        ? { type: "delete", id: editor.card.item.id }
        : { type: "edit", id: editor.card.item.id, ...content });
    if (message) return setError(message);
    if (editor.mode === "add") {
      setPage(0);
      setSelection(String(data.get("subject")));
      setSearch("");
      setFilter("All");
    }
    dialog.current?.close();
  }

  return (
    <section id="review-items" className="scroll-mt-20 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {standalone ? <h2 className="text-3xl font-semibold tracking-tight">Reviews</h2>
          : <h3 className="text-xl font-medium tracking-tight">Review items</h3>}
        <div className="flex flex-wrap items-center gap-4">
          {!standalone && <Link className="text-sm underline underline-offset-4" href="/reviews">Open reviews</Link>}
          {subjects.length > 0 && <CsvImport subjects={subjects} selected={selected} onImport={(id, count) => {
            setSelection(id);
            setSearch("");
            setFilter("All");
            setPage(0);
            setNotice(`Imported ${count} ${count === 1 ? "card" : "cards"}.`);
          }} />}
          {subjects.length > 0 && <button className={primary} onClick={() => open({ mode: "add" })}>
            <Plus size={16} />Add card
          </button>}
        </div>
      </div>
      {notice && <p role="status" className="text-sm text-muted">{notice}</p>}
      {!subjects.length ? <p className="text-sm text-muted">{standalone
        ? <Link href="/subjects" className="underline underline-offset-4">Create a subject</Link>
        : "Add a subject above"} to start your card library.</p> : <>
        <div className="flex flex-wrap gap-3">
          <select className={field + " max-w-full flex-1 sm:max-w-60"} aria-label="Filter by subject"
            value={selected} onChange={event => { setSelection(event.target.value); setPage(0); setNotice(""); }}>
            <option value="">All subjects</option>
            {subjects.map(subject => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
          </select>
          <label className="relative min-w-0 grow basis-52">
            <Search size={16} className="pointer-events-none absolute top-3.5 left-3 text-muted" />
            <input type="search" value={search} onChange={event => { setSearch(event.target.value); setPage(0); setNotice(""); }}
              aria-label="Search cards" placeholder="Search questions and answers" className={field + " w-full pl-9"} />
          </label>
        </div>
        {standalone && <section className="grid items-center gap-6 rounded-2xl border border-border bg-surface p-5 sm:grid-cols-[1fr_1.3fr] sm:p-6">
          <div className="space-y-4">
            <div>
              <h3 className="text-2xl font-semibold tracking-tight">{due.length} {due.length === 1 ? "card" : "cards"} due</h3>
              <p className="mt-1 text-sm text-muted">{due.length ? "Oldest due first" : upcoming.length ? "Next review · " + upcoming[0].item.due : "Nothing due today"}</p>
            </div>
            <ReviewSession cards={due} />
          </div>
          <div>
            <h3 className="text-sm font-medium">Next 7 days</h3>
            <ol className="mt-3 flex gap-2">{week.map(({ day, label, count }) =>
              <li key={day} className="flex min-w-0 flex-1 flex-col items-center gap-1 text-xs tabular-nums">
                <span>{count}</span>
                <div className="flex h-14 w-full max-w-8 items-end">
                  <span className={`motion-bar w-full rounded-t ${!count ? "bg-border" : day === today ? "bg-foreground" : "bg-secondary"}`}
                    style={{ height: count ? `max(3px, ${count / peak * 100}%)` : "2px" }} />
                </div>
                <time dateTime={day} title={day} className="text-muted">{day === today ? "Today" : label}</time>
              </li>)}</ol>
          </div>
        </section>}
        <div role="group" aria-label="Card status" className="flex flex-wrap gap-1 text-sm">
          {(["All", "Due", "Upcoming"] as const).map(label =>
            <button key={label} aria-pressed={filter === label} onClick={() => { setFilter(label); setPage(0); setNotice(""); }}
              className="rounded-lg px-3 py-2 text-muted hover:bg-primary/10 aria-pressed:bg-primary/15 aria-pressed:font-medium aria-pressed:text-foreground">
              {label} <span className="tabular-nums">{groups[label].length}</span>
            </button>)}
        </div>
        {visible.length ? <ul ref={listMotion} aria-label="Saved review items"
          className="motion-list grid gap-x-5 gap-y-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,15rem),1fr))]">
          {visible.slice(current * pageSize, (current + 1) * pageSize).map(card =>
            <LibraryCard key={card.key} card={card} today={today}>
              <button className={icon} aria-label={`Edit review: ${card.item.prompt}`} onClick={() => open({ mode: "edit", card })}><Pencil size={16} /></button>
              <button className={icon} aria-label={`Delete review: ${card.item.prompt}`} onClick={() => open({ mode: "delete", card })}><Trash2 size={16} /></button>
            </LibraryCard>)}
        </ul> : <p className="motion-enter rounded-2xl border border-border p-6 text-sm text-muted">
          {search ? "No matching cards." : filter === "Due" ? "No cards due today." :
            filter === "Upcoming" ? "No upcoming cards." : "No cards yet. Add your first question and answer."}
        </p>}
        {visible.length > pageSize && <nav aria-label="Card pages" className="flex items-center justify-center gap-4 text-sm">
          <button className={icon} disabled={!current} onClick={() => setPage(current - 1)}>Previous</button>
          <span>{current + 1} / {Math.ceil(visible.length / pageSize)}</span>
          <button className={icon} disabled={(current + 1) * pageSize >= visible.length} onClick={() => setPage(current + 1)}>Next</button>
        </nav>}
      </>}
      <dialog ref={dialog} aria-labelledby="card-editor-title" className={modal} onClose={() => setEditor(null)}>
        {editor && <form onSubmit={save} className="space-y-5">
          <div className="flex items-center justify-between">
            <h3 id="card-editor-title" className="text-xl font-medium">{editor.mode === "delete" ? "Delete card?" : editing ? "Edit card" : "Add card"}</h3>
            <button type="button" className={icon} aria-label="Close editor" onClick={() => dialog.current?.close()}><X size={18} /></button>
          </div>
          {editing ? <p className="wrap-anywhere text-sm text-muted">{editing.subjectName} · Due {editing.item.due}</p> :
            <label className="block text-sm font-medium">Subject
              <select name="subject" required defaultValue={selected || subjects[0]?.id} className={field + " mt-2 w-full"}>
                {subjects.map(subject => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
              </select>
            </label>}
          {editor.mode === "delete" ? <>
            <p className="max-h-48 overflow-auto whitespace-pre-wrap wrap-anywhere">{editor.card.item.prompt}</p>
            <p className="text-sm text-muted">This will remove the card and its review schedule.</p>
          </> : <>
            <label className="block rounded-2xl border border-border bg-surface p-4 text-sm font-medium shadow-sm">Front · Question
              <textarea autoFocus required name="prompt" rows={3} defaultValue={editing?.item.prompt} className="mt-2 block w-full resize-y border-t border-current/20 bg-transparent px-1 py-3 text-base font-normal" />
            </label>
            <label className="block rounded-2xl border border-border bg-foreground p-4 text-sm font-medium text-background shadow-sm">Back · Answer
              <textarea required name="answer" rows={4} defaultValue={editing?.item.answer} className="mt-2 block w-full resize-y border-t border-current/20 bg-transparent px-1 py-3 text-base font-normal" />
            </label>
          </>}
          {error && <p role="alert" className="form-error text-sm">{error}</p>}
          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => dialog.current?.close()} className="rounded-lg px-3 text-sm">Cancel</button>
            <button className={primary}>{editor.mode === "delete" ? "Delete card" : editing ? "Save changes" : "Add card"}</button>
          </div>
        </form>}
      </dialog>
    </section>
  );
}
