import { InsightsPanel } from "@/features/insights/components/insights-panel";

export default function InsightsPage() {
  return (
    <div className="max-w-4xl space-y-8">
      <h2 className="text-3xl font-semibold tracking-tight">Learning insights</h2>
      <InsightsPanel />
    </div>
  );
}
