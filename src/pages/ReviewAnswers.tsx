import { useEffect, useState, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/useAuth";
import { useCollaboration } from "@/hooks/useCollaboration";
import { AnswerTable } from "@/components/AnswerTable";
import { PresenceBar } from "@/components/PresenceBar";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, Loader2, RefreshCw } from "lucide-react";
import type { Question, Answer, AnswerSource } from "@/types";

export default function ReviewAnswers() {
  const { id: questionnaireId } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [title, setTitle] = useState("");
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [loading, setLoading] = useState(true);

  const collab = useCollaboration(questionnaireId ?? null, user?.id ?? null);

  const fetchData = useCallback(async () => {
    if (!questionnaireId) return;
    setLoading(true);

    const [{ data: qData }, { data: qs }, { data: ans }] = await Promise.all([
      supabase.from("questionnaires").select("title").eq("id", questionnaireId).single(),
      supabase
        .from("questions")
        .select("id, questionnaire_id, question_text, order_index")
        .eq("questionnaire_id", questionnaireId)
        .order("order_index"),
      supabase
        .from("answers")
        .select("id, question_id, answer_text, status, confidence_tier, locked_by, locked_at, last_edited_by, missing_knowledge, version, sources")
        .in("question_id", (qs?.map((q) => q.id) ?? [])),
    ]);

    if (qData) setTitle((qData as { title: string }).title);
    setQuestions((qs as Question[]) ?? []);
    setAnswers(
      ((ans ?? []) as Answer[]).map((a) => ({
        ...a,
        sources: (a.sources as unknown as AnswerSource[]) ?? [],
      }))
    );
    setLoading(false);
  }, [questionnaireId]);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Re-fetch answers when data changes via Supabase Realtime
  useEffect(() => {
    if (!questionnaireId) return;
    const channel = supabase
      .channel(`answers_realtime:${questionnaireId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "answers" },
        () => fetchData()
      )
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [questionnaireId, fetchData]);

  const stats = {
    total: answers.length,
    approved: answers.filter((a) => a.status === "approved").length,
    flagged: answers.filter((a) => a.status === "flagged").length,
    gaps: answers.filter((a) => !a.answer_text || a.confidence_tier === "UNANSWERABLE").length,
  };

  return (
    <div>
      {/* Header */}
      <div className="mb-6">
        <Button variant="ghost" size="sm" onClick={() => navigate("/")} className="mb-3 -ml-2">
          <ArrowLeft className="h-4 w-4 mr-1" /> Back
        </Button>
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-2xl font-bold">{title || "Questionnaire Review"}</h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              {stats.total} answers · {stats.approved} approved · {stats.flagged} flagged · {stats.gaps} gaps
            </p>
          </div>
          <div className="flex items-center gap-3">
            <PresenceBar users={collab.presence} currentUserId={user?.id ?? ""} />
            <Button variant="outline" size="sm" onClick={fetchData}>
              <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> Refresh
            </Button>
          </div>
        </div>
      </div>

      {/* Stats strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        {[
          { label: "Total", value: stats.total, color: "text-foreground" },
          { label: "Approved", value: stats.approved, color: "text-green-600" },
          { label: "Flagged", value: stats.flagged, color: "text-red-500" },
          { label: "Knowledge gaps", value: stats.gaps, color: "text-yellow-700" },
        ].map(({ label, value, color }) => (
          <div key={label} className="rounded-lg border bg-card p-4">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className={`text-2xl font-bold mt-0.5 ${color}`}>{value}</p>
          </div>
        ))}
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : questions.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground">
          No questions found for this questionnaire.
        </div>
      ) : (
        <AnswerTable
          questions={questions}
          answers={answers}
          userId={user?.id ?? ""}
          collab={collab}
          onRefresh={fetchData}
        />
      )}
    </div>
  );
}
