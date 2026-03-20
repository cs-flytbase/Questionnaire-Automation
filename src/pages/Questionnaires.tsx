import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle,
  DialogFooter, DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Plus, FileQuestion, ArrowRight, Loader2 } from "lucide-react";
import type { Questionnaire } from "@/types";

const STATUS_COLORS: Record<string, string> = {
  pending:     "bg-gray-100 text-gray-700",
  processing:  "bg-blue-100 text-blue-700",
  completed:   "bg-green-100 text-green-700",
  failed:      "bg-red-100 text-red-700",
};

export default function Questionnaires() {
  const { user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [questionnaires, setQuestionnaires] = useState<Questionnaire[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");

  async function fetchQuestionnaires() {
    setLoading(true);
    const { data, error } = await supabase
      .from("questionnaires")
      .select("id, title, status, assigned_to, created_at")
      .order("created_at", { ascending: false });
    if (error) toast({ title: "Error loading questionnaires", description: error.message, variant: "destructive" });
    else setQuestionnaires((data as Questionnaire[]) ?? []);
    setLoading(false);
  }

  useEffect(() => { fetchQuestionnaires(); }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setCreating(true);
    const { error } = await supabase.from("questionnaires").insert({
      title: newTitle.trim(),
      status: "pending",
      assigned_to: user?.id ?? null,
    });
    setCreating(false);
    if (error) { toast({ title: "Failed to create", description: error.message, variant: "destructive" }); return; }
    setNewTitle("");
    setDialogOpen(false);
    toast({ title: "Questionnaire created" });
    fetchQuestionnaires();
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">Questionnaires</h1>
          <p className="text-muted-foreground text-sm mt-0.5">Manage and review AI-generated answers</p>
        </div>

        {user?.role === "admin" && (
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4 mr-2" />
                New questionnaire
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Create questionnaire</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleCreate} className="space-y-4 pt-2">
                <div className="space-y-1.5">
                  <Label htmlFor="title">Title</Label>
                  <Input
                    id="title"
                    placeholder="e.g. Security Vendor Assessment Q1 2026"
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    required
                  />
                </div>
                <DialogFooter>
                  <Button type="submit" disabled={creating}>
                    {creating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Create
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        )}
      </div>

      {loading ? (
        <div className="flex justify-center py-16 text-muted-foreground">
          <Loader2 className="h-6 w-6 animate-spin" />
        </div>
      ) : questionnaires.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <FileQuestion className="h-12 w-12 text-muted-foreground/30 mb-4" />
          <p className="text-muted-foreground">No questionnaires yet.</p>
          {user?.role === "admin" && (
            <p className="text-sm text-muted-foreground">Click "New questionnaire" to get started.</p>
          )}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {questionnaires.map((q) => (
            <Card
              key={q.id}
              className="cursor-pointer hover:shadow-md transition-shadow group"
              onClick={() => navigate(`/questionnaires/${q.id}/review`)}
            >
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <CardTitle className="text-base font-semibold leading-snug line-clamp-2">
                    {q.title}
                  </CardTitle>
                  <ArrowRight className="h-4 w-4 shrink-0 text-muted-foreground group-hover:text-primary transition-colors mt-0.5" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-between">
                  <span
                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium capitalize ${STATUS_COLORS[q.status] ?? "bg-gray-100 text-gray-700"}`}
                  >
                    {q.status}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {new Date(q.created_at).toLocaleDateString()}
                  </span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
