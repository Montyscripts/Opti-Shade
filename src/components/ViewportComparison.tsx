import React, { useEffect, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  Power,
  Settings,
  Upload,
  Zap
} from 'lucide-react';
import { EnhancementProfile, HotkeySets } from '../types';
import { getHotkeySet, specToLabel } from '../utils/hotkeys';

// Opti-Shade is a control panel for the native GPU overlay — there is no
// in-app preview. This bar owns the preset picker and profile actions, and
// the status card below it reports the one thing that matters: whether the
// enhancement is live on the user's real screen.
interface ViewportComparisonProps {
  enhancementEnabled: boolean;
  overlayRunning?: boolean;
  hotkeySets?: HotkeySets;
  activeProfileId?: string;
  profiles?: EnhancementProfile[];
  onSelectProfile?: (profileId: string) => void;
  onOpenSaveModal?: () => void;
  onImportProfile?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onOpenSettings?: (tab?: 'presets' | 'hotkeys' | 'engine') => void;
  isUiHidden?: boolean;
  onToggleHideUi?: () => void;
  onExit?: () => void;
  /** Rendered in the middle of the status card (the tuning controls). */
  children?: React.ReactNode;
}

export const ViewportComparison: React.FC<ViewportComparisonProps> = ({
  enhancementEnabled,
  overlayRunning,
  hotkeySets,
  activeProfileId,
  profiles,
  onSelectProfile,
  onOpenSaveModal,
  onImportProfile,
  onOpenSettings,
  isUiHidden,
  onToggleHideUi,
  onExit,
  children
}) => {
  const [isPresetMenuOpen, setIsPresetMenuOpen] = useState<boolean>(false);
  const presetMenuRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const activeProfile = profiles?.find((p) => p.id === activeProfileId) || profiles?.[0];

  // Close preset dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (presetMenuRef.current && !presetMenuRef.current.contains(e.target as Node)) {
        setIsPresetMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Minimal floating bar while the rest of the UI is hidden: the way back in.
  if (isUiHidden) {
    return (
      <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-40">
        <div className="flex items-center gap-2.5 bg-black/90 backdrop-blur-2xl border border-white/[0.12] px-4 py-2 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.9),0_0_25px_rgba(0,255,102,0.2)] text-xs text-white">
          <div className="flex items-center gap-2 pr-3 border-r border-white/[0.1]">
            <span className={`w-2 h-2 rounded-full ${enhancementEnabled ? 'bg-[#00ff66] shadow-[0_0_8px_rgba(0,255,102,0.9)] animate-pulse' : 'bg-zinc-600'}`} />
            <span className="font-semibold text-[#00ff66] max-w-[150px] sm:max-w-[200px] truncate">
              {activeProfile?.name || 'Enhanced HDR'}
            </span>
          </div>
          <button
            onClick={onToggleHideUi}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.1] hover:bg-white/[0.18] text-white font-medium transition-all"
            title="Show UI controls (Shortcut: H or Esc)"
          >
            <Eye className="w-3.5 h-3.5 text-[#00ff66]" />
            <span>Show UI (H)</span>
          </button>
          {onExit && (
            <button
              onClick={onExit}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-red-500/20 hover:bg-red-500/30 text-red-400 font-medium transition-all"
              title="Exit overlay session"
            >
              <Power className="w-3.5 h-3.5" />
              <span>Exit</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3.5">
      {/* Control bar: preset picker on the left, profile actions on the right */}
      <div className="relative z-30 w-full bg-[#0a0c12]/95 border border-white/[0.08] p-2 sm:p-2.5 rounded-2xl text-xs text-zinc-300 shadow-xl backdrop-blur-xl">
        <div className="flex items-center justify-between gap-2 sm:gap-3 w-full">
          {/* The ONE major visual preset dropdown */}
          <div className="flex items-center shrink-0">
            <div className="relative z-40" ref={presetMenuRef}>
              <button
                id="btn-preset-menu-dropdown"
                onClick={() => setIsPresetMenuOpen(!isPresetMenuOpen)}
                className="flex items-center justify-between gap-2.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl bg-[#0d101a] hover:bg-[#131826] border border-[#00ff66]/40 hover:border-[#00ff66] text-xs text-white font-medium shadow-md transition-all active:scale-[0.98]"
                title="Select active visual enhancement preset"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-2 h-2 rounded-full bg-[#00ff66] shadow-[0_0_8px_rgba(0,255,102,0.9)] animate-pulse shrink-0" />
                  <span className="text-zinc-400 text-xs font-semibold uppercase tracking-wider hidden sm:inline shrink-0">Preset:</span>
                  <span className="font-bold text-[#00ff66] truncate max-w-[140px] sm:max-w-[190px] md:max-w-[220px]">
                    {activeProfile?.name || 'HDR Pop'}
                  </span>
                </div>
                <ChevronDown className={`w-3.5 h-3.5 text-[#00ff66] shrink-0 transition-transform duration-200 ${isPresetMenuOpen ? 'rotate-180' : ''}`} />
              </button>

              {isPresetMenuOpen && (
                <div className="absolute top-full left-0 mt-2 w-80 sm:w-96 bg-[#0c101a] border border-white/[0.12] rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.95),0_0_20px_rgba(0,255,102,0.15)] z-50 p-2.5 text-xs backdrop-blur-2xl animate-in fade-in slide-in-from-top-2 duration-150">
                  <div className="px-3.5 py-2.5 border-b border-white/[0.08] flex items-center justify-between">
                    <div>
                      <div className="text-xs font-bold text-white uppercase tracking-wider">Visual Enhancement Presets</div>
                      <div className="text-[10px] text-zinc-400">Applies to the native overlay on your screen</div>
                    </div>
                    <span className="text-[11px] text-[#00ff66] font-mono font-semibold bg-[#00ff66]/10 px-2 py-0.5 rounded-full border border-[#00ff66]/30">
                      {(profiles || []).length} Available
                    </span>
                  </div>
                  <div className="max-h-80 overflow-y-auto py-1.5 space-y-1 custom-scrollbar">
                    {(profiles || []).map((prof) => {
                      const isActive = prof.id === activeProfileId;
                      return (
                        <button
                          key={prof.id}
                          onClick={() => {
                            if (onSelectProfile) onSelectProfile(prof.id);
                            setIsPresetMenuOpen(false);
                          }}
                          className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-left transition-all ${
                            isActive
                              ? 'bg-[#00ff66]/15 text-[#00ff66] border border-[#00ff66]/40 font-semibold shadow-sm'
                              : 'text-zinc-200 hover:text-white hover:bg-white/[0.05] border border-transparent'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className={`w-2 h-2 rounded-full shrink-0 ${isActive ? 'bg-[#00ff66] shadow-[0_0_8px_rgba(0,255,102,0.9)]' : 'bg-zinc-600'}`} />
                            <div className="min-w-0">
                              <div className="font-semibold text-xs sm:text-sm text-white truncate">{prof.name}</div>
                              <div className="text-[11px] text-zinc-400 font-mono truncate">{prof.category} {!prof.isBuiltin ? '• Custom' : ''}</div>
                            </div>
                          </div>
                          {isActive && <Check className="w-4 h-4 text-[#00ff66] shrink-0 ml-2" />}
                        </button>
                      );
                    })}
                  </div>
                  {onOpenSettings && (
                    <div className="pt-2 mt-1 border-t border-white/[0.08]">
                      <button
                        onClick={() => {
                          setIsPresetMenuOpen(false);
                          onOpenSettings('presets');
                        }}
                        className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-white/[0.04] hover:bg-[#00ff66]/15 text-zinc-300 hover:text-[#00ff66] font-medium text-xs transition-all border border-white/[0.06] hover:border-[#00ff66]/30"
                      >
                        <Settings className="w-3.5 h-3.5 text-[#00ff66]" />
                        <span>Manage & Create Custom Presets</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Profile actions */}
          <div className="flex items-center justify-end gap-1 sm:gap-1.5 shrink-0">
            <button
              id="btn-hide-ui"
              onClick={onToggleHideUi}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] text-zinc-300 hover:text-white border border-white/[0.08] text-xs font-medium transition-all active:scale-[0.98]"
              title="Hide all UI controls (Shortcut: H)"
            >
              <EyeOff className="w-3.5 h-3.5 text-zinc-400" />
              <span>Hide UI</span>
            </button>

            <button
              id="btn-save-profile"
              onClick={onOpenSaveModal}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/[0.04] hover:bg-[#00ff66]/15 text-zinc-300 hover:text-[#00ff66] border border-white/[0.08] hover:border-[#00ff66]/30 text-xs font-medium transition-all active:scale-[0.98]"
              title="Save current parameter adjustments to preset profile"
            >
              <BookmarkPlus className="w-3.5 h-3.5 text-[#00ff66]" />
              <span>Save</span>
            </button>

            <button
              id="btn-import-profile"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] text-zinc-300 hover:text-white border border-white/[0.08] text-xs font-medium transition-all active:scale-[0.98]"
              title="Import custom profile JSON file"
            >
              <Upload className="w-3.5 h-3.5 text-zinc-400" />
              <span>Import</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              onChange={onImportProfile}
              className="hidden"
            />

            {onExit && (
              <button
                id="btn-exit-overlay"
                onClick={onExit}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-400 hover:text-red-300 border border-red-500/35 hover:border-red-500/60 text-xs font-semibold transition-all shadow-[0_0_10px_rgba(239,68,68,0.15)] active:scale-[0.98]"
                title="Exit overlay session and restore monitor displays"
              >
                <Power className="w-3.5 h-3.5 text-red-400" />
                <span>Exit</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Status card: tuning controls in the middle, live status at the bottom */}
      <div className="relative z-10 w-full bg-[#050608] rounded-2xl border border-white/[0.08] shadow-[0_25px_50px_-12px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(255,255,255,0.04)] px-6 py-8 flex flex-col items-center justify-center gap-3 text-center">
        {children && <div className="w-full text-left">{children}</div>}
        <div className="w-11 h-11 rounded-2xl bg-[#00ff66]/10 border border-[#00ff66]/30 flex items-center justify-center text-[#00ff66] shadow-[0_0_18px_rgba(0,255,102,0.25)]">
          <Zap className="w-5 h-5" />
        </div>
        <div className="flex items-center gap-2">
          <span className={`w-2 h-2 rounded-full ${overlayRunning && enhancementEnabled ? 'bg-[#00ff66] shadow-[0_0_8px_rgba(0,255,102,0.9)] animate-pulse' : 'bg-zinc-600'}`} />
          <span className="text-sm font-semibold text-white font-display">
            {overlayRunning
              ? enhancementEnabled
                ? 'Enhancement is live on your screen'
                : 'Overlay is running — effects are bypassed'
              : 'Enhancement is off'}
          </span>
        </div>
        <p className="text-xs text-zinc-400 max-w-md leading-relaxed">
          OptiShade enhances your actual screen through the native GPU overlay — there is no
          in-app preview. Pick a preset above, tune the sliders below, and your screen updates
          live. Active preset: <span className="text-[#00ff66] font-semibold">{activeProfile?.name || 'HDR Pop'}</span>
        </p>
        <p className="text-[11px] text-zinc-500 max-w-md leading-relaxed">
          One screen? Alt-Tab between this panel and your game or video freely — the panel itself
          is never enhanced
          {hotkeySets
            ? `, and ${specToLabel(getHotkeySet(hotkeySets, 0).toggleKey)} toggles the enhancement from anywhere.`
            : '.'}
        </p>
      </div>
    </div>
  );
};
