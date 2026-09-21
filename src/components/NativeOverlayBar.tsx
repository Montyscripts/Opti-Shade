import React, { useEffect, useMemo, useState } from 'react';
import { Activity, AlertTriangle, MonitorPlay, Power, Zap } from 'lucide-react';
import { ProcessingMode, ShaderParameters } from '../types';
import {
  applyNativeOverlay,
  isNativeOverlaySupported,
  startNativeOverlay,
  stopNativeOverlay,
  useNativeOverlayStatus
} from '../utils/nativeOverlay';

interface NativeOverlayBarProps {
  params: ShaderParameters;
  processingMode: ProcessingMode;
  enhancementEnabled: boolean;
  onNotify?: (message: string) => void;
}

/**
 * Drives the native Direct3D 11 overlay.
 *
 * This is the path that actually enhances the real screen: the engine captures
 * the chosen monitor with DXGI Desktop Duplication and paints the graded frame
 * back on top of the desktop, so it works on a single monitor with no mirroring
 * and no black frames when other windows are in front.
 */
export const NativeOverlayBar: React.FC<NativeOverlayBarProps> = ({
  params,
  processingMode,
  enhancementEnabled,
  onNotify
}) => {
  const supported = isNativeOverlaySupported();
  const status = useNativeOverlayStatus();
  const [selectedMonitor, setSelectedMonitor] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const running = status.processAlive && status.running;

  // Follow the engine's own monitor choice until the user overrides it
  useEffect(() => {
    if (selectedMonitor === null && typeof status.monitor === 'number' && status.monitors.length > 0) {
      setSelectedMonitor(status.monitor);
    }
  }, [status.monitor, status.monitors.length, selectedMonitor]);

  // Live parameter streaming while the overlay is running
  useEffect(() => {
    if (!supported || !running) return;
    applyNativeOverlay(params, {
      enabled: enhancementEnabled,
      mode: processingMode,
      monitor: selectedMonitor ?? undefined
    });
  }, [supported, running, params, enhancementEnabled, processingMode, selectedMonitor]);

  const activeMonitorLabel = useMemo(() => {
    const monitor = status.monitors.find((m) => m.index === (selectedMonitor ?? status.monitor));
    if (!monitor) return null;
    const cleanName = monitor.name.split('\\').filter(Boolean).pop() || monitor.name;
    return `${cleanName} ${monitor.resolution}`.trim();
  }, [status.monitors, status.monitor, selectedMonitor]);

  const handleStart = async () => {
    setBusy(true);
    setError(null);
    const result = await startNativeOverlay(params, {
      enabled: enhancementEnabled,
      mode: processingMode,
      monitor: selectedMonitor ?? undefined
    });
    setBusy(false);

    if (!result.ok) {
      setError(result.error || 'Failed to start the overlay engine.');
      return;
    }
    onNotify?.('Native GPU overlay running. Your whole screen is being enhanced.');
  };

  const handleStop = async () => {
    setBusy(true);
    await stopNativeOverlay();
    setBusy(false);
    onNotify?.('Native GPU overlay stopped. Display restored.');
  };

  const handleMonitorChange = (index: number) => {
    setSelectedMonitor(index);
    if (running) {
      applyNativeOverlay(params, {
        enabled: enhancementEnabled,
        mode: processingMode,
        monitor: index
      });
    }
  };

  if (!supported) {
    return (
      <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl border border-zinc-800 bg-[#0a0d13] text-zinc-500 text-xs">
        <MonitorPlay className="w-4 h-4 shrink-0" />
        <span>
          Running in a browser tab: only the in-app preview is available. Launch OptiShade with{' '}
          <code className="text-zinc-300">npm start</code> to enhance your actual screen.
        </span>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-[#00ff66]/25 bg-[#080d16] px-4 py-3.5 flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              running ? 'bg-[#00ff66] shadow-[0_0_10px_rgba(0,255,102,0.8)]' : 'bg-zinc-600'
            }`}
          />
          <span className="text-xs font-semibold text-zinc-200 truncate">
            Native GPU Overlay {running ? '— enhancing your screen' : '— off'}
          </span>
        </div>

        <div className="flex-1" />

        {status.monitors.length > 0 && (
          <select
            value={selectedMonitor ?? status.monitor ?? 0}
            onChange={(e) => handleMonitorChange(Number(e.target.value))}
            className="bg-[#0d1219] border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-[#00ff66]/60"
          >
            {status.monitors.map((monitor) => (
              <option key={monitor.index} value={monitor.index}>
                {`Screen ${monitor.index + 1}${monitor.isPrimary ? ' (primary)' : ''} — ${monitor.resolution}`}
              </option>
            ))}
          </select>
        )}

        {running ? (
          <button
            onClick={handleStop}
            disabled={busy}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-zinc-800 hover:bg-zinc-700 text-zinc-100 border border-zinc-600 disabled:opacity-50 transition-colors"
          >
            <Power className="w-3.5 h-3.5" />
            Stop overlay
          </button>
        ) : (
          <button
            onClick={handleStart}
            disabled={busy || !status.exeAvailable}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-[#00ff66] hover:bg-[#3dff89] text-black disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <Zap className="w-3.5 h-3.5" />
            Enhance this screen
          </button>
        )}
      </div>

      {running && (
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] text-zinc-400">
          <span className="flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-[#00ff66]" />
            {status.fps ? `${status.fps.toFixed(0)} fps` : 'idle (screen not changing)'}
          </span>
          {status.width > 0 && <span>{`${status.width} × ${status.height}`}</span>}
          {activeMonitorLabel && <span className="truncate max-w-[280px]">{activeMonitorLabel}</span>}
          <span>{enhancementEnabled ? 'Effects on' : 'Effects bypassed (Ctrl+Alt+E)'}</span>
        </div>
      )}

      {!status.exeAvailable && (
        <div className="flex items-start gap-2 text-[11px] text-amber-300/90">
          <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          <span>
            Engine not built yet. Run <code className="text-amber-200">native-windows\build.bat</code>, then come back
            and press “Enhance this screen”.
          </span>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 text-[11px] text-red-400">
          <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
};
