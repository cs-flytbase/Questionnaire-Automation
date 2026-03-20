import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { MOCK_GAPS } from "@/lib/mock-data";
import { CheckCircle, AlertCircle } from "lucide-react";

interface Gap {
  id: string;
  question_text: string;
  questionnaire_id: string | null;
  detected_at: string | null;
  resolved: boolean;
}

export default function GapsDashboard() {
  const [showResolved, setShowResolved] = useState(false);
  const [gaps, setGaps] = useState<Gap[]>(
    MOCK_GAPS.map((g) => ({
      id: g.id,
      question_text: g.question_text,
      questionnaire_id: g.questionnaire_id ?? null,
      detected_at: g.created_at ?? null,
      resolved: g.resolved,
    })),
  );

  const filtered = gaps.filter((g) => g.resolved === showResolved);

  function markResolved(gapId: string) {
    setGaps((prev) =>
      prev.map((g) => (g.id === gapId ? { ...g, resolved: true } : g)),
    );
  }

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Knowledge Gaps</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Questions the AI could not answer from existing documents.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant={!showResolved ? "default" : "outline"}
            size="sm"
            onClick={() => setShowResolved(false)}
          >
            Unresolved
            <span className="ml-1.5 text-xs">
              ({gaps.filter((g) => !g.resolved).length})
            </span>
          </Button>
          <Button
            variant={showResolved ? "default" : "outline"}
            size="sm"
            onClick={() => setShowResolved(true)}
          >
            Resolved
          </Button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground">
          <CheckCircle className="mx-auto h-10 w-10 mb-3 text-green-400" />
          <p className="font-medium">
            {showResolved ? "No resolved gaps yet." : "No knowledge gaps — great coverage!"}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((gap) => (
            <div
              key={gap.id}
              className="rounded-lg border bg-card p-4 flex items-start gap-3"
            >
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0 text-yellow-500" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium leading-snug">{gap.question_text}</p>
                {gap.detected_at && (
                  <p className="text-xs text-muted-foreground mt-1">
                    Detected {new Date(gap.detected_at).toLocaleDateString()}
                  </p>
                )}
              </div>
              {!gap.resolved && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => markResolved(gap.id)}
                >
                  Mark resolved
                </Button>
              )}
              {gap.resolved && (
                <Badge variant="outline" className="text-green-600 border-green-200">
                  Resolved
                </Badge>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
