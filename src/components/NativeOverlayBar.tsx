import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Link2,
  MonitorPlay,
  Power,
  Unlink2,
  Zap
} from 'lucide-react';
import { EnhancementProfile, HotkeySets, ProcessingMode, ShaderParameters } from '../types';
import {
  applyNativeOverlay,
  isNativeOverlaySupported,
  startNativeOverlay,
  stopNativeOverlay,
  useNativeOverlayStatus
} from '../utils/nativeOverlay';
import { getHotkeySet, specToLabel } from '../utils/hotkeys';

export type PresetScope = 'shared' | 'per_monitor';

const SCOPE_KEY = 'optishade_preset_scope';
const MONITOR_PROFILES_KEY = 'optishade_monitor_profiles';

function loadScope(): PresetScope {
  try {
    const v = localStorage.getItem(SCOPE_KEY);
    return v === 'per_monitor' ? 'per_monitor' : 'shared';
  } catch {
    return 'shared';
  }
}

function loadMonitorProfiles(): Record<string, string> {
  try {
    const raw = localStorage.getItem(MONITOR_PROFILES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

interface NativeOverlayBarProps {
  params: ShaderParameters;
  processingMode: ProcessingMode;
  enhancementEnabled: boolean;
  profiles: EnhancementProfile[];
  activeProfileId: string;
  hotkeySets: HotkeySets;
  onSelectProfile: (profile: EnhancementProfile) => void;
  onNotify?: (message: string) => void;
  onEnhancementEnabledChange?: (enabled: boolean) => void;
}

/**
 * Drives the native Direct3D 11 overlay and lets the user cycle monitors
 * with either a shared preset (all screens use the same look) or per-monitor
 * presets (each screen remembers its own profile).
 */
export const NativeOverlayBar: React.FC<NativeOverlayBarProps> = ({
  params,
  processingMode,
  enhancementEnabled,
  profiles,
  activeProfileId,
  hotkeySets,
  onSelectProfile,
  onNotify,
  onEnhancementEnabledChange
}) => {
  const supported = isNativeOverlaySupported();
  const status = useNativeOverlayStatus();
  const [selectedMonitor, setSelectedMonitor] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [presetScope, setPresetScope] = useState<PresetScope>(loadScope);
  const [monitorProfiles, setMonitorProfiles] = useState<Record<string, string>>(loadMonitorProfiles);

  const running = status.processAlive && status.running;

  // Hint labels come from the user's actual bindings (the selected
  // monitor's set), never hardcoded — a rebound or cleared key must not
  // leave the UI pointing at dead keys.
  const keySet = getHotkeySet(hotkeySets, selectedMonitor ?? 0);
  const nextMonitorLabel = specToLabel(keySet.cycleMonitorKey);
  const prevMonitorLabel = specToLabel(keySet.prevMonitorKey);
  const toggleLabel = specToLabel(keySet.toggleKey);

  useEffect(() => {
    try {
      localStorage.setItem(SCOPE_KEY, presetScope);
    } catch {
      /* ignore */
    }
  }, [presetScope]);

  useEffect(() => {
    try {
      localStorage.setItem(MONITOR_PROFILES_KEY, JSON.stringify(monitorProfiles));
    } catch {
      /* ignore */
    }
  }, [monitorProfiles]);

  // Prefer the primary monitor once a list is available.
  useEffect(() => {
    if (status.monitors.length === 0) return;

    const primary = status.monitors.find((m) => m.isPrimary);
    const engineChoice =
      typeof status.monitor === 'number' && status.monitors.some((m) => m.index === status.monitor)
        ? status.monitor
        : primary
          ? primary.index
          : status.monitors[0].index;

    if (selectedMonitor === null) {
      setSelectedMonitor(engineChoice);
      return;
    }

    if (!status.monitors.some((m) => m.index === selectedMonitor)) {
      setSelectedMonitor(engineChoice);
      return;
    }

    // Follow engine when it cycles monitors via its Next Monitor hotkey.
    if (running && typeof status.monitor === 'number' && selectedMonitor !== status.monitor) {
      setSelectedMonitor(status.monitor);
    }
  }, [status.monitor, status.monitors, selectedMonitor, running]);

  const applyProfileForMonitor = useCallback(
    (monitorIndex: number, notify = true) => {
      if (presetScope !== 'per_monitor') return;

      const assignedId = monitorProfiles[String(monitorIndex)];
      const profile =
        (assignedId && profiles.find((p) => p.id === assignedId)) ||
        profiles.find((p) => p.id === activeProfileId) ||
        profiles[0];

      if (!profile) return;

      if (profile.id !== activeProfileId) {
        onSelectProfile(profile);
        if (notify) {
          onNotify?.(
            `Screen ${monitorIndex + 1}: loaded preset “${profile.name}”`
          );
        }
      }
    },
    [presetScope, monitorProfiles, profiles, activeProfileId, onSelectProfile, onNotify]
  );

  // When the engine moves to a different monitor (hotkey), load that screen's preset.
  useEffect(() => {
    if (!running || presetScope !== 'per_monitor') return;
    if (typeof status.monitor !== 'number') return;
    applyProfileForMonitor(status.monitor, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status.monitor, running, presetScope]);

  // Live parameter streaming is owned by App (app-level effect), so it
  // keeps running on every tab — this bar no longer streams on its own.

  // In per-monitor mode, remember the active profile for the current screen.
  useEffect(() => {
    if (presetScope !== 'per_monitor') return;
    if (selectedMonitor === null) return;
    setMonitorProfiles((prev) => {
      if (prev[String(selectedMonitor)] === activeProfileId) return prev;
      return { ...prev, [String(selectedMonitor)]: activeProfileId };
    });
  }, [activeProfileId, selectedMonitor, presetScope]);

  const activeMonitorLabel = useMemo(() => {
    const monitor = status.monitors.find((m) => m.index === (selectedMonitor ?? status.monitor));
    if (!monitor) return null;
    const cleanName = monitor.name.split('\\').filter(Boolean).pop() || monitor.name;
    return `${cleanName} ${monitor.resolution}`.trim();
  }, [status.monitors, status.monitor, selectedMonitor]);

  const profileForSelected = useMemo(() => {
    if (selectedMonitor === null) return null;
    if (presetScope === 'shared') {
      return profiles.find((p) => p.id === activeProfileId) || null;
    }
    const id = monitorProfiles[String(selectedMonitor)] || activeProfileId;
    return profiles.find((p) => p.id === id) || null;
  }, [selectedMonitor, presetScope, monitorProfiles, profiles, activeProfileId]);

  const switchToMonitor = useCallback(
    (index: number, notify = true) => {
      setSelectedMonitor(index);
      if (running) {
        applyNativeOverlay(params, {
          enabled: enhancementEnabled,
          mode: processingMode,
          monitor: index
        });
      }
      if (presetScope === 'per_monitor') {
        applyProfileForMonitor(index, notify);
      } else if (notify) {
        // Shared mode: every screen is already enhanced by its own head —
        // nothing "moves". Say what actually happened.
        onNotify?.(`Screen ${index + 1} selected — all screens share the same preset.`);
      }
    },
    [
      running,
      params,
      enhancementEnabled,
      processingMode,
      presetScope,
      applyProfileForMonitor,
      status.monitors,
      onNotify
    ]
  );

  const cycleMonitor = useCallback(
    (direction: 1 | -1) => {
      if (status.monitors.length < 2) return;
      const current = selectedMonitor ?? status.monitor ?? 0;
      const sorted = [...status.monitors].sort((a, b) => a.index - b.index);
      const pos = sorted.findIndex((m) => m.index === current);
      // If the current monitor is gone (unplugged / not in the list), fall
      // back to the first monitor instead of wrapping from index -1.
      const nextPos = pos === -1 ? 0 : (pos + direction + sorted.length) % sorted.length;
      switchToMonitor(sorted[nextPos].index, true);
    },
    [status.monitors, selectedMonitor, status.monitor, switchToMonitor]
  );

  const handleStart = async () => {
    setBusy(true);
    setError(null);

    try {
      // Shared preset mode covers EVERY connected monitor at once.
      // Per-monitor mode starts the single overlay on the screen the user
      // picked in the dropdown (previously the pick was ignored and it
      // always started on primary).
      // One button, one meaning: starting the overlay IS turning the
      // enhancement on. Sync the app-level flag so every surface agrees.
      const result = await startNativeOverlay(params, {
        enabled: true,
        mode: processingMode,
        coverAll: presetScope === 'shared',
        monitor: presetScope === 'per_monitor' && selectedMonitor !== null ? selectedMonitor : undefined
      });

      if (!result.ok) {
        setError(result.error || 'Failed to start the overlay engine.');
        return;
      }
      onEnhancementEnabledChange?.(true);
      onNotify?.(
        presetScope === 'shared'
          ? 'Overlay running on all screens with the same preset.'
          : `Overlay running. Cycle screens with ${nextMonitorLabel}; each can use its own preset.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start the overlay engine.');
    } finally {
      // Always clear the busy state, even when start throws — otherwise the
      // button stays disabled forever.
      setBusy(false);
    }
  };

  const handleStop = async () => {
    setBusy(true);
    try {
      await stopNativeOverlay();
      onEnhancementEnabledChange?.(false);
      onNotify?.('Native GPU overlay stopped. Display restored.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to stop the overlay engine.');
    } finally {
      setBusy(false);
    }
  };

  const handleMonitorChange = (index: number) => {
    switchToMonitor(index, true);
  };

  const toggleScope = async () => {
    const next: PresetScope = presetScope === 'shared' ? 'per_monitor' : 'shared';
    setPresetScope(next);
    // Side effects live here, outside the state updater: updaters must stay
    // pure (StrictMode double-invokes them, which would double-notify and
    // double-write the per-monitor map).
    if (next === 'per_monitor' && selectedMonitor !== null) {
      setMonitorProfiles((mp) => ({
        ...mp,
        [String(selectedMonitor)]: activeProfileId
      }));
    }
    if (running) {
      // The scope decides the engine topology (one head per screen vs a
      // single head), so flipping it while running must actually rebuild
      // the engine set — previously it only changed local state and the
      // running screens never changed.
      setBusy(true);
      try {
        await stopNativeOverlay();
        const result = await startNativeOverlay(params, {
          enabled: enhancementEnabled,
          mode: processingMode,
          coverAll: next === 'shared',
          monitor: next === 'per_monitor' && selectedMonitor !== null ? selectedMonitor : undefined
        });
        if (!result.ok) {
          setError(result.error || 'Failed to restart the overlay with the new scope.');
          return;
        }
        onNotify?.(
          next === 'per_monitor'
            ? `Per-monitor presets on. Each screen remembers its own profile. Cycle with ${nextMonitorLabel}.`
            : 'Shared preset on. All screens use the same active profile.'
        );
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to restart the overlay.');
      } finally {
        setBusy(false);
      }
      return;
    }
    onNotify?.(
      next === 'per_monitor'
        ? `Per-monitor presets on. Each screen remembers its own profile. Cycle with ${nextMonitorLabel}.`
        : 'Shared preset on. All screens use the same active profile.'
    );
  };

  if (!supported) {
    return (
      <div className="flex items-center gap-2.5 px-4 py-3 rounded-xl border border-zinc-800 bg-[#0a0d13] text-zinc-500 text-xs">
        <MonitorPlay className="w-4 h-4 shrink-0" />
        <span>
          Running in a browser tab: the native overlay is unavailable. Launch OptiShade with{' '}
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
            Native GPU Overlay{' '}
            {running
              ? enhancementEnabled
                ? '— enhancing your screen'
                : '— running, effects bypassed'
              : '— off'}
          </span>
        </div>

        <div className="flex-1" />

        {/* Shared vs per-monitor preset mode */}
        <button
          type="button"
          onClick={toggleScope}
          title={
            presetScope === 'shared'
              ? 'All monitors enhanced at once with the same preset. Click for per-monitor mode.'
              : 'One overlay you can cycle; each screen remembers its own preset. Click for all-screens mode.'
          }
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
            presetScope === 'shared'
              ? 'bg-[#0d1219] border-zinc-700 text-zinc-300 hover:border-[#00ff66]/50'
              : 'bg-[#00ff66]/10 border-[#00ff66]/40 text-[#00ff66]'
          }`}
        >
          {presetScope === 'shared' ? (
            <>
              <Link2 className="w-3.5 h-3.5" />
              All screens (same preset)
            </>
          ) : (
            <>
              <Unlink2 className="w-3.5 h-3.5" />
              Cycle screens (per-preset)
            </>
          )}
        </button>

        {status.monitors.length > 0 && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => cycleMonitor(-1)}
              disabled={status.monitors.length < 2}
              title={`Previous monitor (${prevMonitorLabel})`}
              className="p-1.5 rounded-lg border border-zinc-700 bg-[#0d1219] text-zinc-300 hover:border-[#00ff66]/50 disabled:opacity-30 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <select
              value={selectedMonitor ?? status.monitor ?? 0}
              onChange={(e) => handleMonitorChange(Number(e.target.value))}
              className="bg-[#0d1219] border border-zinc-700 rounded-lg px-2.5 py-1.5 text-xs text-zinc-200 focus:outline-none focus:border-[#00ff66]/60 min-w-[160px]"
            >
              {status.monitors.map((monitor) => {
                const assigned =
                  presetScope === 'per_monitor'
                    ? profiles.find((p) => p.id === monitorProfiles[String(monitor.index)])
                    : null;
                const suffix = assigned ? ` · ${assigned.name}` : '';
                return (
                  <option key={monitor.index} value={monitor.index}>
                    {`Screen ${monitor.index + 1}${monitor.isPrimary ? ' (primary)' : ''} — ${monitor.resolution}${suffix}`}
                  </option>
                );
              })}
            </select>
            <button
              type="button"
              onClick={() => cycleMonitor(1)}
              disabled={status.monitors.length < 2}
              title={`Next monitor (${nextMonitorLabel})`}
              className="p-1.5 rounded-lg border border-zinc-700 bg-[#0d1219] text-zinc-300 hover:border-[#00ff66]/50 disabled:opacity-30 disabled:cursor-not-allowed"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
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
          {profileForSelected && (
            <span className="text-zinc-300">
              Preset: <span className="text-[#00ff66]">{profileForSelected.name}</span>
              {presetScope === 'per_monitor' ? ' (this screen)' : ' (all screens)'}
            </span>
          )}
          <span>{enhancementEnabled ? 'Effects on' : `Effects bypassed (${toggleLabel})`}</span>
          {status.coverAll ? (
            <span className="text-[#00ff66]/80">
              Covering {status.activeHeads || status.monitors.length} screens
            </span>
          ) : (
            status.monitors.length > 1 && (
              <span className="text-zinc-500">Cycle screens: {nextMonitorLabel}</span>
            )
          )}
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
