import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";

export interface ContextProfile {
  deployment: string;
  region: string;
  cloud_provider: string;
  hard_constraints: string[];
  soft_preferences: string[];
}

interface Props {
  open: boolean;
  onClose: () => void;
  onSubmit: (profile: ContextProfile) => void;
}

const DEFAULT: ContextProfile = {
  deployment: "",
  region: "",
  cloud_provider: "",
  hard_constraints: [],
  soft_preferences: [],
};

export function ContextForm({ open, onClose, onSubmit }: Props) {
  const [form, setForm] = useState<ContextProfile>(DEFAULT);
  const [hardText, setHardText] = useState("");
  const [softText, setSoftText] = useState("");

  function handleSubmit() {
    onSubmit({
      ...form,
      hard_constraints: hardText.split("\n").map((s) => s.trim()).filter(Boolean),
      soft_preferences: softText.split("\n").map((s) => s.trim()).filter(Boolean),
    });
    onClose();
  }

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Context Profile</DialogTitle>
          <p className="text-sm text-muted-foreground">
            Provide deployment context to generate more accurate answers.
          </p>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <Label>Deployment type</Label>
              <Select
                value={form.deployment}
                onValueChange={(v) => setForm((f) => ({ ...f, deployment: v }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select…" />
                </SelectTrigger>
                <SelectContent>
                  {["Cloud", "On-premises", "Hybrid", "Customer-managed"].map((o) => (
                    <SelectItem key={o} value={o}>{o}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label>Region</Label>
              <Select
                value={form.region}
                onValueChange={(v) => setForm((f) => ({ ...f, region: v }))}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select…" />
                </SelectTrigger>
                <SelectContent>
                  {["Global", "EU only", "US only", "APAC"].map((o) => (
                    <SelectItem key={o} value={o}>{o}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Cloud provider <span className="text-muted-foreground">(optional)</span></Label>
            <Input
              placeholder="e.g. AWS, Azure, GCP"
              value={form.cloud_provider}
              onChange={(e) => setForm((f) => ({ ...f, cloud_provider: e.target.value }))}
            />
          </div>

          <div className="space-y-1.5">
            <Label>Hard constraints</Label>
            <p className="text-xs text-muted-foreground">One per line. These will be enforced in every answer.</p>
            <Textarea
              placeholder={"Must be GDPR compliant\nData must not leave EU\nNo third-party sub-processors"}
              value={hardText}
              onChange={(e) => setHardText(e.target.value)}
              rows={3}
            />
          </div>

          <div className="space-y-1.5">
            <Label>Soft preferences</Label>
            <p className="text-xs text-muted-foreground">One per line. Guidance for tone and framing.</p>
            <Textarea
              placeholder={"Prefer concise answers\nUse ISO 27001 terminology"}
              value={softText}
              onChange={(e) => setSoftText(e.target.value)}
              rows={3}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Skip</Button>
          <Button onClick={handleSubmit}>Generate answers</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
