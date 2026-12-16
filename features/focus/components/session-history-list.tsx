"use client";

import { useState, useSyncExternalStore } from "react";
import { formatDuration } from "@/lib/format-duration";
import { createHistoryStore } from "../storage/session-history";

const PAGE_SIZE = 30;

export function SessionHistoryList() {
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [store] = useState(createHistoryStore);
  const history = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);

  return (
    <section aria-labelledby="session-history-title" className="mx-auto w-full max-w-lg space-y-4">
      <h2 id="session-history-title" className="text-xl font-medium tracking-tight">Session history</h2>
      <div className="rounded-2xl border border-border bg-surface">
        {history === undefined ? <p role="status" className="p-5 text-sm text-muted">Loading sessions…</p>
          : history === null ? <p role="alert" className="p-5 text-sm">Your session history could not be read.</p>
          : history.sessions.length === 0 ? <p className="p-5 text-sm text-muted">Completed focus sessions will appear here.</p>
          : <ol className="motion-list divide-y divide-border">
              {history.sessions.slice(0, limit).map(session => (
                <li key={session.id} className="flex items-center justify-between gap-4 px-5 py-4">
                  <div className="min-w-0">
                    <p className="wrap-anywhere font-medium">{session.subject?.name ?? "No subject"}</p>
                    <time dateTime={new Date(session.completedAt).toISOString()} className="text-xs text-muted">
                      {new Date(session.completedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}
                    </time>
                  </div>
                  <span aria-label="Focus duration" className="tabular-nums text-sm">{formatDuration(session.duration)}</span>
                </li>
              ))}
            </ol>}
        {history && history.sessions.length > limit && (
          <button type="button" onClick={() => setLimit(count => count + PAGE_SIZE)}
            className="w-full border-t border-border py-3 text-sm font-medium hover:bg-background">
            Show more sessions ({history.sessions.length - limit} remaining)
          </button>
        )}
      </div>
    </section>
  );
}
