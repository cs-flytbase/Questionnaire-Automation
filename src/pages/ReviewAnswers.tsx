import { useState, useEffect, useRef, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useAuth, IS_MOCK } from "@/hooks/useAuth";
import { useCollaboration } from "@/hooks/useCollaboration";
import {
  MOCK_QUESTIONNAIRES, MOCK_QUESTIONS, MOCK_ANSWERS,
} from "@/lib/mock-data";
import { loadQuestions, loadQuestionnaireMeta } from "@/lib/question-store";
import { AnswerTable } from "@/components/AnswerTable";
import { PresenceBar } from "@/components/PresenceBar";
import { ContextForm, ContextProfile } from "@/components/ContextForm";
import { RejectDialog } from "@/components/RejectDialog";
import { Button } from "@/components/ui/button";
import {
  ArrowLeft, RefreshCw, Zap, CheckCheck,
} from "lucide-react";
import type { Answer, AnswerStatus } from "@/types";

const API_BASE = import.meta.env.VITE_API_URL ?? "http://localhost:8000";

interface StreamedAnswer {
  question_id: string;
  answer_text: string;
  confidence_tier: string;
  confidence: number;
  cache_hit: boolean;
  sources: Array<{ chunk_id: string; document_title: string; score: number; text: string }>;
  signal_breakdown?: Record<string, number>;
}

