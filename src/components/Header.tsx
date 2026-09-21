import React from 'react';
import {
  Zap,
  Sliders,
  BarChart3,
  Code2,
  Settings
} from 'lucide-react';
import { ProcessingMode } from '../types';

interface HeaderProps {
  activeTab: 'viewport' | 'profiles' | 'diagnostics' | 'code';
  setActiveTab: (tab: 'viewport' | 'profiles' | 'diagnostics' | 'code') => void;
  enhancementEnabled?: boolean;
  onToggleEnhancement?: () => void;
  processingMode?: ProcessingMode;
  onSelectProcessingMode?: (mode: ProcessingMode) => void;
  onOpenHotkeyModal: () => void;
  onOpenSettingsModal?: () => void;
  onDownloadProjectZip?: () => void;
  isZipping?: boolean;
  onExit?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  setActiveTab,
  onOpenHotkeyModal,
  onOpenSettingsModal
}) => {
  return (
    <header className="bg-[#07090e]/95 border-b border-white/[0.08] text-zinc-100 sticky top-0 z-40 backdrop-blur-xl transition-colors">
      <div className="w-full max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4 relative">
        {/* Left: OptiShade Brand */}
        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0 z-10">
          <div className="w-8 h-8 rounded-xl bg-[#00ff66]/15 border border-[#00ff66]/35 flex items-center justify-center text-[#00ff66] shadow-[0_0_15px_rgba(0,255,102,0.3)] shrink-0">
            <Zap className="w-4 h-4 fill-[#00ff66]/20 text-[#00ff66]" />
          </div>
          <div className="flex items-center">
            <h1 className="text-base font-bold tracking-tight text-white font-display">
              OptiShade
            </h1>
          </div>
        </div>

        {/* Center: Perfectly Centered Studio Navigation Tabs */}
        <div className="hidden md:flex absolute left-1/2 -translate-x-1/2 top-1/2 -translate-y-1/2 items-center z-10 pointer-events-auto">
          <nav className="flex items-center gap-1 bg-[#0b0e16]/90 p-1 rounded-xl border border-white/[0.06] shadow-[inset_0_1px_0_rgba(255,255,255,0.03)] h-9">
            <button
              id="tab-viewport"
              onClick={() => setActiveTab('viewport')}
              className={`flex items-center gap-2 px-3.5 h-7 rounded-lg text-xs font-medium transition-all ${
                activeTab === 'viewport'
                  ? 'bg-[#00ff66]/15 text-[#00ff66] shadow-sm border border-[#00ff66]/30'
                  : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.03] border border-transparent'
              }`}
            >
              <Sliders className={`w-3.5 h-3.5 ${activeTab === 'viewport' ? 'text-[#00ff66]' : 'text-zinc-500'}`} />
              <span>Live Tuning</span>
            </button>
            <button
              id="tab-profiles"
              onClick={() => setActiveTab('profiles')}
              className={`flex items-center gap-2 px-3.5 h-7 rounded-lg text-xs font-medium transition-all ${
                activeTab === 'profiles'
                  ? 'bg-[#00ff66]/15 text-[#00ff66] shadow-sm border border-[#00ff66]/30'
                  : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.03] border border-transparent'
              }`}
            >
              <Zap className={`w-3.5 h-3.5 ${activeTab === 'profiles' ? 'text-[#00ff66]' : 'text-zinc-500'}`} />
              <span>Profiles</span>
            </button>
            <button
              id="tab-diagnostics"
              onClick={() => setActiveTab('diagnostics')}
              className={`flex items-center gap-2 px-3.5 h-7 rounded-lg text-xs font-medium transition-all ${
                activeTab === 'diagnostics'
                  ? 'bg-[#00ff66]/15 text-[#00ff66] shadow-sm border border-[#00ff66]/30'
                  : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.03] border border-transparent'
              }`}
            >
              <BarChart3 className={`w-3.5 h-3.5 ${activeTab === 'diagnostics' ? 'text-[#00ff66]' : 'text-zinc-500'}`} />
              <span>Telemetry</span>
            </button>
            <button
              id="tab-code"
              onClick={() => setActiveTab('code')}
              className={`flex items-center gap-2 px-3.5 h-7 rounded-lg text-xs font-medium transition-all ${
                activeTab === 'code'
                  ? 'bg-[#00ff66]/15 text-[#00ff66] shadow-sm border border-[#00ff66]/30'
                  : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.03] border border-transparent'
              }`}
            >
              <Code2 className={`w-3.5 h-3.5 ${activeTab === 'code' ? 'text-[#00ff66]' : 'text-zinc-500'}`} />
              <span>C++ Shaders</span>
            </button>
          </nav>
        </div>

        {/* Right: Settings Action */}
        <div className="flex items-center justify-end shrink-0 z-10">
          {/* Settings Button */}
          <button
            id="btn-settings"
            onClick={onOpenSettingsModal || onOpenHotkeyModal}
            title="Hardware Acceleration Settings & Engine Configuration"
            className="h-9 flex items-center gap-2 px-3.5 text-xs text-zinc-200 hover:text-[#00ff66] bg-[#0b0e16]/80 hover:bg-[#00ff66]/10 rounded-xl border border-white/[0.08] hover:border-[#00ff66]/30 transition-all font-medium shadow-sm active:scale-95 group"
          >
            <Settings className="w-3.5 h-3.5 text-[#00ff66] group-hover:rotate-45 transition-transform duration-300" />
            <span>Settings</span>
          </button>
        </div>
      </div>

      {/* Mobile Tab Bar (< md screens) */}
      <div className="md:hidden flex items-center justify-around border-t border-white/[0.06] bg-[#07090e] px-2 py-1.5 overflow-x-auto">
        <button
          onClick={() => setActiveTab('viewport')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
            activeTab === 'viewport' ? 'bg-[#00ff66]/15 text-[#00ff66]' : 'text-zinc-400'
          }`}
        >
          <Sliders className="w-3.5 h-3.5" />
          <span>Live Tuning</span>
        </button>
        <button
          onClick={() => setActiveTab('profiles')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
            activeTab === 'profiles' ? 'bg-[#00ff66]/15 text-[#00ff66]' : 'text-zinc-400'
          }`}
        >
          <Zap className="w-3.5 h-3.5" />
          <span>Profiles</span>
        </button>
        <button
          onClick={() => setActiveTab('diagnostics')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
            activeTab === 'diagnostics' ? 'bg-[#00ff66]/15 text-[#00ff66]' : 'text-zinc-400'
          }`}
        >
          <BarChart3 className="w-3.5 h-3.5" />
          <span>Telemetry</span>
        </button>
        <button
          onClick={() => setActiveTab('code')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
            activeTab === 'code' ? 'bg-[#00ff66]/15 text-[#00ff66]' : 'text-zinc-400'
          }`}
        >
          <Code2 className="w-3.5 h-3.5" />
          <span>C++ Shaders</span>
        </button>
      </div>
    </header>
  );
};
