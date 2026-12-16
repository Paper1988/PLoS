import { formatDuration } from "@/lib/format-duration";

interface TimerRingProps {
  remainingMs: number;
  progress: number;
  label: string;
  variant: "focus" | "break";
}

export function TimerRing({
  remainingMs,
  progress,
  label,
  variant,
}: TimerRingProps) {
  const radius = 112;
  const circumference = 2 * Math.PI * radius;

  return (
    <div className="relative mx-auto aspect-square w-full max-w-72">
      <svg
        viewBox="0 0 256 256"
        className="size-full -rotate-90"
        aria-hidden="true"
      >
        <circle
          cx="128"
          cy="128"
          r={radius}
          fill="none"
          stroke="var(--border)"
          strokeWidth="5"
        />

        <circle
          cx="128"
          cy="128"
          r={radius}
          fill="none"
          stroke={
            variant === "focus"
              ? "var(--primary)"
              : "var(--secondary)"
          }
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - progress)}
          className="motion-safe:transition-[stroke-dashoffset,stroke] motion-safe:duration-250 motion-safe:ease-linear"
        />
      </svg>

      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span
          role="timer"
          className="text-5xl font-light tabular-nums tracking-tight"
        >
          {formatDuration(remainingMs)}
        </span>

        <span key={label} className="motion-enter mt-3 text-xs uppercase tracking-widest text-muted">
          {label}
        </span>
      </div>
    </div>
  );
}
