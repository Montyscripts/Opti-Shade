import React, { useEffect, useState } from 'react';
import { MonitorSmartphone } from 'lucide-react';

type Mode = 'auto' | 'visible' | 'hidden';
interface RemoteStatus { mode: Mode; remoteActive: boolean; panelCapturable: boolean; }
interface RemoteBridge {
  get: () => Promise<RemoteStatus>;
  set: (m: Mode) => Promise<RemoteStatus>;
  onStatus: (fn: (s: RemoteStatus) => void) => () => void;
}
interface OverlayBridge {
  windows: () => Promise<{ hwnd: number; name: string }[]>;
  apply: (state: Record<string, unknown>) => Promise<{ ok: boolean }>;
  info: () => Promise<{ status?: Record<string, unknown> }>;
}

interface OptiShadeWindow {
  optiShade?: OverlayBridge & { remoteView?: RemoteBridge };
}

interface Bridges {
  remote?: RemoteBridge;
  overlay?: OverlayBridge;
}

const readBridges = (): Bridges => {
  const api = (window as unknown as OptiShadeWindow).optiShade;
  return { remote: api?.remoteView, overlay: api };
};

const LABEL: Record<Mode, string> = { auto: 'Auto', visible: 'Always visible', hidden: 'Hidden from capture' };

/** Small floating control: lets the panel be seen over Remote Desktop / AnyDesk / Parsec etc. */
export const RemoteViewToggle: React.FC = () => {
  const [st, setSt] = useState<RemoteStatus | null>(null);
  const [wins, setWins] = useState<{ hwnd: number; name: string }[]>([]);
  const [overlayWindowHwnd, setOverlayWindowHwnd] = useState<number>(0);
  const [bridges, setBridges] = useState<Bridges>(() => readBridges());
  const { remote: b, overlay: ob } = bridges;

  // The preload can attach window.optiShade after this component first
  // renders, so a one-time read at mount can miss it forever. Poll briefly
  // until the bridge appears (bounded: giving up after ~10s in a plain
  // browser tab where it never exists).
  useEffect(() => {
    if (b) return;
    let attempts = 0;
    const id = window.setInterval(() => {
      attempts += 1;
      const next = readBridges();
      if (next.remote || next.overlay) {
        setBridges(next);
        window.clearInterval(id);
      } else if (attempts >= 20) {
        window.clearInterval(id);
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [b]);

  const refreshWins = () => { if (ob) ob.windows().then(setWins).catch(() => setWins([])); };
  useEffect(() => { refreshWins(); }, [ob]);

  const pickOverlayWindow = (hwnd: number) => {
    setOverlayWindowHwnd(hwnd);
    ob?.apply({ remoteWindowHwnd: hwnd });
  };

  useEffect(() => {
    if (!b) return;
    b.get().then(setSt).catch(() => undefined);
    return b.onStatus(setSt);
  }, [b]);

  if (!b || !st) return null;

  return (
    <div className="fixed bottom-3 right-3 z-[90] flex items-center gap-2 bg-[#080b10]/90 border border-white/[0.08] rounded-xl px-2.5 py-1.5 text-[11px] text-zinc-300 backdrop-blur-xl shadow-lg"
      title="Remote view: makes this window visible to Remote Desktop, AnyDesk, Parsec, TeamViewer, etc. Auto turns it on while a remote session is detected.">
      <MonitorSmartphone className={`w-3.5 h-3.5 ${st.panelCapturable ? 'text-[#00ff66]' : 'text-zinc-500'}`} />
      <span className="font-medium">Remote view</span>
      <select
        value={st.mode}
        onChange={(e) => b.set(e.target.value as Mode).then(setSt)}
        className="bg-[#07080d] border border-white/[0.08] rounded-md px-1.5 py-0.5 text-[11px] text-zinc-200 outline-none focus:border-[#00ff66]"
      >
        {(Object.keys(LABEL) as Mode[]).map((m) => <option key={m} value={m}>{LABEL[m]}</option>)}
      </select>
      {st.mode === 'auto' && (
        <span className="font-mono text-[10px] text-zinc-500">{st.remoteActive ? 'remote detected' : 'local'}</span>
      )}
      {ob && (
        <>
          <span className="w-px h-4 bg-white/[0.08]" />
          <select
            value={overlayWindowHwnd}
            onFocus={refreshWins}
            onChange={(e) => pickOverlayWindow(Number(e.target.value))}
            title="Enhance a single window with OptiShade's own engine, visible over Remote Desktop/AnyDesk/Parsec. Needs a build with the native remote-desktop fix - see README-REMOTE-FIX.txt."
            className="bg-[#07080d] border border-white/[0.08] rounded-md px-1.5 py-0.5 text-[11px] text-zinc-200 outline-none focus:border-[#00ff66] max-w-[160px]"
          >
            <option value={0}>Enhance: whole screen</option>
            {wins.map((w) => <option key={w.hwnd} value={w.hwnd}>{w.name.length > 40 ? w.name.slice(0, 37) + '...' : w.name}</option>)}
            {overlayWindowHwnd !== 0 && !wins.some((w) => w.hwnd === overlayWindowHwnd) && <option value={overlayWindowHwnd}>(selected window)</option>}
          </select>
        </>
      )}
    </div>
  );
};
