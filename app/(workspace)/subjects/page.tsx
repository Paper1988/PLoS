import { ReviewLibrary } from "@/features/reviews/components/review-library";
import { SubjectManager } from "@/features/subjects/components/subject-manager";

export default function SubjectsPage() {
  return (
    <div className="max-w-3xl space-y-8">
      <h2 className="text-3xl font-semibold tracking-tight">Your subjects</h2>
      <SubjectManager />
      <ReviewLibrary />
    </div>
  );
}
