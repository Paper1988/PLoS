import { BRAND } from "@/config/brand";

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <svg
        viewBox="0 0 40 40"
        className="size-8"
        aria-hidden="true"
      >
        <rect
          x="10"
          y="4"
          width="20"
          height="3.5"
          rx="1.75"
          fill="var(--primary)"
        />
        <circle
          cx="20"
          cy="24"
          r="10"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.5"
        />
      </svg>

      {!compact && <span className="text-2xl font-semibold tracking-tight">
        {BRAND.name}
      </span>}
    </div>
  );
}
