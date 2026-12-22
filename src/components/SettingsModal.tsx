import React, { useState, useEffect } from 'react';
import {
  X,
  Keyboard,
  Monitor,
  ShieldCheck,
  MousePointer,
  Terminal,
  Download,
  Sliders,
  Cpu,
  CheckCircle2,
  ChevronRight,
  Zap,
  BookmarkPlus,
  Upload,
  RotateCcw,
  Sparkles
} from 'lucide-react';
import { HotkeyConfig, ProcessingMode, EnhancementProfile } from '../types';
import { loadClickThrough, loadSelectedMonitor, saveMonitorSettings } from '../utils/monitorSettings';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  hotkeys: HotkeyConfig;
  onSaveHotkeys: (config: HotkeyConfig) => void;
  onDownloadProjectZip: () => void;
  isZipping: boolean;
  processingMode: ProcessingMode;
  onSelectProcessingMode: (mode: ProcessingMode) => void;
  initialTab?: 'presets' | 'hardware' | 'hotkeys' | 'engine';
  activeProfileId?: string;
  profiles?: EnhancementProfile[];
  onSelectProfile?: (profileId: string) => void;
  onOpenSaveModal?: () => void;
  onExportProfile?: () => void;
  onImportProfile?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onResetParams?: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  hotkeys,
  onSaveHotkeys,
  onDownloadProjectZip,
  isZipping,
  processingMode,
  onSelectProcessingMode,
  initialTab = 'presets',
  activeProfileId,
  profiles = [],
  onSelectProfile,
  onOpenSaveModal,
  onExportProfile,
  onImportProfile,
  onResetParams
}) => {
  const [activeTab, setActiveTab] = useState<'presets' | 'hardware' | 'hotkeys' | 'engine'>(initialTab);
  const [config, setConfig] = useState<HotkeyConfig>(hotkeys);
  const [selectedMonitor, setSelectedMonitor] = useState<number>(loadSelectedMonitor);
  const [clickThrough, setClickThrough] = useState<boolean>(loadClickThrough);
  const [showArchNotes, setShowArchNotes] = useState<boolean>(false);

  // Sync local state when the modal opens: the hotkeys may have been changed
  // by the HotkeyModal since this modal last rendered, and the saved monitor /
  // click-through choices may have changed too. Without this the form edits
  // a stale snapshot and overwrites the other modal's save.
  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setConfig(hotkeys);
      setSelectedMonitor(loadSelectedMonitor());
      setClickThrough(loadClickThrough());
    }
  }, [isOpen, initialTab, hotkeys]);

  if (!isOpen) return null;

  const activeProfile = profiles.find((p) => p.id === activeProfileId) || profiles[0];

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveHotkeys(config);
    saveMonitorSettings(selectedMonitor, clickThrough);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4 sm:p-6 select-none animate-in fade-in duration-200">
      <div className="bg-[#0b0e17] border border-white/[0.1] rounded-2xl max-w-2xl w-full shadow-[0_25px_60px_rgba(0,0,0,0.9)] flex flex-col text-zinc-200 overflow-hidden max-h-[90vh]">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/[0.08] bg-[#080a12]/90">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-[#00ff66]/10 border border-[#00ff66]/30 text-[#00ff66] rounded-xl shadow-[0_0_12px_rgba(0,255,102,0.2)]">
              <Cpu className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white tracking-tight font-display flex items-center gap-2">
                OptiShade Settings
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                Manage presets, shortcuts, launcher, and engine options
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-zinc-400 hover:text-white p-2 rounded-xl transition-colors hover:bg-white/[0.06]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-2 px-6 pt-2 border-b border-white/[0.06] bg-[#090b14]/50 overflow-x-auto">
          <button
            onClick={() => setActiveTab('presets')}
            className={`flex items-center gap-2 px-4 py-2.5 border-b-2 text-xs font-semibold transition-all shrink-0 ${
              activeTab === 'presets'
                ? 'border-[#00ff66] text-[#00ff66]'
                : 'border-transparent text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Zap className="w-4 h-4" />
            Presets
          </button>
          <button
            onClick={() => setActiveTab('hardware')}
            className={`flex items-center gap-2 px-4 py-2.5 border-b-2 text-xs font-semibold transition-all shrink-0 ${
              activeTab === 'hardware'
                ? 'border-[#00ff66] text-[#00ff66]'
                : 'border-transparent text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Terminal className="w-4 h-4" />
            Launcher
          </button>
          <button
            onClick={() => setActiveTab('hotkeys')}
            className={`flex items-center gap-2 px-4 py-2.5 border-b-2 text-xs font-semibold transition-all shrink-0 ${
              activeTab === 'hotkeys'
                ? 'border-[#00ff66] text-[#00ff66]'
                : 'border-transparent text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Keyboard className="w-4 h-4" />
            Hotkeys
          </button>
          <button
            onClick={() => setActiveTab('engine')}
            className={`flex items-center gap-2 px-4 py-2.5 border-b-2 text-xs font-semibold transition-all shrink-0 ${
              activeTab === 'engine'
                ? 'border-[#00ff66] text-[#00ff66]'
                : 'border-transparent text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Sliders className="w-4 h-4" />
            Engine
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* TAB 0: Presets */}
          {activeTab === 'presets' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-[#0e121e]/90 border border-white/[0.08] flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#00ff66]/15 border border-[#00ff66]/35 flex items-center justify-center text-[#00ff66] shrink-0">
                    <Zap className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-white">Visual Presets</h4>
                    <p className="text-xs text-zinc-400">Choose or save profiles</p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  {onOpenSaveModal && (
                    <button
                      id="btn-settings-save-profile"
                      onClick={onOpenSaveModal}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-b from-[#00ff66] to-[#00cc52] hover:from-[#33ff85] hover:to-[#00ff66] text-black font-bold text-xs transition-all active:scale-[0.98] border border-[#00ff66]/40"
                    >
                      <BookmarkPlus className="w-3.5 h-3.5" />
                      <span>Save Profile</span>
                    </button>
                  )}
                  {onResetParams && (
                    <button
                      onClick={onResetParams}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-zinc-400 hover:text-zinc-200 border border-white/[0.08] text-xs transition-all"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reset</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Preset Selector Dropdown & Quick Actions */}
              <div className="bg-[#0e121e]/80 border border-white/[0.08] rounded-xl p-3.5 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="settings-preset-dropdown" className="text-xs font-semibold text-zinc-300 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#00ff66]" />
                    Select Preset:
                  </label>
                  <div className="flex items-center gap-2">
                    {onExportProfile && (
                      <button
                        onClick={onExportProfile}
                        className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-zinc-300 hover:text-white border border-white/[0.08] text-xs font-medium transition-all"
                      >
                        <Download className="w-3.5 h-3.5 text-zinc-400" />
                        <span>Export</span>
                      </button>
                    )}
                    {onImportProfile && (
                      <label
                        className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-zinc-300 hover:text-white border border-white/[0.08] text-xs font-medium transition-all cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5 text-zinc-400" />
                        <span>Import</span>
                        <input
                          type="file"
                          accept=".json"
                          onChange={onImportProfile}
                          className="hidden"
                        />
                      </label>
                    )}
                  </div>
                </div>

                <select
                  id="settings-preset-dropdown"
                  value={activeProfileId || 'hdr_enhancement'}
                  onChange={(e) => onSelectProfile?.(e.target.value)}
                  className="w-full bg-black/90 border border-[#00ff66]/40 text-[#00ff66] font-semibold text-xs rounded-xl p-2.5 focus:outline-none focus:border-[#00ff66] focus:ring-1 focus:ring-[#00ff66]/50 transition-all cursor-pointer shadow-[inset_0_1px_2px_rgba(0,0,0,0.8)]"
                >
                  {profiles.map((p) => {
                    return (
                      <option key={p.id} value={p.id} className="bg-[#0b0e17] text-white">
                        {p.name} {!p.isBuiltin ? '★ (Custom)' : ''}
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* Profiles Grid Matrix */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {profiles.map((p) => {
                  const isSelected = p.id === activeProfileId;
                  return (
                    <button
                      key={p.id}
                      onClick={() => onSelectProfile?.(p.id)}
                      className={`p-3 rounded-xl border text-left transition-all flex items-center justify-between gap-2 ${
                        isSelected
                          ? 'bg-[#00ff66]/10 text-[#00ff66] border-[#00ff66]/50 shadow-[0_0_12px_rgba(0,255,102,0.12)] font-semibold'
                          : 'bg-[#0e121e]/70 border-white/[0.06] text-zinc-300 hover:text-white hover:border-white/[0.15] hover:bg-white/[0.03]'
                      }`}
                    >
                      <div className="flex items-center gap-2 truncate">
                        <span className="font-semibold text-xs text-white truncate">
                          {p.name}
                        </span>
                        {!p.isBuiltin && <span className="text-amber-400 text-[10px] shrink-0">★</span>}
                      </div>
                      {isSelected ? (
                        <CheckCircle2 className="w-4 h-4 text-[#00ff66] shrink-0" />
                      ) : (
                        <span className="text-[10px] text-zinc-500 uppercase font-mono shrink-0">{p.category}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 1: 1-Click Batch Launcher */}
          {activeTab === 'hardware' && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-gradient-to-r from-[#00ff66]/10 to-transparent border border-[#00ff66]/20 flex items-center justify-between gap-4">
                <div>
                  <h4 className="text-sm font-bold text-white">
                    Desktop Overlay Launcher
                  </h4>
                  <p className="text-xs text-zinc-300 mt-0.5">
                    Run <code className="text-[#00ff66] font-mono font-semibold bg-[#00ff66]/15 px-1.5 py-0.5 rounded border border-[#00ff66]/30">overlay.bat</code> on your PC
                  </p>
                </div>
                <button
                  onClick={onDownloadProjectZip}
                  disabled={isZipping}
                  className="flex items-center gap-2 px-4 py-2 bg-[#00ff66] hover:bg-[#33ff85] text-black font-extrabold text-xs rounded-xl shadow-[0_0_15px_rgba(0,255,102,0.4)] transition-all shrink-0 active:scale-95 disabled:opacity-50"
                >
                  <Download className="w-4 h-4 stroke-[2.5]" />
                  {isZipping ? 'Bundling...' : 'Download ZIP'}
                </button>
              </div>

              {/* 3 Step Matrix Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* Step 1 */}
                <div className="bg-[#0e121e]/80 border border-white/[0.08] rounded-xl p-3.5 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-1.5 text-[#00ff66] font-bold text-xs mb-1">
                      <span className="flex items-center justify-center w-4 h-4 rounded-full bg-[#00ff66]/20 text-[#00ff66] text-[10px]">1</span>
                      Extract
                    </div>
                    <p className="text-xs font-semibold text-zinc-200">
                      Unzip files
                    </p>
                    <p className="text-[11px] text-zinc-400 mt-1">
                      Extract to any folder on your Windows computer.
                    </p>
                  </div>
                </div>

                {/* Step 2 */}
                <div className="bg-[#0e121e]/80 border border-[#00ff66]/35 rounded-xl p-3.5 flex flex-col justify-between shadow-[0_0_15px_rgba(0,255,102,0.08)]">
                  <div>
                    <div className="flex items-center gap-1.5 text-[#00ff66] font-bold text-xs mb-1">
                      <span className="flex items-center justify-center w-4 h-4 rounded-full bg-[#00ff66]/20 text-[#00ff66] text-[10px]">2</span>
                      Launch
                    </div>
                    <p className="text-xs font-semibold text-white">
                      Double-click overlay.bat
                    </p>
                    <p className="text-[11px] text-zinc-300 mt-1">
                      Starts the hardware-accelerated overlay instantly.
                    </p>
                  </div>
                </div>

                {/* Step 3 */}
                <div className="bg-[#0e121e]/80 border border-white/[0.08] rounded-xl p-3.5 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-1.5 text-[#00ff66] font-bold text-xs mb-1">
                      <span className="flex items-center justify-center w-4 h-4 rounded-full bg-[#00ff66]/20 text-[#00ff66] text-[10px]">3</span>
                      Control
                    </div>
                    <p className="text-xs font-semibold text-zinc-200">
                      Toggle anytime
                    </p>
                    <p className="text-[11px] text-zinc-400 mt-1">
                      Press <kbd className="text-zinc-200 font-bold bg-white/[0.08] px-1 rounded">Ctrl+Alt+E</kbd> or press Q in console to exit.
                    </p>
                  </div>
                </div>
              </div>

              {/* Architecture Details Accordion */}
              <div className="border border-white/[0.08] rounded-xl bg-[#080b12] p-3 text-xs">
                <button
                  type="button"
                  onClick={() => setShowArchNotes(!showArchNotes)}
                  className="w-full flex items-center justify-between text-left text-zinc-300 hover:text-white font-medium"
                >
                  <span className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#00ff66]" />
                    Technical Notes
                  </span>
                  <ChevronRight className={`w-4 h-4 text-zinc-500 transition-transform ${showArchNotes ? 'rotate-90' : ''}`} />
                </button>

                {showArchNotes && (
                  <div className="mt-2.5 pt-2.5 border-t border-white/[0.06] text-[11px] text-zinc-400 space-y-1.5">
                    <p>• Uses built-in Windows DirectX 11 for real-time sharpening and contrast.</p>
                    <p>• Cleanly terminates on close with zero background leftovers.</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: Hotkeys & Display Routing */}
          {activeTab === 'hotkeys' && (
            <form onSubmit={handleSave} className="space-y-4 text-xs">
              <div>
                <span className="font-semibold text-zinc-300 text-xs block mb-2">
                  Keyboard Shortcuts
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-zinc-400 block mb-1 font-medium">Toggle On/Off</label>
                    <input
                      type="text"
                      value={config.toggleKey}
                      onChange={(e) => setConfig({ ...config, toggleKey: e.target.value })}
                      className="w-full bg-[#07080d] border border-white/[0.08] rounded-xl px-3 py-2 font-mono text-[#00ff66] font-semibold outline-none focus:border-[#00ff66]"
                    />
                  </div>
                  <div>
                    <label className="text-zinc-400 block mb-1 font-medium">Emergency Disable</label>
                    <input
                      type="text"
                      value={config.emergencyKey}
                      onChange={(e) => setConfig({ ...config, emergencyKey: e.target.value })}
                      className="w-full bg-[#07080d] border border-white/[0.08] rounded-xl px-3 py-2 font-mono text-red-400 font-semibold outline-none focus:border-red-400"
                    />
                  </div>
                  <div>
                    <label className="text-zinc-400 block mb-1 font-medium">Next Preset</label>
                    <input
                      type="text"
                      value={config.nextProfileKey}
                      onChange={(e) => setConfig({ ...config, nextProfileKey: e.target.value })}
                      className="w-full bg-[#07080d] border border-white/[0.08] rounded-xl px-3 py-2 font-mono text-zinc-200 outline-none focus:border-[#00ff66]"
                    />
                  </div>
                  <div>
                    <label className="text-zinc-400 block mb-1 font-medium">Previous Preset</label>
                    <input
                      type="text"
                      value={config.prevProfileKey}
                      onChange={(e) => setConfig({ ...config, prevProfileKey: e.target.value })}
                      className="w-full bg-[#07080d] border border-white/[0.08] rounded-xl px-3 py-2 font-mono text-zinc-200 outline-none focus:border-[#00ff66]"
                    />
                  </div>
                  <div>
                    <label className="text-zinc-400 block mb-1 font-medium">Switch Monitor</label>
                    <input
                      type="text"
                      value={config.cycleMonitorKey || 'Ctrl+Alt+M'}
                      onChange={(e) => setConfig({ ...config, cycleMonitorKey: e.target.value })}
                      className="w-full bg-[#07080d] border border-white/[0.08] rounded-xl px-3 py-2 font-mono text-[#00ff66] font-semibold outline-none focus:border-[#00ff66]"
                    />
                  </div>
                  <div>
                    <label className="text-zinc-400 block mb-1 font-medium">Exit &amp; Close</label>
                    <input
                      type="text"
                      value={config.quitKey || 'Ctrl+Alt+Q'}
                      onChange={(e) => setConfig({ ...config, quitKey: e.target.value })}
                      className="w-full bg-[#07080d] border border-white/[0.08] rounded-xl px-3 py-2 font-mono text-red-400 font-semibold outline-none focus:border-red-400"
                    />
                  </div>
                </div>
              </div>

              {/* Target Monitor */}
              <div className="pt-3 border-t border-white/[0.06]">
                <span className="font-semibold text-zinc-300 text-xs flex items-center gap-1.5 mb-2">
                  <Monitor className="w-3.5 h-3.5 text-[#00ff66]" />
                  Display Monitor
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {[
                    { id: 0, name: 'Display 1', desc: 'Primary Monitor' },
                    { id: 1, name: 'Display 2', desc: 'Secondary Monitor' },
                    { id: 2, name: 'Display 3', desc: 'Third Monitor' }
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
                      <div className="font-semibold text-xs">{m.name}</div>
                      <div className="text-[10px] text-zinc-500 mt-0.5">{m.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Input pass through */}
              <div className="pt-3 border-t border-white/[0.06] flex items-center justify-between">
                <div>
                  <span className="font-medium text-zinc-200 flex items-center gap-2">
                    <MousePointer className="w-3.5 h-3.5 text-[#00ff66]" />
                    Click-Through Mode
                  </span>
                  <p className="text-[11px] text-zinc-500 mt-0.5">Allow mouse clicks to pass through to apps underneath</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={clickThrough}
                    onChange={(e) => setClickThrough(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-zinc-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-zinc-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#00ff66] peer-checked:shadow-[0_0_10px_rgba(0,255,102,0.6)]"></div>
                </label>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-white/[0.06]">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-zinc-400 hover:text-white rounded-xl transition-colors font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-[#00ff66] hover:bg-[#33ff85] text-black font-extrabold rounded-xl transition-all shadow-[0_0_15px_rgba(0,255,102,0.4)]"
                >
                  Save Hotkeys
                </button>
              </div>
            </form>
          )}

          {/* TAB 3: Engine & Latency */}
          {activeTab === 'engine' && (
            <div className="space-y-3 text-xs">
              <span className="font-semibold text-zinc-300 text-xs block">
                Performance Mode
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  {
                    id: 'low_latency' as ProcessingMode,
                    name: 'Fastest',
                    desc: 'Prioritizes maximum frame rate and minimum delay.'
                  },
                  {
                    id: 'balanced' as ProcessingMode,
                    name: 'Balanced',
                    desc: 'Great balance of enhancement and smooth performance.'
                  },
                  {
                    id: 'quality' as ProcessingMode,
                    name: 'Highest Quality',
                    desc: 'Maximum sharpness, specular bloom, and clarity.'
                  }
                ].map((mode) => (
                  <button
                    key={mode.id}
                    onClick={() => onSelectProcessingMode(mode.id)}
                    className={`p-3.5 rounded-xl border text-left transition-all flex flex-col justify-between ${
                      processingMode === mode.id
                        ? 'bg-[#00ff66]/10 text-[#00ff66] border-[#00ff66]/40 shadow-[0_0_12px_rgba(0,255,102,0.15)] font-semibold'
                        : 'bg-[#0e121e]/80 border-white/[0.06] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-bold text-sm text-white">{mode.name}</span>
                        {processingMode === mode.id && <CheckCircle2 className="w-4 h-4 text-[#00ff66]" />}
                      </div>
                      <p className="text-[11px] text-zinc-400 mt-1 leading-relaxed">{mode.desc}</p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3.5 border-t border-white/[0.08] bg-[#080a12]/90 flex items-center justify-between text-xs text-zinc-400">
          <span className="flex items-center gap-1.5 text-zinc-400 text-xs">
            <Terminal className="w-3.5 h-3.5 text-[#00ff66]" />
            Batch scripts included in ZIP
          </span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-white/[0.06] hover:bg-white/[0.1] text-white rounded-xl text-xs font-semibold transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
