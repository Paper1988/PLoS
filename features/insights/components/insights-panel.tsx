"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { createHistoryStore } from "../../focus/storage/session-history";
import { localDay, subscribeDay } from "../../goals/daily-goal";
import { formatFocusTime } from "../../goals/summary/today-summary";
import { focusInsights, type Period } from "../focus-insights";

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
  const end = endDate || today;
  const summary = useMemo(() => history && end ? focusInsights(history.sessions, end, period) : null,
    [history, end, period]);

  if (history === null) return <p role="alert">Your session history could not be read on this device.</p>;
  if (!summary) return <p role="status">Loading insights…</p>;
  const peak = Math.max(1, ...summary.days.map(day => day.duration));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-4 text-sm">
        <div role="group" aria-label="Date range" className="inline-flex rounded-xl border border-border bg-surface p-1">
          {([7, 30] as const).map(days => (
            <button key={days} type="button" aria-pressed={period === days} onClick={() => setPeriod(days)}
              className={`rounded-lg px-4 py-2 font-medium ${period === days ? "bg-primary/30" : "text-muted hover:bg-background"}`}>
              {days} days
            </button>
          ))}
        </div>
        <label className="flex items-center gap-2">Ending on
          <input type="date" value={end} max={today} onChange={event => {
            if (event.target.validity.valid) setEndDate(event.target.value === today ? "" : event.target.value);
          }} className="rounded-lg border border-border bg-surface px-3 py-2" />
        </label>
      </div>
      <section aria-labelledby="daily-focus" className={card}>
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h3 id="daily-focus" className="text-xl font-medium tracking-tight">Focus time by day</h3>
          <p className="text-sm text-muted">Total <strong className="ml-1 text-lg font-semibold text-foreground">{formatFocusTime(summary.total)}</strong></p>
        </div>
        <div aria-hidden="true">
          {summary.total > 0 && <p className="mb-1 border-b border-border pb-1 text-xs text-muted">{formatFocusTime(peak)}</p>}
          <div className="flex h-36 items-end gap-1 border-b border-border sm:gap-2">
            {summary.days.map(({ day, duration }) => (
              <div key={day} title={`${day} · ${formatFocusTime(duration)}`}
                className="flex h-full min-w-0 flex-1 items-end justify-center">
                <div style={{ height: duration ? `max(2px, ${duration / peak * 100}%)` : "0" }}
                  className="w-full max-w-14 rounded-t bg-primary" />
              </div>
            ))}
          </div>
          <div className="mt-2 flex justify-between text-xs text-muted">
            <span>{shortDate(summary.days[0].day)}</span><span>{shortDate(end)}</span>
          </div>
        </div>
        <details>
          <summary className="cursor-pointer text-sm font-medium">Daily totals</summary>
          <table className="mt-3 w-full text-sm">
            <thead className="text-muted"><tr><th scope="col" className="text-left">Date</th><th scope="col" className="text-right">Focus time</th></tr></thead>
            <tbody>{summary.days.map(({ day, duration }) => (
              <tr key={day} className="border-t border-border"><td className="py-2">{day}</td>
                <td className="text-right tabular-nums">{formatFocusTime(duration)}</td></tr>
            ))}</tbody>
          </table>
        </details>
      </section>
      <section aria-labelledby="subject-focus" className={card}>
        <h3 id="subject-focus" className="text-xl font-medium tracking-tight">Focus time by subject</h3>
        {summary.subjects.length === 0 ? <p className="text-sm text-muted">No focus sessions completed in this period.</p>
          : <ul className="space-y-4">{summary.subjects.map(({ id, name, duration }) => (
              <li key={JSON.stringify(id)}>
                <div className="mb-2 flex items-baseline justify-between gap-4 text-sm">
                  <span className="wrap-anywhere font-medium">{name}</span>
                  <span className="shrink-0 tabular-nums">{formatFocusTime(duration)}</span>
                </div>
                <div aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-background">
                  <div style={{ width: `${duration / summary.total * 100}%` }} className="h-full rounded-full bg-secondary" />
                </div>
              </li>
            ))}</ul>}
      </section>
    </div>
  );
}
