import React, { useState, useEffect } from 'react';
import { BookmarkPlus, X, Check, Sliders, RefreshCw, Download } from 'lucide-react';
import { ShaderParameters, EnhancementProfile } from '../types';

interface SaveProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (name: string, description: string, category: 'General' | 'Gaming' | 'Media' | 'Creative') => void;
  onUpdateActive?: (id: string) => void;
  onExportCurrent?: () => void;
  currentParams: ShaderParameters;
  activeProfile?: EnhancementProfile;
}

export const SaveProfileModal: React.FC<SaveProfileModalProps> = ({
  isOpen,
  onClose,
  onSave,
  onUpdateActive,
  onExportCurrent,
  currentParams,
  activeProfile,
}) => {
  const isCustomActive = activeProfile && !activeProfile.isBuiltin;
  const [mode, setMode] = useState<'new' | 'update'>(isCustomActive ? 'update' : 'new');
  const [name, setName] = useState('');
  const [category, setCategory] = useState<'General' | 'Gaming' | 'Media' | 'Creative'>('General');
  const [description, setDescription] = useState('');

  useEffect(() => {
    if (activeProfile && !activeProfile.isBuiltin) {
      setMode('update');
      setName(activeProfile.name);
      setCategory(activeProfile.category);
      setDescription(activeProfile.description);
    } else {
      setMode('new');
      setName(activeProfile ? `${activeProfile.name} (Custom)` : '');
      setCategory(activeProfile ? activeProfile.category : 'General');
      setDescription(activeProfile ? `Tuned variant of ${activeProfile.name}` : '');
    }
  }, [activeProfile, isOpen]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'update' && activeProfile) {
      // Update the existing profile in place. If the update handler is absent
      // (e.g. this modal is used standalone), fall back to saving under the
      // same name — the create handler updates an existing profile of that
      // name instead of adding a duplicate.
      if (onUpdateActive) {
        onUpdateActive(activeProfile.id);
      } else {
        onSave(activeProfile.name, activeProfile.description, activeProfile.category);
      }
      onClose();
      return;
    }

    const finalName = name.trim() || `Custom Calibration ${new Date().toLocaleDateString()}`;
    const finalDesc = description.trim() || 'Custom user calibrated visual enhancement settings.';
    onSave(finalName, finalDesc, category);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div
        className="bg-[#0e111a] border border-white/[0.1] rounded-2xl w-full max-w-lg shadow-2xl p-6 flex flex-col gap-5 relative text-zinc-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#00ff66]/10 border border-[#00ff66]/30 flex items-center justify-center text-[#00ff66] shadow-[0_0_15px_rgba(0,255,102,0.2)]">
              <BookmarkPlus className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-white tracking-tight">Save Profile Settings</h2>
              <p className="text-xs text-zinc-400">Save current live sliders so you never lose your adjustments</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-zinc-400 hover:text-white p-1.5 rounded-lg hover:bg-white/[0.06] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Selector (if active profile is already custom) */}
        {isCustomActive && (
          <div className="grid grid-cols-2 gap-2 bg-black/40 p-1 rounded-xl border border-white/[0.08]">
            <button
              type="button"
              onClick={() => setMode('update')}
              className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-all ${
                mode === 'update'
                  ? 'bg-[#00ff66]/15 text-[#00ff66] border border-[#00ff66]/40 shadow-[0_0_10px_rgba(0,255,102,0.2)]'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Update &quot;{activeProfile.name}&quot;
            </button>
            <button
              type="button"
              onClick={() => setMode('new')}
              className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-all ${
                mode === 'new'
                  ? 'bg-[#00ff66]/15 text-[#00ff66] border border-[#00ff66]/40 shadow-[0_0_10px_rgba(0,255,102,0.2)]'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              Save As New Profile
            </button>
          </div>
        )}

        {/* Current Parameter Snapshot Summary */}
        <div className="bg-black/40 border border-white/[0.06] rounded-xl p-3 text-xs flex items-center justify-between font-mono text-zinc-400">
          <div className="flex items-center gap-2">
            <Sliders className="w-3.5 h-3.5 text-[#00ff66]" />
            <span>Active Snapshot</span>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-zinc-300">
            <span>Exp: {currentParams.exposure > 0 ? `+${currentParams.exposure}` : currentParams.exposure}</span>
            <span>&bull;</span>
            <span>Cont: {currentParams.contrast}</span>
            <span>&bull;</span>
            <span>Sharp: {currentParams.sharpenStrength}%</span>
            <span>&bull;</span>
            <span>Warmth: {currentParams.temperature}</span>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          {mode === 'new' ? (
            <>
              <div>
                <label className="block text-xs font-semibold text-zinc-300 uppercase tracking-wider mb-1.5">
                  Profile Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g., Tactical 4K, Cyberpunk Night, Anime Vibrant"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-black/60 border border-white/[0.1] rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-[#00ff66] focus:ring-1 focus:ring-[#00ff66]/50 transition-all font-medium"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 uppercase tracking-wider mb-1.5">
                  Category
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {(['General', 'Gaming', 'Media', 'Creative'] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`py-2 rounded-xl text-xs font-semibold border transition-all ${
                        category === cat
                          ? 'bg-[#00ff66]/15 text-[#00ff66] border-[#00ff66]/40 shadow-[0_0_10px_rgba(0,255,102,0.2)]'
                          : 'bg-black/40 text-zinc-400 border-white/[0.06] hover:text-zinc-200 hover:bg-white/[0.04]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 uppercase tracking-wider mb-1.5">
                  Description (Optional)
                </label>
                <textarea
                  rows={2}
                  placeholder="Notes about monitors, lighting conditions, or game titles..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full bg-black/60 border border-white/[0.1] rounded-xl px-3.5 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-[#00ff66] focus:ring-1 focus:ring-[#00ff66]/50 transition-all resize-none"
                />
              </div>
            </>
          ) : (
            <div className="bg-black/30 border border-white/[0.06] p-4 rounded-xl text-xs text-zinc-300 leading-relaxed">
              <p className="font-semibold text-white mb-1 flex items-center gap-1.5">
                <Check className="w-4 h-4 text-[#00ff66]" />
                Update active profile: <span className="text-[#00ff66] font-mono">{activeProfile?.name}</span>
              </p>
              <p className="text-zinc-400">
                This will overwrite the saved parameters for this custom profile with your current slider values. You won&apos;t have to readjust or reset anything later.
              </p>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex items-center justify-between pt-2 border-t border-white/[0.08]">
            {onExportCurrent ? (
              <button
                type="button"
                onClick={() => {
                  onExportCurrent();
                }}
                className="flex items-center gap-1.5 text-xs text-zinc-400 hover:text-[#00ff66] transition-colors"
                title="Download this configuration as custom_profile.json"
              >
                <Download className="w-3.5 h-3.5 text-[#00ff66]" />
                <span>Export as JSON</span>
              </button>
            ) : <div />}

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs font-medium text-zinc-400 hover:text-white hover:bg-white/[0.06] transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex items-center gap-1.5 px-5 py-2 rounded-xl text-xs font-semibold bg-gradient-to-b from-[#00ff66] to-[#00cc52] text-black shadow-[0_0_15px_rgba(0,255,102,0.35)] hover:shadow-[0_0_20px_rgba(0,255,102,0.5)] transition-all"
              >
                <Check className="w-3.5 h-3.5 stroke-[2.5]" />
                {mode === 'update' ? 'Update Profile' : 'Save Profile'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
