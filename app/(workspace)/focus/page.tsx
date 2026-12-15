import { SessionHistoryList } from "@/features/focus/components/session-history-list";
import { FocusTimer } from "@/features/focus/components/focus-timer";

export default function FocusPage() {
  return (
    <div className="space-y-10">
      {/*<section className="space-y-2">
        <p className="text-xs font-medium tracking-widest text-muted">
          YOUR FOCUS SPACE
        </p>

        <h2 className="text-3xl font-semibold tracking-tight">
          Find your rhythm.
        </h2>

        <p className="text-muted">
          A little progress every session.
        </p>
      </section>*/}

      <FocusTimer />
      <SessionHistoryList />
    </div>
  );
}