export default function ReviewAnswers() {
  const { id: questionnaireId } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();

  const questionnaire = MOCK_QUESTIONNAIRES.find((q) => q.id === questionnaireId);
  const storedMeta = questionnaireId ? loadQuestionnaireMeta(questionnaireId) : null;
  const questionnaireTitle = questionnaire?.title ?? storedMeta?.title ?? "Questionnaire Review";

  // For mock questionnaires (q1/q2/q3) use mock data; for newly uploaded ones
  // load from localStorage where parseQuestionnaire stored them.
  const mockQuestions = MOCK_QUESTIONS.filter((q) => q.questionnaire_id === questionnaireId);
  const storedQuestions = questionnaireId ? loadQuestions(questionnaireId) : null;
  const questions = storedQuestions ?? mockQuestions;

  // Build initial answers: mock answers for demo questionnaires, empty stubs for new ones
  function buildInitialAnswers() {
    const mockAnswers = MOCK_ANSWERS.filter((a) =>
      questions.some((q) => q.id === a.question_id),
    );
    if (mockAnswers.length > 0) return mockAnswers;
    // New questionnaire — stub out answers so the table renders
    return questions.map((q) => ({
      id: `ans-${q.id}`,
      question_id: q.id,
      answer_text: null,
      status: "not_reviewed" as const,
      confidence_tier: null,
      locked_by: null,
      locked_at: null,
      last_edited_by: null,
      missing_knowledge: null,
      version: 1,
      sources: [],
    }));
  }

  const [answers, setAnswers] = useState<Answer[]>(buildInitialAnswers);

  const [streaming, setStreaming] = useState(false);
  const [streamProgress, setStreamProgress] = useState(0);
  const [showContextForm, setShowContextForm] = useState(false);
  const [rejectTarget, setRejectTarget] = useState<string | null>(null);  // answer id
  const eventSourceRef = useRef<EventSource | null>(null);

  const collab = useCollaboration(questionnaireId ?? null, user?.id ?? null);

  // ── Keyboard shortcut: A = approve all HIGH ────────────────
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "a" && !e.metaKey && !e.ctrlKey && document.activeElement?.tagName !== "TEXTAREA" && document.activeElement?.tagName !== "INPUT") {
        approveAllHigh();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function approveAllHigh() {
    setAnswers((prev) =>
      prev.map((a) =>
        a.confidence_tier === "HIGH" && a.status !== "approved"
          ? { ...a, status: "approved" as AnswerStatus }
          : a,
      ),
    );
  }

  // ── SSE streaming ──────────────────────────────────────────
  function startStreaming(profile: ContextProfile) {
    if (IS_MOCK || !questionnaireId) {
      // Mock mode: simulate streaming with delays
      _mockStream();
      return;
    }

    setStreaming(true);
    setStreamProgress(0);

    // POST to /run, then open SSE stream
    fetch(`${API_BASE}/api/questionnaires/${questionnaireId}/run`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ context_profile: profile }),
    }).catch(() => {});

    const es = new EventSource(
      `${API_BASE}/api/questionnaires/${questionnaireId}/stream`,
    );
    eventSourceRef.current = es;

    es.onmessage = (event) => {
      const data: StreamedAnswer & { done?: boolean } = JSON.parse(event.data);
      if (data.done) {
        es.close();
        setStreaming(false);
        return;
      }
      _applyStreamedAnswer(data);
      setStreamProgress((p) => p + 1);
    };

    es.onerror = () => {
      es.close();
      setStreaming(false);
    };
  }

  function _applyStreamedAnswer(data: StreamedAnswer) {
    setAnswers((prev) => {
      const existing = prev.find((a) => a.question_id === data.question_id);
      if (existing) {
        return prev.map((a) =>
          a.question_id === data.question_id
            ? {
                ...a,
                answer_text: data.answer_text || null,
                confidence_tier: data.confidence_tier as Answer["confidence_tier"],
                status: "not_reviewed" as AnswerStatus,
                sources: data.sources ?? [],
                signal_breakdown: data.signal_breakdown,
                missing_knowledge: !data.answer_text ? "No supporting content found" : null,
              }
            : a,
        );
      }
      return prev;
    });
  }

  function _mockStream() {
    setStreaming(true);
    setStreamProgress(0);
    let i = 0;
    const tiers = ["HIGH", "HIGH", "MEDIUM", "LOW", "HIGH", "MEDIUM", "UNANSWERABLE", "HIGH"] as const;
    const interval = setInterval(() => {
      if (i >= questions.length) {
        clearInterval(interval);
        setStreaming(false);
        return;
      }
      const q = questions[i];
      _applyStreamedAnswer({
        question_id: q.id,
        answer_text: i === 6 ? "" : `Mock answer for: ${q.question_text.slice(0, 60)}…`,
        confidence_tier: tiers[i % tiers.length],
        confidence: [0.92, 0.88, 0.61, 0.31, 0.85, 0.52, 0.1, 0.78][i % 8],
        cache_hit: i === 1,
        sources: [],
      });
      setStreamProgress(i + 1);
      i++;
    }, 400);
  }

  // ── Answer actions ─────────────────────────────────────────
  function handleStatusChange(answerId: string, status: AnswerStatus) {
    setAnswers((prev) =>
      prev.map((a) => (a.id === answerId ? { ...a, status } : a)),
    );
  }

  function handleAnswerEdit(answerId: string, text: string) {
    setAnswers((prev) =>
      prev.map((a) =>
        a.id === answerId
          ? { ...a, answer_text: text, status: "edited", version: a.version + 1 }
          : a,
      ),
    );
  }

  async function handleReject(reason: string, rejectionType: string) {
    if (!rejectTarget) return;

    handleStatusChange(rejectTarget, "flagged");

    if (!IS_MOCK) {
      try {
        await fetch(`${API_BASE}/api/answers/${rejectTarget}/reject`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason, rejection_type: rejectionType }),
        });
      } catch {
        // Fail silently — status already updated locally
      }
    }
  }

  // ── Stats ──────────────────────────────────────────────────
  const stats = {
    total:    answers.length,
    approved: answers.filter((a) => a.status === "approved").length,
    flagged:  answers.filter((a) => a.status === "flagged").length,
    gaps:     answers.filter((a) => !a.answer_text).length,
  };

  const highUnapproved = answers.filter(
    (a) => a.confidence_tier === "HIGH" && a.status !== "approved",
  ).length;

  return (
    <div className="p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <Button
          variant="ghost" size="sm"
          onClick={() => navigate("/")}
          className="mb-3 -ml-2"
        >
          <ArrowLeft className="h-4 w-4 mr-1" /> Back
        </Button>

        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-2xl font-bold">
              {questionnaireTitle}
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              {stats.total} answers · {stats.approved} approved · {stats.flagged} flagged · {stats.gaps} knowledge gaps
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <PresenceBar users={collab.presence} currentUserId={user?.id ?? ""} />

            {/* Approve all HIGH */}
            <Button
              variant="outline" size="sm"
              onClick={approveAllHigh}
              disabled={highUnapproved === 0}
              title="Keyboard shortcut: A"
            >
              <CheckCheck className="h-3.5 w-3.5 mr-1.5" />
              Approve HIGH
              {highUnapproved > 0 && (
                <span className="ml-1.5 rounded-full bg-green-100 text-green-700 text-xs px-1.5">
                  {highUnapproved}
                </span>
              )}
            </Button>

            {/* Generate */}
            <Button
              size="sm"
              onClick={() => setShowContextForm(true)}
              disabled={streaming}
            >
              <Zap className="h-3.5 w-3.5 mr-1.5" />
              {streaming
                ? `Generating… (${streamProgress}/${questions.length})`
                : "Generate answers"}
            </Button>

            <Button variant="outline" size="sm" onClick={() => {}}>
              <RefreshCw className="h-3.5 w-3.5 mr-1.5" /> Refresh
            </Button>
          </div>
        </div>
      </div>

      {/* Stats strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        {[
          { label: "Total",          value: stats.total,    color: "text-foreground"  },
          { label: "Approved",       value: stats.approved, color: "text-green-600"   },
          { label: "Flagged",        value: stats.flagged,  color: "text-red-500"     },
          { label: "Knowledge gaps", value: stats.gaps,     color: "text-yellow-700"  },
        ].map(({ label, value, color }) => (
          <div key={label} className="rounded-lg border bg-card p-4">
            <p className="text-xs text-muted-foreground">{label}</p>
            <p className={`text-2xl font-bold mt-0.5 ${color}`}>{value}</p>
          </div>
        ))}
      </div>

      {/* Answer table */}
      {questions.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground">
          No questions found for this questionnaire.
        </div>
      ) : (
        <AnswerTable
          questions={questions}
          answers={answers}
          userId={user?.id ?? ""}
          collab={collab}
          onStatusChange={handleStatusChange}
          onAnswerEdit={handleAnswerEdit}
          onReject={(answerId) => setRejectTarget(answerId)}
          onRefresh={() => {}}
          onGenerateClick={() => setShowContextForm(true)}
        />
      )}

      {/* Context form modal */}
      <ContextForm
        open={showContextForm}
        onClose={() => setShowContextForm(false)}
        onSubmit={startStreaming}
      />

      {/* Reject dialog */}
      <RejectDialog
        open={rejectTarget !== null}
        onClose={() => setRejectTarget(null)}
        onConfirm={handleReject}
      />
    </div>
  );
}
