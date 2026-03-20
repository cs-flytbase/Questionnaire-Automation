import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface Props {
  open: boolean;
  onClose: () => void;
  onConfirm: (reason: string, rejectionType: string) => void;
}

const REJECTION_TYPES = [
  { value: "hallucination",    label: "Hallucination / fabricated fact" },
  { value: "wrong_context",    label: "Wrong context / scope" },
  { value: "outdated",         label: "Outdated information" },
  { value: "missing_qualifier", label: "Missing important qualifier" },
  { value: "unknown",          label: "Other" },
];

export function RejectDialog({ open, onClose, onConfirm }: Props) {
  const [reason, setReason] = useState("");
  const [rejectionType, setRejectionType] = useState("unknown");

  function handleConfirm() {
    onConfirm(reason, rejectionType);
    setReason("");
    setRejectionType("unknown");
    onClose();
  }

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Reject answer</DialogTitle>
          <p className="text-sm text-muted-foreground">
            This will flag the answer and store it as a negative example to improve future generation.
          </p>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label>Rejection type</Label>
            <Select value={rejectionType} onValueChange={setRejectionType}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {REJECTION_TYPES.map((t) => (
                  <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Reason <span className="text-muted-foreground">(optional)</span></Label>
            <Textarea
              placeholder="Describe why this answer is wrong or misleading…"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
            />
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button variant="destructive" onClick={handleConfirm}>Reject answer</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
