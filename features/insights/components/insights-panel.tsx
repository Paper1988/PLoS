"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { createHistoryStore } from "../../focus/storage/session-history";
import { localDay, subscribeDay } from "../../goals/daily-goal";
import { formatFocusTime } from "../../goals/summary/today-summary";
import { focusInsights, type Period } from "../../analytics/focus-insights";

const serverDay = () => "";
const card = "space-y-5 rounded-2xl border border-border bg-surface p-5 sm:p-6";

function shortDate(day: string) {
  return new Date(day + "T12:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function InsightsPanel() {
  const [store] = useState(createHistoryStore);
  const history = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  const today = useSyncExternalStore(subscribeDay, localDay, serverDay);
  const [period, setPeriod] = useState<Period>(7);
  const [endDate, setEndDate] = useState("");
  const [selectedDay, setSelectedDay] = useState("");
  const end = endDate || today;
  const summary = useMemo(() => history && end ? focusInsights(history.sessions, end, period, history.loopEnds) : null,
    [history, end, period]);

  if (history === null) return <p role="alert">Your session history could not be read on this device.</p>;
  if (!summary) return <p role="status">Loading insights…</p>;
  const selected = summary.days.find(day => day.day === selectedDay);
  const breakdown = selected ?? summary;
  const subjectTotal = selected ? selected.duration : summary.total;
  const difference = summary.total - summary.previousTotal;
  const peak = Math.max(1, ...summary.days.map(day => day.duration));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <div role="group" aria-label="Date range" className="inline-flex rounded-xl border border-border bg-surface p-1">
          {([7, 30] as const).map(days => (
            <button key={days} type="button" aria-pressed={period === days} onClick={() => { setPeriod(days); setSelectedDay(""); }}
              className={`rounded-lg px-4 py-2 font-medium ${period === days ? "bg-foreground text-background" : "text-muted hover:bg-background"}`}>
              {days} days
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2">Ending on
          <input type="date" value={end} max={today} onChange={event => {
            if (event.target.validity.valid) {
              setEndDate(event.target.value === today ? "" : event.target.value);
              setSelectedDay("");
            }
          }} className="rounded-lg border border-border bg-surface px-3 py-2" />
        </label>
        {endDate && <button className="font-medium underline underline-offset-4"
          onClick={() => { setEndDate(""); setSelectedDay(""); }}>Today</button>}
      </div>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Focus time", formatFocusTime(summary.total)],
          ["Focus sessions", summary.sessions],
          ["Completed loops", summary.completedLoops],
          ["Active days", summary.activeDays + " / " + period],
        ].map(([label, value]) => (
          <div key={label} className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
            <dt className="text-sm text-muted">{label}</dt>
            <dd key={value} className="motion-enter mt-2 text-2xl font-semibold tracking-tight tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <section aria-labelledby="daily-focus" className={card}>
        <div className="space-y-1">
          <h3 id="daily-focus" className="text-xl font-medium tracking-tight">Focus time by day</h3>
          <p className="text-sm text-muted">
            {difference === 0 ? "No change from" :
              `${formatFocusTime(Math.abs(difference))} ${difference > 0 ? "more" : "less"} than`} the previous {period} days
            {" ("}{formatFocusTime(summary.previousTotal)}).
          </p>
        </div>
        <div>
          {summary.total > 0 && <p className="mb-1 border-b border-border pb-1 text-xs text-muted">{formatFocusTime(peak)}</p>}
          <div role="group" aria-label="Choose a day to see its subjects" className="flex h-36 items-end border-b border-border">
            {summary.days.map(({ day, duration }) => (
              <button key={day} type="button" aria-pressed={day === selectedDay}
                aria-label={`${day} · ${formatFocusTime(duration)}`} title={`${day} · ${formatFocusTime(duration)}`}
                onClick={() => setSelectedDay(day === selectedDay ? "" : day)}
                className="flex h-full min-w-0 flex-1 items-end justify-center rounded-t hover:bg-primary/10 aria-pressed:bg-primary/15">
                <span style={{ height: duration ? `max(2px, ${duration / peak * 100}%)` : "2px" }}
                  className={`motion-bar w-3/4 max-w-14 rounded-t ${!duration ? "bg-border" : selected && selected.day !== day ? "bg-secondary" : "bg-primary"}`} />
              </button>
            ))}
          </div>
          <div className="mt-2 flex justify-between text-xs text-muted">
            <span>{shortDate(summary.days[0].day)}</span><span>{shortDate(end)}</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted" aria-live="polite">
          {selected ? <>
            <span key={selected.day} className="motion-enter">{shortDate(selected.day)} · {formatFocusTime(selected.duration)} · {selected.sessions} {selected.sessions === 1 ? "session" : "sessions"}</span>
            <button className="font-medium text-foreground underline underline-offset-4" onClick={() => setSelectedDay("")}>Show all days</button>
          </> : <span>Select a day to see its subject breakdown.</span>}
        </div>
        <details>
          <summary className="cursor-pointer text-sm font-medium">Daily totals</summary>
          <table className="mt-3 w-full text-sm">
            <thead className="text-muted"><tr><th scope="col" className="text-left">Date</th><th scope="col" className="text-right">Focus time</th></tr></thead>
            <tbody>{summary.days.map(({ day, duration }) => (
              <tr key={day} className="border-t border-border"><td className="py-2">
                  <button className="underline underline-offset-4" onClick={() => setSelectedDay(day)}>{day}</button>
                </td>
                <td className="text-right tabular-nums">{formatFocusTime(duration)}</td></tr>
            ))}</tbody>
          </table>
        </details>
      </section>
      <section aria-labelledby="subject-focus" className={card}>
        <h3 id="subject-focus" className="text-xl font-medium tracking-tight">Focus time by subject{selected && ` · ${shortDate(selected.day)}`}</h3>
        {breakdown.subjects.length === 0 ? <p className="text-sm text-muted">No focus sessions completed {selected ? "on this day" : "in this period"}.</p>
          : <ul className="space-y-4">{breakdown.subjects.map(({ id, name, duration }) => (
              <li key={JSON.stringify(id)}>
                <div className="mb-2 flex items-baseline justify-between gap-4 text-sm">
                  <span className="wrap-anywhere font-medium">{name}</span>
                  <span className="shrink-0 tabular-nums"><span className="mr-3 text-muted">{Math.round(duration / subjectTotal * 100)}%</span>{formatFocusTime(duration)}</span>
                </div>
                <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-background">
                  <div style={{ transform: `scaleX(${duration / subjectTotal})` }} className="motion-fill h-full rounded-full bg-secondary" />
                </div>
              </li>
            ))}</ul>}
      </section>
    </div>
  );
}
