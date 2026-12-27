// ==============================================================================
// Lightweight Offline Desktop Visual Enhancement Overlay for Windows 11
// Core Application Coordinator Implementation
// ==============================================================================

#include "../include/App.h"

#include <dxgi1_6.h>
#include <wrl/client.h>
#include <shellapi.h>

#include <sstream>
#include <string>
#include <vector>
#include <cstdlib>

namespace DesktopOverlay {

    namespace {

        std::string ToUtf8(const std::wstring& in) {
            if (in.empty()) return std::string();
            int needed = WideCharToMultiByte(CP_UTF8, 0, in.c_str(), static_cast<int>(in.size()), nullptr, 0, nullptr, nullptr);
            if (needed <= 0) return std::string();
            std::string out(static_cast<size_t>(needed), '\0');
            WideCharToMultiByte(CP_UTF8, 0, in.c_str(), static_cast<int>(in.size()), &out[0], needed, nullptr, nullptr);
            return out;
        }

        // Enumerate every output on every adapter. The flat index in the
        // returned vector is what the UI and --monitor flag use. Each entry
        // also stores the DXGI (adapterIndex, outputIndex) pair so capture can
        // open the correct output even when the primary display is not output
        // 0, or lives on a secondary GPU.
        std::vector<MonitorDesc> EnumerateDxgiOutputs() {
            std::vector<MonitorDesc> result;

            Microsoft::WRL::ComPtr<IDXGIFactory1> factory;
            if (FAILED(CreateDXGIFactory1(IID_PPV_ARGS(&factory)))) {
                return result;
            }

            for (UINT a = 0; ; ++a) {
                Microsoft::WRL::ComPtr<IDXGIAdapter1> adapter;
                if (factory->EnumAdapters1(a, &adapter) == DXGI_ERROR_NOT_FOUND) break;
                if (!adapter) break;

                for (UINT i = 0; ; ++i) {
                    Microsoft::WRL::ComPtr<IDXGIOutput> output;
                    if (adapter->EnumOutputs(i, &output) == DXGI_ERROR_NOT_FOUND) break;
                    if (!output) break;

                    DXGI_OUTPUT_DESC desc = {};
                    if (FAILED(output->GetDesc(&desc))) continue;
                    if (!desc.AttachedToDesktop) continue;

                    MonitorDesc m;
                    m.x = desc.DesktopCoordinates.left;
                    m.y = desc.DesktopCoordinates.top;
                    m.width = static_cast<uint32_t>(desc.DesktopCoordinates.right - desc.DesktopCoordinates.left);
                    m.height = static_cast<uint32_t>(desc.DesktopCoordinates.bottom - desc.DesktopCoordinates.top);
                    // Primary is always at the origin of the virtual desktop.
                    m.isPrimary = (desc.DesktopCoordinates.left == 0 && desc.DesktopCoordinates.top == 0);
                    m.adapterIndex = a;
                    m.outputIndex = i;
                    m.deviceName = desc.DeviceName;
                    result.push_back(m);
                }
            }

            return result;
        }

    } // anonymous namespace

    App::App() {}

    App::~App() {
        Shutdown();
    }

