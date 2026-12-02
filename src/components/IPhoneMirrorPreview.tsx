import React from "react";
import { ArrowLeft, ChevronDown, ChevronUp, Crosshair, RotateCcw, Smartphone } from "lucide-react";
import { AgentStep, RuntimeTarget } from "../types";
import { RenderedRowHitbox } from "../utils/screenRenderer";

interface IPhoneMirrorPreviewProps {
  frameDataUrl: string | null;
  runtimeTarget: RuntimeTarget;
  activeMatchName: string | null;
  lastStep: AgentStep | null;
  isAnalyzing: boolean;
  hitboxes: RenderedRowHitbox[];
  scrollOffset: number;
  onSelectMatch: (matchId: string) => void;
  onGoBack: () => void;
  onScroll: (delta: number) => void;
  onStepOnce: () => void;
  onResetSim: () => void;
}

export const IPhoneMirrorPreview: React.FC<IPhoneMirrorPreviewProps> = ({
  frameDataUrl,
  runtimeTarget,
  activeMatchName,
  lastStep,
  isAnalyzing,
  hitboxes,
  scrollOffset,
  onSelectMatch,
  onGoBack,
  onScroll,
  onStepOnce,
  onResetSim,
}) => {
  const handleImageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (runtimeTarget !== "simulator") return;
    const rect = e.currentTarget.getBoundingClientRect();
    const normX = ((e.clientX - rect.left) / rect.width) * 1000;
    const normY = ((e.clientY - rect.top) / rect.height) * 1000;

    if (activeMatchName) {
      // Top-left back button region
      if (normX < 180 && normY > 55 && normY < 135) {
        onGoBack();
      }
      return;
    }

    // Matches list row click
    const pxY = (normY / 1000) * 844;
    const hit = hitboxes.find((h) => pxY >= h.topY && pxY <= h.bottomY);
    if (hit) {
      onSelectMatch(hit.matchId);
    }
  };

  const showTarget =
    lastStep &&
    typeof lastStep.target_x === "number" &&
    typeof lastStep.target_y === "number" &&
    (lastStep.action === "TAP_MATCH" || lastStep.action === "SEND_REPLY");

  const showSend =
    lastStep &&
    typeof lastStep.send_x === "number" &&
    typeof lastStep.send_y === "number" &&
    lastStep.action === "SEND_REPLY";

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
        <div>
          <h2 className="text-sm font-semibold text-slate-100">
            iPhone Mirroring Viewport
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            {runtimeTarget === "simulator"
              ? activeMatchName
                ? `Active thread · ${activeMatchName}`
                : "Matches list · Click any row or step with Gemini"
              : "Live frame from macOS Quartz bridge"}
          </p>
        </div>
        {runtimeTarget === "simulator" && (
          <div className="flex items-center gap-1.5 shrink-0">
            {activeMatchName ? (
              <button
                type="button"
                onClick={onGoBack}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onScroll(-180)}
                  disabled={scrollOffset <= 0}
                  title="Scroll up"
                  className="p-1.5 text-slate-400 hover:text-white disabled:opacity-35 bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] rounded-lg transition-colors cursor-pointer"
                >
                  <ChevronUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onScroll(180)}
                  title="Scroll down"
                  className="p-1.5 text-slate-400 hover:text-white bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] rounded-lg transition-colors cursor-pointer"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onResetSim}
              title="Reset simulated matches"
              className="p-1.5 text-slate-400 hover:text-white bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] rounded-lg transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* iPhone Bezel Container */}
      <div className="flex-1 flex flex-col items-center justify-center py-5">
        <div
          onClick={handleImageClick}
          className={`relative w-full max-w-[292px] aspect-[390/844] rounded-[34px] p-2 bg-[#161922] border border-white/[0.12] shadow-2xl overflow-hidden select-none ${
            runtimeTarget === "simulator" ? "cursor-pointer" : ""
          }`}
        >
          <div className="relative w-full h-full rounded-[26px] overflow-hidden bg-[#0B0D11]">
            {frameDataUrl ? (
              <img
                src={frameDataUrl}
                alt="iPhone Mirroring Hinge Screen"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover block"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center gap-3 px-6 text-center text-slate-500">
                <Smartphone className="w-7 h-7 text-slate-600" />
                <p className="text-xs leading-relaxed">
                  {runtimeTarget === "local_bridge"
                    ? "Waiting for a captured frame from your local macOS iPhone Mirroring window."
                    : "Rendering simulated Hinge viewport..."}
                </p>
              </div>
            )}

            {/* Analyzing shimmer bar */}
            {isAnalyzing && (
              <div className="absolute inset-x-0 top-0 h-1 bg-emerald-500/80 animate-pulse" />
            )}

            {/* Normalized Target Crosshair Overlay */}
            {showTarget && lastStep && (
              <div
                style={{
                  left: `${(lastStep.target_x! / 1000) * 100}%`,
                  top: `${(lastStep.target_y! / 1000) * 100}%`,
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none z-10"
              >
                <div className="w-7 h-7 rounded-full border-2 border-emerald-400 bg-emerald-500/25 flex items-center justify-center shadow-lg">
                  <div className="w-1.5 h-1.5 rounded-full bg-emerald-300" />
                </div>
                <div className="mt-1 px-1.5 py-0.5 rounded bg-[#0B0D11]/90 border border-emerald-400/50 text-[10px] font-mono tabular-nums text-emerald-300 whitespace-nowrap">
                  {lastStep.action === "TAP_MATCH" ? "Tap" : "Input"} ({lastStep.target_x}, {lastStep.target_y})
                </div>
              </div>
            )}

            {/* Normalized Send Button Crosshair Overlay */}
            {showSend && lastStep && (
              <div
                style={{
                  left: `${(lastStep.send_x! / 1000) * 100}%`,
                  top: `${(lastStep.send_y! / 1000) * 100}%`,
                }}
                className="absolute -translate-x-1/2 -translate-y-1/2 pointer-events-none z-10"
              >
                <div className="w-6 h-6 rounded-full border-2 border-sky-400 bg-sky-500/25 flex items-center justify-center shadow-lg">
                  <div className="w-1.5 h-1.5 rounded-full bg-sky-300" />
                </div>
                <div className="mt-1 -translate-x-1/2 px-1.5 py-0.5 rounded bg-[#0B0D11]/90 border border-sky-400/50 text-[10px] font-mono tabular-nums text-sky-300 whitespace-nowrap">
                  Send ({lastStep.send_x}, {lastStep.send_y})
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Last Action Telemetry Strip (clean unboxed metadata) */}
        <div className="w-full mt-5 pt-4 border-t border-white/[0.08] space-y-3">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="text-slate-400">Last decision</span>
            <span className="font-mono tabular-nums text-slate-200">
              {lastStep ? lastStep.action : "Idle"}
              {lastStep?.match_name ? ` · ${lastStep.match_name}` : ""}
            </span>
          </div>
          {lastStep?.reason && (
            <p className="text-xs text-slate-400 leading-relaxed">
              {lastStep.reason}
            </p>
          )}
          {runtimeTarget === "simulator" && (
            <button
              type="button"
              onClick={onStepOnce}
              disabled={isAnalyzing}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-xs font-medium bg-white/[0.06] hover:bg-white/[0.11] disabled:opacity-50 text-slate-100 border border-white/[0.1] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Crosshair className="w-3.5 h-3.5 text-emerald-400" />
              {isAnalyzing ? "Inspecting Frame with Gemini..." : "Inspect Current Frame Once"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
