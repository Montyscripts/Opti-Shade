import React, { useState, useEffect } from 'react';
import {
  X,
  Keyboard,
  Monitor,
  ShieldCheck,
  MousePointer
} from 'lucide-react';
import { HotkeyConfig } from '../types';
import { loadClickThrough, loadSelectedMonitor, saveMonitorSettings } from '../utils/monitorSettings';

interface HotkeyModalProps {
  isOpen: boolean;
  onClose: () => void;
  hotkeys: HotkeyConfig;
  onSaveHotkeys: (config: HotkeyConfig) => void;
}

export const HotkeyModal: React.FC<HotkeyModalProps> = ({
  isOpen,
  onClose,
  hotkeys,
  onSaveHotkeys
}) => {
  const [config, setConfig] = useState<HotkeyConfig>(hotkeys);
  const [selectedMonitor, setSelectedMonitor] = useState<number>(loadSelectedMonitor);
  const [clickThrough, setClickThrough] = useState<boolean>(loadClickThrough);

  // Refresh local state whenever the modal opens: the SettingsModal may have
  // saved newer hotkeys since this modal last rendered, and editing a stale
  // snapshot would silently overwrite that save.
  useEffect(() => {
    if (isOpen) {
      setConfig(hotkeys);
      setSelectedMonitor(loadSelectedMonitor());
      setClickThrough(loadClickThrough());
    }
  }, [isOpen, hotkeys]);

  if (!isOpen) return null;

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveHotkeys(config);
    saveMonitorSettings(selectedMonitor, clickThrough);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4">
      <div className="bg-[#0c0e16] border border-white/[0.1] rounded-2xl p-6 max-w-lg w-full shadow-2xl flex flex-col gap-5 text-zinc-200">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/[0.06] pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-[#00ff66]/10 border border-[#00ff66]/20 text-[#00ff66] rounded-xl shadow-[0_0_10px_rgba(0,255,102,0.15)]">
              <Keyboard className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-white tracking-tight font-display flex items-center gap-2">
                Windows Hotkeys &amp; Overlay Routing
                <span className="text-[10px] font-mono text-[#00ff66] bg-[#00ff66]/10 border border-[#00ff66]/20 px-2 py-0.5 rounded-full">
                  Win32
                </span>
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                Global background shortcuts, DXGI display routing, and input pass-through
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-zinc-500 hover:text-white p-1.5 rounded-xl transition-colors hover:bg-white/[0.04]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="flex flex-col gap-4 text-xs">
          {/* Section 1: Hotkeys */}
          <div className="flex flex-col gap-2.5">
            <span className="font-semibold text-zinc-300 uppercase tracking-wider text-[11px] font-mono">
              Global Hotkeys (Win32 RegisterHotKey)
            </span>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-zinc-400 block mb-1 font-medium">Toggle Enhancement</label>
                <input
                  type="text"
                  value={config.toggleKey}
                  onChange={(e) => setConfig({ ...config, toggleKey: e.target.value })}
                  className="w-full bg-[#07080d] border border-white/[0.08] rounded-xl px-3 py-2 font-mono text-[#00ff66] font-semibold outline-none focus:border-[#00ff66] transition-colors"
                />
              </div>
              <div>
                <label className="text-zinc-400 block mb-1 font-medium">Emergency Disable</label>
                <input
                  type="text"
                  value={config.emergencyKey}
                  onChange={(e) => setConfig({ ...config, emergencyKey: e.target.value })}
                  className="w-full bg-[#07080d] border border-white/[0.08] rounded-xl px-3 py-2 font-mono text-red-400 font-semibold outline-none focus:border-red-400 transition-colors"
                />
              </div>
              <div>
                <label className="text-zinc-400 block mb-1 font-medium">Next Profile</label>
                <input
                  type="text"
                  value={config.nextProfileKey}
                  onChange={(e) => setConfig({ ...config, nextProfileKey: e.target.value })}
                  className="w-full bg-[#07080d] border border-white/[0.08] rounded-xl px-3 py-2 font-mono text-zinc-200 outline-none focus:border-[#00ff66] transition-colors"
                />
              </div>
              <div>
                <label className="text-zinc-400 block mb-1 font-medium">Previous Profile</label>
                <input
                  type="text"
                  value={config.prevProfileKey}
                  onChange={(e) => setConfig({ ...config, prevProfileKey: e.target.value })}
                  className="w-full bg-[#07080d] border border-white/[0.08] rounded-xl px-3 py-2 font-mono text-zinc-200 outline-none focus:border-[#00ff66] transition-colors"
                />
              </div>
              <div>
                <label className="text-zinc-400 block mb-1 font-medium">Switch Target Monitor</label>
                <input
                  type="text"
                  value={config.cycleMonitorKey || 'Ctrl+Alt+M'}
                  onChange={(e) => setConfig({ ...config, cycleMonitorKey: e.target.value })}
                  className="w-full bg-[#07080d] border border-white/[0.08] rounded-xl px-3 py-2 font-mono text-[#00ff66] font-semibold outline-none focus:border-[#00ff66] transition-colors"
                />
              </div>
              <div>
                <label className="text-zinc-400 block mb-1 font-medium">Reset Profile &amp; Ramp</label>
                <input
                  type="text"
                  value={config.resetKey || 'Ctrl+Alt+R'}
                  onChange={(e) => setConfig({ ...config, resetKey: e.target.value })}
                  className="w-full bg-[#07080d] border border-white/[0.08] rounded-xl px-3 py-2 font-mono text-zinc-200 outline-none focus:border-[#00ff66] transition-colors"
                />
              </div>
              <div>
                <label className="text-zinc-400 block mb-1 font-medium">Quit &amp; Clean Restore</label>
                <input
                  type="text"
                  value={config.quitKey || 'Ctrl+Alt+Q'}
                  onChange={(e) => setConfig({ ...config, quitKey: e.target.value })}
                  className="w-full bg-[#07080d] border border-white/[0.08] rounded-xl px-3 py-2 font-mono text-red-400 font-semibold outline-none focus:border-red-400 transition-colors"
                />
              </div>
            </div>

            {/* Quick Live Parameter Tuning Reference */}
            <div className="mt-2 p-3 bg-[#07080d]/90 border border-white/[0.06] rounded-xl text-xs text-zinc-300">
              <span className="text-[11px] font-mono text-[#00ff66] font-bold uppercase tracking-wider block mb-1.5">
                On-The-Fly Real-Time Parameter Tuning Hotkeys:
              </span>
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 font-mono text-[11px] text-zinc-400">
                <div><kbd className="text-[#00ff66] bg-white/[0.06] px-1.5 py-0.5 rounded">Ctrl+Alt+&uarr; / &darr;</kbd> : Master Intensity (+/-15%)</div>
                <div><kbd className="text-[#00ff66] bg-white/[0.06] px-1.5 py-0.5 rounded">Ctrl+Alt+&larr; / &rarr;</kbd> : Switch Presets (1-9)</div>
                <div><kbd className="text-[#00ff66] bg-white/[0.06] px-1.5 py-0.5 rounded">Ctrl+Alt+PgUp/PgDn</kbd> : Shadow Lift (+/-10%)</div>
                <div><kbd className="text-[#00ff66] bg-white/[0.06] px-1.5 py-0.5 rounded">Ctrl+Alt+Home/End</kbd> : Warmth / Comfort (+/-10%)</div>
              </div>
            </div>
          </div>

          {/* Section 2: Multi-Monitor Target */}
          <div className="flex flex-col gap-2.5 pt-3 border-t border-white/[0.06]">
            <span className="font-semibold text-zinc-300 uppercase tracking-wider text-[11px] font-mono flex items-center gap-1.5">
              <Monitor className="w-3.5 h-3.5 text-[#00ff66]" />
              Target Monitor (IDXGIOutput Enumeration)
            </span>
            <div className="grid grid-cols-3 gap-2.5">
              {[
                { id: 0, name: 'Display 1 (Primary 4K)', desc: '3840×2160 @ 144Hz' },
                { id: 1, name: 'Display 2 (1440p)', desc: '2560×1440 @ 165Hz' },
                { id: 2, name: 'Display 3 (1080p)', desc: '1920×1080 @ 60Hz' }
              ].map((m) => (
                <button
                  type="button"
                  key={m.id}
                  onClick={() => setSelectedMonitor(m.id)}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    selectedMonitor === m.id
                      ? 'bg-[#00ff66]/10 text-[#00ff66] border-[#00ff66]/40 shadow-[0_0_10px_rgba(0,255,102,0.15)] font-semibold'
                      : 'bg-[#07080d] border-white/[0.06] text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.04]'
                  }`}
                >
                  <div className="font-semibold text-xs tracking-tight">{m.name}</div>
                  <div className="text-[10px] font-mono text-zinc-500 mt-1">{m.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Section 3: Input & Anti-Looping Security Guarantee */}
          <div className="flex flex-col gap-3 pt-3 border-t border-white/[0.06]">
            <div className="flex items-center justify-between">
              <span className="font-medium text-zinc-200 flex items-center gap-2">
                <MousePointer className="w-3.5 h-3.5 text-[#00ff66]" />
                Input Click-Through (HTTRANSPARENT)
              </span>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={clickThrough}
                  onChange={(e) => setClickThrough(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-8 h-4.5 bg-zinc-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-zinc-300 after:border after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-[#00ff66] peer-checked:shadow-[0_0_8px_rgba(0,255,102,0.6)]"></div>
              </label>
            </div>

            <div className="bg-[#07080d] border border-white/[0.06] rounded-xl p-3 flex items-start gap-2.5 text-[11px] text-zinc-400 leading-relaxed">
              <ShieldCheck className="w-4 h-4 text-[#00ff66] flex-shrink-0 mt-0.5" />
              <div>
                <strong className="text-white">Anti-Looping Protection (Windows 11 API):</strong>
                <p className="mt-0.5 text-zinc-500">
                  Calls <code className="text-[#00ff66] font-mono">SetWindowDisplayAffinity(WDA_EXCLUDEFROMCAPTURE)</code>, preventing Windows Desktop Duplication from recursively capturing the overlay.
                </p>
              </div>
            </div>
          </div>

          {/* Footer Buttons */}
          <div className="flex items-center justify-end gap-2.5 mt-2 pt-3 border-t border-white/[0.06]">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-zinc-400 hover:text-white rounded-xl transition-colors font-medium"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-gradient-to-b from-[#00ff66] to-[#00cc52] hover:from-[#33ff85] hover:to-[#00ff66] text-black font-extrabold rounded-xl transition-all shadow-[0_0_15px_rgba(0,255,102,0.4)] active:scale-[0.98]"
            >
              Apply Settings
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