    bool App::Initialize(HINSTANCE hInstance) {
        m_HInstance = hInstance;

        // The performance-frequency query used to be unchecked: a failure
        // left m_QpcFrequency zeroed and every FPS division below divided
        // by zero. Fall back to GetTickCount64 (see
        // SecondsSinceWindowStart) when it fails.
        if (!QueryPerformanceFrequency(&m_QpcFrequency)) {
            m_QpcFrequency.QuadPart = 0;
            OutputDebugStringW(L"[OptiShade] QueryPerformanceFrequency failed; FPS uses GetTickCount64.\n");
        }
        QueryPerformanceCounter(&m_FpsWindowStart);
        m_FpsWindowStartTick = GetTickCount64();

        // ---- Command line ------------------------------------------------
        int numArgs = 0;
        LPWSTR* argv = CommandLineToArgvW(GetCommandLineW(), &numArgs);
        int initialProfile = 0;
        std::wstring controlDir;
        bool monitorSpecified = false;

        if (argv && numArgs > 1) {
            for (int i = 1; i < numArgs; ++i) {
                std::wstring arg = argv[i];
                if ((arg == L"--monitor" || arg == L"-m") && i + 1 < numArgs) {
                    m_TargetMonitorIndex = static_cast<uint32_t>(_wtoi(argv[++i]));
                    monitorSpecified = true;
                } else if ((arg == L"--profile" || arg == L"-p") && i + 1 < numArgs) {
                    initialProfile = _wtoi(argv[++i]);
                } else if (arg == L"--control" && i + 1 < numArgs) {
                    controlDir = argv[++i];
                } else if (arg == L"--parent-pid" && i + 1 < numArgs) {
                    DWORD ppid = static_cast<DWORD>(_wtoi(argv[++i]));
                    if (ppid > 0) {
                        m_ParentProcess = OpenProcess(SYNCHRONIZE, FALSE, ppid);
                    }
                }
            }
            LocalFree(argv);
        }

        // ---- Monitor geometry --------------------------------------------
        m_Monitors = EnumerateDxgiOutputs();

        if (m_Monitors.empty()) {
            // Fallback: Win32 enumeration (rare: headless / remote sessions)
            EnumDisplayMonitors(nullptr, nullptr, [](HMONITOR hMon, HDC, LPRECT, LPARAM lp) -> BOOL {
                auto* list = reinterpret_cast<std::vector<MonitorDesc>*>(lp);
                MONITORINFOEXW mi = {};
                mi.cbSize = sizeof(mi);
                if (GetMonitorInfoW(hMon, &mi)) {
                    MonitorDesc m;
                    m.x = mi.rcMonitor.left;
                    m.y = mi.rcMonitor.top;
                    m.width = static_cast<uint32_t>(mi.rcMonitor.right - mi.rcMonitor.left);
                    m.height = static_cast<uint32_t>(mi.rcMonitor.bottom - mi.rcMonitor.top);
                    m.isPrimary = (mi.dwFlags & MONITORINFOF_PRIMARY) != 0;
                    m.adapterIndex = 0;
                    m.outputIndex = static_cast<uint32_t>(list->size());
                    m.deviceName = mi.szDevice;
                    list->push_back(m);
                }
                return TRUE;
            }, reinterpret_cast<LPARAM>(&m_Monitors));
        }

        if (!monitorSpecified) {
            // Default to the primary display rather than DXGI output 0, whose
            // order is not guaranteed to start at the primary monitor.
            for (size_t i = 0; i < m_Monitors.size(); ++i) {
                if (m_Monitors[i].isPrimary) {
                    m_TargetMonitorIndex = static_cast<uint32_t>(i);
                    break;
                }
            }
        }

        if (m_TargetMonitorIndex >= m_Monitors.size()) {
            m_TargetMonitorIndex = 0;
        }

        if (!m_Monitors.empty()) {
            const MonitorDesc& m = m_Monitors[m_TargetMonitorIndex];
            m_PosX = m.x;
            m_PosY = m.y;
            m_Width = m.width;
            m_Height = m.height;
        } else {
            m_PosX = 0;
            m_PosY = 0;
            m_Width = static_cast<uint32_t>(GetSystemMetrics(SM_CXSCREEN));
            m_Height = static_cast<uint32_t>(GetSystemMetrics(SM_CYSCREEN));
        }

        // Frame pacing target from the target monitor's real refresh rate.
        UpdateFrameInterval();

        // ---- Overlay window (topmost, click-through, excluded from capture)
        if (!m_Overlay.Create(hInstance, m_PosX, m_PosY, static_cast<int>(m_Width), static_cast<int>(m_Height))) {
            return false;
        }

        // ---- Direct3D 11 renderer ----------------------------------------
        // No HDR flag: the layered overlay window cannot do HDR *output*
        // (flip-model); HDR *capture* is detected by the capture layer and
        // converted to sRGB in the shader (see CaptureManager::IsHdr).
        if (!m_Renderer.Initialize(m_Overlay.GetHwnd(), m_Width, m_Height)) {
            return false;
        }

        // ---- Capture (DXGI Desktop Duplication) ---------------------------
        {
            const MonitorDesc& targetMon = m_Monitors.empty()
                ? MonitorDesc{}
                : m_Monitors[m_TargetMonitorIndex];
            if (!m_Capture.Initialize(
                    m_Renderer.GetDevice(),
                    m_Renderer.GetContext(),
                    targetMon.adapterIndex,
                    targetMon.outputIndex)) {
                // Not fatal: CaptureManager::AcquireFrame lazily re-inits
                // duplication on the first frame request (500 ms throttle).
            }
        }

        // ---- Shader pipeline ----------------------------------------------
        if (!m_Pipeline.Initialize(m_Renderer.GetDevice(), m_Renderer.GetContext())) {
            return false;
        }

        m_Profiler.Initialize(m_Renderer.GetDevice(), m_Renderer.GetContext());

        // ---- Hotkeys -------------------------------------------------------
        // Initialize now reports failures instead of silently swallowing
        // them; a failed combo is logged by HotkeyManager itself.
        if (!m_Hotkeys.Initialize(m_Overlay.GetHwnd())) {
            OutputDebugStringW(L"[OptiShade] One or more hotkeys failed to register; see log above.\n");
        }
        m_Hotkeys.SetCallback([this](HotkeyAction action) {
            OnHotkeyAction(action);
        });

        // ---- Profiles ------------------------------------------------------
        // Load the shipped default_profiles.json next to the exe (real
        // load, not the old stub). Missing/unparseable file -> built-ins.
        {
            wchar_t exePath[MAX_PATH] = {};
            DWORD exeLen = GetModuleFileNameW(nullptr, exePath, MAX_PATH);
            if (exeLen > 0 && exeLen < MAX_PATH) {
                std::wstring dir(exePath, exeLen);
                const size_t slash = dir.find_last_of(L"\\/");
                if (slash != std::wstring::npos) {
                    const std::wstring configPath = dir.substr(0, slash + 1) + L"config\\default_profiles.json";
                    if (!m_Profiles.Initialize(configPath)) {
                        OutputDebugStringW(L"[OptiShade] Profile config load failed; using built-in profiles.\n");
                    }
                }
            }
        }

        if (initialProfile >= 0) {
            m_Profiles.SetActiveIndex(static_cast<size_t>(initialProfile));
        }

        // ---- Live control channel ------------------------------------------
        // Checked: if the channel cannot be created, this overlay could
        // never receive commands and never publish status — the panel
        // would show "not running" while the screen stays enhanced, with
        // only hotkeys able to stop it. Fail startup instead.
        if (!m_Control.Initialize(controlDir)) {
            OutputDebugStringW(L"[OptiShade] Control channel failed to initialize; exiting.\n");
            return false;
        }

        m_IsRunning = true;
        SetEnhancementEnabled(true);
        PublishStatus(true);
        return true;
    }

