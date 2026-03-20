import { useState } from "react";
import { ChevronDown, ChevronUp, FileText } from "lucide-react";
import type { AnswerSource } from "@/types";

interface SourcePanelProps {
  sources: AnswerSource[];
}

export function SourcePanel({ sources }: SourcePanelProps) {
  const [open, setOpen] = useState(false);

  if (!sources || sources.length === 0) return null;

  return (
    <div className="mt-2">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1 text-xs text-blue-600 hover:text-blue-800 transition-colors"
      >
        {open ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
        {open ? "Hide sources" : `View ${sources.length} source${sources.length !== 1 ? "s" : ""}`}
      </button>

      {open && (
        <div className="mt-2 space-y-1.5">
          {sources.map((src, i) => (
            <div
              key={i}
              className="flex gap-2 rounded-md bg-blue-50 px-3 py-2 text-xs"
            >
              <FileText className="h-3.5 w-3.5 text-blue-400 mt-0.5 shrink-0" />
              <div>
                <span className="font-semibold text-blue-900">{src.source_doc_title}</span>
                <span className="text-blue-600 ml-1">
                  (score: {(src.score * 100).toFixed(0)}%)
                </span>
                <p className="text-gray-600 mt-0.5">{src.text.slice(0, 160)}…</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
