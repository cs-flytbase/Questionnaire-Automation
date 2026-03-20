import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { StatusBadge } from "@/components/StatusBadge";
import { SourcePanel } from "@/components/SourcePanel";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { Lock, Check, Flag, Pencil, X } from "lucide-react";
import type { Answer, Question, AnswerSource } from "@/types";
import type { useCollaboration } from "@/hooks/useCollaboration";

type CollabReturn = ReturnType<typeof useCollaboration>;

interface AnswerTableProps {
  questions: Question[];
  answers: Answer[];
  userId: string;
  collab: CollabReturn;
  onRefresh: () => void;
}

export function AnswerTable({ questions, answers, userId, collab, onRefresh }: AnswerTableProps) {
  const { toast } = useToast();
  const [editing, setEditing] = useState<Record<string, string>>({});
  const { locks, acquireLock, releaseLock } = collab;

  const answerMap = new Map(answers.map((a) => [a.question_id, a]));

  async function startEdit(answer: Answer) {
    const acquired = await acquireLock(answer.question_id);
    if (!acquired) {
      toast({ title: "Row locked", description: "Another user is currently editing this row.", variant: "destructive" });
      return;
    }
    setEditing((e) => ({ ...e, [answer.id]: answer.answer_text ?? "" }));
  }

  async function cancelEdit(answer: Answer) {
    await releaseLock(answer.question_id);
    setEditing((e) => { const n = { ...e }; delete n[answer.id]; return n; });
  }

  async function saveEdit(answer: Answer) {
    const text = editing[answer.id];
    const { error } = await supabase
      .from("answers")
      .update({ answer_text: text, status: "edited", last_edited_by: userId, version: answer.version + 1 })
      .eq("id", answer.id);

    if (error) { toast({ title: "Save failed", description: error.message, variant: "destructive" }); return; }
    await releaseLock(answer.question_id);
    setEditing((e) => { const n = { ...e }; delete n[answer.id]; return n; });
    toast({ title: "Saved" });
    onRefresh();
  }

  async function setStatus(answerId: string, status: "approved" | "flagged") {
    const { error } = await supabase
      .from("answers")
      .update({ status, last_edited_by: userId })
      .eq("id", answerId);
    if (error) { toast({ title: "Error", description: error.message, variant: "destructive" }); return; }
    toast({ title: status === "approved" ? "Approved" : "Flagged" });
    onRefresh();
  }

  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b bg-muted/50">
            <th className="px-4 py-3 text-left font-medium text-muted-foreground w-8">#</th>
            <th className="px-4 py-3 text-left font-medium text-muted-foreground w-[35%]">Question</th>
            <th className="px-4 py-3 text-left font-medium text-muted-foreground">Answer</th>
            <th className="px-4 py-3 text-left font-medium text-muted-foreground w-32">Status</th>
            <th className="px-4 py-3 text-left font-medium text-muted-foreground w-28">Actions</th>
          </tr>
        </thead>
        <tbody>
          {questions.map((q, idx) => {
            const answer = answerMap.get(q.id);
            if (!answer) return null;

            const isGap = !answer.answer_text || answer.confidence_tier === "UNANSWERABLE";
            const isLocked = locks[q.id] && locks[q.id] !== userId;
            const isEditingThis = answer.id in editing;
            const sources = (answer.sources as unknown as AnswerSource[]) ?? [];

            return (
              <tr
                key={q.id}
                className={`border-b transition-colors ${isLocked ? "bg-yellow-50" : "hover:bg-muted/30"}`}
              >
                {/* Row number */}
                <td className="px-4 py-3 text-muted-foreground">{idx + 1}</td>

                {/* Question */}
                <td className="px-4 py-3 align-top">
                  <p className="font-medium text-foreground leading-snug">{q.question_text}</p>
                </td>

                {/* Answer */}
                <td className="px-4 py-3 align-top">
                  {isEditingThis ? (
                    <Textarea
                      value={editing[answer.id]}
                      onChange={(e) => setEditing((prev) => ({ ...prev, [answer.id]: e.target.value }))}
                      className="min-h-[100px] text-sm"
                      autoFocus
                    />
                  ) : isGap ? (
                    <div>
                      <p className="text-muted-foreground italic text-xs">(no answer available)</p>
                      {answer.missing_knowledge && (
                        <div className="mt-1 rounded bg-yellow-50 border border-yellow-200 px-2 py-1 text-xs text-yellow-800">
                          <span className="font-semibold">Needs: </span>
                          {answer.missing_knowledge}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div>
                      <p className="leading-relaxed">{answer.answer_text}</p>
                      <SourcePanel sources={sources} />
                    </div>
                  )}

                  {isLocked && (
                    <div className="mt-1 flex items-center gap-1 text-xs text-amber-600">
                      <Lock className="h-3 w-3" />
                      Being edited by another user
                    </div>
                  )}
                </td>

                {/* Status */}
                <td className="px-4 py-3 align-top">
                  <StatusBadge status={answer.status} />
                </td>

                {/* Actions */}
                <td className="px-4 py-3 align-top">
                  {isEditingThis ? (
                    <div className="flex gap-1">
                      <Button size="sm" onClick={() => saveEdit(answer)}>Save</Button>
                      <Button size="sm" variant="ghost" onClick={() => cancelEdit(answer)}>
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ) : (
                    <div className="flex gap-1">
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        onClick={() => startEdit(answer)}
                        disabled={!!isLocked}
                        title="Edit"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-green-600 hover:text-green-700"
                        onClick={() => setStatus(answer.id, "approved")}
                        disabled={answer.status === "approved"}
                        title="Approve"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-red-500 hover:text-red-700"
                        onClick={() => setStatus(answer.id, "flagged")}
                        disabled={answer.status === "flagged"}
                        title="Flag"
                      >
                        <Flag className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