    void App::Shutdown() {
        m_IsRunning = false;
        m_WindowCapture.Stop();  // remote-desktop fix
        m_Overlay.Show(false);
        m_Hotkeys.Shutdown();
        m_Pipeline.Shutdown();
        m_Profiler.Shutdown();
        m_Capture.Shutdown();
        m_Renderer.Shutdown();
        m_Overlay.Destroy();

        if (m_ParentProcess) {
            CloseHandle(m_ParentProcess);
            m_ParentProcess = nullptr;
        }
    }

    bool App::RecoverDevice() {
        // Cooldown: a device that cannot be recreated must not be retried
        // every frame in a tight loop.
        const ULONGLONG now = GetTickCount64();
        if (now - m_LastDeviceRecoveryTick < 1000) return false;
        m_LastDeviceRecoveryTick = now;

        OutputDebugStringW(L"[OptiShade] Recreating D3D11 device after removal.\n");
        m_Pipeline.Shutdown();
        m_Profiler.Shutdown();
        m_Capture.Shutdown();
        m_Renderer.Shutdown();

        if (!m_Renderer.Initialize(m_Overlay.GetHwnd(), m_Width, m_Height)) {
            OutputDebugStringW(L"[OptiShade] Device recreation failed; will retry.\n");
            return false;
        }
        if (!m_Monitors.empty()) {
            const MonitorDesc& targetMon = m_Monitors[m_TargetMonitorIndex];
            m_Capture.Initialize(m_Renderer.GetDevice(), m_Renderer.GetContext(),
                                 targetMon.adapterIndex, targetMon.outputIndex);
        }
        if (!m_Pipeline.Initialize(m_Renderer.GetDevice(), m_Renderer.GetContext())) {
            OutputDebugStringW(L"[OptiShade] Pipeline recreation failed after device loss.\n");
            return false;
        }
        m_Profiler.Initialize(m_Renderer.GetDevice(), m_Renderer.GetContext());
        m_FirstFramePresented = false;
        return true;
    }

    double App::SecondsSinceWindowStart(LARGE_INTEGER nowQpc) const {
        if (m_QpcFrequency.QuadPart > 0) {
            return static_cast<double>(nowQpc.QuadPart - m_FpsWindowStart.QuadPart) /
                   static_cast<double>(m_QpcFrequency.QuadPart);
        }
        return static_cast<double>(GetTickCount64() - m_FpsWindowStartTick) / 1000.0;
    }

    const EffectSettings& App::CurrentSettings() const {
        if (m_UseLiveSettings) return m_LiveSettings;
        return m_Profiles.GetActiveProfile().settings;
    }

    void App::OnHotkeyAction(HotkeyAction action) {
        switch (action) {
        case HotkeyAction::ToggleEnhancement:
            ToggleEnhancement();
            break;
        case HotkeyAction::NextProfile:
            if (m_UseLiveSettings) {
                // The control panel owns the profile list: report the cycle
                // intent and let it switch + stream the new profile back.
                ++m_CycleSeq;
                m_CycleDir = 1;
            } else {
                NextProfile();
            }
            break;
        case HotkeyAction::PrevProfile:
            if (m_UseLiveSettings) {
                ++m_CycleSeq;
                m_CycleDir = -1;
            } else {
                PrevProfile();
            }
            break;
        case HotkeyAction::ResetEffects:
            m_UseLiveSettings = false;
            ResetEffects();
            break;
        case HotkeyAction::EmergencyDisable:
            SetEnhancementEnabled(false);
            break;
        case HotkeyAction::QuitApplication:
            m_IsRunning = false;
            break;
        case HotkeyAction::NextMonitor:
            NextMonitor();
            break;
        case HotkeyAction::PrevMonitor:
            PrevMonitor();
            break;
        }
        PublishStatus(true);
    }

