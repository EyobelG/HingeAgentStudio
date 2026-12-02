import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Code2,
  History,
  LayoutDashboard,
  Power,
  ScanEye,
  Send,
  ShieldCheck,
  X,
} from "lucide-react";
import {
  ActivityLog,
  AgentMode,
  AgentStep,
  AppTab,
  DraftItem,
  LocalBridgeState,
  MatchThread,
  RuntimeTarget,
  SentLogItem,
} from "./types";
import { INITIAL_MATCHES } from "./data/mockMatches";
import {
  RenderedRowHitbox,
  renderHingeScreenToDataUrl,
} from "./utils/screenRenderer";
import { IPhoneMirrorPreview } from "./components/IPhoneMirrorPreview";
import { ScreenInspectorView } from "./components/ScreenInspectorView";
import { SentHistoryView } from "./components/SentHistoryView";
import { BridgeCodeView } from "./components/BridgeCodeView";

function formatNow(): string {
  return new Date().toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  });
}

function formatShortDate(): string {
  return new Date().toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

const TAB_META: Record<AppTab, { label: string; crumb: string; icon: React.ComponentType<{ className?: string }> }> = {
  control: { label: "Control Center", crumb: "Control Center", icon: LayoutDashboard },
  inspector: { label: "Screen Inspector", crumb: "Screen Inspector", icon: ScanEye },
  history: { label: "Sent History", crumb: "Sent History", icon: History },
  bridge: { label: "macOS Bridge & Code", crumb: "macOS Bridge & Code", icon: Code2 },
};

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>("control");
  const [runtimeTarget, setRuntimeTarget] = useState<RuntimeTarget>("simulator");

  // Agent configuration
  const [enabled, setEnabled] = useState(false);
  const [mode, setMode] = useState<AgentMode>("AUTO_SPARK");
  const [directive, setDirective] = useState(
    "Ask if she's free for coffee in Davis Square this Thursday"
  );
  const [directiveSavedNotice, setDirectiveSavedNotice] = useState(false);
  const [autopilot, setAutopilot] = useState(false);
  const [watchLoop, setWatchLoop] = useState(false);
  const [statusText, setStatusText] = useState(
    "Standby — turn agent ON or inspect a single frame"
  );

  // Simulator state
  const [matches, setMatches] = useState<MatchThread[]>(() =>
    structuredClone(INITIAL_MATCHES)
  );
  const [activeMatchId, setActiveMatchId] = useState<string | null>(null);
  const [scrollOffset, setScrollOffset] = useState(0);
  const [draftTypingPreview, setDraftTypingPreview] = useState<string>("");
  const [frameDataUrl, setFrameDataUrl] = useState<string | null>(null);
  const [hitboxes, setHitboxes] = useState<RenderedRowHitbox[]>([]);
  const [handledMatches, setHandledMatches] = useState<string[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [lastStep, setLastStep] = useState<AgentStep | null>(null);

  // Queues & logs
  const [pendingDrafts, setPendingDrafts] = useState<DraftItem[]>([]);
  const [draftEdits, setDraftEdits] = useState<Record<string, string>>({});
  const [sentHistory, setSentHistory] = useState<SentLogItem[]>([]);
  const [logs, setLogs] = useState<ActivityLog[]>([
    {
      id: "init-1",
      time: formatNow(),
      msg: "Studio initialized with 5 simulated Hinge threads (2 Your Turn, 2 New Matches, 1 Their Turn guard).",
      level: "info",
    },
  ]);

  // Local macOS bridge state
  const [bridgeUrl, setBridgeUrl] = useState("http://127.0.0.1:8765");
  const [bridgeConnected, setBridgeConnected] = useState(false);
  const [bridgeError, setBridgeError] = useState<string | null>(null);
  const [bridgeFrame, setBridgeFrame] = useState<string | null>(null);

  // Refs for async sweep safety
  const enabledRef = useRef(enabled);
  const modeRef = useRef(mode);
  const directiveRef = useRef(directive);
  const autopilotRef = useRef(autopilot);
  const watchLoopRef = useRef(watchLoop);
  const matchesRef = useRef(matches);
  const activeMatchIdRef = useRef(activeMatchId);
  const scrollOffsetRef = useRef(scrollOffset);
  const handledMatchesRef = useRef(handledMatches);
  const hitboxesRef = useRef(hitboxes);
  const stepInFlightRef = useRef(false);

  enabledRef.current = enabled;
  modeRef.current = mode;
  directiveRef.current = directive;
  autopilotRef.current = autopilot;
  watchLoopRef.current = watchLoop;
  matchesRef.current = matches;
  activeMatchIdRef.current = activeMatchId;
  scrollOffsetRef.current = scrollOffset;
  handledMatchesRef.current = handledMatches;
  hitboxesRef.current = hitboxes;

  const appendLog = useCallback(
    (msg: string, level: ActivityLog["level"] = "info", action?: AgentStep["action"]) => {
      setLogs((prev) => [
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          time: formatNow(),
          msg,
          action,
          level,
        },
        ...prev.slice(0, 59),
      ]);
      setStatusText(msg);
    },
    []
  );

  // Re-render simulated iPhone canvas whenever simulator screen state changes
  useEffect(() => {
    if (runtimeTarget !== "simulator") return;
    let cancelled = false;
    renderHingeScreenToDataUrl({
      matches,
      activeMatchId,
      scrollOffset,
      draftTypingText: draftTypingPreview,
    }).then(({ dataUrl, hitboxes: nextHitboxes }) => {
      if (!cancelled) {
        setFrameDataUrl(dataUrl);
        setHitboxes(nextHitboxes);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [matches, activeMatchId, scrollOffset, draftTypingPreview, runtimeTarget]);

  // Helper to commit a reply inside a simulated Hinge thread
  const commitSimulatedMessage = useCallback(
    (
      matchNameOrId: string,
      replyText: string,
      usedMode: AgentMode,
      source: SentLogItem["source"]
    ) => {
      const cleanText = replyText.replace(/\s*[—–]\s*/g, ", ").trim();
      setMatches((prev) =>
        prev.map((m) => {
          const isTarget =
            m.id === matchNameOrId ||
            m.name.toLowerCase() === matchNameOrId.toLowerCase();
          if (!isTarget) return m;
          return {
            ...m,
            section: "THEIR_TURN",
            previewText: `You: ${cleanText}`,
            timeAgo: "Just now",
            messages: [
              ...m.messages,
              {
                id: `u-${Date.now()}`,
                sender: "user",
                text: cleanText,
                timestamp: "Just now",
              },
            ],
          };
        })
      );

      setSentHistory((prev) => [
        {
          id: `sent-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          match_name: matchNameOrId,
          reply_text: cleanText,
          mode: usedMode,
          source,
          time: formatShortDate(),
        },
        ...prev,
      ]);
    },
    []
  );

  // Execute one real Gemini vision inspection step on the current simulated screen
  const runSingleSimStep = useCallback(async (): Promise<AgentStep | null> => {
    if (stepInFlightRef.current) return null;
    stepInFlightRef.current = true;
    setIsAnalyzing(true);

    try {
      const { dataUrl, hitboxes: currentHitboxes } = await renderHingeScreenToDataUrl({
        matches: matchesRef.current,
        activeMatchId: activeMatchIdRef.current,
        scrollOffset: scrollOffsetRef.current,
      });
      setFrameDataUrl(dataUrl);
      setHitboxes(currentHitboxes);

      const res = await fetch("/api/agent/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: dataUrl,
          mimeType: "image/jpeg",
          mode: modeRef.current,
          directive: directiveRef.current,
          handledMatches: handledMatchesRef.current,
        }),
      });

      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload.error || "Gemini analysis failed.");
      }

      const step = payload.step as AgentStep;
      setLastStep(step);

      if (step.action === "TAP_MATCH") {
        // Resolve match by name or nearest Y hitbox
        let targetMatch = matchesRef.current.find(
          (m) =>
            step.match_name &&
            m.name.toLowerCase() === step.match_name.toLowerCase()
        );
        if (!targetMatch && typeof step.target_y === "number" && currentHitboxes.length > 0) {
          const pxY = (step.target_y / 1000) * 844;
          const nearest = currentHitboxes.reduce((best, h) => {
            const dist = Math.abs((h.topY + h.bottomY) / 2 - pxY);
            const bestDist = Math.abs((best.topY + best.bottomY) / 2 - pxY);
            return dist < bestDist ? h : best;
          }, currentHitboxes[0]);
          targetMatch = matchesRef.current.find((m) => m.id === nearest.matchId);
        }

        if (targetMatch) {
          appendLog(
            `Tapped ${targetMatch.name} at (${step.target_x ?? "—"}, ${step.target_y ?? "—"})`,
            "info",
            "TAP_MATCH"
          );
          await new Promise((r) => setTimeout(r, 650));
          setActiveMatchId(targetMatch.id);
        } else {
          appendLog(
            `TAP_MATCH returned for "${step.match_name ?? "unknown"}" but no visible row matched.`,
            "warn",
            "TAP_MATCH"
          );
        }
      } else if (step.action === "SEND_REPLY") {
        const currentMatch = matchesRef.current.find(
          (m) => m.id === activeMatchIdRef.current
        );
        const matchName = currentMatch?.name || step.match_name || "Match";
        const replyText = (step.reply_text || "").trim();

        // Client-side double-text safety double check
        const lastMsg = currentMatch?.messages[currentMatch.messages.length - 1];
        if (lastMsg && lastMsg.sender === "user") {
          appendLog(
            `Safety guard blocked double-text to ${matchName}; returning to Matches.`,
            "warn",
            "GO_BACK"
          );
          setHandledMatches((prev) =>
            prev.includes(matchName) ? prev : [...prev, matchName]
          );
          await new Promise((r) => setTimeout(r, 500));
          setActiveMatchId(null);
          return step;
        }

        if (autopilotRef.current && replyText) {
          setDraftTypingPreview(replyText);
          appendLog(
            `Typing reply for ${matchName} (${modeRef.current === "AUTO_SPARK" ? "Auto-Spark" : "Directive"})...`,
            "info",
            "SEND_REPLY"
          );
          await new Promise((r) => setTimeout(r, 900));
          setDraftTypingPreview("");
          commitSimulatedMessage(matchName, replyText, modeRef.current, "Autopilot");
          appendLog(`Sent to ${matchName}: "${replyText}"`, "success", "SEND_REPLY");
        } else if (replyText) {
          const draftId = `draft-${Date.now()}`;
          const newDraft: DraftItem = {
            id: draftId,
            matchId: currentMatch?.id,
            match_name: matchName,
            preview: currentMatch?.previewText || step.preview_text || "New match",
            reply_text: replyText,
            mode: modeRef.current,
            target_x: step.target_x,
            target_y: step.target_y,
            send_x: step.send_x,
            send_y: step.send_y,
            reason: step.reason,
            createdAt: formatNow(),
          };
          setPendingDrafts((prev) => [newDraft, ...prev]);
          setDraftEdits((prev) => ({ ...prev, [draftId]: replyText }));
          appendLog(
            `Queued draft for ${matchName} (awaiting approval)`,
            "info",
            "SEND_REPLY"
          );
        }

        setHandledMatches((prev) =>
          prev.includes(matchName) ? prev : [...prev, matchName]
        );
        await new Promise((r) => setTimeout(r, 700));
        setActiveMatchId(null);
      } else if (step.action === "GO_BACK") {
        const currentMatch = matchesRef.current.find(
          (m) => m.id === activeMatchIdRef.current
        );
        const matchName = currentMatch?.name || step.match_name;
        if (matchName) {
          setHandledMatches((prev) =>
            prev.includes(matchName) ? prev : [...prev, matchName]
          );
        }
        appendLog(
          `Double-text guard: backed out of ${matchName || "chat thread"}.`,
          "warn",
          "GO_BACK"
        );
        await new Promise((r) => setTimeout(r, 550));
        setActiveMatchId(null);
      } else if (step.action === "SCROLL_DOWN") {
        if (scrollOffsetRef.current >= 220) {
          appendLog(
            "Reached bottom of Matches list; sweep complete.",
            "info",
            "SWEEP_COMPLETE"
          );
          return { action: "SWEEP_COMPLETE", reason: "Reached end of matches list." };
        }
        setScrollOffset((prev) => Math.min(260, prev + 180));
        appendLog("Scrolled down Matches list.", "info", "SCROLL_DOWN");
      } else if (step.action === "SWEEP_COMPLETE") {
        appendLog(
          "Sweep complete — all qualifying matches and unread threads handled.",
          "success",
          "SWEEP_COMPLETE"
        );
      }

      return step;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Agent step failed.";
      appendLog(msg, "error");
      setEnabled(false);
      return null;
    } finally {
      stepInFlightRef.current = false;
      setIsAnalyzing(false);
    }
  }, [appendLog, commitSimulatedMessage]);

  // Automated sweep loop when Simulator Agent is turned ON
  useEffect(() => {
    if (runtimeTarget !== "simulator" || !enabled) return;

    let cancelled = false;
    let stepsTaken = 0;

    const runLoop = async () => {
      appendLog(
        `Sweep started (${modeRef.current === "AUTO_SPARK" ? "Auto-Spark" : "Directive"} · ${
          autopilotRef.current ? "Autopilot Send" : "Draft Queue"
        })`,
        "info"
      );

      while (!cancelled && enabledRef.current && stepsTaken < 16) {
        const step = await runSingleSimStep();
        stepsTaken += 1;
        if (!step || step.action === "SWEEP_COMPLETE" || cancelled || !enabledRef.current) {
          break;
        }
        await new Promise((r) => setTimeout(r, 950));
      }

      if (!cancelled) {
        if (!watchLoopRef.current) {
          setEnabled(false);
          setStatusText("Sweep finished — agent turned OFF");
        } else {
          setStatusText("Watching — all current matches handled");
          setEnabled(false);
        }
      }
    };

    runLoop();
    return () => {
      cancelled = true;
    };
  }, [enabled, runtimeTarget, runSingleSimStep, appendLog]);

  // Local macOS Bridge polling
  const fetchBridgeState = useCallback(async () => {
    try {
      const res = await fetch(`${bridgeUrl.replace(/\/$/, "")}/api/state`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as LocalBridgeState;
      setBridgeConnected(true);
      setBridgeError(null);
      if (runtimeTarget === "local_bridge") {
        setEnabled(!!data.enabled);
        setMode(data.mode);
        setAutopilot(!!data.autopilot);
        setWatchLoop(!!data.watch);
        setStatusText(data.status_text || "Connected to macOS Bridge");
        setBridgeFrame(
          data.last_frame_b64
            ? `data:image/jpeg;base64,${data.last_frame_b64}`
            : null
        );
        setPendingDrafts(
          (data.pending_drafts || []).map((d) => ({
            id: d.id,
            match_name: d.match_name,
            preview: d.preview,
            reply_text: d.reply_text,
            mode: data.mode,
            target_x: d.target_x,
            target_y: d.target_y,
            send_x: d.send_x,
            send_y: d.send_y,
            reason: "Captured from macOS iPhone Mirroring",
            createdAt: "Local",
          }))
        );
        setSentHistory(
          (data.history || []).map((h, idx) => ({
            id: `local-${idx}-${h.match_name}`,
            match_name: h.match_name,
            reply_text: h.reply_text,
            mode: data.mode,
            source: "Local Bridge",
            time: h.time,
          }))
        );
        setLogs(
          (data.logs || []).map((l, idx) => ({
            id: `log-${idx}-${l.time}`,
            time: l.time,
            msg: l.msg,
            level:
              l.level === "success" || l.level === "warn" || l.level === "error"
                ? l.level
                : "info",
          }))
        );
      }
    } catch {
      setBridgeConnected(false);
      setBridgeError(
        `Could not reach ${bridgeUrl}. Make sure you downloaded and launched app.py on your Mac.`
      );
    }
  }, [bridgeUrl, runtimeTarget]);

  useEffect(() => {
    if (runtimeTarget !== "local_bridge") return;
    fetchBridgeState();
    const id = window.setInterval(fetchBridgeState, 2000);
    return () => window.clearInterval(id);
  }, [runtimeTarget, fetchBridgeState]);

  const pushBridgeConfig = async (patch: Record<string, unknown>) => {
    if (runtimeTarget !== "local_bridge") return;
    try {
      await fetch(`${bridgeUrl.replace(/\/$/, "")}/api/config`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      fetchBridgeState();
    } catch {
      setBridgeError(`Failed to send config update to ${bridgeUrl}.`);
    }
  };

  // Control handlers
  const handleTogglePower = () => {
    const next = !enabled;
    setEnabled(next);
    if (runtimeTarget === "local_bridge") {
      pushBridgeConfig({ enabled: next });
    } else if (!next) {
      appendLog("Agent stopped by operator.", "warn");
    }
  };

  const handleModeChange = (nextMode: AgentMode) => {
    setMode(nextMode);
    if (runtimeTarget === "local_bridge") {
      pushBridgeConfig({ mode: nextMode });
    } else {
      appendLog(
        `Switched strategy to ${nextMode === "AUTO_SPARK" ? "Auto-Spark All" : "Custom Directive"}.`,
        "info"
      );
    }
  };

  const handleSaveDirective = () => {
    if (runtimeTarget === "local_bridge") {
      pushBridgeConfig({ directive });
    } else {
      appendLog(`Saved directive: "${directive}"`, "info");
    }
    setDirectiveSavedNotice(true);
    setTimeout(() => setDirectiveSavedNotice(false), 1800);
  };

  const handleToggleAutopilot = (checked: boolean) => {
    setAutopilot(checked);
    if (runtimeTarget === "local_bridge") {
      pushBridgeConfig({ autopilot: checked });
    } else {
      appendLog(
        checked
          ? "Autopilot Send enabled — agent will send replies automatically."
          : "Manual Review enabled — drafts will queue for approval.",
        "info"
      );
    }
  };

  const handleToggleWatch = (checked: boolean) => {
    setWatchLoop(checked);
    if (runtimeTarget === "local_bridge") {
      pushBridgeConfig({ watch: checked });
    }
  };

  const handleApproveDraft = async (draft: DraftItem) => {
    const finalText = (draftEdits[draft.id] ?? draft.reply_text).trim();
    if (!finalText) return;

    if (runtimeTarget === "local_bridge") {
      try {
        await fetch(`${bridgeUrl.replace(/\/$/, "")}/api/drafts/approve`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ draft_id: draft.id, reply_text: finalText }),
        });
        fetchBridgeState();
      } catch {
        setBridgeError(`Failed to approve draft on ${bridgeUrl}.`);
      }
      return;
    }

    setPendingDrafts((prev) => prev.filter((d) => d.id !== draft.id));
    commitSimulatedMessage(
      draft.match_name,
      finalText,
      draft.mode,
      "Approved Draft"
    );
    appendLog(`Approved & sent to ${draft.match_name}: "${finalText}"`, "success");
  };

  const handleDismissDraft = async (draftId: string) => {
    if (runtimeTarget === "local_bridge") {
      try {
        await fetch(`${bridgeUrl.replace(/\/$/, "")}/api/drafts/dismiss/${draftId}`, {
          method: "POST",
        });
        fetchBridgeState();
      } catch {
        setBridgeError(`Failed to dismiss draft on ${bridgeUrl}.`);
      }
      return;
    }
    setPendingDrafts((prev) => prev.filter((d) => d.id !== draftId));
    appendLog("Skipped queued draft.", "info");
  };

  const handleResetSimulation = () => {
    setEnabled(false);
    setMatches(structuredClone(INITIAL_MATCHES));
    setActiveMatchId(null);
    setScrollOffset(0);
    setHandledMatches([]);
    setPendingDrafts([]);
    setDraftEdits({});
    setLastStep(null);
    appendLog("Reset simulated Hinge inbox to initial 5 threads.", "info");
  };

  const activeMatchName = useMemo(
    () => matches.find((m) => m.id === activeMatchId)?.name ?? null,
    [matches, activeMatchId]
  );

  const qualifyingCount = useMemo(
    () =>
      matches.filter(
        (m) =>
          (m.section === "YOUR_TURN" || m.section === "NEW_MATCH") &&
          !handledMatches.includes(m.name)
      ).length,
    [matches, handledMatches]
  );

  return (
    <div className="min-h-screen bg-[#0B0D11] text-slate-100 flex flex-col lg:flex-row">
      {/* Left Workspace Sidebar (240px desktop) */}
      <aside className="w-full lg:w-[244px] lg:min-h-screen bg-[#0E1117] border-b lg:border-b-0 lg:border-r border-white/[0.08] flex flex-col shrink-0">
        <div className="h-16 px-6 flex items-center border-b border-white/[0.08]">
          <span className="text-base font-bold tracking-tight text-white whitespace-nowrap">
            Hinge Agent Studio
          </span>
        </div>

        <nav className="p-3 flex lg:flex-col gap-1 overflow-x-auto">
          {(Object.keys(TAB_META) as AppTab[]).map((tabKey) => {
            const item = TAB_META[tabKey];
            const Icon = item.icon;
            const active = activeTab === tabKey;
            return (
              <button
                key={tabKey}
                type="button"
                onClick={() => setActiveTab(tabKey)}
                className={`flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? "bg-white/[0.08] text-white"
                    : "text-slate-400 hover:text-slate-200 hover:bg-white/[0.03]"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Quiet Workspace Runtime Summary */}
        <div className="hidden lg:block mt-auto p-5 border-t border-white/[0.08] space-y-3 text-xs">
          <div className="space-y-1">
            <div className="text-slate-500">Target runtime</div>
            <div className="text-slate-200 font-medium">
              {runtimeTarget === "simulator"
                ? "Browser Simulator"
                : bridgeConnected
                ? "Local macOS Bridge"
                : "Local Bridge (Offline)"}
            </div>
          </div>
          <div className="space-y-1">
            <div className="text-slate-500">Safety guard</div>
            <div className="text-slate-300 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span>Double-text prevention</span>
            </div>
          </div>
          <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between text-slate-400 tabular-nums">
            <span>Qualifying</span>
            <span className="font-mono text-slate-200">{qualifyingCount}</span>
          </div>
          <div className="flex items-center justify-between text-slate-400 tabular-nums">
            <span>Queued drafts</span>
            <span className="font-mono text-slate-200">{pendingDrafts.length}</span>
          </div>
          <div className="flex items-center justify-between text-slate-400 tabular-nums">
            <span>Sent</span>
            <span className="font-mono text-slate-200">{sentHistory.length}</span>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar Contract: Breadcrumb on left, 1 primary action on right */}
        <header className="h-16 px-6 lg:px-8 border-b border-white/[0.08] bg-[#0B0D11]/90 backdrop-blur-md sticky top-0 z-20 flex items-center justify-between gap-6">
          <div className="min-w-0 flex items-center gap-2 text-sm">
            <span className="text-slate-500 hidden sm:inline whitespace-nowrap">
              Workspace
            </span>
            <span className="text-slate-600 hidden sm:inline">/</span>
            <h1 className="font-semibold text-slate-100 truncate">
              {TAB_META[activeTab].crumb}
            </h1>
            <span className="text-slate-600 hidden md:inline">·</span>
            <span
              className={`text-xs hidden md:inline truncate max-w-[340px] ${
                enabled ? "text-emerald-400" : "text-slate-400"
              }`}
            >
              {enabled ? "Running" : "Standby"} — {statusText}
            </span>
          </div>

          <button
            type="button"
            onClick={handleTogglePower}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              enabled
                ? "bg-rose-500 hover:bg-rose-400 text-white"
                : "bg-emerald-500 hover:bg-emerald-400 text-slate-950"
            }`}
          >
            <Power className="w-3.5 h-3.5" />
            {enabled ? "Turn Agent OFF" : "Turn Agent ON"}
          </button>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 p-6 lg:p-8 max-w-[1360px] w-full mx-auto">
          {activeTab === "control" && (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
              {/* Left Control & Queue Column (7 cols) */}
              <div className="xl:col-span-7 space-y-6">
                {/* Strategy & Execution Controls */}
                <section className="bg-[#12151C] border border-white/[0.08] rounded-xl p-6 space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-100">
                        Reply Strategy
                      </h2>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Choose how the agent responds to Your Turn threads and New Matches
                      </p>
                    </div>

                    <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none whitespace-nowrap">
                      <input
                        type="checkbox"
                        checked={watchLoop}
                        onChange={(e) => handleToggleWatch(e.target.checked)}
                        className="w-4 h-4 rounded bg-[#0B0D11] border-white/20 accent-emerald-500 cursor-pointer"
                      />
                      Continuous watch loop
                    </label>
                  </div>

                  {/* Two Strategy Selector Buttons */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <button
                      type="button"
                      onClick={() => handleModeChange("AUTO_SPARK")}
                      className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                        mode === "AUTO_SPARK"
                          ? "border-emerald-500/60 bg-emerald-500/[0.08]"
                          : "border-white/[0.08] bg-[#0B0D11] hover:border-white/[0.18]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-100">
                          Auto-Spark All
                        </span>
                        {mode === "AUTO_SPARK" && (
                          <span className="text-xs font-medium text-emerald-400">
                            Active
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                        Replies to every Your Turn thread under 18 words and sends playful openers under 16 words to brand-new matches.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleModeChange("DIRECTIVE")}
                      className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                        mode === "DIRECTIVE"
                          ? "border-emerald-500/60 bg-emerald-500/[0.08]"
                          : "border-white/[0.08] bg-[#0B0D11] hover:border-white/[0.18]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-slate-100">
                          Custom Directive
                        </span>
                        {mode === "DIRECTIVE" && (
                          <span className="text-xs font-medium text-emerald-400">
                            Active
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                        Weaves one specific plan or prompt naturally into every unmessaged or unread thread.
                      </p>
                    </button>
                  </div>

                  {/* Directive Input */}
                  <div className="space-y-2">
                    <label
                      htmlFor="directive-input"
                      className="block text-xs font-medium text-slate-300"
                    >
                      User Directive {mode === "AUTO_SPARK" ? "(used when Directive mode is active)" : ""}
                    </label>
                    <div className="flex gap-2.5">
                      <input
                        id="directive-input"
                        type="text"
                        value={directive}
                        onChange={(e) => setDirective(e.target.value)}
                        placeholder="e.g., Ask if she's free for coffee in Davis Square this Thursday"
                        className="flex-1 min-w-0 px-3.5 py-2.5 text-sm bg-[#0B0D11] border border-white/[0.1] focus:border-emerald-500/60 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleSaveDirective}
                        className="px-4 py-2.5 rounded-lg text-xs font-medium bg-white/[0.08] hover:bg-white/[0.14] text-slate-100 border border-white/[0.1] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {directiveSavedNotice ? "Saved" : "Save"}
                      </button>
                    </div>
                  </div>

                  {/* Autopilot vs Approval Queue Switch */}
                  <div className="pt-5 border-t border-white/[0.08] flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-medium text-slate-100">
                        Autopilot Send
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        When OFF, generated replies queue below for 1-click editing and approval before sending.
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={autopilot}
                      onClick={() => handleToggleAutopilot(!autopilot)}
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                        autopilot ? "bg-emerald-500" : "bg-white/[0.14]"
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 rounded-full bg-white transition-transform ${
                          autopilot ? "translate-x-6" : "translate-x-1"
                        }`}
                      />
                    </button>
                  </div>
                </section>

                {/* Draft Review Queue */}
                <section className="bg-[#12151C] border border-white/[0.08] rounded-xl p-6 space-y-4">
                  <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-100">
                        Draft Review Queue
                      </h2>
                      <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                        {pendingDrafts.length} pending · Edit text inline before sending
                      </p>
                    </div>
                  </div>

                  {pendingDrafts.length === 0 ? (
                    <div className="py-8 text-center space-y-1.5">
                      <p className="text-xs text-slate-300 font-medium">
                        No pending drafts
                      </p>
                      <p className="text-xs text-slate-500">
                        Turn the agent ON with Autopilot OFF to inspect matches and queue tailored replies here.
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-white/[0.08]">
                      {pendingDrafts.map((draft) => {
                        const editedValue = draftEdits[draft.id] ?? draft.reply_text;
                        return (
                          <div
                            key={draft.id}
                            className="py-4 first:pt-1 last:pb-1 space-y-3"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-semibold text-slate-100 text-sm">
                                  {draft.match_name}
                                </span>
                                <span className="text-slate-600">·</span>
                                <span className="text-slate-400 truncate max-w-[260px]">
                                  {draft.preview}
                                </span>
                              </div>
                              <span className="font-mono tabular-nums text-slate-500">
                                {draft.mode === "AUTO_SPARK" ? "Auto-Spark" : "Directive"} · {draft.createdAt}
                              </span>
                            </div>

                            <input
                              type="text"
                              value={editedValue}
                              onChange={(e) =>
                                setDraftEdits((prev) => ({
                                  ...prev,
                                  [draft.id]: e.target.value,
                                }))
                              }
                              className="w-full px-3.5 py-2.5 text-sm bg-[#0B0D11] border border-white/[0.1] focus:border-emerald-500/60 rounded-lg text-slate-100 focus:outline-none"
                            />

                            <div className="flex items-center justify-between gap-4">
                              <span className="text-xs text-slate-500 font-mono tabular-nums">
                                Input ({draft.target_x ?? "—"}, {draft.target_y ?? "—"}) · Send ({draft.send_x ?? "—"}, {draft.send_y ?? "—"})
                              </span>
                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handleDismissDraft(draft.id)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:text-white bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] transition-colors whitespace-nowrap cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                  Skip
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleApproveDraft(draft)}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-colors whitespace-nowrap cursor-pointer"
                                >
                                  <Send className="w-3.5 h-3.5" />
                                  Approve & Send
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>

                {/* Activity Console */}
                <section className="bg-[#12151C] border border-white/[0.08] rounded-xl p-6 space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-white/[0.08]">
                    <h2 className="text-sm font-semibold text-slate-100">
                      Activity Console
                    </h2>
                    <span className="text-xs text-slate-500 font-mono tabular-nums">
                      {logs.length} events
                    </span>
                  </div>

                  <div className="max-h-60 overflow-y-auto divide-y divide-white/[0.05] font-mono text-xs">
                    {logs.map((entry) => (
                      <div
                        key={entry.id}
                        className="py-2 flex items-start gap-3 leading-relaxed"
                      >
                        <span className="text-slate-500 tabular-nums shrink-0 w-20">
                          {entry.time}
                        </span>
                        <span
                          className={
                            entry.level === "success"
                              ? "text-emerald-400"
                              : entry.level === "warn"
                              ? "text-amber-300"
                              : entry.level === "error"
                              ? "text-rose-400"
                              : "text-slate-300"
                          }
                        >
                          {entry.action ? `[${entry.action}] ` : ""}
                          {entry.msg}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              </div>

              {/* Right Live Mirroring Column (5 cols) */}
              <div className="xl:col-span-5 bg-[#12151C] border border-white/[0.08] rounded-xl p-6">
                <IPhoneMirrorPreview
                  frameDataUrl={
                    runtimeTarget === "simulator" ? frameDataUrl : bridgeFrame
                  }
                  runtimeTarget={runtimeTarget}
                  activeMatchName={activeMatchName}
                  lastStep={lastStep}
                  isAnalyzing={isAnalyzing}
                  hitboxes={hitboxes}
                  scrollOffset={scrollOffset}
                  onSelectMatch={(id) => {
                    setActiveMatchId(id);
                    setLastStep(null);
                  }}
                  onGoBack={() => {
                    setActiveMatchId(null);
                    setLastStep(null);
                  }}
                  onScroll={(delta) =>
                    setScrollOffset((prev) => Math.max(0, Math.min(260, prev + delta)))
                  }
                  onStepOnce={() => {
                    void runSingleSimStep();
                  }}
                  onResetSim={handleResetSimulation}
                />
              </div>
            </div>
          )}

          {activeTab === "inspector" && (
            <ScreenInspectorView
              currentSimFrame={frameDataUrl}
              defaultMode={mode}
              defaultDirective={directive}
            />
          )}

          {activeTab === "history" && (
            <SentHistoryView
              history={sentHistory}
              onClearHistory={() => setSentHistory([])}
            />
          )}

          {activeTab === "bridge" && (
            <BridgeCodeView
              runtimeTarget={runtimeTarget}
              bridgeUrl={bridgeUrl}
              bridgeConnected={bridgeConnected}
              bridgeError={bridgeError}
              onChangeBridgeUrl={setBridgeUrl}
              onTestBridge={fetchBridgeState}
              onChangeRuntimeTarget={(nextTarget) => {
                setEnabled(false);
                setRuntimeTarget(nextTarget);
                if (nextTarget === "local_bridge") {
                  setBridgeError(null);
                }
              }}
            />
          )}
        </main>
      </div>
    </div>
  );
}
