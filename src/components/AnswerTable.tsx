import { useState } from "react";
import { StatusBadge } from "@/components/StatusBadge";
import { SourcePanel } from "@/components/SourcePanel";
import { ConfidenceBadge } from "@/components/ConfidenceBadge";
import { DiagnosticsPanel } from "@/components/DiagnosticsPanel";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Lock, Check, Flag, Pencil, X, Zap, AlertCircle } from "lucide-react";
import type { Answer, AnswerStatus, Question, AnswerSource } from "@/types";
import type { useCollaboration } from "@/hooks/useCollaboration";

type CollabReturn = ReturnType<typeof useCollaboration>;

interface AnswerTableProps {
  questions: Question[];
  answers: Answer[];
  userId: string;
  collab: CollabReturn;
  onStatusChange: (answerId: string, status: AnswerStatus) => void;
  onAnswerEdit: (answerId: string, text: string) => void;
  onRefresh: () => void;
  onReject?: (answerId: string) => void;
  onGenerateClick?: () => void;   // called when user clicks the inline "Generate" CTA
}

export function AnswerTable({
  questions, answers, userId, collab,
  onStatusChange, onAnswerEdit, onReject, onGenerateClick,
}: AnswerTableProps) {
  const [editing, setEditing] = useState<Record<string, string>>({});
  const { locks, acquireLock, releaseLock } = collab;

  const answerMap = new Map(answers.map((a) => [a.question_id, a]));

  // True if no answers have been generated yet (all stubs)
  const allEmpty = answers.every((a) => !a.answer_text);

  async function startEdit(answer: Answer) {
    const acquired = await acquireLock(answer.question_id);
    if (!acquired) return;
    setEditing((e) => ({ ...e, [answer.id]: answer.answer_text ?? "" }));
  }

  async function cancelEdit(answer: Answer) {
    await releaseLock(answer.question_id);
    setEditing((e) => { const n = { ...e }; delete n[answer.id]; return n; });
  }

  async function saveEdit(answer: Answer) {
    const text = editing[answer.id];
    onAnswerEdit(answer.id, text);
    await releaseLock(answer.question_id);
    setEditing((e) => { const n = { ...e }; delete n[answer.id]; return n; });
  }

  // ── Inline "generate" banner (shown when all answers are empty) ─────────
  if (allEmpty && onGenerateClick) {
    return (
      <div className="rounded-lg border overflow-hidden">
        {/* Table header */}
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/50">
              <th className="px-4 py-3 text-left font-medium text-muted-foreground w-8">#</th>
              <th className="px-4 py-3 text-left font-medium text-muted-foreground w-[40%]">Question</th>
              <th className="px-4 py-3 text-left font-medium text-muted-foreground">Answer</th>
              <th className="px-4 py-3 text-left font-medium text-muted-foreground w-28">Status</th>
              <th className="px-4 py-3 text-left font-medium text-muted-foreground w-24">Actions</th>
            </tr>
          </thead>
          <tbody>
            {questions.slice(0, 3).map((q, idx) => (
              <tr key={q.id} className="border-b opacity-40">
                <td className="px-4 py-3 text-muted-foreground">{idx + 1}</td>
                <td className="px-4 py-3 align-top">
                  <p className="font-medium leading-snug">{q.question_text}</p>
                </td>
                <td className="px-4 py-3">
                  <div className="h-4 w-48 rounded bg-muted animate-pulse" />
                </td>
                <td className="px-4 py-3" />
                <td className="px-4 py-3" />
              </tr>
            ))}
          </tbody>
        </table>

        {/* CTA banner */}
        <div className="border-t bg-blue-50 px-6 py-5 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-full bg-blue-100 flex items-center justify-center shrink-0">
              <Zap className="h-5 w-5 text-blue-600" />
            </div>
            <div>
              <p className="font-semibold text-sm text-blue-900">
                {questions.length} question{questions.length !== 1 ? "s" : ""} ready — no answers yet
              </p>
              <p className="text-xs text-blue-700 mt-0.5">
                Click <strong>Generate answers</strong> to run the AI pipeline and fill this table.
              </p>
            </div>
          </div>
          <Button onClick={onGenerateClick} className="gap-2 shrink-0">
            <Zap className="h-4 w-4" />
            Generate answers
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b bg-muted/50">
            <th className="px-4 py-3 text-left font-medium text-muted-foreground w-8">#</th>
            <th className="px-4 py-3 text-left font-medium text-muted-foreground w-[32%]">Question</th>
            <th className="px-4 py-3 text-left font-medium text-muted-foreground">Generated Answer</th>
            <th className="px-4 py-3 text-left font-medium text-muted-foreground w-28">Status</th>
            <th className="px-4 py-3 text-left font-medium text-muted-foreground w-24">Actions</th>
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
                className={`border-b transition-colors align-top ${
                  isLocked ? "bg-yellow-50" : "hover:bg-muted/20"
                }`}
              >
                {/* Row number */}
                <td className="px-4 py-4 text-muted-foreground text-xs pt-5">{idx + 1}</td>

                {/* Question */}
                <td className="px-4 py-4">
                  <p className="font-medium text-foreground leading-snug">{q.question_text}</p>
                </td>

                {/* Answer */}
                <td className="px-4 py-4">
                  {isEditingThis ? (
                    <Textarea
                      value={editing[answer.id]}
                      onChange={(e) =>
                        setEditing((prev) => ({ ...prev, [answer.id]: e.target.value }))
                      }
                      className="min-h-[120px] text-sm"
                      autoFocus
                    />
                  ) : isGap ? (
                    /* ── Knowledge gap ─────────────────────────────────── */
                    <div className="flex items-start gap-2">
                      <AlertCircle className="h-4 w-4 text-yellow-500 mt-0.5 shrink-0" />
                      <div>
                        <p className="text-xs font-medium text-yellow-700">Knowledge gap</p>
                        {answer.missing_knowledge ? (
                          <p className="text-xs text-yellow-700 mt-0.5">{answer.missing_knowledge}</p>
                        ) : (
                          <p className="text-xs text-muted-foreground mt-0.5 italic">
                            No supporting content found in knowledge base
                          </p>
                        )}
                      </div>
                    </div>
                  ) : (
                    /* ── Answer text ───────────────────────────────────── */
                    <div className="space-y-2">
                      {/* Answer text box */}
                      <div className="rounded-md bg-muted/40 border border-border/60 px-3 py-2.5">
                        <p className="text-sm leading-relaxed text-foreground whitespace-pre-wrap">
                          {answer.answer_text}
                        </p>
                      </div>

                      {/* Sources */}
                      {sources.length > 0 && <SourcePanel sources={sources} />}

                      {/* Diagnostics */}
                      {answer.signal_breakdown && answer.confidence_tier && (
                        <DiagnosticsPanel
                          confidence={
                            Object.values(answer.signal_breakdown).reduce((a, b) => a + b, 0) /
                            Math.max(Object.keys(answer.signal_breakdown).length, 1)
                          }
                          confidence_tier={answer.confidence_tier}
                          signal_breakdown={answer.signal_breakdown}
                        />
                      )}
                    </div>
                  )}

                  {isLocked && (
                    <div className="mt-1.5 flex items-center gap-1 text-xs text-amber-600">
                      <Lock className="h-3 w-3" />
                      Being edited by another user
                    </div>
                  )}
                </td>

                {/* Status + confidence */}
                <td className="px-4 py-4">
                  <div className="flex flex-col gap-1.5">
                    <StatusBadge status={answer.status} />
                    {answer.confidence_tier && (
                      <ConfidenceBadge
                        tier={answer.confidence_tier as "HIGH" | "MEDIUM" | "LOW" | "UNANSWERABLE"}
                      />
                    )}
                  </div>
                </td>

                {/* Actions */}
                <td className="px-4 py-4">
                  {isEditingThis ? (
                    <div className="flex flex-col gap-1">
                      <Button size="sm" className="h-7 text-xs" onClick={() => saveEdit(answer)}>
                        Save
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 text-xs"
                        onClick={() => cancelEdit(answer)}
                      >
                        <X className="h-3.5 w-3.5 mr-1" /> Cancel
                      </Button>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 w-full justify-start text-xs gap-1.5"
                        onClick={() => startEdit(answer)}
                        disabled={!!isLocked}
                      >
                        <Pencil className="h-3 w-3" /> Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 w-full justify-start text-xs gap-1.5 text-green-600 hover:text-green-700"
                        onClick={() => onStatusChange(answer.id, "approved")}
                        disabled={answer.status === "approved"}
                      >
                        <Check className="h-3 w-3" /> Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 w-full justify-start text-xs gap-1.5 text-red-500 hover:text-red-700"
                        onClick={() =>
                          onReject ? onReject(answer.id) : onStatusChange(answer.id, "flagged")
                        }
                        disabled={answer.status === "flagged"}
                      >
                        <Flag className="h-3 w-3" /> Flag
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
