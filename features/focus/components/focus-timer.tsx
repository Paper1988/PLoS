"use client";

import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import Link from "next/link";
import { PictureInPicture2, Pause, Play, RotateCcw } from "lucide-react";

import {
  useStudyLoopContext,
} from "../providers/study-loop-provider";
import { TimerRing } from "./timer-ring";
import { LoopProgress } from "./loop-progress";

export function FocusTimer() {

  const loop = useStudyLoopContext();
  const { subjects, selected, setSubjectId } = loop;
  const [windowError, setWindowError] = useState(false);

  const {
    state,
    currentPhase,
    remainingMs,
    progress,
    isRunning,
    isPaused,
    isCompleted,
  } = loop;

  const focusCount = state.phases.filter(
    (phase) => phase.type === "focus",
  ).length;

  const currentFocus = state.phases
    .slice(0, state.phaseIndex + 1)
    .filter((phase) => phase.type === "focus").length;

  const label = isCompleted
    ? "Loop completed"
    : currentPhase.type === "focus"
      ? `Focus ${currentFocus} / ${focusCount}`
      : "Rest session";

  function handlePrimaryAction() {
    if (isCompleted) {
      loop.reset();
    } else if (isRunning) {
      loop.pause();
    } else if (isPaused) {
      loop.resume();
    } else {
      loop.start(selected ? { id: selected.id, name: selected.name } : null);
    }
  }

  const buttonLabel = isCompleted
    ? "New loop"
    : isRunning
      ? "Pause"
      : isPaused
        ? "Resume"
        : state.status === "ready"
          ? "Next session"
          : "Start focus";

  return (
    <section className="mx-auto w-full max-w-lg rounded-2xl border border-border bg-surface p-8">
      <div className="mb-6 text-center">
        <p className="text-xs uppercase tracking-widest text-muted">
          Study loop
        </p>

        <h2 key={label} className="motion-enter mt-2 text-xl font-medium tracking-tight">
          {isCompleted
            ? "Well done."
            : currentPhase.type === "focus"
              ? "One thing at a time."
              : "Books closed. Mind at rest."}
        </h2>
      </div>

      {currentPhase.type === "focus" && !isCompleted && (
        <div className="mb-6 space-y-2">
          {isRunning || isPaused || loop.session?.plannedSessionId ? (
            <p className="text-center text-sm text-muted">Subject · {loop.session?.subject?.name ?? "No subject"}</p>
          ) : (
            <>
              <label htmlFor="focus-subject" className="block text-sm font-medium">Subject</label>
              <select id="focus-subject" value={selected?.id ?? ""} disabled={!subjects}
                onChange={event => setSubjectId(event.target.value)}
                className="w-full rounded-xl border border-border bg-surface px-3 py-2 text-sm">
                <option value="">No subject</option>
                {subjects?.map(subject => <option key={subject.id} value={subject.id}>{subject.name}</option>)}
              </select>
              {subjects?.length === 0 && <Link href="/subjects" className="text-xs text-muted underline">Add a subject</Link>}
              {subjects === null && <p role="alert" className="text-sm text-muted">Your subjects could not be read.</p>}
            </>
          )}
        </div>
      )}

      <TimerRing
        remainingMs={remainingMs}
        progress={progress}
        label={label}
        variant={currentPhase.type}
      />

      <div className="mt-8">
        <LoopProgress
          phases={state.phases}
          currentIndex={state.phaseIndex}
          progress={progress}
          running={isRunning}
          completed={isCompleted}
          enabled={loop.isHydrated}
          onSelect={loop.selectPhase}
        />
      </div>

      <div className="mt-8 flex gap-3">
        <button
          type="button"
		  onClick={handlePrimaryAction}
		  disabled={!loop.isHydrated}
          className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-foreground px-5 py-3 text-sm font-medium text-background transition-opacity hover:opacity-85"
        >
          <span key={buttonLabel} className="motion-swap inline-flex items-center gap-2">
            {isRunning ? <Pause size={16} /> : <Play size={16} />}
            {buttonLabel}
          </span>
        </button>

        <button
          type="button"
		  onClick={loop.reset}
		  disabled={!loop.isHydrated}
          aria-label="Reset study loop"
          className="flex items-center justify-center rounded-xl border border-border px-4 transition-colors hover:bg-background"
        >
          <RotateCcw size={17} />
        </button>
		  </div>

		  {loop.storageError && (
  <p role="alert" className="mt-4 text-sm form-error">
    Your progress could not be saved locally.
  </p>
				)}

      {loop.desktop && (
        <button type="button" className="mx-auto mt-4 flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-muted hover:text-foreground"
          onClick={() => {
            setWindowError(false);
            void invoke("timer_window", { action: "show" }).catch(() => setWindowError(true));
          }}>
          <PictureInPicture2 size={16} /> Floating timer
        </button>
      )}
      {windowError && <p role="alert" className="text-sm form-error">Could not open the floating timer.</p>}
      <p className="mt-6 text-center text-xs tracking-wide text-muted">
        Focus · Rest · Repeat
      </p>
    </section>
  );
}
