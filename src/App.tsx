import React, { useState, useEffect, useRef } from 'react';
import { Header } from './components/Header';
import { RemoteViewToggle } from './components/RemoteViewToggle';
import { ViewportComparison } from './components/ViewportComparison';
import { ParameterControls } from './components/ParameterControls';
import { ProfilesPanel } from './components/ProfilesPanel';

import { NativeOverlayBar } from './components/NativeOverlayBar';
import {
  applyNativeOverlay,
  isNativeOverlaySupported,
  pushHotkeySets,
  quitApp,
  showProfileOSD,
  useNativeOverlayStatus
} from './utils/nativeOverlay';
import { eventMatchesSpec, getHotkeySet, loadHotkeySets, saveHotkeySets } from './utils/hotkeys';
import { SettingsModal } from './components/SettingsModal';
import { SaveProfileModal } from './components/SaveProfileModal';
import { ExitModal } from './components/ExitModal';
import { CheckCircle2 } from 'lucide-react';
import {
  ShaderParameters,
  EnhancementProfile,
  ProcessingMode,
  HotkeySets
} from './types';
import { DEFAULT_PROFILES, DEFAULT_SHADER_PARAMS } from './data/defaultProfiles';

interface ChromeWebviewWindow {
  chrome?: { webview?: { postMessage: (message: string) => void } };
}