    void App::ToggleEnhancement() {
        SetEnhancementEnabled(!m_EnhancementActive);
    }

    void App::SetEnhancementEnabled(bool enabled) {
        if (m_EnhancementActive == enabled) return;

        m_EnhancementActive = enabled;

        if (enabled) {
            // Do not show the window yet: it is revealed by ProcessFrame() once
            // the first real desktop frame has been presented.
            m_FirstFramePresented = false;
        } else {
            m_Overlay.Show(false);
            m_FirstFramePresented = false;
            m_Capture.ReleaseFrame();
        }
    }

    void App::NextProfile() { m_Profiles.NextProfile(); }
    void App::PrevProfile() { m_Profiles.PrevProfile(); }
    void App::ResetEffects() { m_Profiles.SetActiveIndex(0); }
    void App::SetProcessingMode(ProcessingMode mode) { m_Mode = mode; }

    void App::NextMonitor() {
        if (m_Monitors.size() < 2) return;
        const uint32_t next = (m_TargetMonitorIndex + 1) % static_cast<uint32_t>(m_Monitors.size());
        SetTargetMonitor(next);
    }

    void App::PrevMonitor() {
        if (m_Monitors.size() < 2) return;
        const uint32_t prev = (m_TargetMonitorIndex + static_cast<uint32_t>(m_Monitors.size()) - 1)
                              % static_cast<uint32_t>(m_Monitors.size());
        SetTargetMonitor(prev);
    }

    void App::UpdateFrameInterval() {
        // Frame pacing target from the target monitor's real refresh rate
        // (EnumDisplaySettings); keeps the previous value when it cannot
        // be determined (60 Hz default at startup).
        DEVMODEW dm = {};
        dm.dmSize = sizeof(dm);
        if (!m_Monitors.empty() && m_TargetMonitorIndex < m_Monitors.size() &&
            EnumDisplaySettingsW(m_Monitors[m_TargetMonitorIndex].deviceName.c_str(),
                                 ENUM_CURRENT_SETTINGS, &dm) &&
            dm.dmDisplayFrequency > 0 && dm.dmDisplayFrequency < 1000) {
            m_TargetFrameIntervalMs = 1000.0 / static_cast<double>(dm.dmDisplayFrequency);
        }
    }

    void App::RefreshMonitors() {
        // The display topology changed (WM_DISPLAYCHANGE): the monitor
        // list, capture indices and pacing built at startup may describe
        // a desktop that no longer exists. Re-enumerate, clamp the
        // target, and force a re-aim so geometry/capture follow.
        auto fresh = EnumerateDxgiOutputs();
        if (fresh.empty()) return;  // keep the old list rather than none
        m_Monitors = fresh;
        uint32_t target = m_TargetMonitorIndex;
        if (target >= m_Monitors.size()) target = 0;
        // Prime the primary display when the old target vanished.
        if (m_TargetMonitorIndex >= m_Monitors.size()) {
            for (size_t i = 0; i < m_Monitors.size(); ++i) {
                if (m_Monitors[i].isPrimary) { target = static_cast<uint32_t>(i); break; }
            }
        }
        UpdateFrameInterval();
        // Force SetTargetMonitor past its same-index early return: the
        // geometry behind the same index may have changed.
        m_TargetMonitorIndex = UINT32_MAX;
        SetTargetMonitor(target);
        PublishStatus(true);
    }

