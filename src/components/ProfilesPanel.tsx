import React, { useState } from 'react';
import {
  Bookmark,
  Plus,
  Trash2,
  Check,
  Download,
  Upload,
  Eye,
  Layers
} from 'lucide-react';
import { EnhancementProfile, ShaderParameters } from '../types';

interface ProfilesPanelProps {
  profiles: EnhancementProfile[];
  activeProfileId: string;
  onSelectProfile: (profile: EnhancementProfile) => void;
  onCreateProfile: (name: string, description: string, category: EnhancementProfile['category']) => void;
  onDeleteProfile: (id: string) => void;
  onExportProfiles: () => void;
  onImportProfiles: (e: React.ChangeEvent<HTMLInputElement>) => void;
  currentParams: ShaderParameters;
}

export const ProfilesPanel: React.FC<ProfilesPanelProps> = ({
  profiles,
  activeProfileId,
  onSelectProfile,
  onCreateProfile,
  onDeleteProfile,
  onExportProfiles,
  onImportProfiles,
  currentParams: _currentParams
}) => {
  const [showCreateModal, setShowCreateModal] = useState<boolean>(false);
  const [newName, setNewName] = useState<string>('');
  const [newDesc, setNewDesc] = useState<string>('');
  const [newCat, setNewCat] = useState<EnhancementProfile['category']>('General');

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    onCreateProfile(newName, newDesc, newCat);
    setNewName('');
    setNewDesc('');
    setShowCreateModal(false);
  };

  return (
    <div className="flex flex-col gap-6 text-zinc-100">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-[#080b10]/90 border border-white/[0.08] p-4.5 rounded-2xl shadow-xl backdrop-blur-xl">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-[#00ff66]/10 border border-[#00ff66]/30 flex items-center justify-center text-[#00ff66] shadow-[0_0_12px_rgba(0,255,102,0.2)]">
            <Bookmark className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-white tracking-tight font-display flex items-center gap-2">
              Enhancement Profiles &amp; Presets
              <span className="text-[10px] font-mono text-[#00ff66] bg-[#00ff66]/10 border border-[#00ff66]/30 px-2 py-0.5 rounded-full shadow-[0_0_8px_rgba(0,255,102,0.2)]">
                Hardware Synced
              </span>
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Instant GPU profile cycling with hotkeys (<kbd className="text-[11px] font-mono text-[#00ff66] bg-[#00ff66]/10 px-1.5 py-0.5 rounded border border-[#00ff66]/30">Ctrl+Alt+&rarr; / &larr;</kbd>)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-2 px-3.5 py-2 bg-gradient-to-b from-[#00ff66] to-[#00cc52] hover:from-[#33ff85] hover:to-[#00ff66] text-black font-extrabold rounded-xl text-xs transition-all shadow-[0_0_16px_rgba(0,255,102,0.4)] border border-[#00ff66]/40 active:scale-[0.98]"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            Save Current as Profile
          </button>
          <button
            onClick={onExportProfiles}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-white/[0.03] hover:bg-[#00ff66]/10 text-zinc-300 hover:text-[#00ff66] border border-white/[0.06] hover:border-[#00ff66]/30 rounded-xl text-xs font-semibold transition-all shadow-xs"
          >
            <Download className="w-3.5 h-3.5 text-[#00ff66]" />
            Export JSON
          </button>
          <label className="flex items-center gap-1.5 px-3.5 py-2 bg-white/[0.03] hover:bg-[#00ff66]/10 text-zinc-300 hover:text-[#00ff66] border border-white/[0.06] hover:border-[#00ff66]/30 rounded-xl text-xs font-semibold transition-all shadow-xs cursor-pointer">
            <Upload className="w-3.5 h-3.5 text-[#00ff66]" />
            Import JSON
            <input type="file" accept=".json" onChange={onImportProfiles} className="hidden" />
          </label>
        </div>
      </div>

      {/* Profiles Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4.5">
        {profiles.map((profile) => {
          const isActive = profile.id === activeProfileId;
          const { params } = profile;

          return (
            <div
              key={profile.id}
              onClick={() => onSelectProfile(profile)}
              className={`flex flex-col justify-between p-4.5 rounded-2xl border transition-all duration-200 cursor-pointer select-none relative group ${
                isActive
                  ? 'bg-[#080d14] border-[#00ff66]/60 shadow-[0_0_30px_rgba(0,255,102,0.2)] ring-1 ring-[#00ff66]/40'
                  : 'bg-[#05070d]/80 hover:bg-[#080c14] border-white/[0.06] hover:border-white/[0.14] shadow-sm hover:shadow-lg'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 mb-3">
                  <span
                    className={`text-[10px] font-mono px-2.5 py-0.5 rounded-full uppercase tracking-wider font-semibold ${
                      profile.category === 'Gaming'
                        ? 'bg-red-500/10 text-red-300 border border-red-500/25'
                        : profile.category === 'Media'
                        ? 'bg-[#00ff66]/10 text-[#00ff66] border border-[#00ff66]/30 shadow-[0_0_6px_rgba(0,255,102,0.15)]'
                        : profile.category === 'Creative'
                        ? 'bg-purple-500/10 text-purple-300 border border-purple-500/25'
                        : 'bg-white/[0.06] text-zinc-300 border border-white/[0.08]'
                    }`}
                  >
                    {profile.category}
                  </span>

                  {isActive ? (
                    <span className="flex items-center gap-1.5 text-xs font-bold text-[#00ff66] bg-[#00ff66]/15 px-2.5 py-0.5 rounded-full border border-[#00ff66]/40 shadow-[0_0_8px_rgba(0,255,102,0.25)]">
                      <Check className="w-3 h-3 text-[#00ff66] stroke-[2.5]" />
                      Active
                    </span>
                  ) : !profile.isBuiltin ? (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteProfile(profile.id);
                      }}
                      className="text-zinc-600 hover:text-red-400 p-1 rounded-lg transition-colors hover:bg-white/[0.04]"
                      title="Delete custom profile"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  ) : null}
                </div>

                <h3 className="text-sm font-semibold text-white group-hover:text-[#00ff66] transition-colors font-display">
                  {profile.id === 'hdr_enhancement' ? 'HDR Dynamic Expand Default' : profile.name}
                </h3>
                <p className="text-xs text-zinc-400 mt-1 leading-relaxed line-clamp-3">
                  {profile.description}
                </p>
              </div>

              {/* Parameter Highlights */}
              <div className="mt-4 pt-3 border-t border-white/[0.06] flex flex-wrap gap-1.5 text-[11px] font-mono">
                {params.sharpenEnabled && (
                  <span className="bg-white/[0.03] text-[#00ff66] border border-[#00ff66]/30 px-2 py-0.5 rounded-md flex items-center gap-1 font-semibold">
                    <Eye className="w-2.5 h-2.5 text-[#00ff66]" />
                    CAS {params.sharpenStrength}%
                  </span>
                )}
                {params.contrast !== 0 && (
                  <span className="bg-white/[0.03] text-zinc-300 border border-white/[0.08] px-2 py-0.5 rounded-md">
                    Contrast {params.contrast > 0 ? `+${params.contrast}` : params.contrast}%
                  </span>
                )}
                {params.saturation !== 0 && (
                  <span className="bg-white/[0.03] text-[#00ff66] border border-[#00ff66]/30 px-2 py-0.5 rounded-md">
                    Sat {params.saturation > 0 ? `+${params.saturation}` : params.saturation}%
                  </span>
                )}
                {params.lutEnabled && (
                  <span className="bg-white/[0.03] text-pink-300 border border-pink-500/25 px-2 py-0.5 rounded-md flex items-center gap-1">
                    <Layers className="w-2.5 h-2.5" />
                    3D LUT
                  </span>
                )}
                {params.bloomEnabled && (
                  <span className="bg-white/[0.03] text-[#00ff66] border border-[#00ff66]/30 px-2 py-0.5 rounded-md">
                    Bloom {params.bloomIntensity}%
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal: Create Profile */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-[#090b12] border border-white/[0.1] rounded-2xl p-6 max-w-md w-full shadow-2xl flex flex-col gap-4.5">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2.5 font-display">
              <Bookmark className="w-4 h-4 text-[#00ff66]" />
              Save Current Settings as Profile
            </h3>
            <form onSubmit={handleCreate} className="flex flex-col gap-3.5 text-xs">
              <div>
                <label className="text-zinc-300 font-medium block mb-1.5">Profile Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Competitive Warzone, Night Studio..."
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full bg-[#07080d] border border-white/[0.08] rounded-xl p-2.5 text-zinc-100 outline-none focus:border-[#00ff66] transition-colors"
                />
              </div>
              <div>
                <label className="text-zinc-300 font-medium block mb-1.5">Category</label>
                <select
                  value={newCat}
                  onChange={(e) => setNewCat(e.target.value as any)}
                  className="w-full bg-[#07080d] border border-white/[0.08] rounded-xl p-2.5 text-zinc-100 outline-none focus:border-[#00ff66] transition-colors"
                >
                  <option value="General">General</option>
                  <option value="Gaming">Gaming</option>
                  <option value="Media">Media &amp; Cinema</option>
                  <option value="Creative">Creative / Photo</option>
                </select>
              </div>
              <div>
                <label className="text-zinc-300 font-medium block mb-1.5">Description</label>
                <textarea
                  rows={3}
                  placeholder="Brief summary of visual characteristics..."
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  className="w-full bg-[#07080d] border border-white/[0.08] rounded-xl p-2.5 text-zinc-100 outline-none focus:border-[#00ff66] transition-colors"
                />
              </div>
              <div className="flex items-center justify-end gap-2.5 mt-2 pt-3 border-t border-white/[0.06]">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-3.5 py-2 text-zinc-400 hover:text-white rounded-xl transition-colors font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-gradient-to-b from-[#00ff66] to-[#00cc52] hover:from-[#33ff85] hover:to-[#00ff66] text-black font-extrabold rounded-xl transition-all shadow-[0_0_15px_rgba(0,255,102,0.4)]"
                >
                  Create Profile
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
