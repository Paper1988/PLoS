"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore, type FormEvent } from "react";
import { useSubjects } from "../../subjects/hooks/use-subjects";
import { changeSubject, type Subject } from "../../subjects/storage/subject-storage";
import { localDay, subscribeDay } from "../daily-goal";

import { createHistoryStore } from "../../focus/storage/session-history";
import { formatFocusTime, goalMinutes, summarizeDay } from "../summary/today-summary";

const serverDay = () => "";
function GoalRow({ subject, target, day, trackedMinutes }: {
  subject: Subject; target: number; day: string; trackedMinutes: number;
}) {
  const minutes = goalMinutes(subject, day, trackedMinutes);
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft === null) return;
    const message = changeSubject({ type: "progress", id: subject.id, day, minutes: Number(draft), trackedMinutes });
    setError(message);
    if (!message) setDraft(null);
  }

  return (
    <li className="space-y-3 px-5 py-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="wrap-anywhere font-medium">{subject.name}</h4>
        <span className="text-sm text-muted" aria-live="polite">
          {minutes >= target && "Complete · "}{minutes} / {target} min
        </span>
      </div>
      <progress aria-label={`${subject.name} daily progress`} max={target} value={Math.min(minutes, target)}
        className="sr-only" />
      <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-border">
        <div className="motion-fill h-full rounded-full bg-primary"
          style={{ transform: `scaleX(${Math.min(1, minutes / target)})` }} />
      </div>
      <form onSubmit={save} className="flex flex-wrap items-center gap-3 text-sm">
        <label htmlFor={`minutes-${subject.id}`}>Minutes studied today</label>
        <input id={`minutes-${subject.id}`} type="number" min="0" step="1" required
          value={draft ?? minutes} onChange={event => setDraft(event.target.value)}
          className="w-24 rounded-lg border border-border px-3 py-2" />
        <button disabled={draft === null} className="rounded-lg bg-foreground px-4 py-2 text-background disabled:opacity-50">Save</button>
        {error && <p role="alert" className="form-error">{error}</p>}
      </form>
    </li>
  );
}

export function TodayProgress() {
  const subjects = useSubjects();
  const day = useSyncExternalStore(subscribeDay, localDay, serverDay);
  const [store] = useState(createHistoryStore);
  const history = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  const summary = useMemo(() => history && day ? summarizeDay(history, day) : null, [history, day]);
  const goals = subjects && summary ? subjects.flatMap(subject => {
    if (!subject.targetMinutes) return [];
    const trackedMinutes = Math.floor((summary.subjectMs.get(subject.id) ?? 0) / 60_000);
    return [{ subject, target: subject.targetMinutes, trackedMinutes }];
  }) : undefined;
  const completed = goals?.filter(({ subject, target, trackedMinutes }) =>
    goalMinutes(subject, day, trackedMinutes) >= target).length;

  return (
    <>
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[
          { label: "Focus time", value: summary ? formatFocusTime(summary.focusMs) : "—" },
          { label: "Completed loops", value: summary ? String(summary.completedLoops) : "—" },
          { label: "Goals", value: goals && day ? `${completed}/${goals.length}` : "—" },
        ].map(({ label, value }) => (
          <div key={label} className="rounded-xl border border-border bg-surface p-5">
            <p className="text-sm text-muted">{label}</p>
            <p key={value} className="motion-enter mt-2 text-3xl font-semibold tabular-nums tracking-tight">{value}</p>
          </div>
        ))}
      </section>
      {history === null && <p role="alert">Your saved study history could not be read on this device.</p>}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between gap-4">
          <h3 className="text-xl font-medium tracking-tight">Daily goals</h3>
          <Link href="/subjects" className="text-sm underline underline-offset-4">Manage targets</Link>
        </div>
        {subjects === null ? <p role="alert">Your saved goals could not be read on this device.</p>
          : history === null ? null
          : !goals || !day ? <p role="status">Loading goals…</p>
          : goals.length === 0 ? <p className="rounded-xl border border-border bg-surface p-5 text-sm text-muted">Set a daily target in Subjects to track it here.</p>
          : <ul className="divide-y divide-border rounded-xl border border-border bg-surface">
              {goals.map(({ subject, target, trackedMinutes }) => (
                <GoalRow key={`${day}-${subject.id}`} subject={subject} target={target} day={day} trackedMinutes={trackedMinutes} />
              ))}
            </ul>}
      </section>
    </>
  );
}
