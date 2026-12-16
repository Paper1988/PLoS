"use client";

import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

import { formatDuration } from "@/lib/format-duration";
import {
  useStudyLoopContext,
} from "../providers/study-loop-provider";

export function MiniTimer() {
  const loop = useStudyLoopContext();

  if (
    !loop.isHydrated ||
    loop.state.status === "idle" ||
    loop.isCompleted
  ) {
    return null;
  }

  const label = loop.isPaused
    ? "Paused"
    : loop.state.status === "ready"
      ? "Ready"
      : loop.currentPhase.type === "focus"
        ? "Focus"
        : "Rest";

  return (
    <Link
      href="/focus"
      className="motion-enter flex items-center gap-2 rounded-full bg-primary/20 px-3 py-1.5 text-xs transition-colors hover:bg-primary/30"
    >
      <span
        className={`size-2 rounded-full ${
          loop.isRunning ? "bg-primary" : "bg-muted"
        }`}
      />

      <span key={label} className="motion-swap text-muted">{label}</span>

      <span className="font-medium tabular-nums">
        {formatDuration(loop.remainingMs)}
      </span>

      <ArrowUpRight size={12} />
    </Link>
  );
}
