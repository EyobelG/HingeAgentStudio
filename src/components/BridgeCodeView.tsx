import React, { useState } from "react";
import { Check, Copy, Download, Link2, Terminal, Unlink } from "lucide-react";
import { RuntimeTarget } from "../types";
import { APP_PY_AUDIT, FIXED_APP_PY } from "../utils/fixedAppPy";

interface BridgeCodeViewProps {
  runtimeTarget: RuntimeTarget;
  bridgeUrl: string;
  bridgeConnected: boolean;
  bridgeError: string | null;
  onChangeBridgeUrl: (url: string) => void;
  onTestBridge: () => void;
  onChangeRuntimeTarget: (target: RuntimeTarget) => void;
}

export const BridgeCodeView: React.FC<BridgeCodeViewProps> = ({
  runtimeTarget,
  bridgeUrl,
  bridgeConnected,
  bridgeError,
  onChangeBridgeUrl,
  onTestBridge,
  onChangeRuntimeTarget,
}) => {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);

  const installCommand =
    "pip install fastapi uvicorn google-genai pydantic pillow pyobjc-framework-Quartz";

  const copyCode = () => {
    navigator.clipboard.writeText(FIXED_APP_PY);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const copyInstallCmd = () => {
    navigator.clipboard.writeText(installCommand);
    setCopiedCmd(true);
    setTimeout(() => setCopiedCmd(false), 1800);
  };

  const downloadAppPy = () => {
    const blob = new Blob([FIXED_APP_PY], { type: "text/x-python;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "app.py";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8">
      {/* Bridge Connector Panel */}
      <div className="bg-[#12151C] border border-white/[0.08] rounded-xl p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              macOS iPhone Mirroring Local Bridge
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Connect this Control Center to your local Quartz FastAPI process or stay in the built-in Simulator.
            </p>
          </div>
          <div className="flex items-center p-1 bg-[#0B0D11] border border-white/[0.08] rounded-lg shrink-0">
            <button
              type="button"
              onClick={() => onChangeRuntimeTarget("simulator")}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                runtimeTarget === "simulator"
                  ? "bg-white/[0.1] text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Browser Simulator
            </button>
            <button
              type="button"
              onClick={() => onChangeRuntimeTarget("local_bridge")}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                runtimeTarget === "local_bridge"
                  ? "bg-white/[0.1] text-white"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Local macOS Bridge
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-7 space-y-1.5">
            <label
              htmlFor="bridge-url"
              className="block text-xs font-medium text-slate-300"
            >
              Local FastAPI Endpoint
            </label>
            <input
              id="bridge-url"
              type="url"
              value={bridgeUrl}
              onChange={(e) => onChangeBridgeUrl(e.target.value)}
              placeholder="http://127.0.0.1:8765"
              className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#0B0D11] border border-white/[0.1] focus:border-emerald-500/60 rounded-lg text-slate-100 focus:outline-none"
            />
          </div>
          <div className="lg:col-span-5 flex items-center gap-3">
            <button
              type="button"
              onClick={onTestBridge}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-medium bg-white/[0.08] hover:bg-white/[0.14] text-slate-100 border border-white/[0.1] transition-colors whitespace-nowrap cursor-pointer"
            >
              {bridgeConnected ? (
                <Link2 className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Unlink className="w-3.5 h-3.5 text-slate-400" />
              )}
              Test Connection
            </button>
            <span
              className={`text-xs ${
                bridgeConnected ? "text-emerald-400" : "text-slate-400"
              }`}
            >
              {bridgeConnected
                ? "Connected to local FastAPI bridge"
                : "Not connected · Run app.py locally"}
            </span>
          </div>
        </div>

        {bridgeError && (
          <div className="p-3.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 leading-relaxed">
            {bridgeError}
          </div>
        )}
      </div>

      {/* 6-Point Audit of Original app.py */}
      <div className="bg-[#12151C] border border-white/[0.08] rounded-xl p-6 space-y-5">
        <div className="pb-4 border-b border-white/[0.08]">
          <h2 className="text-base font-semibold text-slate-100">
            Code Review of Your Draft app.py
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            6 concrete issues were identified in your pasted FastAPI + Quartz script and resolved in the corrected download below.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/[0.08] text-xs text-slate-400">
                <th className="py-3 pr-4 font-medium w-24">Severity</th>
                <th className="py-3 pr-6 font-medium w-64">Finding</th>
                <th className="py-3 pr-6 font-medium">Original Behavior</th>
                <th className="py-3 font-medium">Fix Applied</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06] text-xs">
              {APP_PY_AUDIT.map((item) => (
                <tr key={item.id} className="align-top hover:bg-white/[0.02] transition-colors">
                  <td className="py-3.5 pr-4 font-mono whitespace-nowrap">
                    <span
                      className={
                        item.severity === "Critical"
                          ? "text-rose-400"
                          : item.severity === "High"
                          ? "text-amber-400"
                          : "text-slate-300"
                      }
                    >
                      {item.severity}
                    </span>
                  </td>
                  <td className="py-3.5 pr-6 font-medium text-slate-100">
                    {item.title}
                  </td>
                  <td className="py-3.5 pr-6 text-slate-400 leading-relaxed">
                    {item.issue}
                  </td>
                  <td className="py-3.5 text-emerald-300/90 leading-relaxed">
                    {item.fix}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Fixed app.py Export + Terminal Setup */}
      <div className="bg-[#12151C] border border-white/[0.08] rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/[0.08]">
          <div>
            <h2 className="text-base font-semibold text-slate-100">
              Production macOS Bridge Script (app.py)
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Includes CORS support, real Quartz dispatch on draft approval, thread-safe SQLite locks, and Gemini 4 Hydrogen schema validation.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={copyCode}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium text-slate-200 bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] transition-colors whitespace-nowrap cursor-pointer"
            >
              {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedCode ? "Copied" : "Copy Code"}
            </button>
            <button
              type="button"
              onClick={downloadAppPy}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-500 hover:bg-emerald-400 text-slate-950 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download app.py
            </button>
          </div>
        </div>

        {/* Setup Commands */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 rounded-lg bg-[#0B0D11] border border-white/[0.08] space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5" />
                1. Install macOS dependencies
              </span>
              <button
                type="button"
                onClick={copyInstallCmd}
                className="text-slate-300 hover:text-white transition-colors cursor-pointer"
              >
                {copiedCmd ? "Copied" : "Copy"}
              </button>
            </div>
            <code className="block text-xs font-mono text-emerald-300 break-all">
              {installCommand}
            </code>
          </div>

          <div className="p-4 rounded-lg bg-[#0B0D11] border border-white/[0.08] space-y-2">
            <div className="text-xs text-slate-400 inline-flex items-center gap-1.5">
              <Terminal className="w-3.5 h-3.5" />
              2. Start local bridge (Grant Accessibility & Screen Recording)
            </div>
            <code className="block text-xs font-mono text-slate-200">
              GEMINI_API_KEY=&quot;your_key&quot; python3 app.py
            </code>
          </div>
        </div>

        <pre className="p-4 rounded-lg bg-[#0B0D11] border border-white/[0.08] text-xs font-mono text-slate-300 overflow-x-auto max-h-[420px] leading-relaxed">
          {FIXED_APP_PY}
        </pre>
      </div>
    </div>
  );
};
