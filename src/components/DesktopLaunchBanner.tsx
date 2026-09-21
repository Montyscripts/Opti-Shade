import React, { useState } from 'react';
import {
  Download,
  Terminal,
  Keyboard,
  Power,
  ChevronRight,
  ShieldCheck,
  X
} from 'lucide-react';

interface DesktopLaunchBannerProps {
  onDownloadProjectZip: () => void;
  isZipping: boolean;
}

export const DesktopLaunchBanner: React.FC<DesktopLaunchBannerProps> = ({
  onDownloadProjectZip,
  isZipping
}) => {
  const [isDismissed, setIsDismissed] = useState<boolean>(false);
  const [showDetails, setShowDetails] = useState<boolean>(false);

  if (isDismissed) {
    return (
      <div className="flex items-center justify-between px-4 py-2.5 bg-[#080b10]/90 border border-white/[0.06] rounded-xl text-xs text-zinc-400 backdrop-blur-md shadow-sm">
        <div className="flex items-center gap-2.5">
          <Terminal className="w-4 h-4 text-[#00ff66]" />
          <span>Windows 11 Native Engine: Execute <code className="text-[#00ff66] font-mono font-semibold bg-[#00ff66]/10 px-1.5 py-0.5 rounded border border-[#00ff66]/30">overlay.bat</code></span>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setIsDismissed(false)}
            className="text-[#00ff66] hover:text-[#33ff85] text-xs font-semibold transition-colors"
          >
            Show Quick-Start Guide
          </button>
          <button
            onClick={onDownloadProjectZip}
            disabled={isZipping}
            className="flex items-center gap-1.5 px-3 py-1 bg-[#00ff66]/10 hover:bg-[#00ff66]/20 text-[#00ff66] hover:text-white border border-[#00ff66]/30 rounded-lg text-xs font-semibold transition-all shadow-[0_0_8px_rgba(0,255,102,0.15)]"
          >
            <Download className="w-3 h-3 text-[#00ff66]" />
            {isZipping ? 'Bundling...' : 'Download ZIP'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative overflow-hidden bg-gradient-to-b from-[#090c14]/95 to-[#06080e]/95 border border-white/[0.08] rounded-2xl p-5 sm:p-6 shadow-[0_20px_40px_-15px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.05)] text-zinc-200 backdrop-blur-xl">
      {/* Ambient Matrix glow */}
      <div className="absolute top-0 right-0 w-80 h-80 bg-[#00ff66]/[0.05] rounded-full blur-3xl pointer-events-none -mr-20 -mt-20" />

      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-4 mb-4 relative z-10">
        <div className="flex items-start gap-3.5">
          <div className="p-2.5 bg-[#00ff66]/10 border border-[#00ff66]/30 rounded-xl text-[#00ff66] shrink-0 shadow-[0_0_15px_rgba(0,255,102,0.2)]">
            <Terminal className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-sm sm:text-base font-semibold text-white tracking-tight font-display">
                Real Direct3D 11 GPU Overlay Engine
              </h2>
              <span className="px-2.5 py-0.5 bg-[#00ff66]/10 text-[#00ff66] border border-[#00ff66]/30 text-[10px] font-mono font-medium rounded-full uppercase tracking-wider shadow-[0_0_8px_rgba(0,255,102,0.2)]">
                D3D11 + DXGI Capture
              </span>
            </div>
            <p className="text-xs text-zinc-400 mt-1 max-w-2xl leading-relaxed">
              Prioritizes the real native <code className="text-[#00ff66] font-mono font-semibold bg-[#00ff66]/10 px-1.5 py-0.5 rounded border border-[#00ff66]/30">DesktopVisualEnhanceOverlay.exe</code> engine: zero-copy DXGI desktop frame capture, Contrast-Adaptive Sharpening (CAS), and hardware film tone grading. Run <code className="text-[#00ff66] font-mono font-semibold bg-[#00ff66]/10 px-1.5 py-0.5 rounded border border-[#00ff66]/30">overlay.bat</code> to launch or compile via <code className="text-zinc-300 font-mono bg-white/[0.08] px-1 py-0.5 rounded">native-windows\build.bat</code>.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onDownloadProjectZip}
            disabled={isZipping}
            className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-b from-[#00ff66] to-[#00cc52] hover:from-[#33ff85] hover:to-[#00ff66] text-black font-extrabold text-xs rounded-xl shadow-[0_0_20px_rgba(0,255,102,0.5)] transition-all hover:scale-[1.01] active:scale-[0.99] disabled:opacity-50"
          >
            <Download className="w-4 h-4 text-black stroke-[2.5]" />
            {isZipping ? 'Bundling Package (.ZIP)...' : 'Download Overlay Package (.ZIP)'}
          </button>
          <button
            onClick={() => setIsDismissed(true)}
            title="Minimize guide"
            className="p-2 text-zinc-500 hover:text-zinc-300 hover:bg-white/[0.05] rounded-xl transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 3 Step Matrix Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 my-3.5 relative z-10">
        {/* Step 1 */}
        <div className="bg-[#090b12]/90 border border-white/[0.06] hover:border-white/[0.12] rounded-xl p-4 flex flex-col justify-between transition-all group shadow-sm">
          <div>
            <div className="flex items-center justify-between text-xs font-medium text-zinc-400 mb-2">
              <span className="flex items-center gap-2 text-[#00ff66] font-mono">
                <span className="flex items-center justify-center w-4 h-4 rounded-full bg-[#00ff66]/15 text-[#00ff66] text-[10px] font-bold border border-[#00ff66]/30">1</span>
                EXTRACT
              </span>
              <span className="text-[10px] text-zinc-500">Zero Dependencies</span>
            </div>
            <p className="text-xs font-semibold text-zinc-200">
              Extract downloaded ZIP
            </p>
            <p className="text-[11px] text-zinc-400 mt-1 leading-relaxed">
              Unpack to any directory on Windows 10/11. All runtime scripts, shaders, and .NET compilations are 100% self-contained.
            </p>
          </div>
        </div>

        {/* Step 2 */}
        <div className="bg-[#090b12]/90 border border-[#00ff66]/35 hover:border-[#00ff66]/60 rounded-xl p-4 flex flex-col justify-between shadow-[0_4px_20px_rgba(0,255,102,0.1)] transition-all group">
          <div>
            <div className="flex items-center justify-between text-xs font-medium text-zinc-400 mb-2">
              <span className="flex items-center gap-2 text-[#00ff66] font-mono">
                <span className="flex items-center justify-center w-4 h-4 rounded-full bg-[#00ff66]/20 text-[#00ff66] text-[10px] font-bold border border-[#00ff66]/40">2</span>
                LAUNCH
              </span>
              <span className="text-[10px] text-[#00ff66] font-mono bg-[#00ff66]/10 px-1.5 py-0.5 rounded border border-[#00ff66]/30">overlay.bat</span>
            </div>
            <p className="text-xs font-semibold text-white">
              Execute <code className="text-[#00ff66] font-mono font-semibold">overlay.bat</code>
            </p>
            <p className="text-[11px] text-zinc-300 mt-1 leading-relaxed">
              Transparent click-through overlay renders over your entire desktop with D3D11 hardware acceleration and DXGI flip.
            </p>
          </div>
        </div>

        {/* Step 3 */}
        <div className="bg-[#090b12]/90 border border-white/[0.06] hover:border-white/[0.12] rounded-xl p-4 flex flex-col justify-between transition-all group shadow-sm">
          <div>
            <div className="flex items-center justify-between text-xs font-medium text-zinc-400 mb-2">
              <span className="flex items-center gap-2 text-[#00ff66] font-mono">
                <span className="flex items-center justify-center w-4 h-4 rounded-full bg-[#00ff66]/15 text-[#00ff66] text-[10px] font-bold border border-[#00ff66]/30">3</span>
                CONTROL &amp; EXIT
              </span>
              <span className="text-[10px] text-zinc-500">Auto Restore</span>
            </div>
            <p className="text-xs font-semibold text-zinc-200">
              Press <kbd className="text-[#00ff66] font-mono font-medium bg-white/[0.06] px-1.5 py-0.5 rounded border border-white/[0.1]">Ctrl + Alt + E</kbd>
            </p>
            <p className="text-[11px] text-zinc-400 mt-1 leading-relaxed">
              Toggle enhancement on/off anytime. Close the console window or press <kbd className="text-zinc-300 font-bold bg-white/[0.06] px-1 rounded">[Q]</kbd> for clean teardown.
            </p>
          </div>
        </div>
      </div>

      {/* Secondary Details & Localhost Option */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-3.5 border-t border-white/[0.06] text-[11px] text-zinc-400 relative z-10">
        <div className="flex items-center gap-4 flex-wrap">
          <span className="flex items-center gap-1.5 text-zinc-400">
            <Keyboard className="w-3.5 h-3.5 text-[#00ff66]" />
            <span>Shortcuts: <strong className="text-[#00ff66] font-mono">Ctrl+Alt+E</strong> (Toggle) &bull; <strong className="text-[#00ff66] font-mono">Ctrl+Alt+Right</strong> (Next Profile)</span>
          </span>
          <span className="hidden md:inline text-zinc-700">|</span>
          <span className="flex items-center gap-1.5 text-zinc-400">
            <Terminal className="w-3.5 h-3.5 text-[#00ff66]" />
            <span>Local web studio: <code className="text-[#00ff66] font-mono font-medium">run_localhost.bat</code></span>
          </span>
        </div>

        <button
          onClick={() => setShowDetails(!showDetails)}
          className="text-[#00ff66] hover:text-[#33ff85] flex items-center gap-1 text-[11px] font-semibold transition-colors"
        >
          <span>{showDetails ? 'Hide Architecture Notes' : 'How the Batch File Works'}</span>
          <ChevronRight className={`w-3.5 h-3.5 transition-transform duration-200 ${showDetails ? 'rotate-90' : ''}`} />
        </button>
      </div>

      {/* Collapsible Architecture Details */}
      {showDetails && (
        <div className="mt-3.5 pt-3.5 border-t border-white/[0.06] text-xs text-zinc-400 grid grid-cols-1 md:grid-cols-2 gap-3.5 bg-[#090b12]/90 p-4 rounded-xl border border-white/[0.06] relative z-10">
          <div>
            <div className="font-semibold text-white flex items-center gap-2 mb-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#00ff66]" />
              Batch Execution Lifecycle:
            </div>
            <ul className="list-disc list-inside space-y-1 text-[11px] text-zinc-400 leading-relaxed">
              <li>Captures launcher PID to link overlay lifecycle cleanly.</li>
              <li>Compiles <code className="text-zinc-300 font-mono">engine\WindowsOverlay.cs</code> on the fly using Windows built-in <code className="text-zinc-300 font-mono">csc.exe</code> (.NET 4.8).</li>
              <li>Launches transparent click-through window with <code className="text-zinc-300 font-mono">WDA_EXCLUDEFROMCAPTURE</code> anti-looping.</li>
              <li>Applies hardware display ramp adjustments with 0% CPU overhead.</li>
            </ul>
          </div>
          <div>
            <div className="font-semibold text-white flex items-center gap-2 mb-1.5">
              <Power className="w-3.5 h-3.5 text-[#00ff66]" />
              Clean Teardown on Exit:
            </div>
            <ul className="list-disc list-inside space-y-1 text-[11px] text-zinc-400 leading-relaxed">
              <li>When you press <code className="text-zinc-300 font-mono">[Q]</code> or close console, batch script triggers <code className="text-zinc-300 font-mono">taskkill</code>.</li>
              <li>Background watchdog automatically restores display to default standard gamma upon process exit.</li>
              <li>Leaves zero orphan background processes or permanent display modifications.</li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
