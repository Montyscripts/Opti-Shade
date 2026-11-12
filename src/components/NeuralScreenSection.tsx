import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Brain, HelpCircle, RotateCcw } from 'lucide-react';
import { NeuralScreenSettings } from '../types';

interface NeuralScreenBridge {
  info: () => Promise<NeuralScreenStatus>;
  windows: () => Promise<{ hwnd: number; name: string }[]>;
  start: (state: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
  stop: () => Promise<{ ok: boolean }>;
  apply: (state: Record<string, unknown>) => Promise<{ ok: boolean }>;
  onStatus: (fn: (s: NeuralScreenStatus) => void) => () => void;
}

interface NeuralScreenStatus {
  found: boolean;
  dir?: string | null;
  missing?: string[];
  processAlive: boolean;
  alive: boolean;
  nr?: boolean;
  profile?: string;
  frames?: number;
}

const getBridge = (): NeuralScreenBridge | undefined =>
  (window as any).optiShade?.neuralScreen as NeuralScreenBridge | undefined;

const STORAGE_KEY = 'optishade.neuralscreen.v1';

// Same values NeuralScreen ships for its four built-in profiles.
const PROFILES: Record<string, Pick<NeuralScreenSettings, 'intensity' | 'localTone' | 'localStructure' | 'skinStructure'>> = {
  'Faithful': { intensity: 0.7, localTone: 0.75, localStructure: 0.75, skinStructure: -1.0 },
  'Natural': { intensity: 1.0, localTone: 1.0, localStructure: 1.0, skinStructure: -1.0 },
  'Strong / Cinematic': { intensity: 1.65, localTone: 1.4, localStructure: 1.5, skinStructure: 1.0 },
  'Extreme / Overdrive': { intensity: 2.5, localTone: 2.0, localStructure: 2.0, skinStructure: 1.5 }
};

// Half-resolution default: the neural pass is the expensive part, so start light.
export const NEURALSCREEN_DEFAULTS: NeuralScreenSettings = {
  enabled: false,
  profile: 'Natural',
  ...PROFILES['Natural'],
  workScale: 0.5,
  split: 0,
  windowHwnd: 0
};

const load = (): NeuralScreenSettings => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...NEURALSCREEN_DEFAULTS, ...JSON.parse(raw), enabled: false, windowHwnd: 0 };
  } catch { /* ignore */ }
  return { ...NEURALSCREEN_DEFAULTS };
};

const toCommand = (s: NeuralScreenSettings) => ({
  enabled: s.enabled,
  profile: PROFILES[s.profile] ? s.profile : 'Natural',
  intensity: s.intensity,
  local_tone: s.localTone,
  local_structure: s.localStructure,
  skin_structure: s.skinStructure,
  work_scale: s.workScale,
  split: s.split,
  window_hwnd: s.windowHwnd
});

