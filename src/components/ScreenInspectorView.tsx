import React, { useRef, useState } from "react";
import { Check, Copy, ImageUp, Play, RefreshCw } from "lucide-react";
import { AgentMode, AgentStep } from "../types";

interface ScreenInspectorViewProps {
  currentSimFrame: string | null;
  defaultMode: AgentMode;
  defaultDirective: string;
}

export const ScreenInspectorView: React.FC<ScreenInspectorViewProps> = ({
  currentSimFrame,
  defaultMode,
  defaultDirective,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(currentSimFrame);
  const [imageMime, setImageMime] = useState<string>("image/jpeg");
  const [imageLabel, setImageLabel] = useState<string>("Current Simulator Frame");
  const [mode, setMode] = useState<AgentMode>(defaultMode);
  const [directive, setDirective] = useState<string>(defaultDirective);
  const [handledInput, setHandledInput] = useState<string>("");
  const [result, setResult] = useState<AgentStep | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageMime(file.type || "image/png");
    setImageLabel(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setImageDataUrl(reader.result);
        setResult(null);
        setError(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const useCurrentSimFrame = () => {
    if (!currentSimFrame) return;
    setImageDataUrl(currentSimFrame);
    setImageMime("image/jpeg");
    setImageLabel("Current Simulator Frame");
    setResult(null);
    setError(null);
  };

  const runAnalysis = async () => {
    if (!imageDataUrl) return;
    setLoading(true);
    setError(null);
    try {
      const handledMatches = handledInput
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const res = await fetch("/api/agent/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: imageDataUrl,
          mimeType: imageMime,
          mode,
          directive,
          handledMatches,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Analysis request failed.");
      }
      setResult(data.step as AgentStep);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to inspect screenshot.");
    } finally {
      setLoading(false);
    }
  };

  const handleCopyJson = () => {
    if (!result) return;
    navigator.clipboard.writeText(JSON.stringify(result, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const wordCount = result?.reply_text
    ? result.reply_text.trim().split(/\s+/).filter(Boolean).length
    : 0;
  const hasEmDash = result?.reply_text ? /[—–]/.test(result.reply_text) : false;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left: Screenshot Upload + Annotated Viewer (5 cols) */}
      <div className="lg:col-span-5 bg-[#12151C] border border-white/[0.08] rounded-xl p-6 space-y-5">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
          <div>
            <h2 className="text-sm font-semibold text-slate-100">
              Screenshot Input
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 truncate max-w-[220px]">
              {imageLabel}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={useCurrentSimFrame}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:text-white bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] transition-colors whitespace-nowrap cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Use Sim
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-100 bg-white/[0.08] hover:bg-white/[0.14] border border-white/[0.1] transition-colors whitespace-nowrap cursor-pointer"
            >
              <ImageUp className="w-3.5 h-3.5" />
              Upload
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>
        </div>

        <div className="flex justify-center">
          {imageDataUrl ? (
            <div className="relative w-full max-w-[300px] rounded-2xl overflow-hidden border border-white/[0.12] bg-[#0B0D11]">
              <img
                src={imageDataUrl}
                alt="Hinge Screenshot for Inspection"
                referrerPolicy="no-referrer"
                className="w-full h-auto block"
              />
              {result &&
                typeof result.target_x === "number" &&
                typeof result.target_y === "number" && (
                  <div
                    style={{
                      left: `${(result.target_x / 1000) * 100}%`,
                      top: `${(result.target_y / 1000) * 100}%`,
                    }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                  >
                    <div className="w-7 h-7 rounded-full border-2 border-emerald-400 bg-emerald-500/25 flex items-center justify-center">
                      <div className="w-1.5 h-1.5 rounded-full bg-emerald-300" />
                    </div>
                    <div className="mt-1 px-1.5 py-0.5 rounded bg-[#0B0D11]/90 border border-emerald-400/50 text-[10px] font-mono tabular-nums text-emerald-300 whitespace-nowrap">
                      Target ({result.target_x}, {result.target_y})
                    </div>
                  </div>
                )}
              {result &&
                typeof result.send_x === "number" &&
                typeof result.send_y === "number" && (
                  <div
                    style={{
                      left: `${(result.send_x / 1000) * 100}%`,
                      top: `${(result.send_y / 1000) * 100}%`,
                    }}
                    className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none"
                  >
                    <div className="w-6 h-6 rounded-full border-2 border-sky-400 bg-sky-500/25 flex items-center justify-center">
                      <div className="w-1.5 h-1.5 rounded-full bg-sky-300" />
                    </div>
                    <div className="mt-1 -translate-x-1/2 px-1.5 py-0.5 rounded bg-[#0B0D11]/90 border border-sky-400/50 text-[10px] font-mono tabular-nums text-sky-300 whitespace-nowrap">
                      Send ({result.send_x}, {result.send_y})
                    </div>
                  </div>
                )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full h-80 rounded-xl border border-dashed border-white/[0.14] hover:border-white/[0.28] bg-[#0B0D11] flex flex-col items-center justify-center gap-3 text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
            >
              <ImageUp className="w-7 h-7" />
              <span className="text-xs font-medium">
                Upload a Hinge Matches or Chat screenshot
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Right: Prompt Parameters + Structured Decision Output (7 cols) */}
      <div className="lg:col-span-7 space-y-6">
        <div className="bg-[#12151C] border border-white/[0.08] rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Agent Test Parameters
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Evaluate any screenshot against the exact Hinge system prompt and JSON schema
              </p>
            </div>
            <div className="flex items-center p-1 bg-[#0B0D11] border border-white/[0.08] rounded-lg">
              <button
                type="button"
                onClick={() => setMode("AUTO_SPARK")}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  mode === "AUTO_SPARK"
                    ? "bg-white/[0.1] text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Auto-Spark
              </button>
              <button
                type="button"
                onClick={() => setMode("DIRECTIVE")}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  mode === "DIRECTIVE"
                    ? "bg-white/[0.1] text-white"
                    : "text-slate-400 hover:text-slate-200"
                }`}
              >
                Directive
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="inspector-directive"
                className="block text-xs font-medium text-slate-300"
              >
                User Directive (active in Directive mode)
              </label>
              <input
                id="inspector-directive"
                type="text"
                value={directive}
                onChange={(e) => setDirective(e.target.value)}
                placeholder="Ask if she's free for coffee in Davis Square Thursday"
                className="w-full px-3.5 py-2.5 text-sm bg-[#0B0D11] border border-white/[0.1] focus:border-emerald-500/60 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="inspector-handled"
                className="block text-xs font-medium text-slate-300"
              >
                Handled Matches (comma-separated names to skip)
              </label>
              <input
                id="inspector-handled"
                type="text"
                value={handledInput}
                onChange={(e) => setHandledInput(e.target.value)}
                placeholder="e.g., Maya, Chloe"
                className="w-full px-3.5 py-2.5 text-sm bg-[#0B0D11] border border-white/[0.1] focus:border-emerald-500/60 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none font-mono"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-2">
            <span className="text-xs text-slate-400">
              Coordinates normalized to 0–1000 scale
            </span>
            <button
              type="button"
              onClick={runAnalysis}
              disabled={loading || !imageDataUrl}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              {loading ? "Analyzing Screenshot..." : "Run Vision Inspection"}
            </button>
          </div>

          {error && (
            <div className="p-3.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
              {error}
            </div>
          )}
        </div>

        {/* Structured Result Panel */}
        <div className="bg-[#12151C] border border-white/[0.08] rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
            <div>
              <h2 className="text-sm font-semibold text-slate-100">
                Structured Agent Output
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {result
                  ? `${result.action}${result.match_name ? ` · ${result.match_name}` : ""}`
                  : "Run vision inspection to inspect coordinates and reply quality"}
              </p>
            </div>
            {result && (
              <button
                type="button"
                onClick={handleCopyJson}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:text-white bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] transition-colors whitespace-nowrap cursor-pointer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? "Copied" : "Copy JSON"}
              </button>
            )}
          </div>

          {result ? (
            <div className="space-y-5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-5 border-b border-white/[0.06]">
                <div>
                  <div className="text-xs text-slate-400">Action</div>
                  <div className="text-sm font-mono font-medium text-emerald-400 mt-1">
                    {result.action}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Match</div>
                  <div className="text-sm font-medium text-slate-100 mt-1">
                    {result.match_name || "None"}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Target (x, y)</div>
                  <div className="text-sm font-mono tabular-nums text-slate-200 mt-1">
                    {typeof result.target_x === "number" && typeof result.target_y === "number"
                      ? `${result.target_x}, ${result.target_y}`
                      : "—"}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-slate-400">Send (x, y)</div>
                  <div className="text-sm font-mono tabular-nums text-slate-200 mt-1">
                    {typeof result.send_x === "number" && typeof result.send_y === "number"
                      ? `${result.send_x}, ${result.send_y}`
                      : "—"}
                  </div>
                </div>
              </div>

              {result.reply_text && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Generated Reply</span>
                    <span className="font-mono tabular-nums">
                      {wordCount} words · {hasEmDash ? "Contains em dash" : "No em dashes"}
                    </span>
                  </div>
                  <div className="p-3.5 rounded-lg bg-[#0B0D11] border border-white/[0.08] text-sm text-slate-100 leading-relaxed">
                    {result.reply_text}
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <div className="text-xs text-slate-400">Reasoning</div>
                <p className="text-sm text-slate-300 leading-relaxed">
                  {result.reason}
                </p>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs text-slate-400">Raw JSON Payload</div>
                <pre className="p-4 rounded-lg bg-[#0B0D11] border border-white/[0.08] text-xs font-mono text-slate-300 overflow-x-auto leading-relaxed">
                  {JSON.stringify(result, null, 2)}
                </pre>
              </div>
            </div>
          ) : (
            <div className="py-12 text-center text-xs text-slate-500">
              No inspection run yet. Upload a screenshot or use the current simulator frame, then click Run Vision Inspection.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