    bool App::SetTargetMonitor(uint32_t monitorIndex) {
        if (m_Monitors.empty()) return false;
        if (monitorIndex >= m_Monitors.size()) return false;
        if (monitorIndex == m_TargetMonitorIndex) return true;

        m_TargetMonitorIndex = monitorIndex;
        const MonitorDesc& m = m_Monitors[monitorIndex];

        // Hide only for the brief moment we re-arm capture on the new output.
        // We immediately try to acquire + present a first frame so the user
        // does not see a long black / unenhanced flash between screens.
        m_Overlay.Show(false);
        m_FirstFramePresented = false;

        m_PosX = m.x;
        m_PosY = m.y;
        m_Width = m.width;
        m_Height = m.height;

        m_Capture.SetTargetMonitor(m.adapterIndex, m.outputIndex);
        UpdateFrameInterval();

        if (m_Capture.GetDesktopWidth() > 0 && m_Capture.GetDesktopHeight() > 0) {
            m_Width = m_Capture.GetDesktopWidth();
            m_Height = m_Capture.GetDesktopHeight();
        }

        m_Overlay.SetGeometry(m_PosX, m_PosY, static_cast<int>(m_Width), static_cast<int>(m_Height));
        // Resize result is checked now (it used to be ignored): on failure
        // the renderer keeps the old dimensions, so the size check in
        // ProcessFrame retries the resize on the next frame instead of
        // presenting a black screen forever.
        if (!m_Renderer.ResizeBuffers(m_Width, m_Height)) {
            OutputDebugStringW(L"[OptiShade] ResizeBuffers failed on monitor switch; retrying next frame.\n");
        }

        // Eager first frame on the new monitor (up to ~400ms) to kill flicker.
        if (m_EnhancementActive) {
            ID3D11Texture2D* capturedTexture = nullptr;
            if (m_Capture.AcquireFrame(&capturedTexture, 400) && capturedTexture) {
                // Reused cached SRV (created once per capture texture), not
                // a fresh CreateShaderResourceView per frame.
                ID3D11ShaderResourceView* capturedSRV = m_Capture.GetFrameSRV();
                capturedTexture->Release();
                if (capturedSRV) {
                    m_Overlay.Show(true);
                    m_Renderer.BeginFrame();
                    m_Pipeline.Execute(
                        capturedSRV,
                        m_Renderer.GetBackBufferRTV(),
                        m_Renderer.GetPingRTV(),
                        m_Renderer.GetPingSRV(),
                        m_Renderer.GetPongRTV(),
                        m_Renderer.GetPongSRV(),
                        CurrentSettings(),
                        m_Mode,
                        m_Width,
                        m_Height,
                        m_Capture.GetWidth(),
                        m_Capture.GetHeight(),
                        static_cast<uint32_t>(m_Capture.GetRotation()),
                        m_Capture.IsHdr()
                    );
                    if (!m_Renderer.EndFrame(false)) {
                        RecoverDevice();
                    } else {
                        m_Renderer.EndFrame(false);
                        m_FirstFramePresented = true;
                    }
                }
            }
        }

        return true;
    }

    // ---------------------------------------------------------------------
    // Remote-desktop fix - see WgcWindowCapture.h for the full explanation.
    // NOT YET COMPILED/TESTED (see the note in WgcWindowCapture.h).
    // ---------------------------------------------------------------------
    void App::SetRemoteWindowTarget(unsigned long long hwndValue) {
        HWND hwnd = reinterpret_cast<HWND>(static_cast<uintptr_t>(hwndValue));
        if (hwnd == m_RemoteWindowTarget) return;

        if (hwnd && !IsWindow(hwnd)) {
            OutputDebugStringW(L"[OptiShade] remote window target is not a valid window.\n");
            return;
        }

        if (hwnd) {
            // Entering window mode: remember the whole-screen geometry so it
            // can be restored exactly when the user switches back.
            if (!m_RemoteWindowTarget) {
                m_SavedWidth = m_Width;
                m_SavedHeight = m_Height;
                m_SavedPosX = m_PosX;
                m_SavedPosY = m_PosY;
            }
            if (!m_WindowCapture.Start(m_Renderer.GetDevice(), hwnd)) {
                OutputDebugStringW(L"[OptiShade] failed to start window capture (WGC) for the "
                                   L"selected window - staying on the whole screen.\n");
                return;
            }
            m_RemoteWindowTarget = hwnd;
            m_FirstFramePresented = false;  // force a fresh show/present at the new size
            // Capture exclusion is lifted once the overlay has actually been
            // resized to the window's rect, in ProcessFrameWindowMode() below
            // (never lift it while still covering the whole screen).
        } else {
            m_WindowCapture.Stop();
            m_RemoteWindowTarget = nullptr;
            m_Overlay.SetCaptureVisible(false);  // back to the safe, excluded default
            m_Width = m_SavedWidth ? m_SavedWidth : m_Width;
            m_Height = m_SavedHeight ? m_SavedHeight : m_Height;
            m_PosX = m_SavedPosX;
            m_PosY = m_SavedPosY;
            m_Overlay.SetGeometry(m_PosX, m_PosY, static_cast<int>(m_Width), static_cast<int>(m_Height));
            if (!m_Renderer.ResizeBuffers(m_Width, m_Height)) {
                OutputDebugStringW(L"[OptiShade] ResizeBuffers failed leaving window mode; retrying next frame.\n");
            }
            m_FirstFramePresented = false;
        }
    }

