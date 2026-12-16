"use client";

import { CalendarDays, ChevronLeft, ChevronRight, Clock, X } from "lucide-react";
import { useId, useRef, useState } from "react";
import { localDay } from "../../goals/daily-goal";

const field = "mt-2 flex w-full items-center justify-between gap-2 rounded-xl border border-border bg-surface px-3 py-2.5 text-sm";
const iconButton = "rounded-lg p-2 hover:bg-background focus-visible:outline-2";
const pad = (n: number) => String(n).padStart(2, "0");

export function SchedulePickers({ day, time, onDay, onTime }: {
  day: string; time: string; onDay: (day: string) => void; onTime: (time: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const [mode, setMode] = useState<"date" | "time">("date");
  const [month, setMonth] = useState(() => new Date(day + "T12:00:00"));
  const [clock, setClock] = useState("09:00");

  function open(next: typeof mode) {
    setMode(next);
    setMonth(new Date(day + "T12:00:00"));
    setClock(time || "09:00");
    dialog.current?.showModal();
  }

  const year = month.getFullYear();
  const m = month.getMonth();
  const firstWeekday = new Date(year, m, 1).getDay();
  const count = new Date(year, m + 1, 0).getDate();
  const [hour, minute] = clock.split(":");

  return (
    <>
      <div className="min-w-0 text-sm font-medium">Date
        <button type="button" aria-label={`Choose date: ${day}`} aria-haspopup="dialog" className={field} onClick={() => open("date")}>
          {day}<CalendarDays size={16} aria-hidden="true" />
        </button>
      </div>
      <div className="min-w-0 text-sm font-medium">Start time
        <button type="button" aria-label={`Choose start time: ${time || "not set"}`} aria-haspopup="dialog" className={field} onClick={() => open("time")}>
          {time || "Choose time"}<Clock size={16} aria-hidden="true" />
        </button>
      </div>
      <dialog ref={dialog} aria-labelledby={title} onClick={event => {
        if (event.target === dialog.current) {
          const rect = dialog.current.getBoundingClientRect();
          if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.current.close();
        }
      }} className="fixed inset-0 m-auto w-80 max-w-[calc(100vw-2rem)] rounded-2xl border border-border bg-surface p-5 text-foreground shadow-xl backdrop:bg-black/40">
        <div className="mb-3 flex items-center justify-between">
          <h4 id={title} className="font-medium">{mode === "date" ? "Choose date" : "Choose start time"}</h4>
          <button type="button" aria-label="Close picker" onClick={() => dialog.current?.close()} className={iconButton}><X size={16} /></button>
        </div>
        {mode === "date" ? <>
          <div className="mb-2 flex items-center justify-between">
            <button type="button" aria-label="Previous month" className={iconButton} onClick={() => setMonth(new Date(year, m - 1, 1))}><ChevronLeft size={16} /></button>
            <span aria-live="polite" className="text-sm font-medium"><span key={year * 12 + m} className="motion-enter block">{month.toLocaleDateString("en", { month: "long", year: "numeric" })}</span></span>
            <button type="button" aria-label="Next month" className={iconButton} onClick={() => setMonth(new Date(year, m + 1, 1))}><ChevronRight size={16} /></button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-sm">
            {["Su","Mo","Tu","We","Th","Fr","Sa"].map(d => <span key={d} className="py-1 text-xs text-muted">{d}</span>)}
            {Array.from({ length: count }, (_, i) => {
              const date = localDay(new Date(year, m, i + 1, 12));
              return <button key={date} type="button" aria-label={date} aria-pressed={date === day}
                style={i === 0 ? { gridColumnStart: firstWeekday + 1 } : undefined}
                className={`aspect-square rounded-lg tabular-nums ${date === day ? "bg-foreground text-background" : "hover:bg-primary/15"}`}
                onClick={() => { onDay(date); dialog.current?.close(); }}>{i + 1}</button>;
            })}
          </div>
        </> : <>
          <div className="grid grid-cols-2 gap-3">
            {(["Hour", "Minute"] as const).map(label => {
              const hours = label === "Hour";
              const selected = hours ? hour : minute;
              return <div key={label}>
                <p className="mb-2 text-xs text-muted">{label}</p>
                <div role="group" aria-label={label} className="grid max-h-44 gap-1 overflow-y-auto rounded-lg border border-border p-1"
                  ref={node => { node?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: "nearest" }); }}>
                  {Array.from({ length: hours ? 24 : 60 }, (_, i) => pad(i)).map(value => (
                    <button key={value} type="button" aria-pressed={value === selected} tabIndex={value === selected ? 0 : -1}
                      onKeyDown={event => {
                        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
                        event.preventDefault();
                        const next = event.key === "ArrowDown" ? event.currentTarget.nextElementSibling : event.currentTarget.previousElementSibling;
                        if (next instanceof HTMLButtonElement) { next.focus(); next.click(); }
                      }}
                      onClick={() => setClock(hours ? `${value}:${minute}` : `${hour}:${value}`)}
                      className={`rounded-md py-1.5 text-sm tabular-nums ${value === selected ? "bg-foreground text-background" : "hover:bg-primary/15"}`}>{value}</button>
                  ))}
                </div>
              </div>;
            })}
          </div>
          <button type="button" className="mt-4 w-full rounded-xl bg-foreground py-2.5 text-sm font-medium text-background"
            onClick={() => { onTime(clock); dialog.current?.close(); }}>Set {clock}</button>
        </>}
      </dialog>
    </>
  );
}
