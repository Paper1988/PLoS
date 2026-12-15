import { StudyPlan } from "@/features/planner/components/study-plan";

export default function PlannerPage() {
  return (
    <div className="max-w-3xl space-y-8">
      <h2 className="text-3xl font-semibold tracking-tight">Study planner</h2>
      <StudyPlan />
    </div>
  );
}
