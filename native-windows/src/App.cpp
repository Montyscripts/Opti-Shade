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

        QueryPerformanceFrequency(&m_QpcFrequency);
        QueryPerformanceCounter(&m_FpsWindowStart);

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

        // ---- Overlay window (topmost, click-through, excluded from capture)
        if (!m_Overlay.Create(hInstance, m_PosX, m_PosY, static_cast<int>(m_Width), static_cast<int>(m_Height))) {
            return false;
        }

        // ---- Direct3D 11 renderer ----------------------------------------
        if (!m_Renderer.Initialize(m_Overlay.GetHwnd(), m_Width, m_Height, false)) {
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
                // Retried automatically on the next enable / monitor switch
            }
        }

        // ---- Shader pipeline ----------------------------------------------
        if (!m_Pipeline.Initialize(m_Renderer.GetDevice(), m_Renderer.GetContext())) {
            return false;
        }

        m_Profiler.Initialize(m_Renderer.GetDevice(), m_Renderer.GetContext());

        // ---- Hotkeys -------------------------------------------------------
        m_Hotkeys.Initialize(m_Overlay.GetHwnd());
        m_Hotkeys.SetCallback([this](HotkeyAction action) {
            OnHotkeyAction(action);
        });

        if (initialProfile >= 0) {
            m_Profiles.SetActiveIndex(static_cast<size_t>(initialProfile));
        }

        // ---- Live control channel ------------------------------------------
        m_Control.Initialize(controlDir);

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
        m_Capture.Shutdown();
        m_Renderer.Shutdown();
        m_Overlay.Destroy();

        if (m_ParentProcess) {
            CloseHandle(m_ParentProcess);
            m_ParentProcess = nullptr;
        }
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
            m_UseLiveSettings = false;
            NextProfile();
            break;
        case HotkeyAction::PrevProfile:
            m_UseLiveSettings = false;
            PrevProfile();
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

        if (m_Capture.GetDesktopWidth() > 0 && m_Capture.GetDesktopHeight() > 0) {
            m_Width = m_Capture.GetDesktopWidth();
            m_Height = m_Capture.GetDesktopHeight();
        }

        m_Overlay.SetGeometry(m_PosX, m_PosY, static_cast<int>(m_Width), static_cast<int>(m_Height));
        m_Renderer.ResizeBuffers(m_Width, m_Height);

        // Eager first frame on the new monitor (up to ~400ms) to kill flicker.
        if (m_EnhancementActive) {
            ID3D11Texture2D* capturedTexture = nullptr;
            if (m_Capture.AcquireFrame(&capturedTexture, 400) && capturedTexture) {
                ComPtr<ID3D11ShaderResourceView> capturedSRV;
                D3D11_SHADER_RESOURCE_VIEW_DESC srvDesc = {};
                srvDesc.Format = m_Capture.GetFormat();
                srvDesc.ViewDimension = D3D11_SRV_DIMENSION_TEXTURE2D;
                srvDesc.Texture2D.MipLevels = 1;
                HRESULT hr = m_Renderer.GetDevice()->CreateShaderResourceView(
                    capturedTexture, &srvDesc, &capturedSRV);
                capturedTexture->Release();
                if (SUCCEEDED(hr) && capturedSRV) {
                    m_Overlay.Show(true);
                    m_Renderer.BeginFrame();
                    m_Pipeline.Execute(
                        capturedSRV.Get(),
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
                        static_cast<uint32_t>(m_Capture.GetRotation())
                    );
                    m_Renderer.EndFrame(false);
                    m_Renderer.EndFrame(false);
                    m_FirstFramePresented = true;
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
            m_Renderer.ResizeBuffers(m_Width, m_Height);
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

        const uint32_t timeoutMs = m_FirstFramePresented ? 12 : 250;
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
            m_Renderer.ResizeBuffers(m_Width, m_Height);
        }

        ComPtr<ID3D11ShaderResourceView> capturedSRV;
        D3D11_SHADER_RESOURCE_VIEW_DESC srvDesc = {};
        srvDesc.Format = DXGI_FORMAT_B8G8R8A8_UNORM;
        srvDesc.ViewDimension = D3D11_SRV_DIMENSION_TEXTURE2D;
        srvDesc.Texture2D.MipLevels = 1;
        HRESULT hr = m_Renderer.GetDevice()->CreateShaderResourceView(capturedTexture, &srvDesc, &capturedSRV);
        capturedTexture->Release();  // balance AddRef from AcquireFrame
        if (FAILED(hr) || !capturedSRV) { m_Profiler.EndFrame(); return; }

        if (!m_FirstFramePresented) {
            // Only now - once the overlay matches the target window's rect,
            // not the whole screen - is it safe to stop excluding it from
            // capture (see WgcWindowCapture.h for why order matters here).
            m_Overlay.SetCaptureVisible(true);
            m_Overlay.Show(true);
        }

        m_Renderer.BeginFrame();
        m_Pipeline.Execute(
            capturedSRV.Get(),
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
            0  // DXGI_MODE_ROTATION_IDENTITY - a single app window is never "rotated"
        );
        m_Renderer.EndFrame(false);

        if (!m_FirstFramePresented) {
            m_Renderer.EndFrame(false);
            m_FirstFramePresented = true;
        }

        ++m_FramesInWindow;
        LARGE_INTEGER nowQpc;
        QueryPerformanceCounter(&nowQpc);
        const double elapsed = static_cast<double>(nowQpc.QuadPart - m_FpsWindowStart.QuadPart) /
                               static_cast<double>(m_QpcFrequency.QuadPart);
        if (elapsed >= 0.5) {
            m_MeasuredFps = static_cast<float>(m_FramesInWindow / elapsed);
            m_FramesInWindow = 0;
            m_FpsWindowStart = nowQpc;
        }

        m_Profiler.EndFrame();
    }

    void App::PollControlChannel() {
        LiveCommand cmd;
        if (!m_Control.Poll(cmd, 40)) return;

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
            m_Renderer.ResizeBuffers(m_Width, m_Height);
        }

        ComPtr<ID3D11ShaderResourceView> capturedSRV;
        D3D11_SHADER_RESOURCE_VIEW_DESC srvDesc = {};
        srvDesc.Format = m_Capture.GetFormat();
        srvDesc.ViewDimension = D3D11_SRV_DIMENSION_TEXTURE2D;
        srvDesc.Texture2D.MipLevels = 1;

        HRESULT hr = m_Renderer.GetDevice()->CreateShaderResourceView(capturedTexture, &srvDesc, &capturedSRV);
        capturedTexture->Release(); // balance AddRef from AcquireFrame

        if (FAILED(hr) || !capturedSRV) {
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
            capturedSRV.Get(),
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
            static_cast<uint32_t>(m_Capture.GetRotation())
        );

        m_Renderer.EndFrame(false);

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
        const double elapsed = static_cast<double>(nowQpc.QuadPart - m_FpsWindowStart.QuadPart) /
                               static_cast<double>(m_QpcFrequency.QuadPart);
        if (elapsed >= 0.5) {
            m_MeasuredFps = static_cast<float>(m_FramesInWindow / elapsed);
            m_FramesInWindow = 0;
            m_FpsWindowStart = nowQpc;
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

            if (m_EnhancementActive) {
                ProcessFrame();
            } else {
                Sleep(10);
            }

            PublishStatus(false);
        }

        // Tell the control panel the engine is gone
        m_Control.WriteStatus("running=0\n");
        return static_cast<int>(msg.wParam);
    }

} // namespace DesktopOverlay
