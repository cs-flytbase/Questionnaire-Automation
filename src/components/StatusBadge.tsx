import type { AnswerStatus } from "@/types";

const CONFIG: Record<AnswerStatus, { label: string; className: string }> = {
  not_reviewed: { label: "Not reviewed", className: "bg-gray-100 text-gray-600" },
  in_review:    { label: "In review",    className: "bg-yellow-100 text-yellow-800" },
  edited:       { label: "Edited",       className: "bg-blue-100 text-blue-800" },
  approved:     { label: "Approved",     className: "bg-green-100 text-green-800" },
  flagged:      { label: "Flagged",      className: "bg-red-100 text-red-800" },
};

export function StatusBadge({ status }: { status: AnswerStatus }) {
  const cfg = CONFIG[status] ?? CONFIG.not_reviewed;
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${cfg.className}`}>
      {cfg.label}
    </span>
  );
}
