import type { StudyPhase } from "../engine";

interface LoopProgressProps {
  phases: readonly StudyPhase[];
  currentIndex: number;
  progress: number;
  running: boolean;
  completed: boolean;
  enabled: boolean;
  onSelect: (index: number) => void;
}

export function LoopProgress({ phases, currentIndex, progress, running, completed, enabled, onSelect }: LoopProgressProps) {
  return (
    <div role="group" aria-label="Study loop phases" className="flex w-full gap-1 overflow-x-auto py-1">
      {phases.map((phase, index) => {
        const current = !completed && index === currentIndex;
        const label = `Stage ${index + 1}: ${phase.type} · ${phase.duration / 60000} min`;
        const fill = current ? progress : Number(completed || index < currentIndex);
        return (
          <button key={index} type="button" style={{ flexGrow: phase.duration }}
            title={label} aria-label={label} aria-current={current ? "step" : undefined}
            disabled={!enabled || current || completed} onClick={() => onSelect(index)}
            className="group flex h-8 min-w-5 basis-0 items-center rounded focus-visible:outline-offset-[-2px]">
            <span aria-hidden="true" className={`block h-2 w-full motion-safe:transition-[scale,box-shadow] motion-safe:group-hover:group-enabled:scale-y-125 overflow-hidden rounded-full bg-border group-hover:group-enabled:ring-1 group-hover:group-enabled:ring-muted ${current ? "ring-1 ring-muted" : ""}`}>
              <span style={{ transform: `scaleX(${fill})` }}
                className={`block h-full w-full origin-left ${current ? "bg-foreground" : "bg-muted"} motion-safe:transition-transform ${current && running ? "motion-safe:duration-1000 motion-safe:ease-linear" : "motion-safe:duration-150"}`} />
            </span>
          </button>
        );
      })}
    </div>
  );
}
