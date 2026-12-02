import React, { useMemo, useState } from "react";
import { Download, Search, Trash2 } from "lucide-react";
import { AgentMode, SentLogItem } from "../types";

interface SentHistoryViewProps {
  history: SentLogItem[];
  onClearHistory: () => void;
}

export const SentHistoryView: React.FC<SentHistoryViewProps> = ({
  history,
  onClearHistory,
}) => {
  const [query, setQuery] = useState("");
  const [modeFilter, setModeFilter] = useState<"ALL" | AgentMode>("ALL");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return history.filter((item) => {
      if (modeFilter !== "ALL" && item.mode !== modeFilter) return false;
      if (!q) return true;
      return (
        item.match_name.toLowerCase().includes(q) ||
        item.reply_text.toLowerCase().includes(q)
      );
    });
  }, [history, query, modeFilter]);

  const exportCsv = () => {
    const headers = ["Match", "Mode", "Delivery", "Reply Text", "Timestamp"];
    const rows = filtered.map((h) => [
      h.match_name,
      h.mode,
      h.source,
      `"${h.reply_text.replace(/"/g, '""')}"`,
      h.time,
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "hinge-sent-history.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-[#12151C] border border-white/[0.08] rounded-xl p-6 space-y-5">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
        <div>
          <h2 className="text-base font-semibold text-slate-100">
            Sent Message Log
          </h2>
          <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
            {filtered.length} {filtered.length === 1 ? "entry" : "entries"} shown · Deduplicated by match per sweep
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search match or text..."
              className="pl-8 pr-3 py-1.5 text-xs bg-[#0B0D11] border border-white/[0.1] focus:border-emerald-500/60 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none w-52"
            />
          </div>

          <div className="flex items-center p-0.5 bg-[#0B0D11] border border-white/[0.08] rounded-lg">
            {(["ALL", "AUTO_SPARK", "DIRECTIVE"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setModeFilter(m)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  modeFilter === m
                    ? "bg-white/[0.1] text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                {m === "ALL" ? "All" : m === "AUTO_SPARK" ? "Auto-Spark" : "Directive"}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={exportCsv}
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-200 bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-40 border border-white/[0.08] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>

          {history.length > 0 && (
            <button
              type="button"
              onClick={onClearHistory}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-rose-300 hover:text-rose-200 bg-rose-500/10 hover:bg-rose-500/15 border border-rose-500/25 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear
            </button>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="py-16 text-center space-y-2">
          <p className="text-sm font-medium text-slate-300">
            No sent messages recorded yet
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Turn the agent ON in the Control Center or approve a queued draft to record outbound openers and replies here.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.08] text-xs text-slate-400">
                <th className="py-2.5 pr-4 font-medium w-32">Match</th>
                <th className="py-2.5 pr-4 font-medium w-28">Strategy</th>
                <th className="py-2.5 pr-4 font-medium w-36">Delivery</th>
                <th className="py-2.5 pr-6 font-medium">Message Sent</th>
                <th className="py-2.5 font-medium text-right w-36">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] text-xs">
              {filtered.map((item) => (
                <tr
                  key={item.id}
                  className="hover:bg-white/[0.02] transition-colors align-middle"
                >
                  <td className="py-3 pr-4 font-medium text-slate-100 whitespace-nowrap">
                    {item.match_name}
                  </td>
                  <td className="py-3 pr-4 text-slate-400 whitespace-nowrap">
                    {item.mode === "AUTO_SPARK" ? "Auto-Spark" : "Directive"}
                  </td>
                  <td className="py-3 pr-4 text-slate-400 whitespace-nowrap">
                    {item.source}
                  </td>
                  <td className="py-3 pr-6 text-slate-200 leading-relaxed">
                    {item.reply_text}
                  </td>
                  <td className="py-3 text-right font-mono tabular-nums text-slate-500 whitespace-nowrap">
                    {item.time}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
