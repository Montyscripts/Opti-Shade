// ==============================================================================
// Lightweight Offline Desktop Visual Enhancement Overlay for Windows 11
// Core Application Coordinator
// ==============================================================================

#pragma once

#include "Types.h"
#include "CaptureManager.h"
#include "D3D11Renderer.h"
#include "ShaderPipeline.h"
#include "OverlayWindow.h"
#include "HotkeyManager.h"
#include "ProfileManager.h"
#include "Profiler.h"
#include "ControlChannel.h"
#include "WgcWindowCapture.h"  // remote-desktop fix (additive)

#include <string>
#include <vector>

namespace DesktopOverlay {

    // One entry per DXGI output. Index in this vector is the monitor index the
    // UI and --monitor flag use. adapterIndex/outputIndex locate the output on
    // its owning GPU so CaptureManager can DuplicateOutput correctly even when
    // the primary display is not DXGI output 0 (or lives on a different adapter).
    struct MonitorDesc {
        int      x = 0;
        int      y = 0;
        uint32_t width = 0;
        uint32_t height = 0;
        bool     isPrimary = false;
        uint32_t adapterIndex = 0;  // IDXGIFactory::EnumAdapters1 index
        uint32_t outputIndex = 0;   // IDXGIAdapter::EnumOutputs index on that adapter
        std::wstring deviceName;
    };

    class App {
    public:
        App();
        ~App();

        bool Initialize(HINSTANCE hInstance);
        int Run();
        void Shutdown();

        // Control API
        void ToggleEnhancement();
        void SetEnhancementEnabled(bool enabled);
        void NextProfile();
        void PrevProfile();
        void ResetEffects();
        void SetProcessingMode(ProcessingMode mode);
        bool SetTargetMonitor(uint32_t monitorIndex);
        void NextMonitor();
        void PrevMonitor();

        // Remote-desktop fix: 0 = whole screen (default, local-only).
        // Nonzero = capture only that HWND via WGC and lift the capture
        // exclusion, so the enhanced window is visible over Remote Desktop /
        // AnyDesk / Parsec etc. See WgcWindowCapture.h for why.
        void SetRemoteWindowTarget(unsigned long long hwndValue);

    private:
        void UpdateFrameInterval();
        void RefreshMonitors();
        void ProcessFrame();
        void ProcessFrameWindowMode();  // remote-desktop fix: single-window path
        void OnHotkeyAction(HotkeyAction action);
        void PollControlChannel();
        void PublishStatus(bool force);
        const EffectSettings& CurrentSettings() const;
        // Recreates the D3D device + pipeline after Present reports the
        // device removed. Returns false when recreation itself fails (the
        // caller then retries after a cooldown instead of spinning).
        bool RecoverDevice();
        // Seconds since the FPS window started; falls back to GetTickCount64
        // when QueryPerformanceFrequency failed at startup (fix: the old
        // code divided by the frequency unconditionally).
        double SecondsSinceWindowStart(LARGE_INTEGER nowQpc) const;

        HINSTANCE m_HInstance = nullptr;
        bool m_IsRunning = false;
        bool m_EnhancementActive = false;
        ProcessingMode m_Mode = ProcessingMode::Balanced;

        // Subsystems
        OverlayWindow   m_Overlay;
        D3D11Renderer   m_Renderer;
        CaptureManager  m_Capture;
        ShaderPipeline  m_Pipeline;
        HotkeyManager   m_Hotkeys;
        ProfileManager  m_Profiles;
        Profiler        m_Profiler;
        ControlChannel  m_Control;
        WgcWindowCapture m_WindowCapture;  // remote-desktop fix

        // Live settings pushed from the OptiShade control panel
        EffectSettings m_LiveSettings;
        bool m_UseLiveSettings = false;

        // Profile-cycle intent for the control panel: while live settings
        // are in use, the panel owns the profile list, so a profile hotkey
        // bumps this counter instead of switching the engine's own list.
        // Published in the status file; the panel cycles its own profiles
        // and streams the result back.
        unsigned long long m_CycleSeq = 0;
        int m_CycleDir = 0;
        long long m_LastCommandSeq = -1;
        bool m_HotkeyError = false;

        // The overlay window stays hidden until a real frame has been presented,
        // so the user never sees an empty black surface covering the desktop.
        bool m_FirstFramePresented = false;

        std::vector<MonitorDesc> m_Monitors;

        // Frame statistics
        LARGE_INTEGER m_QpcFrequency = {};
        LARGE_INTEGER m_FpsWindowStart = {};
        ULONGLONG m_FpsWindowStartTick = 0; // GetTickCount64 fallback when QPC is unavailable
        uint32_t m_FramesInWindow = 0;
        float m_MeasuredFps = 0.0f;
        ULONGLONG m_LastStatusTick = 0;

        // Frame pacing (fix: the loop used to present unbounded): target
        // interval for one frame, from the target monitor's refresh rate
        // (60 Hz fallback). Enforced in Run() by sleeping the remainder.
        double m_TargetFrameIntervalMs = 1000.0 / 60.0;
        // Last device-recovery attempt, for the retry cooldown.
        ULONGLONG m_LastDeviceRecoveryTick = 0;

        uint32_t m_Width = 1920;
        uint32_t m_Height = 1080;
        int m_PosX = 0;
        int m_PosY = 0;
        uint32_t m_TargetMonitorIndex = 0;
        HANDLE m_ParentProcess = nullptr;

        // Remote-desktop fix: non-null while scoped to one window (see
        // SetRemoteWindowTarget / ProcessFrameWindowMode).
        HWND m_RemoteWindowTarget = nullptr;
        uint32_t m_SavedWidth = 0;   // whole-screen size, restored on exit
        uint32_t m_SavedHeight = 0;
        int m_SavedPosX = 0;
        int m_SavedPosY = 0;
    };

} // namespace DesktopOverlay
