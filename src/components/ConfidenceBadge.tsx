import { cn } from "@/lib/utils";

type Tier = "HIGH" | "MEDIUM" | "LOW" | "UNANSWERABLE";

interface Props {
  tier: Tier;
  confidence?: number;   // 0-1
  className?: string;
}

const TIER_STYLES: Record<Tier, string> = {
  HIGH:         "bg-green-100 text-green-800 border-green-200",
  MEDIUM:       "bg-yellow-100 text-yellow-800 border-yellow-200",
  LOW:          "bg-orange-100 text-orange-800 border-orange-200",
  UNANSWERABLE: "bg-red-100 text-red-700 border-red-200",
};

const TIER_LABELS: Record<Tier, string> = {
  HIGH:         "High",
  MEDIUM:       "Medium",
  LOW:          "Low",
  UNANSWERABLE: "No answer",
};

export function ConfidenceBadge({ tier, confidence, className }: Props) {
  const pct = confidence != null ? Math.round(confidence * 100) : null;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        TIER_STYLES[tier] ?? "bg-gray-100 text-gray-700 border-gray-200",
        className,
      )}
    >
      {TIER_LABELS[tier] ?? tier}
      {pct != null && <span className="opacity-70">{pct}%</span>}
    </span>
  );
}
