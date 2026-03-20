import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth, IS_MOCK } from "@/hooks/useAuth";
import { MOCK_QUESTIONNAIRES } from "@/lib/mock-data";
import { parseQuestionnaire } from "@/lib/parse-questionnaire";
import { storeQuestions, storeQuestionnaireMeta } from "@/lib/question-store";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
  DialogFooter, DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Plus, FileQuestion, ArrowRight, Calendar, Trash2, Upload, FileSpreadsheet, FileText, File, X, CheckCircle2 } from "lucide-react";
import type { Questionnaire } from "@/types";

const ACCEPTED = ".xlsx,.xls,.csv,.pdf,.doc,.docx";
const FILE_ICONS: Record<string, React.ReactNode> = {
  xlsx: <FileSpreadsheet className="h-5 w-5 text-green-600" />,
  xls:  <FileSpreadsheet className="h-5 w-5 text-green-600" />,
  csv:  <FileSpreadsheet className="h-5 w-5 text-green-600" />,
  pdf:  <FileText className="h-5 w-5 text-red-500" />,
  doc:  <FileText className="h-5 w-5 text-blue-500" />,
  docx: <FileText className="h-5 w-5 text-blue-500" />,
};

const STATUS_STYLES: Record<string, string> = {
  not_started: "bg-slate-100 text-slate-600",
  in_review:   "bg-amber-100 text-amber-700",
  completed:   "bg-green-100 text-green-700",
  pending:     "bg-slate-100 text-slate-600",
  processing:  "bg-blue-100 text-blue-700",
  failed:      "bg-red-100 text-red-700",
};
const STATUS_LABELS: Record<string, string> = {
  not_started: "Not started", in_review: "In review",
  completed: "Completed",    pending: "Pending",
  processing: "Processing",  failed: "Failed",
};
const ASSIGNEE: Record<string, string> = { u1: "Alex (Admin)", u2: "Priya (Reviewer)" };

