"use client";

import { useEffect, useState } from "react";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { emitTo, listen } from "@tauri-apps/api/event";
import { ArrowUpRight, Pause, Play, RotateCcw, X } from "lucide-react";
import { applyTheme } from "@/components/layout/use-appearance";
import type { LoopStatus } from "@/features/focus/engine";
import { formatDuration } from "@/lib/format-duration";

type View = {
  status: LoopStatus; remainingMs: number; duration: number; focus: boolean; action: string;
};

export default function FloatingTimer() {
  useEffect(() => {
    if (!isTauri()) return;
    let closed = false;
    let received = false;
    const listening = listen<string | null>("storage-theme", ({ payload }) => {
      received = true;
      if (!closed) applyTheme(payload);
    });
    void listening.then(async () => {
      const theme = await invoke<string | null>("storage_theme");
      if (!closed && !received) applyTheme(theme);
    }).catch(() => { /* Fall back to the system appearance. */ });
    return () => {
      closed = true;
      void listening.then(unlisten => unlisten());
    };
  }, []);
  const [view, setView] = useState<View | null>(null);
  useEffect(() => {
    if (!isTauri()) return;
    let closed = false;
    let received = false;
    const listening = listen<View>("timer-view", ({ payload }) => {
      received = true;
      if (!closed) setView(payload);
    });
    void listening.then(async () => {
      const current = await invoke<View | null>("timer_view");
      if (!closed && !received) setView(current);
    });
    return () => {
      closed = true;
      void listening.then(unlisten => unlisten());
    };
  }, []);

  if (!view) return <p className="m-auto text-sm text-muted">PLōS · Desktop timer</p>;
  const { status, action, remainingMs, duration } = view;
  const Icon = status === "running" ? Pause : status === "completed" ? RotateCcw : Play;
  const phase = view.focus ? "Focus" : "Break";
  return (
    <main data-tauri-drag-region className="flex h-screen select-none items-center gap-2 border border-border bg-surface px-4">
      <div data-tauri-drag-region className="min-w-0 flex-1 cursor-move">
        <p key={status} className="motion-enter pointer-events-none text-xs text-muted">
          {status === "completed" ? "Loop completed" : phase + (status === "paused" ? " · Paused" : status === "ready" ? " · Ready" : "")}
        </p>
        <p className="pointer-events-none text-2xl font-semibold tracking-tight tabular-nums">{formatDuration(remainingMs)}</p>
      </div>
      <button aria-label={action} title={action} className="rounded-full bg-foreground p-2.5 text-background"
        onClick={() => emitTo("main", "timer-control", status)}><Icon className="motion-swap" size={16} /></button>
      <button aria-label="Open PLōS" title="Open PLōS" className="rounded-lg p-1.5 hover:bg-primary/10"
        onClick={() => invoke("timer_window", { action: "main" })}><ArrowUpRight size={17} /></button>
      <button aria-label="Hide timer" title="Hide timer" className="rounded-lg p-1.5 hover:bg-primary/10"
        onClick={() => invoke("timer_window", { action: "hide" })}><X size={16} /></button>
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-border">
        <div className="motion-fill h-full bg-foreground" style={{ transform: `scaleX(${1 - remainingMs / duration})` }} />
      </div>
    </main>
  );
}
