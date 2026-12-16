"use client";

import { listMotion } from "@/lib/list-motion";

import { SchedulePickers } from "./schedule-pickers";
import { useRouter } from "next/navigation";
import { useStudyLoopContext } from "../../focus/providers/study-loop-provider";
import { createHistoryStore } from "../../focus/storage/session-history";
import { describePhases, recommendPhases } from "../recommendation";
import Link from "next/link";
import { Pencil, Trash2 } from "lucide-react";
import { useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { localDay, subscribeDay } from "../../goals/daily-goal";
import { useSubjects } from "../../subjects/hooks/use-subjects";
import type { Subject } from "../../subjects/storage/subject-storage";
import { createPlanStore, removeSession, saveSession, type PlannedSession } from "../storage/plan-storage";

const serverDay = () => "";
const field = "mt-2 block w-full min-w-0 rounded-xl border border-border bg-surface px-3 py-2.5 text-sm";
const iconButton = "rounded-lg p-2.5 text-muted hover:bg-background hover:text-foreground";

function SessionForm({ subjects, day, editing, onFinish }: {
  subjects: Subject[];
  day: string;
  editing: PlannedSession | null;
  onFinish: () => void;
}) {
  const [error, setError] = useState<string | null>(null);

  const { settings } = useStudyLoopContext();
  const [minutes, setMinutes] = useState(String(editing?.minutes ?? settings.focusMinutes));
  const [useBreaks, setUseBreaks] = useState(editing ? !!editing.phases : true);
  const phases = editing?.phases && Number(minutes) === editing.minutes
    ? editing.phases : recommendPhases(Number(minutes), settings);
  const [selectedDay, setSelectedDay] = useState(editing?.day ?? day);
  const [selectedTime, setSelectedTime] = useState(editing?.time ?? "");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const message = saveSession({
      subjectId: String(fields.get("subject")), day: selectedDay,
      time: selectedTime, minutes: Number(minutes), phases: useBreaks ? phases : undefined,
    }, editing?.id);
    setError(message);
    if (!message) {
      form.reset();
      setSelectedDay(day);
      setSelectedTime("");
      setMinutes(String(settings.focusMinutes));
      setUseBreaks(true);
      onFinish();
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5 rounded-2xl border border-border bg-surface p-6">
      <h3 className="motion-enter text-xl font-medium tracking-tight">{editing ? "Edit session" : "Schedule a session"}</h3>
      <label className="block text-sm font-medium">Subject
        <select className={field} name="subject" required defaultValue={editing?.subjectId ?? ""}>
          <option value="">Choose a subject</option>
          {subjects.map(subject => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
        </select>
      </label>
      <div className="grid gap-4 sm:grid-cols-3">
        <SchedulePickers day={selectedDay} time={selectedTime} onDay={setSelectedDay} onTime={setSelectedTime} />
        <label className="min-w-0 text-sm font-medium">Duration (minutes)
          <input className={field} type="number" name="minutes" min="1" step="1" required value={minutes} onChange={event => setMinutes(event.target.value)} />
        </label>
      </div>
      {phases.length > 0 && <fieldset className="space-y-2 rounded-xl border border-border p-4 text-sm">
        <legend className="px-1 font-medium">Session structure</legend>
        <label className="flex items-center gap-2">
          <input type="checkbox" checked={useBreaks} onChange={event => setUseBreaks(event.target.checked)} />
          Use recommended focus and break intervals
        </label>
        <p aria-live="polite" className="text-muted"><span key={String(useBreaks)} className="motion-enter block">{useBreaks ? describePhases(phases) : `${minutes} min focus`}</span></p>
      </fieldset>}
      <div className="flex gap-3">
        <button className="rounded-xl bg-foreground px-4 py-2.5 text-sm font-medium text-background">{editing ? "Save changes" : "Schedule session"}</button>
        {editing && <button type="button" onClick={onFinish} className="rounded-lg px-3 text-sm">Cancel</button>}
      </div>
      {error && <p role="alert" className="text-sm form-error">{error}</p>}
    </form>
  );
}

export function StudyPlan({ todayOnly = false }: { todayOnly?: boolean }) {
  const [store] = useState(createPlanStore);
  const sessions = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  const router = useRouter();
  const timer = useStudyLoopContext();
  const [historyStore] = useState(createHistoryStore);
  const history = useSyncExternalStore(historyStore.subscribe, historyStore.getSnapshot, historyStore.getServerSnapshot);
  const completedIds = useMemo(() => new Set(history?.sessions.map(item => item.plannedSessionId)), [history]);
  const day = useSyncExternalStore(subscribeDay, localDay, serverDay);
  const subjects = useSubjects();
  const [editing, setEditing] = useState<PlannedSession | null>(null);
  const [error, setError] = useState<string | null>(null);
  const formArea = useRef<HTMLDivElement>(null);
  const visible = todayOnly ? sessions?.filter(session => session.day === day) : sessions;

  function startFocus(plan: PlannedSession, name: string) {
    if (timer.session?.plannedSessionId !== plan.id) {
      const inProgress = timer.state.status !== "idle" && timer.state.status !== "completed";
      if (inProgress && !window.confirm(`Replace your current timer with ${name} (${plan.minutes} min)? Unfinished time in the current phase will be discarded.`)) return;
      const message = timer.startPlanned(plan.id, { id: plan.subjectId, name }, plan.minutes, plan.phases);
      setError(message);
      if (message) return;
    }
    router.push("/focus");
  }

  function edit(session: PlannedSession) {
    setEditing(session);
    formArea.current?.querySelector("select")?.focus();
    formArea.current?.scrollIntoView({ block: "center" });
  }

  function remove(session: PlannedSession, name: string) {
    if (!window.confirm(`Remove the ${name} session on ${session.day} at ${session.time}?`)) return;
    const message = removeSession(session.id);
    setError(message);
    if (!message && editing?.id === session.id) setEditing(null);
  }

  return (
    <section className="space-y-5">
      {!todayOnly && subjects && day && (
        <div ref={formArea}>
          {subjects.length > 0 ? (
            <SessionForm key={editing?.id ?? "new"} subjects={subjects} day={day} editing={editing} onFinish={() => setEditing(null)} />
          ) : <p className="rounded-xl border border-border bg-surface p-5 text-sm">
            <Link href="/subjects" className="underline underline-offset-4">Add a subject</Link> to schedule your first session.
          </p>}
        </div>
      )}
      {!todayOnly && subjects === null && <p role="alert">Your subjects could not be read on this device.</p>}
      <div className="flex items-baseline justify-between gap-4">
        <h3 className="motion-enter text-xl font-medium tracking-tight">{todayOnly ? "Today’s plan" : "Scheduled sessions"}</h3>
        {todayOnly && <Link href="/planner" className="text-sm underline underline-offset-4">Open planner</Link>}
      </div>
      {error && <p role="alert" className="text-sm form-error">{error}</p>}
      {history === null && <p role="alert">Session completion history could not be read.</p>}
      {sessions === null ? <p role="alert">Your study plan could not be read on this device.</p>
        : !visible || !day ? <p role="status">Loading plan…</p>
        : visible.length === 0 ? <p className="rounded-xl border border-border bg-surface p-5 text-sm text-muted">
            {todayOnly ? "No sessions scheduled for today." : "No sessions scheduled yet."}
          </p>
        : <ol ref={listMotion} className="motion-list divide-y divide-border rounded-xl border border-border bg-surface">
            {visible.map(session => {
              const name = subjects?.find(subject => subject.id === session.subjectId)?.name ?? session.subjectName;
              const completed = completedIds.has(session.id);
              const active = timer.session?.plannedSessionId === session.id;
              return (
                <li key={session.id} className="flex flex-wrap items-center gap-3 px-5 py-4">
                  <time key={session.day + session.time} className="motion-swap rounded-lg bg-primary/20 px-3 py-2 text-sm tabular-nums" dateTime={`${session.day}T${session.time}`}>{session.time}</time>
                  <div className="min-w-0 flex-1">
                    <p className="wrap-anywhere font-medium">{name}</p>
                    <p className="text-xs text-muted">{!todayOnly && `${session.day} · `}{session.minutes} min</p>
                    {session.phases && session.phases.length > 1 && <details className="mt-1 text-xs text-muted"><summary className="cursor-pointer">Session structure</summary><p className="mt-1">{describePhases(session.phases)}</p></details>}
                  </div>
                  {completed && <span className="motion-enter text-sm font-medium">Completed</span>}
                  {todayOnly && !completed && <button type="button" disabled={!timer.isHydrated || !history}
                    onClick={() => startFocus(session, name)}
                    className="rounded-lg bg-foreground px-3 py-2 text-sm font-medium text-background disabled:opacity-50">
                    {active ? "Return to focus" : "Start focus"}
                  </button>}
                  {!todayOnly && <>
                    <button type="button" disabled={active || completed} aria-label={`Edit ${name} at ${session.time}`} className={iconButton} onClick={() => edit(session)}><Pencil size={16} /></button>
                    <button type="button" aria-label={`Remove ${name} at ${session.time}`} className={iconButton} onClick={() => remove(session, name)}><Trash2 size={16} /></button>
                  </>}
                </li>
              );
            })}
          </ol>}
    </section>
  );
}
