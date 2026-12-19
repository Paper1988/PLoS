"use client";

import { useEffect, useState, type FormEvent } from "react";
import { UpdatePanel } from "@/features/desktop/update-panel";
import { BackupPanel } from "@/features/backup/backup-panel";
import { flushStorage } from "@/lib/storage";
import { useStudyLoopContext } from "@/features/focus/providers/study-loop-provider";
import { MAX_MINUTES, MAX_SESSIONS } from "@/features/focus/storage/timer-settings";

const savedDuration = 2500;

const alerts = [
  ["timerNotifications", "When focus or break time ends"],
  ["planNotifications", "5 minutes before a planned session"],
  ["reviewNotifications", "Daily review reminder from 9 AM"],
] as const;

const fields = [
  { key: "focusMinutes", label: "Focus duration (minutes)", max: MAX_MINUTES },
  { key: "breakMinutes", label: "Break duration (minutes)", max: MAX_MINUTES },
  { key: "repetitions", label: "Focus sessions per loop", max: MAX_SESSIONS },
] as const;

export default function SettingsPage() {
  const loop = useStudyLoopContext();
  const [feedback, setFeedback] = useState<{ id: number; message: string; error: boolean } | null>(null);

  useEffect(() => {
    if (!feedback || feedback.error) return;
    const timeout = window.setTimeout(() => setFeedback(null), savedDuration);
    return () => window.clearTimeout(timeout);
  }, [feedback]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const error = loop.updateSettings({
      ...loop.settings,
      autoAdvance: data.has("autoAdvance"),
      focusMinutes: Number(data.get("focusMinutes")), breakMinutes: Number(data.get("breakMinutes")),
      repetitions: Number(data.get("repetitions")), sound: data.has("sound"),
      ...(loop.desktop && Object.fromEntries(alerts.map(([key]) => [key, data.has(key)]))),
    });
    try {
      if (!error) await flushStorage();
      setFeedback(previous => ({
        id: (previous?.id ?? 0) + 1, message: error ?? "Settings saved.", error: !!error,
      }));
    } catch {
      setFeedback({ id: 0, message: "Settings could not be saved. Retry the pending changes.", error: true });
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <h2 className="text-3xl font-semibold tracking-tight">Settings</h2>
      {loop.isHydrated ? (
        <form onSubmit={save} onChange={() => setFeedback(null)} className="space-y-6 rounded-2xl border border-border bg-surface p-6">
          <fieldset className="space-y-4">
            <legend className="text-xl font-medium">Timer</legend>
            <p className="text-sm text-muted">Duration and session count apply to the next new loop.</p>
            {fields.map(({ key, label, max }) => (
              <label key={key} className="flex flex-wrap items-center justify-between gap-3 text-sm font-medium">
                {label}
                <input name={key} type="number" min={1} max={max} step={1} required defaultValue={loop.settings[key]}
                  className="w-24 rounded-lg border border-border bg-surface px-3 py-2 tabular-nums" />
              </label>
            ))}
          </fieldset>
          <label className="flex items-center justify-between gap-3 border-t border-border pt-5 text-sm font-medium">
            <span>
              Automatically start the next session
              <span className="mt-1 block font-normal text-muted">
                Alternate between focus and breaks until the loop ends.
              </span>
            </span>
            <input type="checkbox" name="autoAdvance" defaultChecked={loop.settings.autoAdvance ?? false} />
          </label>
          <label className="flex items-center justify-between gap-3 text-sm font-medium">
            Play a sound when a focus session ends
            <input type="checkbox" name="sound" defaultChecked={loop.settings.sound} />
          </label>
          {loop.desktop && (
            <fieldset className="space-y-4">
              <legend className="text-xl font-medium">Desktop notifications</legend>
              {alerts.map(([key, label]) => (
                <label key={key} className="flex items-center justify-between gap-3 text-sm font-medium">
                  {label}
                  <input type="checkbox" name={key} defaultChecked={loop.settings[key] ?? (key === "timerNotifications")} />
                </label>
              ))}
              <p className="text-sm text-muted">
                Closing the window keeps PLōS running. Use the menu bar to reopen or quit.
                Allow notifications in System Settings to receive alerts.
              </p>
            </fieldset>
          )}
          <div className="flex flex-wrap items-center gap-4">
            <button className="rounded-xl bg-foreground px-4 py-2.5 text-sm font-medium text-background">Save settings</button>
            {feedback && (feedback.error ? (
              <p role="alert" className="text-sm form-error">{feedback.message}</p>
            ) : (
              <p key={feedback.id} role="status" className="motion-saved text-sm text-muted"
                style={{ animationDuration: `${savedDuration}ms` }}>
                {feedback.message}
              </p>
            ))}
          </div>
        </form>
      ) : <p role="status">Loading timer settings…</p>}
      <UpdatePanel />
      <BackupPanel />
    </div>
  );
}
