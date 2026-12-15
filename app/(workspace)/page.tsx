import { DueReviews } from "@/features/reviews/components/due-reviews";
import { StudyPlan } from "@/features/planner/components/study-plan";
import { TodayProgress } from "@/features/goals/components/today-progress";
import { BRAND } from "@/config/brand";

export default function TodayPage() {
  return (
    <div className="space-y-8">
      <section className="space-y-2">
        <p className="text-xs font-medium
          tracking-widest text-muted">
          YOUR LEARNING SPACE
        </p>

        <h2 className="text-3xl font-semibold tracking-tight">
          Make today count.
        </h2>

        <p className="text-muted">
          {BRAND.tagline}
        </p>
      </section>

      <TodayProgress />
      <StudyPlan todayOnly />
      <DueReviews />
    </div>
  );
}
