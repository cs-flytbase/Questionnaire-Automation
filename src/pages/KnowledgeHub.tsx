import { useState } from "react";
import { MOCK_DOCUMENTS, MOCK_KB_ENTRIES } from "@/lib/mock-data";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
  DialogFooter, DialogTrigger,
} from "@/components/ui/dialog";
import { Plus, Trash2, Pencil, BookOpen, FileText, Loader2 } from "lucide-react";
import type { Document, KbEntry } from "@/types";

export default function KnowledgeHub() {
  const { user } = useAuth();

  const [tab, setTab] = useState<"documents" | "entries">("documents");
  const [docs, setDocs] = useState<Document[]>(MOCK_DOCUMENTS);
  const [entries, setEntries] = useState<KbEntry[]>(MOCK_KB_ENTRIES.filter((e) => e.is_active));
  const [entryDialog, setEntryDialog] = useState(false);
  const [editingEntry, setEditingEntry] = useState<KbEntry | null>(null);
  const [entryForm, setEntryForm] = useState({ question: "", answer: "", source_label: "Manual entry" });
  const [saving, setSaving] = useState(false);

  function toggleSync(docId: string, current: boolean) {
    setDocs((prev) => prev.map((d) => d.id === docId
      ? { ...d, is_synced: !current, synced_at: new Date().toISOString() } : d));
  }

  function openNewEntry() {
    setEditingEntry(null);
    setEntryForm({ question: "", answer: "", source_label: "Manual entry" });
    setEntryDialog(true);
  }

  function openEditEntry(entry: KbEntry) {
    setEditingEntry(entry);
    setEntryForm({ question: entry.question, answer: entry.answer, source_label: entry.source_label });
    setEntryDialog(true);
  }

  async function handleSaveEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!entryForm.question.trim() || !entryForm.answer.trim()) return;
    setSaving(true);
    await new Promise((r) => setTimeout(r, 400)); // simulate save
    if (editingEntry) {
      setEntries((prev) => prev.map((en) => en.id === editingEntry.id
        ? { ...en, ...entryForm, updated_at: new Date().toISOString() } : en));
    } else {
      const ne: KbEntry = {
        id: `k${Date.now()}`, ...entryForm, trust_tier: 1, is_active: true,
        created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
      };
      setEntries((prev) => [ne, ...prev]);
    }
    setSaving(false); setEntryDialog(false);
  }

  function deleteEntry(entryId: string) {
    setEntries((prev) => prev.filter((e) => e.id !== entryId));
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Knowledge Hub</h1>
          <p className="text-muted-foreground text-sm mt-0.5">
            Manage documents and manual Q&amp;A entries for retrieval
          </p>
        </div>
        {tab === "entries" && (
          <Button onClick={openNewEntry}>
            <Plus className="h-4 w-4 mr-2" /> Add Q&amp;A entry
          </Button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b mb-6">
        {(["documents", "entries"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`px-4 py-2 text-sm font-medium capitalize border-b-2 transition-colors -mb-px ${
              tab === t ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {t === "documents" ? (
              <span className="flex items-center gap-1.5"><FileText className="h-4 w-4" /> Documents ({docs.length})</span>
            ) : (
              <span className="flex items-center gap-1.5"><BookOpen className="h-4 w-4" /> Manual Q&amp;A ({entries.length})</span>
            )}
          </button>
        ))}
      </div>

      {tab === "documents" ? (
        /* ── Documents table ── */
        docs.length === 0 ? (
          <p className="text-center py-16 text-muted-foreground">No documents ingested yet.</p>
        ) : (
          <div className="rounded-lg border overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground">Title</th>
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground">Type</th>
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground">Trust tier</th>
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground">Status</th>
                  <th className="px-4 py-3 text-left font-medium text-muted-foreground">Synced</th>
                </tr>
              </thead>
              <tbody>
                {docs.map((doc) => (
                  <tr key={doc.id} className="border-b hover:bg-muted/30 transition-colors">
                    <td className="px-4 py-3 font-medium">{doc.title}</td>
                    <td className="px-4 py-3 text-muted-foreground uppercase text-xs">{doc.file_type}</td>
                    <td className="px-4 py-3 text-muted-foreground">{doc.trust_tier}</td>
                    <td className="px-4 py-3">
                      <span className="text-xs capitalize">{doc.status}</span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Switch
                          checked={doc.is_synced}
                          onCheckedChange={() => toggleSync(doc.id, doc.is_synced)}
                        />
                        <span className={`text-xs font-medium ${doc.is_synced ? "text-green-700" : "text-muted-foreground"}`}>
                          {doc.is_synced ? "Synced" : "Excluded"}
                        </span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : (
        /* ── Manual Q&A entries ── */
        entries.length === 0 ? (
          <div className="text-center py-16">
            <p className="text-muted-foreground">No manual entries yet.</p>
            <Button variant="outline" className="mt-3" onClick={openNewEntry}>
              <Plus className="h-4 w-4 mr-2" /> Add first entry
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            {entries.map((entry) => (
              <div key={entry.id} className="rounded-lg border bg-card p-4 hover:shadow-sm transition-shadow">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-sm">Q: {entry.question}</p>
                    <p className="text-muted-foreground text-sm mt-1 line-clamp-2">A: {entry.answer}</p>
                    <p className="text-xs text-muted-foreground mt-2">
                      Source: {entry.source_label} · {new Date(entry.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <div className="flex gap-1 shrink-0">
                    <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => openEditEntry(entry)}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-8 w-8 text-destructive hover:text-destructive"
                      onClick={() => deleteEntry(entry.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {/* Add / Edit Entry Dialog */}
      <Dialog open={entryDialog} onOpenChange={setEntryDialog}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingEntry ? "Edit Q&A entry" : "Add Q&A entry"}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveEntry} className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label htmlFor="eq">Question</Label>
              <Input
                id="eq"
                placeholder="What is your data retention policy?"
                value={entryForm.question}
                onChange={(e) => setEntryForm((f) => ({ ...f, question: e.target.value }))}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ea">Answer</Label>
              <Textarea
                id="ea"
                placeholder="We retain customer data for 7 years in accordance with…"
                value={entryForm.answer}
                onChange={(e) => setEntryForm((f) => ({ ...f, answer: e.target.value }))}
                required
                className="min-h-[120px]"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="esl">Source label</Label>
              <Input
                id="esl"
                placeholder="Manual entry"
                value={entryForm.source_label}
                onChange={(e) => setEntryForm((f) => ({ ...f, source_label: e.target.value }))}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setEntryDialog(false)}>Cancel</Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {editingEntry ? "Save changes" : "Add entry"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