// Best-effort message to the WebView2 host (no-op in a plain browser tab).
function postToWebview(payload: unknown): void {
  const webview = (window as unknown as ChromeWebviewWindow).chrome?.webview;
  if (!webview) return;
  try {
    webview.postMessage(JSON.stringify(payload));
  } catch (err) {
    console.warn('WebView2 postMessage failed:', err);
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState<'viewport' | 'profiles'>('viewport');
  const [enhancementEnabled, setEnhancementEnabled] = useState<boolean>(true);
  const overlayStatus = useNativeOverlayStatus();
  const overlayRunning = overlayStatus.processAlive && overlayStatus.running;
  const [processingMode, setProcessingMode] = useState<ProcessingMode>('balanced');
  const [isSaveModalOpen, setIsSaveModalOpen] = useState<boolean>(false);
  const [isExitModalOpen, setIsExitModalOpen] = useState<boolean>(false);
  const [isUiHidden, setIsUiHidden] = useState<boolean>(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  };
  const [profiles, setProfiles] = useState<EnhancementProfile[]>(() => {
    try {
      const saved = localStorage.getItem('d3d11_overlay_profiles');
      if (saved) {
        const parsed: EnhancementProfile[] = JSON.parse(saved);
        return parsed.map((p) => {
          // Backfill: profiles saved by older versions lack newer keys
          // (intensity, localTone, hdrTone, skin*) — start from the
          // canonical defaults so every slider always has a real value.
          const backfilled = { ...p, params: { ...DEFAULT_SHADER_PARAMS, ...p.params } };
          // The HDR built-in was renamed "HDR Pop"; normalize the stale
          // saved name to canonical.
          if (p.id === 'hdr_enhancement' || p.name.includes('HDR Dynamic')) {
            return { ...backfilled, name: 'HDR Pop' };
          }
          return backfilled;
        });
      }
      return DEFAULT_PROFILES;
    } catch {
      return DEFAULT_PROFILES;
    }
  });

  const [activeProfileId, setActiveProfileId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem('d3d11_active_profile');
      if (saved && saved !== 'default' && saved !== 'cinema') return saved;
      return 'hdr_enhancement';
    } catch {
      return 'hdr_enhancement';
    }
  });

  const [params, setParams] = useState<ShaderParameters>(() => {
    // Start from the RESTORED active profile's values, not always the HDR
    // profile: read the same saved state the profiles/active-id state use,
    // so the label and the streamed values agree after a restart.
    try {
      const savedId = localStorage.getItem('d3d11_active_profile');
      const wantedId = savedId && savedId !== 'default' && savedId !== 'cinema' ? savedId : 'hdr_enhancement';
      const savedProfiles = localStorage.getItem('d3d11_overlay_profiles');
      const list: EnhancementProfile[] = savedProfiles ? JSON.parse(savedProfiles) : DEFAULT_PROFILES;
      const found = list.find((p) => p.id === wantedId) || list.find((p) => p.id === 'hdr_enhancement') || list[0];
      if (found) return { ...DEFAULT_SHADER_PARAMS, ...found.params };
    } catch {
      /* fall through to defaults */
    }
    const defaultProfile = DEFAULT_PROFILES.find((p) => p.id === 'hdr_enhancement') || DEFAULT_PROFILES[0];
    return defaultProfile ? { ...defaultProfile.params } : { ...DEFAULT_SHADER_PARAMS };
  });

  const [hotkeySets, setHotkeySets] = useState<HotkeySets>(loadHotkeySets);

  // Persist the sets and push them to the engine heads: a binding saved in
  // Settings re-registers with Windows immediately, no overlay restart.
  useEffect(() => {
    saveHotkeySets(hotkeySets);
    pushHotkeySets(hotkeySets);
  }, [hotkeySets]);

  // Live parameter streaming lives HERE, at app level, so it runs on every
  // tab: picking a profile on the Profiles tab (or in Settings) changes the
  // real screen immediately, not only after returning to Live Tuning.
  useEffect(() => {
    if (!isNativeOverlaySupported() || !overlayRunning) return;
    applyNativeOverlay(params, {
      enabled: enhancementEnabled,
      mode: processingMode
    });
  }, [overlayRunning, params, enhancementEnabled, processingMode]);

  // Profile switch pop-up (OSD): flash the profile name at the top of the
  // screen whenever the active profile changes while the overlay is live.
  const [profileOsdEnabled, setProfileOsdEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('optishade_profile_osd') !== '0';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('optishade_profile_osd', profileOsdEnabled ? '1' : '0');
    } catch {
      /* ignore */
    }
  }, [profileOsdEnabled]);

  const osdFirstRun = useRef(true);
  useEffect(() => {
    if (osdFirstRun.current) {
      osdFirstRun.current = false;
      return;
    }
    if (!profileOsdEnabled || !overlayRunning) return;
    const active = profiles.find((p) => p.id === activeProfileId);
    if (active) showProfileOSD(active.name);
    // Fire on profile change only; the values above are read fresh from
    // the render that carried the change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeProfileId]);

  // Follow profile-cycle hotkeys pressed while the panel is NOT focused:
  // the engine reports the intent through its status file (cycleSeq), and
  // the panel — which owns the profile list — performs the switch. A cycle
  // the panel itself just made from its own keyboard handler is stamped in
  // lastPanelCycleAt so the engine's echo of the same press is ignored.
  const lastPanelCycleAt = useRef(0);
  const cycleSeen = useRef<{ pid: number; seq: number }>({ pid: 0, seq: 0 });
  useEffect(() => {
    if (!overlayStatus.processAlive) {
      cycleSeen.current = { pid: 0, seq: 0 };
      return;
    }
    const pid = overlayStatus.cyclePid || 0;
    const seq = overlayStatus.cycleSeq || 0;
    if (cycleSeen.current.pid !== pid) {
      cycleSeen.current = { pid, seq };
      return;
    }
    if (seq === cycleSeen.current.seq) return;
    const dir = overlayStatus.cycleDir < 0 ? -1 : 1;
    cycleSeen.current = { pid, seq };
    if (Date.now() - lastPanelCycleAt.current < 1200) return;
    cycleProfile(dir);
    // cycleProfile reads the latest profiles/activeProfileId from this
    // render's closure; the effect re-runs on every status push.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [overlayStatus]);

  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState<boolean>(false);
  const [settingsModalTab, setSettingsModalTab] = useState<'presets' | 'hotkeys' | 'engine'>('presets');

  // Save profiles to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('d3d11_overlay_profiles', JSON.stringify(profiles));
    } catch (e) {
      console.warn('Failed to persist profiles:', e);
    }
  }, [profiles]);

  // Persist the active profile id (it was previously only ever READ at
  // startup, never written, so the restore could never work) and validate
  // it against the loaded list: a stale id falls back to a real profile
  // and adopts that profile's values.
  useEffect(() => {
    try {
      localStorage.setItem('d3d11_active_profile', activeProfileId);
    } catch {
      /* ignore */
    }
  }, [activeProfileId]);

  useEffect(() => {
    if (profiles.length === 0) return;
    if (!profiles.some((p) => p.id === activeProfileId)) {
      const fallback = profiles.find((p) => p.id === 'hdr_enhancement') || profiles[0];
      setActiveProfileId(fallback.id);
      setParams({ ...DEFAULT_SHADER_PARAMS, ...fallback.params });
    }
    // Run when the profile list identity changes, not on every params edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profiles]);

  // Warn (once per failure) when a hotkey could not be registered — a
  // duplicate combo or one owned by another app used to fail silently,
  // leaving the binding dead with no explanation anywhere.
  const hotkeyErrorSeen = useRef(false);
  useEffect(() => {
    if (overlayStatus.hotkeyError && !hotkeyErrorSeen.current) {
      hotkeyErrorSeen.current = true;
      showToast('A hotkey could not be registered — the combo may be duplicated in Settings or taken by another app.');
    } else if (!overlayStatus.hotkeyError) {
      hotkeyErrorSeen.current = false;
    }
  }, [overlayStatus.hotkeyError]);

  // Read the engine's own enabled state back into the panel: if the user
  // toggles or emergency-disables from the global hotkey while the panel
  // is unfocused, the panel adopts the engine's state instead of later
  // streaming its stale local value back and silently re-enabling.
  useEffect(() => {
    if (!overlayStatus.processAlive) return;
    if (typeof overlayStatus.enabled === 'boolean' && overlayStatus.enabled !== enhancementEnabled) {
      setEnhancementEnabled(overlayStatus.enabled);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [overlayStatus]);

  // Global Keyboard Shortcuts (Ctrl+Alt+E, H to hide UI, etc.)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const activeTag = (document.activeElement?.tagName || '').toLowerCase();
      const isInput = activeTag === 'input' || activeTag === 'textarea';

      // 'H' key to toggle Hide UI for a clean view
      if (e.key.toLowerCase() === 'h' && !e.ctrlKey && !e.altKey && !isInput) {
        e.preventDefault();
        setIsUiHidden((prev) => !prev);
        return;
      }

      // Escape key to restore UI if hidden (plain Escape only, so a bound
      // Ctrl+Alt+Esc emergency combo still reaches the matcher below)
      if (e.key === 'Escape' && isUiHidden && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        setIsUiHidden(false);
        return;
      }

      // Panel-focused shortcuts follow the user's configured bindings
      // (Display 1's set) — the same strings the engine registers globally.
      const keys = getHotkeySet(hotkeySets, 0);
      if (eventMatchesSpec(e, keys.toggleKey)) {
        e.preventDefault();
        setEnhancementEnabled((prev) => !prev);
      } else if (eventMatchesSpec(e, keys.nextProfileKey)) {
        e.preventDefault();
        lastPanelCycleAt.current = Date.now();
        cycleProfile(1);
      } else if (eventMatchesSpec(e, keys.prevProfileKey)) {
        e.preventDefault();
        lastPanelCycleAt.current = Date.now();
        cycleProfile(-1);
      } else if (eventMatchesSpec(e, keys.resetKey)) {
        e.preventDefault();
        handleResetParams();
      } else if (eventMatchesSpec(e, keys.emergencyKey)) {
        e.preventDefault();
        setEnhancementEnabled(false);
      } else if (eventMatchesSpec(e, keys.quitKey)) {
        e.preventDefault();
        setIsExitModalOpen(true);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [profiles, activeProfileId, isUiHidden, hotkeySets]);

  const handleConfirmExit = () => {
    postToWebview({ type: 'exit' });
    // In the Electron shell this is a real quit: the main process kills
    // the engine heads and exits. (The WebView2 host gets the message
    // above; in a plain browser tab both are no-ops.)
    quitApp();
  };

  // "Reset settings" from the exit dialog: restore the active profile's
  // saved values. Opti-Shade never touches Windows gamma ramps — the old
  // "Reset Gamma Only" button claimed a factory gamma restore that no
  // code performed, so it is gone; this does exactly what it says.
  const handleResetSettingsOnly = () => {
    postToWebview({ type: 'reset' });
    handleResetParams();
  };

  const cycleProfile = (direction: number) => {
    const currentIndex = profiles.findIndex((p) => p.id === activeProfileId);
    if (currentIndex === -1) return;
    let nextIndex = (currentIndex + direction) % profiles.length;
    if (nextIndex < 0) nextIndex = profiles.length - 1;
    handleSelectProfile(profiles[nextIndex]);
  };

  const handleSelectProfile = (profile: EnhancementProfile) => {
    setActiveProfileId(profile.id);
    setParams({ ...DEFAULT_SHADER_PARAMS, ...profile.params });
  };

  const handleCreateProfile = (
    name: string,
    description: string,
    category: 'General' | 'Gaming' | 'Media' | 'Creative'
  ) => {
    // Saving under the name of an existing profile updates that profile
    // instead of creating a duplicate with the same name.
    const normalized = name.trim().toLowerCase();
    const existing = profiles.find((p) => p.name.trim().toLowerCase() === normalized);
    if (existing) {
      setProfiles((prev) =>
        prev.map((p) =>
          p.id === existing.id ? { ...p, description, category, params: { ...params } } : p
        )
      );
      setActiveProfileId(existing.id);
      showToast(`Updated existing profile "${existing.name}"!`);
      return;
    }
    const newProfile: EnhancementProfile = {
      id: `profile_custom_${Date.now()}`,
      name,
      category,
      description,
      isBuiltin: false,
      params: { ...params }
    };
    setProfiles((prev) => [newProfile, ...prev]);
    setActiveProfileId(newProfile.id);
    showToast(`Saved new profile "${name}"!`);
  };

  const handleUpdateActiveProfile = (id: string) => {
    setProfiles((prev) =>
      prev.map((p) => {
        if (p.id === id) {
          return {
            ...p,
            params: { ...params }
          };
        }
        return p;
      })
    );
    showToast('Updated active profile settings!');
  };

  const handleDeleteProfile = (id: string) => {
    setProfiles((prev) => prev.filter((p) => p.id !== id));
    if (activeProfileId === id) {
      handleSelectProfile(DEFAULT_PROFILES[0]);
    }
    showToast('Profile removed.');
  };

  const handleResetParams = () => {
    const current = profiles.find((p) => p.id === activeProfileId);
    if (current) {
      setParams({ ...current.params });
      showToast(`Reset settings to "${current.name}" defaults.`);
    } else {
      setParams({ ...DEFAULT_SHADER_PARAMS });
      showToast('Reset settings to baseline defaults.');
    }
  };

  const handleExportActiveProfile = () => {
    const active = profiles.find((p) => p.id === activeProfileId) || profiles[0];
    const exportData = {
      id: active.id,
      name: active.name,
      category: active.category,
      description: active.description,
      isBuiltin: active.isBuiltin,
      timestamp: new Date().toISOString(),
      params: { ...params }
    };
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(exportData, null, 2));
    const a = document.createElement('a');
    a.setAttribute('href', dataStr);
    a.setAttribute('download', 'custom_profile.json');
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    showToast(`Exported "${active.name}" as custom_profile.json!`);
  };

  const handleExportProfiles = () => {
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(profiles, null, 2));
    const a = document.createElement('a');
    a.setAttribute('href', dataStr);
    a.setAttribute('download', 'desktop_enhancement_profiles.json');
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    showToast(`Exported all ${profiles.length} profiles to JSON!`);
  };

  const handleImportProfiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const imported = JSON.parse(ev.target?.result as string);
        if (Array.isArray(imported)) {
          setProfiles(imported);
          if (imported.length > 0) {
            handleSelectProfile(imported[0]);
          }
          showToast(`Imported ${imported.length} profiles successfully!`);
        } else if (imported && typeof imported === 'object') {
          if (imported.params) {
            const singleProfile: EnhancementProfile = {
              id: imported.id || `profile_custom_${Date.now()}`,
              name: imported.name || 'Imported Custom Profile',
              category: imported.category || 'General',
              description: imported.description || 'Imported settings profile',
              isBuiltin: false,
              params: imported.params
            };
            setProfiles((prev) => [singleProfile, ...prev.filter((p) => p.id !== singleProfile.id)]);
            handleSelectProfile(singleProfile);
            showToast(`Loaded profile "${singleProfile.name}"!`);
          } else if (typeof imported.contrast === 'number') {
            const singleProfile: EnhancementProfile = {
              id: `profile_custom_${Date.now()}`,
              name: 'Imported Shader Profile',
              category: 'General',
              description: 'Imported parameter settings',
              isBuiltin: false,
              params: imported as ShaderParameters
            };
            setProfiles((prev) => [singleProfile, ...prev]);
            handleSelectProfile(singleProfile);
            showToast('Loaded imported settings into active session!');
          } else {
            showToast('Unrecognized profile format.');
          }
        }
      } catch (err) {
        showToast('Error: Failed to parse profile JSON.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="min-h-screen bg-[#07080c] text-zinc-100 flex flex-col selection:bg-[#00ff66]/30 selection:text-[#00ff66] relative overflow-x-hidden font-sans">
      <RemoteViewToggle />
      {/* Subtle architectural ambient illumination */}
      <div className="fixed inset-0 pointer-events-none bg-[radial-gradient(ellipse_80%_40%_at_50%_-15%,rgba(0,255,102,0.08),transparent_70%)] z-0" />

      <div className="relative z-10 flex flex-col min-h-screen">
        {/* Header (hidden when isUiHidden is active) */}
        {!isUiHidden && (
          <Header
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            onOpenSettingsModal={() => {
              setSettingsModalTab('presets');
              setIsSettingsModalOpen(true);
            }}
          />
        )}

        {/* Main View Area */}
        <main className={`flex-1 w-full mx-auto ${isUiHidden ? 'p-0 max-w-none' : 'max-w-[1440px] p-4 sm:p-6 lg:p-8'} flex flex-col gap-6`}>
          {activeTab === 'viewport' && (
            <div className="flex flex-col gap-6">
              {/* Native D3D11 overlay: enhances the REAL screen (single-monitor safe) */}
              {!isUiHidden && (
                <NativeOverlayBar
                  params={params}
                  processingMode={processingMode}
                  enhancementEnabled={enhancementEnabled}
                  profiles={profiles}
                  activeProfileId={activeProfileId}
                  hotkeySets={hotkeySets}
                  onSelectProfile={handleSelectProfile}
                  onNotify={showToast}
                  onEnhancementEnabledChange={(v) => setEnhancementEnabled(v)}
                />
              )}

              {/* Preset bar + overlay status (the native overlay is the display) */}
              <ViewportComparison
                enhancementEnabled={enhancementEnabled}
                overlayRunning={overlayRunning}
                hotkeySets={hotkeySets}
                activeProfileId={activeProfileId}
                profiles={profiles}
                onSelectProfile={(profileId) => {
                  const target = profiles.find((p) => p.id === profileId);
                  if (target) handleSelectProfile(target);
                }}
                onOpenSaveModal={() => setIsSaveModalOpen(true)}
                onImportProfile={handleImportProfiles}
                onOpenSettings={(tab = 'presets') => {
                  setSettingsModalTab(tab);
                  setIsSettingsModalOpen(true);
                }}
                isUiHidden={isUiHidden}
                onToggleHideUi={() => setIsUiHidden(!isUiHidden)}
                onExit={() => setIsExitModalOpen(true)}
              >
                {/* GPU Parameter Tuning Controls live in the middle of the
                    status card, not dropped below it */}
                {!isUiHidden && (
                  <ParameterControls
                    params={params}
                    onChange={setParams}
                    onReset={handleResetParams}
                    activeProfile={profiles.find((p) => p.id === activeProfileId)}
                    onUpdateActiveProfile={() => handleUpdateActiveProfile(activeProfileId)}
                    onExportProfile={handleExportActiveProfile}
                    defaultExpanded={false}
                  />
                )}
              </ViewportComparison>
            </div>
          )}

          {activeTab === 'profiles' && (
            <ProfilesPanel
              profiles={profiles}
              activeProfileId={activeProfileId}
              hotkeySets={hotkeySets}
              onSelectProfile={handleSelectProfile}
              onCreateProfile={handleCreateProfile}
              onDeleteProfile={handleDeleteProfile}
              onExportProfiles={handleExportProfiles}
              onImportProfiles={handleImportProfiles}
            />
          )}

        </main>
      </div>

      {/* Save / Update Custom Profile Modal */}
      <SaveProfileModal
        isOpen={isSaveModalOpen}
        onClose={() => setIsSaveModalOpen(false)}
        onSave={handleCreateProfile}
        onUpdateActive={handleUpdateActiveProfile}
        onExportCurrent={handleExportActiveProfile}
        currentParams={params}
        activeProfile={profiles.find((p) => p.id === activeProfileId)}
      />

      {/* Floating Status Toast */}
      {toastMessage && (
        <div className="fixed bottom-20 right-3 z-50 flex items-center gap-2.5 px-4 py-2.5 rounded-xl bg-[#080d16] border border-[#00ff66]/40 text-[#00ff66] shadow-[0_10px_30px_rgba(0,0,0,0.8),0_0_15px_rgba(0,255,102,0.25)] text-xs font-semibold animate-in fade-in slide-in-from-bottom-3 duration-200">
          <CheckCircle2 className="w-4 h-4 text-[#00ff66] shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Settings Modal */}
      <SettingsModal
        isOpen={isSettingsModalOpen}
        onClose={() => setIsSettingsModalOpen(false)}
        hotkeySets={hotkeySets}
        onSaveHotkeySets={setHotkeySets}
        processingMode={processingMode}
        onSelectProcessingMode={setProcessingMode}
        profileOsdEnabled={profileOsdEnabled}
        onToggleProfileOsd={setProfileOsdEnabled}
        initialTab={settingsModalTab}
        activeProfileId={activeProfileId}
        profiles={profiles}
        onSelectProfile={(profileId) => {
          const target = profiles.find((p) => p.id === profileId);
          if (target) handleSelectProfile(target);
        }}
        onOpenSaveModal={() => setIsSaveModalOpen(true)}
        onExportProfile={handleExportActiveProfile}
        onImportProfile={handleImportProfiles}
        onResetParams={handleResetParams}
      />

      {/* Exit Modal */}
      <ExitModal
        isOpen={isExitModalOpen}
        onClose={() => setIsExitModalOpen(false)}
        onConfirmExit={handleConfirmExit}
        onResetSettingsOnly={handleResetSettingsOnly}
      />
    </div>
  );
}