    void App::ProcessFrameWindowMode() {
        m_Profiler.BeginFrame();

        if (m_WindowCapture.IsWindowGone()) {
            OutputDebugStringW(L"[OptiShade] the selected window closed - back to the whole screen.\n");
            SetRemoteWindowTarget(0);
            m_Profiler.EndFrame();
            return;
        }

        // Follow the target window: it can move or be resized at any time,
        // and the overlay must match its CLIENT rect exactly, or the enhanced
        // picture would sit offset from the real window underneath it.
        RECT rect = {};
        if (!GetClientRect(m_RemoteWindowTarget, &rect)) {
            m_Profiler.EndFrame();
            return;
        }
        POINT topLeft = { rect.left, rect.top };
        ClientToScreen(m_RemoteWindowTarget, &topLeft);
        const int winX = topLeft.x;
        const int winY = topLeft.y;
        const uint32_t winW = static_cast<uint32_t>(rect.right - rect.left);
        const uint32_t winH = static_cast<uint32_t>(rect.bottom - rect.top);
        if (winW < 16 || winH < 16) { m_Profiler.EndFrame(); return; }  // minimised or not yet laid out

        ID3D11Texture2D* capturedTexture = nullptr;
        if (!m_WindowCapture.AcquireFrame(&capturedTexture)) {
            m_Profiler.EndFrame();
            return;  // no new frame yet - the last presented one is still on screen
        }

        if (winX != m_PosX || winY != m_PosY || winW != m_Width || winH != m_Height) {
            m_PosX = winX;
            m_PosY = winY;
            m_Width = winW;
            m_Height = winH;
            m_Overlay.SetGeometry(m_PosX, m_PosY, static_cast<int>(m_Width), static_cast<int>(m_Height));
            if (!m_Renderer.ResizeBuffers(m_Width, m_Height)) {
                OutputDebugStringW(L"[OptiShade] ResizeBuffers failed in window mode; retrying next frame.\n");
                capturedTexture->Release();  // balance AddRef from AcquireFrame
                m_Profiler.EndFrame();
                return;
            }
        }

        // Reused cached SRV (created once per copy texture), not a fresh
        // CreateShaderResourceView per frame.
        ID3D11ShaderResourceView* capturedSRV = m_WindowCapture.GetFrameSRV();
        capturedTexture->Release();  // balance AddRef from AcquireFrame
        if (!capturedSRV) { m_Profiler.EndFrame(); return; }

        if (!m_FirstFramePresented) {
            // Only now - once the overlay matches the target window's rect,
            // not the whole screen - is it safe to stop excluding it from
            // capture (see WgcWindowCapture.h for why order matters here).
            m_Overlay.SetCaptureVisible(true);
            m_Overlay.Show(true);
        }

        m_Renderer.BeginFrame();
        m_Pipeline.Execute(
            capturedSRV,
            m_Renderer.GetBackBufferRTV(),
            m_Renderer.GetPingRTV(),
            m_Renderer.GetPingSRV(),
            m_Renderer.GetPongRTV(),
            m_Renderer.GetPongSRV(),
            CurrentSettings(),
            m_Mode,
            m_Width,
            m_Height,
            m_WindowCapture.GetWidth(),
            m_WindowCapture.GetHeight(),
            0,  // DXGI_MODE_ROTATION_IDENTITY - a single app window is never "rotated"
            false  // WGC always delivers B8G8R8A8_UNORM, never linear scRGB
        );
        if (!m_Renderer.EndFrame(false)) {
            RecoverDevice();
            m_Profiler.EndFrame();
            return;
        }

        if (!m_FirstFramePresented) {
            m_Renderer.EndFrame(false);
            m_FirstFramePresented = true;
        }

        ++m_FramesInWindow;
        LARGE_INTEGER nowQpc;
        QueryPerformanceCounter(&nowQpc);
        const double elapsed = SecondsSinceWindowStart(nowQpc);
        if (elapsed >= 0.5) {
            m_MeasuredFps = static_cast<float>(m_FramesInWindow / elapsed);
            m_FramesInWindow = 0;
            m_FpsWindowStart = nowQpc;
            m_FpsWindowStartTick = GetTickCount64();
        }

        m_Profiler.EndFrame();
    }

    void App::PollControlChannel() {
        LiveCommand cmd;
        if (!m_Control.Poll(cmd, CurrentSettings(), 40)) return;

        // Sequence guard: the panel stamps every command write with a
        // rising seq. The file-timestamp gate alone can let the same
        // write through twice (same filesystem tick), so drop anything
        // that is not newer than the last command actually applied.
        if (cmd.seq >= 0) {
            if (cmd.seq <= m_LastCommandSeq) return;
            m_LastCommandSeq = cmd.seq;
        }

        if (cmd.quit) {
            m_IsRunning = false;
            return;
        }

        if (cmd.hasMode) {
            m_Mode = cmd.mode;
        }

        if (cmd.hasMonitor) {
            SetTargetMonitor(cmd.monitorIndex);
        }

        if (cmd.hasProfile) {
            // Launcher key N writes profile=N-1. Out-of-range indices are
            // ignored (e.g. "Custom" with no custom profile saved yet).
            // Applied BEFORE hasSettings so slider tweaks in the same file
            // land on top of the new profile instead of being discarded.
            // Clears the live-settings override like the hotkey profile
            // switches do, so the new profile's settings take effect.
            const size_t count = m_Profiles.GetProfiles().size();
            if (cmd.profileIndex >= 0 && static_cast<size_t>(cmd.profileIndex) < count) {
                m_Profiles.SetActiveIndex(static_cast<size_t>(cmd.profileIndex));
                m_UseLiveSettings = false;
            } else {
                OutputDebugStringW(L"[OptiShade] Ignoring out-of-range profile index from command file.\n");
            }
        }

        if (cmd.hasSettings) {
            m_LiveSettings = cmd.settings;
            m_UseLiveSettings = true;
        }

        if (cmd.hasEnabled) {
            SetEnhancementEnabled(cmd.enabled);
        }

        if (cmd.hasRemoteWindow) {
            SetRemoteWindowTarget(cmd.remoteWindowHwnd);
        }

        if (cmd.hasHotkeys) {
            // User bindings from the control panel; HotkeyManager only
            // re-registers the specs that actually changed.
            const std::string specs[8] = {
                cmd.hotkeyToggle, cmd.hotkeyEmergency, cmd.hotkeyNextProfile,
                cmd.hotkeyPrevProfile, cmd.hotkeyNextMonitor, cmd.hotkeyPrevMonitor,
                cmd.hotkeyReset, cmd.hotkeyQuit
            };
            // Surface failures: a duplicate combo (or one owned by
            // another app) used to fail silently and the binding was
            // simply dead. PublishStatus reports it; the panel warns.
            m_HotkeyError = !m_Hotkeys.ApplySpecs(specs);
        }

        PublishStatus(true);
    }

