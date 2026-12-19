"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowDownToLine } from "lucide-react";
import { useStudyLoopContext } from "../focus/providers/study-loop-provider";
import { activeTimer, updates } from "./updates";
import { version } from "../../package.json";

function useUpdates() {
  return useSyncExternalStore(updates.subscribe, updates.getSnapshot, updates.getServerSnapshot);
}

export function UpdateHint({ compact }: { compact: boolean }) {
  const { phase, version } = useUpdates();
  if (phase !== "ready" && phase !== "available") return null;
  const label = phase === "ready" ? "Update ready" : "Update available";
  return <Link href="/settings#updates" title={label} aria-label={label}
    className={`motion-enter mb-2 flex items-center gap-3 rounded-xl border border-border py-2.5 text-sm font-medium hover:bg-surface ${compact ? "justify-center" : "px-3"}`}>
    <ArrowDownToLine size={18} strokeWidth={1.75} />
    {!compact && <span>{label}<span className="block text-xs text-muted">PLōS v{version}</span></span>}
  </Link>;
}

const options = [
  ["check", "Automatically check for updates"],
  ["download", "Download updates automatically"],
  ["onQuit", "Install downloaded updates when quitting"],
] as const;

export function UpdatePanel() {
  const { state, desktop } = useStudyLoopContext();
  const { phase, preferences, version: next, checked, notes, error } = useUpdates();
  if (!desktop || !/Mac/.test(navigator.platform)) return null;
  const blocked = activeTimer(state.status);
  const ready = phase === "ready";
  const available = phase === "available";
  const busy = ["checking", "downloading", "installing"].includes(phase);
  const message = {
    idle: "Check for a newer version.", checking: "Checking for updates…",
    current: "You’re up to date.", available: `Version ${next} is available.`,
    downloading: `Downloading and verifying v${next}…`,
    ready: blocked ? "Finish or reset your timer before updating." : `Version ${next} is ready to install.`,
    installing: "Backing up your workspace and installing…", error: error ?? "Update check failed.",
  }[phase];
  return <section id="updates" className="scroll-mt-6 space-y-5 rounded-2xl border border-border bg-surface p-6">
    <h3 className="text-xl font-medium">Updates</h3>
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <p className="text-sm font-medium">PLōS v{version}</p>
        <p role="status" className="mt-1 text-sm text-muted">{message}</p>
      </div>
      <button disabled={busy || (ready && blocked)}
        onClick={() => void (ready ? updates.install(true) : available ? updates.download() : updates.check())}
        className="rounded-xl bg-foreground px-4 py-2.5 text-sm font-medium text-background disabled:opacity-50">
        {ready ? "Restart to update" : available ? "Download update" : "Check for updates"}
      </button>
    </div>
    {error && phase !== "error" && <p role="alert" className="text-sm form-error">{error}</p>}
    {next && notes && <details className="text-sm">
      <summary className="cursor-pointer">What’s new in v{next}</summary>
      <p className="mt-2 whitespace-pre-wrap break-words text-muted">{notes}</p>
    </details>}
    <div className="space-y-4 border-t border-border pt-5">
      {options.map(([key, label]) => <label key={key} className="flex items-center justify-between gap-3 text-sm font-medium">
        {label}
        <input type="checkbox" checked={preferences[key]} onChange={() => updates.toggle(key)} />
      </label>)}
    </div>
    <p className="text-sm text-muted">Updates wait while your timer is running or paused.
      {checked && <> Last checked {new Date(checked).toLocaleString()}.</>}</p>
  </section>;
}