export const NeuralScreenSection: React.FC = () => {
  const [s, setS] = useState<NeuralScreenSettings>(load);
  const [status, setStatus] = useState<NeuralScreenStatus | null>(null);
  const [error, setError] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [wins, setWins] = useState<{ hwnd: number; name: string }[]>([]);
  const sendTimer = useRef<number | null>(null);
  const bridge = getBridge();

  useEffect(() => {
    if (!bridge) return;
    bridge.info().then(setStatus).catch(() => undefined);
    return bridge.onStatus(setStatus);
  }, [bridge]);

  const refreshWins = useCallback(() => {
    if (!bridge) return;
    bridge.windows().then(setWins).catch(() => setWins([]));
  }, [bridge]);
  useEffect(() => { refreshWins(); }, [refreshWins]);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(s)); } catch { /* ignore */ }
  }, [s]);

  // Debounced live push while NeuralScreen is running.
  const push = useCallback((next: NeuralScreenSettings) => {
    if (!bridge) return;
    if (sendTimer.current) window.clearTimeout(sendTimer.current);
    sendTimer.current = window.setTimeout(() => { bridge.apply(toCommand(next)); }, 120);
  }, [bridge]);

  const update = (patch: Partial<NeuralScreenSettings>) => {
    const next = { ...s, ...patch };
    // Touching a slider by hand switches to "Custom" (sliders stay as set).
    if (!('profile' in patch) && ['intensity', 'localTone', 'localStructure', 'skinStructure'].some((k) => k in patch)) {
      next.profile = 'Custom';
    }
    setS(next);
    if (status?.processAlive) push(next);
  };

  const pickProfile = (name: string) => {
    const preset = PROFILES[name];
    update(preset ? { profile: name, ...preset } : { profile: 'Custom' });
  };

  const toggle = async (on: boolean) => {
    if (!bridge) { setError('NeuralScreen needs the OptiShade desktop app (Electron).'); return; }
    setError('');
    setBusy(true);
    const next = { ...s, enabled: on };
    setS(next);
    try {
      if (on) {
        const r = await bridge.start(toCommand(next));
        if (!r.ok) { setError(r.error || 'Could not start NeuralScreen.'); setS({ ...next, enabled: false }); }
      } else {
        await bridge.stop();
      }
    } catch (e: any) {
      setError(String(e?.message || e));
      setS({ ...next, enabled: false });
    } finally {
      setBusy(false);
    }
  };

  // Engine exited by itself (crash, hotkey quit): reflect it in the toggle.
  useEffect(() => {
    if (status && !status.processAlive && s.enabled && !busy) setS((p) => ({ ...p, enabled: false }));
  }, [status, s.enabled, busy]);

  const slider = (
    id: string, label: string, value: number, min: number, max: number, step: number,
    def: number, fmt: (v: number) => string, onVal: (v: number) => void, hint: string
  ) => (
    <div className="flex flex-col gap-1.5 text-xs group" title={hint}>
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="text-zinc-300 font-medium select-none flex items-center gap-1.5 text-xs cursor-pointer">
          <span className="w-1.5 h-1.5 rounded-full bg-[#00ff66] shadow-[0_0_6px_rgba(0,255,102,0.8)]" />
          {label}
        </label>
        <div className="flex items-center gap-1.5 font-mono">
          <span className="text-[#00ff66] font-semibold text-[11px] bg-[#00ff66]/10 px-1.5 py-0.5 rounded-md border border-[#00ff66]/30 shadow-[0_0_8px_rgba(0,255,102,0.15)]">
            {fmt(value)}
          </span>
          {value !== def && (
            <button onClick={() => onVal(def)} title="Reset to default" className="text-zinc-500 hover:text-[#00ff66] transition-colors p-0.5 rounded hover:bg-white/[0.04]">
              <RotateCcw className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>
      <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={(e) => onVal(parseFloat(e.target.value))} className="w-full" />
    </div>
  );

  const running = !!status?.alive;
  const starting = s.enabled && !!status?.processAlive && !running;
  const notInstalled = status !== null && !status.found;

  return (
    <div className="bg-[#05070c]/85 border border-white/[0.06] hover:border-[#00ff66]/30 transition-all rounded-2xl p-4 flex flex-col gap-4 shadow-sm">
      <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
        <div className="flex items-center gap-2 select-none" title="Neural rendering of the whole desktop (DLSS-style network). Needs an NVIDIA RTX 30/40/50 GPU.">
          <Brain className="w-4 h-4 text-[#00ff66]" />
          <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-200 font-display">
            6. NeuralScreen
          </h3>
          <span className="text-[10px] font-mono text-[#00ff66]/80 bg-[#00ff66]/10 px-2 py-0.5 rounded-full border border-[#00ff66]/30 flex items-center gap-1">
            <HelpCircle className="w-3 h-3" />
            <span className="hidden sm:inline">RTX neural pass</span>
          </span>
        </div>
        <label className="relative inline-flex items-center cursor-pointer">
          <input
            type="checkbox"
            checked={s.enabled}
            disabled={busy || notInstalled}
            onChange={(e) => toggle(e.target.checked)}
            className="sr-only peer"
          />
          <div className="w-8 h-4.5 bg-zinc-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-black after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-zinc-300 after:border after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-[#00ff66] peer-checked:shadow-[0_0_10px_rgba(0,255,102,0.6)] peer-disabled:opacity-50"></div>
        </label>
      </div>

      {notInstalled && (
        <div className="text-[11px] text-amber-300 bg-amber-400/10 border border-amber-400/30 rounded-xl p-2.5">
          NeuralScreen isn't set up yet. Run <span className="font-mono">Setup-NeuralScreen.bat</span> once, then restart OptiShade.
        </div>
      )}
      {!notInstalled && status && (status.missing?.length ?? 0) > 0 && (
        <div className="text-[11px] text-amber-300 bg-amber-400/10 border border-amber-400/30 rounded-xl p-2.5">
          Missing: <span className="font-mono">{status.missing!.join(', ')}</span>. Re-run <span className="font-mono">Setup-NeuralScreen.bat</span>.
        </div>
      )}
      {error && (
        <div className="text-[11px] text-red-300 bg-red-500/10 border border-red-500/30 rounded-xl p-2.5">{error}</div>
      )}

      <div className="flex items-center gap-2 text-[11px] font-mono text-zinc-400">
        <span className={`w-2 h-2 rounded-full ${running ? 'bg-[#00ff66] shadow-[0_0_8px_rgba(0,255,102,0.9)]' : starting ? 'bg-amber-400' : 'bg-zinc-600'}`} />
        {running ? (status?.nr ? 'Running - neural pass ON' : 'Running - bypassed') : starting ? 'Starting (warm-up can take a few seconds)...' : 'Off'}
      </div>

      <div className="flex flex-col gap-1.5 text-xs">
        <label className="text-zinc-300 font-medium flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-[#00ff66]" />
          Profile
        </label>
        <select
          value={s.profile}
          onChange={(e) => pickProfile(e.target.value)}
          className="bg-[#07080d] border border-white/[0.08] rounded-xl p-2 text-xs text-zinc-200 outline-none focus:border-[#00ff66] transition-colors"
        >
          {Object.keys(PROFILES).map((p) => <option key={p} value={p}>{p}</option>)}
          <option value="Custom">Custom (sliders)</option>
        </select>
      </div>

      {slider('ns-intensity', 'Intensity', s.intensity, 0, 2.5, 0.05, 1.0, (v) => v.toFixed(2), (v) => update({ intensity: v }), 'Overall strength of the neural effect.')}
      {slider('ns-tone', 'Local Tone', s.localTone, 0, 2.5, 0.05, 1.0, (v) => v.toFixed(2), (v) => update({ localTone: v }), 'Local tone / light rebalancing.')}
      {slider('ns-structure', 'Local Structure', s.localStructure, 0, 2.5, 0.05, 1.0, (v) => v.toFixed(2), (v) => update({ localStructure: v }), 'Detail and texture reconstruction.')}
      {slider('ns-skin', 'Skin Structure', s.skinStructure, -1, 2.5, 0.05, -1.0, (v) => v.toFixed(2), (v) => update({ skinStructure: v }), 'Skin detail handling (-1 = off).')}

      <div className="border-t border-white/[0.06] pt-3 flex flex-col gap-1.5 text-xs">
        <div className="flex items-center justify-between">
          <label className="text-zinc-300 font-medium flex items-center gap-1.5" title="Whole screen: only visible on the PC itself. One window: also visible over Remote Desktop, AnyDesk, Parsec, etc.">
            <span className="w-1.5 h-1.5 rounded-full bg-[#00ff66]" />
            Enhance (remote-visible)
          </label>
          <button type="button" onClick={refreshWins} className="text-[10px] font-mono text-[#00ff66]/80 hover:text-[#00ff66] px-1.5 py-0.5 rounded border border-[#00ff66]/30">Refresh list</button>
        </div>
        <select
          value={s.windowHwnd}
          onChange={(e) => update({ windowHwnd: Number(e.target.value) })}
          onFocus={refreshWins}
          className="bg-[#07080d] border border-white/[0.08] rounded-xl p-2 text-xs text-zinc-200 outline-none focus:border-[#00ff66] transition-colors"
        >
          <option value={0}>Whole screen (local only - not seen remotely)</option>
          {wins.map((w) => <option key={w.hwnd} value={w.hwnd}>{w.name.length > 60 ? w.name.slice(0, 57) + '...' : w.name}</option>)}
          {s.windowHwnd !== 0 && !wins.some((w) => w.hwnd === s.windowHwnd) && <option value={s.windowHwnd}>(selected window)</option>}
        </select>
        <span className="text-[10px] text-zinc-500 leading-snug">
          Pick the game/app window to enhance. Remote viewers will see the enhanced result for that window.
        </span>
      </div>

      <div className="border-t border-white/[0.06] pt-3 flex flex-col gap-2.5">
        {slider('ns-scale', 'Processing Resolution', s.workScale, 0.1, 1.0, 0.05, 0.5, (v) => `${Math.round(v * 100)}%`, (v) => update({ workScale: v }), 'How much of the screen the network sees. Lower = lighter on the GPU. Changing it restarts the neural pass briefly.')}
        {slider('ns-split', 'Before / After Wipe', s.split, 0, 1, 0.01, 0, (v) => (v === 0 ? 'Off' : `${Math.round(v * 100)}%`), (v) => update({ split: v }), 'Splits the screen so you can compare with and without the effect. 0 = off.')}
      </div>
    </div>
  );
};