export default function Questionnaires() {
  const { user } = useAuth();
  const navigate  = useNavigate();
  const [questionnaires, setQuestionnaires] = useState<Questionnaire[]>(
    IS_MOCK ? MOCK_QUESTIONNAIRES : []
  );
  const [dialogOpen,  setDialogOpen]  = useState(false);
  const [newTitle,    setNewTitle]    = useState("");
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [dragOver,    setDragOver]    = useState(false);
  const [processing,  setProcessing]  = useState(false);

  function getExt(name: string) { return name.split(".").pop()?.toLowerCase() ?? ""; }

  function handleFileDrop(e: React.DragEvent) {
    e.preventDefault(); setDragOver(false);
    const f = e.dataTransfer.files[0];
    if (f) pickFile(f);
  }

  function pickFile(f: File) {
    setUploadedFile(f);
    // Auto-fill title from filename if empty
    if (!newTitle.trim()) setNewTitle(f.name.replace(/\.[^.]+$/, "").replace(/[-_]/g, " "));
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim() || !uploadedFile) return;
    setProcessing(true);

    const questionnaireId = `q${Date.now()}`;

    // Parse questions from the uploaded file
    const questionTexts = await parseQuestionnaire(uploadedFile);

    // Build Question objects and persist to localStorage
    const parsedQuestions = questionTexts.map((text, idx) => ({
      id: `${questionnaireId}-q${idx + 1}`,
      questionnaire_id: questionnaireId,
      question_text: text,
      order_index: idx,
    }));
    storeQuestions(questionnaireId, parsedQuestions);
    storeQuestionnaireMeta(questionnaireId, newTitle.trim());

    const q: Questionnaire = {
      id: questionnaireId,
      title: newTitle.trim(),
      status: "not_started",
      assigned_to: user?.id ?? null,
      created_at: new Date().toISOString(),
    };
    setQuestionnaires((prev) => [q, ...prev]);
    setNewTitle(""); setUploadedFile(null); setProcessing(false); setDialogOpen(false);
  }

  function resetDialog() {
    setNewTitle(""); setUploadedFile(null); setProcessing(false); setDialogOpen(false);
  }

  function handleDelete(id: string) {
    setQuestionnaires((prev) => prev.filter((q) => q.id !== id));
  }

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Questionnaires</h1>
          <p className="text-muted-foreground text-sm mt-0.5">Manage and review AI-generated answers</p>
        </div>
        <Dialog open={dialogOpen} onOpenChange={(o) => { if (!o) resetDialog(); else setDialogOpen(true); }}>
          <DialogTrigger asChild>
            <Button><Plus className="h-4 w-4 mr-2" />New questionnaire</Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg">
            <DialogHeader><DialogTitle>Upload questionnaire</DialogTitle></DialogHeader>
            <form onSubmit={handleCreate} className="space-y-5 pt-2">

              {/* Drop zone */}
              <div
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleFileDrop}
                className={`relative rounded-lg border-2 border-dashed transition-colors cursor-pointer
                  ${dragOver ? "border-primary bg-primary/5" : "border-muted-foreground/25 hover:border-primary/50 hover:bg-muted/40"}`}
                onClick={() => document.getElementById("file-input")?.click()}
              >
                <input
                  id="file-input"
                  type="file"
                  accept={ACCEPTED}
                  className="sr-only"
                  onChange={(e) => { const f = e.target.files?.[0]; if (f) pickFile(f); }}
                />

                {uploadedFile ? (
                  /* File selected state */
                  <div className="flex items-center gap-3 p-4">
                    {FILE_ICONS[getExt(uploadedFile.name)] ?? <File className="h-5 w-5 text-muted-foreground" />}
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sm truncate">{uploadedFile.name}</p>
                      <p className="text-xs text-muted-foreground">{(uploadedFile.size / 1024).toFixed(0)} KB · {getExt(uploadedFile.name).toUpperCase()}</p>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => { e.stopPropagation(); setUploadedFile(null); }}
                      className="text-muted-foreground hover:text-destructive p-1 rounded"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ) : (
                  /* Empty state */
                  <div className="flex flex-col items-center justify-center gap-2 py-8 px-4 text-center">
                    <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                      <Upload className="h-5 w-5 text-primary" />
                    </div>
                    <p className="font-medium text-sm">Drop your file here, or click to browse</p>
                    <p className="text-xs text-muted-foreground">Supports Excel (.xlsx, .xls, .csv), Word (.doc, .docx) and PDF</p>
                  </div>
                )}
              </div>

              {/* Supported formats hint */}
              <div className="flex items-center gap-4 text-xs text-muted-foreground">
                {[
                  { icon: <FileSpreadsheet className="h-3.5 w-3.5 text-green-600" />, label: "Excel / CSV" },
                  { icon: <FileText className="h-3.5 w-3.5 text-blue-500" />,         label: "Word (.docx)" },
                  { icon: <FileText className="h-3.5 w-3.5 text-red-500" />,          label: "PDF" },
                ].map(({ icon, label }) => (
                  <span key={label} className="flex items-center gap-1">{icon}{label}</span>
                ))}
              </div>

              {/* Title */}
              <div className="space-y-1.5">
                <Label htmlFor="q-title">Questionnaire title</Label>
                <Input
                  id="q-title"
                  placeholder="e.g. Acme Corp — Security Assessment 2026"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  required
                />
              </div>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={resetDialog} disabled={processing}>Cancel</Button>
                <Button type="submit" disabled={!uploadedFile || !newTitle.trim() || processing} className="min-w-[120px]">
                  {processing ? (
                    <span className="flex items-center gap-2">
                      <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z"/>
                      </svg>
                      Parsing…
                    </span>
                  ) : (
                    <span className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4" />Upload & parse</span>
                  )}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: "Total",     value: questionnaires.length,                                           color: "text-slate-700" },
          { label: "In review", value: questionnaires.filter((q) => q.status === "in_review").length,   color: "text-amber-600" },
          { label: "Completed", value: questionnaires.filter((q) => q.status === "completed").length,   color: "text-green-600" },
        ].map((s) => (
          <Card key={s.label}>
            <CardContent className="pt-4 pb-3">
              <p className={`text-3xl font-bold ${s.color}`}>{s.value}</p>
              <p className="text-xs text-muted-foreground mt-0.5">{s.label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* List */}
      {questionnaires.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <FileQuestion className="h-12 w-12 text-muted-foreground/30 mb-4" />
          <p className="text-muted-foreground">No questionnaires yet.</p>
          <p className="text-sm text-muted-foreground">Click "New questionnaire" to get started.</p>
        </div>
      ) : (
        <Card>
          <CardHeader className="pb-3"><CardTitle className="text-base">All questionnaires</CardTitle></CardHeader>
          <CardContent className="p-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-slate-50">
                  {["Title","Status","Assigned to","Uploaded",""].map((h) => (
                    <th key={h} className="text-left px-4 py-2.5 font-medium text-muted-foreground">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {questionnaires.map((q) => (
                  <tr key={q.id} className="border-b last:border-0 hover:bg-slate-50/50 transition-colors">
                    <td className="px-4 py-3 font-medium max-w-xs truncate">{q.title}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLES[q.status] ?? "bg-slate-100 text-slate-600"}`}>
                        {STATUS_LABELS[q.status] ?? q.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground text-xs">
                      {q.assigned_to ? ASSIGNEE[q.assigned_to] ?? q.assigned_to : "—"}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground text-xs">
                      <span className="flex items-center gap-1"><Calendar className="h-3.5 w-3.5" />{new Date(q.created_at).toLocaleDateString()}</span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-2">
                        <Button size="sm" variant="outline" className="gap-1 h-7 text-xs"
                          onClick={() => navigate(`/questionnaires/${q.id}/review`)}>
                          <ArrowRight className="h-3 w-3" /> Review
                        </Button>
                        {user?.role === "admin" && (
                          <Button size="sm" variant="ghost" className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                            onClick={() => handleDelete(q.id)}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
