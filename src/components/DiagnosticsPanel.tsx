import { useState } from "react";
import { ChevronDown, ChevronRight, AlertTriangle, CheckCircle } from "lucide-react";
import { cn } from "@/lib/utils";

interface SignalBreakdown {
  retrieval?: number;
  agreement?: number;
  self_eval?: number;
  grounding?: number;
}

interface Validation {
  validator: string;
  passed: boolean;
  score: number;
  flags: string[];
}

interface Props {
  confidence: number;
  confidence_tier: string;
  signal_breakdown?: SignalBreakdown;
  validations?: Validation[];
  cache_hit?: boolean;
}

function SignalBar({ label, value }: { label: string; value: number }) {
  const pct = Math.round(value * 100);
  return (
    <div className="flex items-center gap-2">
      <span className="w-28 shrink-0 text-xs text-muted-foreground">{label}</span>
      <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
        <div
          className={cn(
            "h-full rounded-full transition-all",
            pct >= 75 ? "bg-green-500" : pct >= 45 ? "bg-yellow-500" : "bg-red-400",
          )}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="w-8 text-right text-xs font-mono">{pct}%</span>
    </div>
  );
}

export function DiagnosticsPanel({
  confidence,
  confidence_tier,
  signal_breakdown,
  validations = [],
  cache_hit,
}: Props) {
  const [open, setOpen] = useState(false);

  const failedValidations = validations.filter((v) => !v.passed);
  const allFlags = validations.flatMap((v) => v.flags);

  return (
    <div className="border rounded-lg mt-2 text-sm overflow-hidden">
      <button
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between px-3 py-2 hover:bg-muted/50 transition-colors"
      >
        <span className="flex items-center gap-1.5 font-medium">
          {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
          Diagnostics
          {failedValidations.length > 0 && (
            <span className="ml-1 rounded-full bg-orange-100 text-orange-700 text-xs px-1.5 py-0.5">
              {failedValidations.length} warning{failedValidations.length > 1 ? "s" : ""}
            </span>
          )}
        </span>
        <span className="text-muted-foreground text-xs">
          {cache_hit ? "cached" : `${Math.round(confidence * 100)}% • ${confidence_tier}`}
        </span>
      </button>

      {open && (
        <div className="px-3 pb-3 space-y-3 border-t">
          {cache_hit && (
            <div className="flex items-center gap-1.5 pt-2 text-green-700 text-xs">
              <CheckCircle className="h-3.5 w-3.5" />
              Served from semantic cache
            </div>
          )}

          {signal_breakdown && Object.keys(signal_breakdown).length > 0 && (
            <div className="pt-2 space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                Confidence signals
              </p>
              {signal_breakdown.retrieval != null && (
                <SignalBar label="Retrieval" value={signal_breakdown.retrieval} />
              )}
              {signal_breakdown.agreement != null && (
                <SignalBar label="Agreement" value={signal_breakdown.agreement} />
              )}
              {signal_breakdown.self_eval != null && (
                <SignalBar label="LLM self-eval" value={signal_breakdown.self_eval} />
              )}
              {signal_breakdown.grounding != null && (
                <SignalBar label="Grounding" value={signal_breakdown.grounding} />
              )}
            </div>
          )}

          {allFlags.length > 0 && (
            <div className="pt-1 space-y-1">
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                Validation flags
              </p>
              {allFlags.map((flag, i) => (
                <div key={i} className="flex items-center gap-1.5 text-orange-700">
                  <AlertTriangle className="h-3 w-3 shrink-0" />
                  <span className="text-xs font-mono">{flag}</span>
                </div>
              ))}
            </div>
          )}

          {allFlags.length === 0 && !cache_hit && (
            <div className="flex items-center gap-1.5 pt-2 text-green-700 text-xs">
              <CheckCircle className="h-3.5 w-3.5" />
              All validations passed
            </div>
          )}
        </div>
      )}
    </div>
  );
}