    void App::PublishStatus(bool force) {
        const ULONGLONG now = GetTickCount64();
        if (!force && now - m_LastStatusTick < 500) return;
        m_LastStatusTick = now;

        std::ostringstream out;
        out << "running=1\n";
        out << "pid=" << GetCurrentProcessId() << "\n";
        out << "enabled=" << (m_EnhancementActive ? 1 : 0) << "\n";
        out << "presenting=" << (m_FirstFramePresented ? 1 : 0) << "\n";
        out << "monitor=" << m_TargetMonitorIndex << "\n";
        out << "width=" << m_Width << "\n";
        out << "height=" << m_Height << "\n";
        out << "fps=" << m_MeasuredFps << "\n";
        out << "live=" << (m_UseLiveSettings ? 1 : 0) << "\n";
        out << "cycleSeq=" << m_CycleSeq << "\n";
        out << "cycleDir=" << m_CycleDir << "\n";
        out << "hotkey_error=" << (m_HotkeyError ? 1 : 0) << "\n";
        out << "monitors=" << m_Monitors.size() << "\n";
        out << "remoteWindowHwnd=" << reinterpret_cast<unsigned long long>(m_RemoteWindowTarget) << "\n";
        out << "remoteVisible=" << (m_RemoteWindowTarget ? 1 : 0) << "\n";

        for (size_t i = 0; i < m_Monitors.size(); ++i) {
            const MonitorDesc& m = m_Monitors[i];
            out << "monitor" << i << "="
                << ToUtf8(m.deviceName) << "|"
                << m.width << "x" << m.height << "|"
                << (m.isPrimary ? 1 : 0) << "\n";
        }

        m_Control.WriteStatus(out.str());
    }

