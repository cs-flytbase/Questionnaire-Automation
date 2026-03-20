import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Loader2, CheckCircle2, AlertTriangle } from "lucide-react";
import type { KnowledgeGap } from "@/types";

export default function KnowledgeGaps() {
  const { toast } = useToast();
  const [gaps, setGaps] = useState<KnowledgeGap[]>([]);
  const [loading, setLoading] = useState(true);
  const [showResolved, setShowResolved] = useState(false);

  async function fetchGaps() {
    setLoading(true);
    const { data, error } = await supabase
      .from("knowledge_gaps")
      .select("id, question_id, question_text, missing_knowledge, questionnaire_id, resolved, created_at")
      .eq("resolved", showResolved)
      .order("created_at", { ascending: false });
    if (error) toast({ title: "Error", description: error.message, variant: "destructive" });
    else setGaps((data as KnowledgeGap[]) ?? []);
    setLoading(false);
  }

  useEffect(() => { fetchGaps(); }, [showResolved]);

  async function markResolved(gapId: string) {
    const { error } = await supabase
      .from("knowledge_gaps")
      .update({ resolved: true })
      .eq("id", gapId);
    if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
    toast({ title: "Marked as resolved" });
    setGaps((prev) => prev.filter((g) => g.id !== gapId));
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Knowledge Gaps</h1>
          <p className="text-muted-foreground text-sm mt-0.5">
            Questions the AI couldn't answer due to missing knowledge base content
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setShowResolved((v) => !v)}
        >
          {showResolved ? "Show unresolved" : "Show resolved"}
        </Button>
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : gaps.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <CheckCircle2 className="h-12 w-12 text-green-400 mb-4" />
          <p className="font-medium">
            {showResolved ? "No resolved gaps yet." : "No unresolved gaps — great coverage!"}
          </p>
          <p className="text-sm text-muted-foreground mt-1">
            {showResolved
              ? "Resolve gaps from the unresolved list."
              : "All questions have been answered by the knowledge base."}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {gaps.map((gap) => (
            <div
              key={gap.id}
              className="rounded-lg border bg-card p-4 hover:shadow-sm transition-shadow"
            >
              <div className="flex items-start gap-3">
                <AlertTriangle className="h-4 w-4 text-yellow-500 mt-0.5 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm">{gap.question_text}</p>
                  <div className="mt-2 rounded-md bg-yellow-50 border border-yellow-200 px-3 py-2 text-sm text-yellow-800">
                    <span className="font-semibold">Missing knowledge: </span>
                    {gap.missing_knowledge}
                  </div>
                  <p className="text-xs text-muted-foreground mt-2">
                    Detected {new Date(gap.created_at).toLocaleDateString()}
                  </p>
                </div>
                {!gap.resolved && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => markResolved(gap.id)}
                    className="shrink-0"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 mr-1.5" />
                    Resolve
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