    void App::ProcessFrame() {
        if (!m_EnhancementActive) return;

        // Remote-desktop fix: a single-window target is handled by its own,
        // much simpler path (no monitor/rotation bookkeeping, no DXGI Desktop
        // Duplication) so the well-tested whole-screen path below is
        // untouched when no remote window is selected.
        if (m_RemoteWindowTarget) {
            ProcessFrameWindowMode();
            return;
        }

        m_Profiler.BeginFrame();

        // Give the very first frame more time so the overlay appears promptly
        // even on a completely static desktop.
        const uint32_t timeoutMs = m_FirstFramePresented ? 12 : 250;

        ID3D11Texture2D* capturedTexture = nullptr;
        if (!m_Capture.AcquireFrame(&capturedTexture, timeoutMs)) {
            // Nothing changed on screen. The last presented frame is still on
            // display, so there is nothing to redraw: this is what keeps GPU
            // usage near zero on a static desktop.
            //
            // If we have been trying to get the *first* frame for too long,
            // keep the overlay hidden so the user never sees a black surface.
            m_Profiler.EndFrame();
            return;
        }

        // Overlay window size must stay on the virtual-desktop rectangle
        // (DesktopCoordinates). On a portrait 1080x1920 monitor, DXGI ModeDesc
        // often reports the unrotated 1920x1080 panel size — using that for the
        // window left a landscape box that did not cover the portrait screen
        // (black third monitor). Keep geometry from the monitor list; only
        // resize the swap-chain if it drifted from the desktop size.
        const uint32_t deskW = m_Capture.GetDesktopWidth()  ? m_Capture.GetDesktopWidth()  : m_Width;
        const uint32_t deskH = m_Capture.GetDesktopHeight() ? m_Capture.GetDesktopHeight() : m_Height;
        if (deskW > 0 && deskH > 0 && (deskW != m_Width || deskH != m_Height)) {
            m_Width = deskW;
            m_Height = deskH;
            m_Overlay.SetGeometry(m_PosX, m_PosY, static_cast<int>(m_Width), static_cast<int>(m_Height));
            // Checked now (it used to be ignored): on failure the renderer
            // keeps the old dimensions, so this branch runs again next
            // frame and retries instead of presenting black forever. The
            // frame below is dropped in that case — the texture is released
            // and the last presented frame stays on screen.
            if (!m_Renderer.ResizeBuffers(m_Width, m_Height)) {
                OutputDebugStringW(L"[OptiShade] ResizeBuffers failed; retrying next frame.\n");
                capturedTexture->Release(); // balance AddRef from AcquireFrame
                m_Profiler.EndFrame();
                return;
            }
        }

        // Reused cached SRV (created once per capture texture), not a fresh
        // CreateShaderResourceView on every presented frame.
        ID3D11ShaderResourceView* capturedSRV = m_Capture.GetFrameSRV();
        capturedTexture->Release(); // balance AddRef from AcquireFrame

        if (!capturedSRV) {
            m_Profiler.EndFrame();
            return;
        }

        // CRITICAL: the overlay must be visible BEFORE Present on the first
        // frame. Presenting into a hidden layered window and then showing it
        // leaves a black surface on many drivers/monitors until the next
        // desktop change triggers another Present — which may never come on a
        // static desktop. Show first, then draw + present.
        if (!m_FirstFramePresented) {
            m_Overlay.Show(true);
        }

        m_Renderer.BeginFrame();

        m_Pipeline.Execute(
            capturedSRV,
            m_Renderer.GetBackBufferRTV(),
            m_Renderer.GetPingRTV(),
            m_Renderer.GetPingSRV(),
            m_Renderer.GetPongRTV(),
            m_Renderer.GetPongSRV(),
            CurrentSettings(),
            m_Mode,
            m_Width,
            m_Height,
            m_Capture.GetWidth(),
            m_Capture.GetHeight(),
            static_cast<uint32_t>(m_Capture.GetRotation()),
            m_Capture.IsHdr()
        );

        if (!m_Renderer.EndFrame(false)) {
            RecoverDevice();
            m_Profiler.EndFrame();
            return;
        }

        if (!m_FirstFramePresented) {
            // Second present while visible forces DWM to compose the layered
            // window content on picky multi-monitor / mixed-refresh setups.
            m_Renderer.EndFrame(false);
            m_FirstFramePresented = true;
        }

        // ---- FPS window ----
        ++m_FramesInWindow;
        LARGE_INTEGER nowQpc;
        QueryPerformanceCounter(&nowQpc);
        const double elapsed = SecondsSinceWindowStart(nowQpc);
        if (elapsed >= 0.5) {
            m_MeasuredFps = static_cast<float>(m_FramesInWindow / elapsed);
            m_FramesInWindow = 0;
            m_FpsWindowStart = nowQpc;
            m_FpsWindowStartTick = GetTickCount64();
        }

        m_Profiler.EndFrame();
    }

    int App::Run() {
        MSG msg = {};
        while (m_IsRunning) {
            if (m_ParentProcess) {
                if (WaitForSingleObject(m_ParentProcess, 0) == WAIT_OBJECT_0) {
                    m_IsRunning = false;
                    break;
                }
            }

            // Frame pacing: the loop used to present as fast as AcquireFrame
            // would let it (unbounded rate). Time the frame and sleep the
            // remainder of one refresh interval so presents are capped at
            // the display refresh (m_TargetFrameIntervalMs, from the target
            // monitor's real refresh rate; 60 Hz fallback).
            LARGE_INTEGER frameStart = {};
            QueryPerformanceCounter(&frameStart);

            while (PeekMessage(&msg, nullptr, 0, 0, PM_REMOVE)) {
                if (msg.message == WM_QUIT) {
                    m_IsRunning = false;
                    break;
                }
                m_Hotkeys.ProcessMessage(msg.hwnd, msg.message, msg.wParam, msg.lParam);
                TranslateMessage(&msg);
                DispatchMessage(&msg);
            }

            PollControlChannel();

            if (m_Overlay.ConsumeDisplayChange()) {
                RefreshMonitors();
            }

            if (m_EnhancementActive) {
                ProcessFrame();
            } else {
                Sleep(10);
            }

            PublishStatus(false);

            if (m_QpcFrequency.QuadPart > 0) {
                LARGE_INTEGER frameEnd = {};
                QueryPerformanceCounter(&frameEnd);
                const double elapsedMs = static_cast<double>(frameEnd.QuadPart - frameStart.QuadPart) * 1000.0 /
                                         static_cast<double>(m_QpcFrequency.QuadPart);
                const double remainingMs = m_TargetFrameIntervalMs - elapsedMs;
                if (remainingMs > 1.0) {
                    Sleep(static_cast<DWORD>(remainingMs));
                }
            }
        }

        // Tell the control panel the engine is gone
        m_Control.WriteStatus("running=0\n");
        return static_cast<int>(msg.wParam);
    }

} // namespace DesktopOverlay
