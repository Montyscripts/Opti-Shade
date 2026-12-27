// ==============================================================================
// Lightweight Offline Desktop Visual Enhancement Overlay for Windows 11
// Transparent Topmost Click-Through Win32 Overlay Window Implementation
// ==============================================================================

#include "../include/OverlayWindow.h"

namespace DesktopOverlay {

    static const wchar_t* WINDOW_CLASS_NAME = L"DesktopVisualEnhanceOverlayClass";

    namespace {

        // Forces `target` to the foreground even when Windows' normal
        // foreground-lock rules would refuse a plain SetForegroundWindow()
        // call from a background process. This is the standard technique
        // overlay tools use (FPS counters, game-bar style overlays, etc.) to
        // guarantee the game/app underneath never loses input focus.
        void ForceForeground(HWND target) {
            if (!target || !IsWindow(target)) return;
            if (GetForegroundWindow() == target) return;

            const DWORD targetThread = GetWindowThreadProcessId(target, nullptr);
            const DWORD thisThread = GetCurrentThreadId();

            bool attached = false;
            if (targetThread != 0 && targetThread != thisThread) {
                attached = AttachThreadInput(thisThread, targetThread, TRUE) != 0;
            }

            SetForegroundWindow(target);
            BringWindowToTop(target);

            if (attached) {
                AttachThreadInput(thisThread, targetThread, FALSE);
            }
        }

    } // anonymous namespace

    OverlayWindow::OverlayWindow() {}

    OverlayWindow::~OverlayWindow() {
        Destroy();
    }

    bool OverlayWindow::Create(HINSTANCE hInstance, int x, int y, int width, int height) {
        m_HInstance = hInstance;

        WNDCLASSEX wc = {};
        wc.cbSize = sizeof(WNDCLASSEX);
        wc.style = CS_HREDRAW | CS_VREDRAW;
        wc.lpfnWndProc = OverlayWindow::WndProc;
        wc.hInstance = hInstance;
        wc.hCursor = LoadCursor(nullptr, IDC_ARROW);
        wc.lpszClassName = WINDOW_CLASS_NAME;

        RegisterClassEx(&wc);

        // WS_EX_LAYERED + WS_EX_TRANSPARENT is the documented way to make a
        // window click-through for OTHER PROCESSES. WS_EX_TRANSPARENT on its
        // own only affects paint order between sibling windows of the same
        // thread, and WM_NCHITTEST -> HTTRANSPARENT likewise only falls
        // through to windows owned by the same thread. This overlay lives in
        // its own process, so without WS_EX_LAYERED every click, drag and
        // scroll aimed at the desktop / game underneath is swallowed by this
        // full-screen topmost window.
        //
        // The window stays fully opaque (SetLayeredWindowAttributes below uses
        // a constant alpha of 255); "layered" is here purely for input
        // pass-through. Flip-model swap chains are not supported on layered
        // windows, so D3D11Renderer presents with the bit-blt model instead.
        //
        // WS_EX_NOACTIVATE + WM_MOUSEACTIVATE + the WM_ACTIVATE handler below
        // separately keep the window from ever taking keyboard focus.
        DWORD exStyle = WS_EX_TOPMOST | WS_EX_LAYERED | WS_EX_TRANSPARENT |
                        WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE;
        DWORD style = WS_POPUP;

        m_Hwnd = CreateWindowEx(
            exStyle,
            WINDOW_CLASS_NAME,
            L"Desktop Visual Enhancement Overlay",
            style,
            x, y, width, height,
            nullptr, nullptr, hInstance, this
        );

        if (!m_Hwnd) return false;

        // A layered window is not drawn at all until this (or
        // UpdateLayeredWindow) has been called once. LWA_ALPHA with 255 keeps
        // it fully opaque so the D3D swap chain content shows unmodified.
        if (!SetLayeredWindowAttributes(m_Hwnd, 0, 255, LWA_ALPHA)) {
            OutputDebugStringW(L"[OptiShade] SetLayeredWindowAttributes failed; overlay may not display.\n");
        }

        // CRITICAL ANTI-LOOPING API:
        // Excludes this overlay from DXGI Desktop Duplication and Windows
        // Graphics Capture, so it never captures its own output (the
        // infinite-mirror effect) and screen sharing / recording still see
        // the untouched desktop.
        m_RemoteVisible = false;
        if (!SetWindowDisplayAffinity(m_Hwnd, WDA_EXCLUDEFROMCAPTURE)) {
            // Needs Windows 10 2004+. Without it the overlay would capture
            // itself, so make the failure visible in a debugger instead of
            // silent.
            OutputDebugStringW(L"[OptiShade] SetWindowDisplayAffinity(WDA_EXCLUDEFROMCAPTURE) failed; expect a mirror effect.\n");
        }

        return true;
    }

    void OverlayWindow::Destroy() {
        if (m_Hwnd) {
            DestroyWindow(m_Hwnd);
            m_Hwnd = nullptr;
            UnregisterClass(WINDOW_CLASS_NAME, m_HInstance);
        }
    }

    void OverlayWindow::Show(bool show) {
        m_IsVisible = show;
        if (!m_Hwnd) return;

        if (show) {
            // Remember what actually has focus right now (the game, a
            // browser, OptiShade — whatever the user was using) so it can be
            // restored if anything tries to steal it, including this window.
            HWND currentForeground = GetForegroundWindow();
            if (currentForeground && currentForeground != m_Hwnd) {
                m_LastKnownForeground = currentForeground;
            }

            // Re-assert layered + affinity every time we become visible.
            // Some driver / DWM transitions drop these and the window either
            // goes fully black or starts capturing itself.
            SetLayeredWindowAttributes(m_Hwnd, 0, 255, LWA_ALPHA);
            SetWindowDisplayAffinity(m_Hwnd, m_RemoteVisible ? WDA_NONE : WDA_EXCLUDEFROMCAPTURE);

            ShowWindow(m_Hwnd, SW_SHOWNOACTIVATE);
            SetWindowPos(m_Hwnd, HWND_TOPMOST, 0, 0, 0, 0,
                         SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW | SWP_FRAMECHANGED);

            // Defensive re-assertion: on some systems, the first time a
            // topmost window is shown it can still grab foreground briefly
            // despite every NOACTIVATE flag. Put it back immediately instead
            // of trusting the flags alone.
            if (m_LastKnownForeground && GetForegroundWindow() != m_LastKnownForeground) {
                ForceForeground(m_LastKnownForeground);
            }
        } else {
            ShowWindow(m_Hwnd, SW_HIDE);
        }
    }

    void OverlayWindow::SetClickThrough(bool enable) {
        m_ClickThrough = enable;
        if (!m_Hwnd) return;

        // WS_EX_LAYERED must stay set in both states: it is what lets
        // WS_EX_TRANSPARENT pass input to other processes, and removing it
        // would also blank the window (see Create()). Only the TRANSPARENT
        // flag is toggled.
        LONG_PTR exStyle = GetWindowLongPtr(m_Hwnd, GWL_EXSTYLE);
        exStyle |= WS_EX_LAYERED;
        if (enable) {
            exStyle |= WS_EX_TRANSPARENT;
        } else {
            exStyle &= ~static_cast<LONG_PTR>(WS_EX_TRANSPARENT);
        }
        SetWindowLongPtr(m_Hwnd, GWL_EXSTYLE, exStyle);
    }

    void OverlayWindow::SetCaptureVisible(bool visible) {
        m_RemoteVisible = visible;
        if (!m_Hwnd) return;
        if (!SetWindowDisplayAffinity(m_Hwnd, visible ? WDA_NONE : WDA_EXCLUDEFROMCAPTURE)) {
            OutputDebugStringW(L"[OptiShade] SetWindowDisplayAffinity change failed.\n");
        }
    }

    void OverlayWindow::SetGeometry(int x, int y, int width, int height) {
        if (!m_Hwnd) return;
        // Refuse zero/negative sizes — those produce a black, unusable surface
        // that can still sit topmost over a monitor.
        if (width < 1) width = 1;
        if (height < 1) height = 1;
        SetWindowPos(m_Hwnd, HWND_TOPMOST, x, y, width, height,
                     SWP_NOACTIVATE | SWP_FRAMECHANGED);
        // Keep layered alpha valid after a move/resize on multi-monitor setups.
        SetLayeredWindowAttributes(m_Hwnd, 0, 255, LWA_ALPHA);
    }

    LRESULT CALLBACK OverlayWindow::WndProc(HWND hWnd, UINT msg, WPARAM wParam, LPARAM lParam) {
        OverlayWindow* self = nullptr;

        if (msg == WM_NCCREATE) {
            CREATESTRUCT* cs = reinterpret_cast<CREATESTRUCT*>(lParam);
            self = reinterpret_cast<OverlayWindow*>(cs->lpCreateParams);
            SetWindowLongPtr(hWnd, GWLP_USERDATA, reinterpret_cast<LONG_PTR>(self));
        } else {
            self = reinterpret_cast<OverlayWindow*>(GetWindowLongPtr(hWnd, GWLP_USERDATA));
        }

        switch (msg) {
        case WM_NCHITTEST:
            // Belt and braces only. With WS_EX_LAYERED | WS_EX_TRANSPARENT the
            // system never hit-tests this window at all, which is what really
            // passes mouse/touch/pen input to other processes. HTTRANSPARENT
            // by itself would NOT be enough (same-thread windows only).
            return HTTRANSPARENT;

        case WM_MOUSEACTIVATE:
            // First line of defense: never let a click on this window
            // activate it, even though HTTRANSPARENT means it should never
            // actually receive one.
            return MA_NOACTIVATE;

        case WM_ACTIVATE: {
            // Second line of defense. This should never legitimately fire
            // with the window becoming active — there is no way for the user
            // to intentionally click a fully click-through surface — so if it
            // does, something unusual happened (a driver overlay, a Windows
            // fullscreen-optimization quirk, etc.) and focus is handed
            // straight back to whatever the user was actually using.
            if (LOWORD(wParam) == WA_INACTIVE) {
                // We are losing activation to a real window; remember it.
                HWND becoming = reinterpret_cast<HWND>(lParam);
                if (self && becoming && becoming != hWnd) {
                    self->m_LastKnownForeground = becoming;
                }
            } else if (self) {
                ForceForeground(self->m_LastKnownForeground);
            }
            return DefWindowProc(hWnd, msg, wParam, lParam);
        }

        case WM_DISPLAYCHANGE:
            // A monitor was plugged/unplugged or the resolution/rotation
            // changed. The App's monitor list is stale from this moment —
            // flag it; the App loop re-enumerates and re-aims.
            if (self) self->NoteDisplayChange();
            return DefWindowProc(hWnd, msg, wParam, lParam);

        case WM_DESTROY:
            PostQuitMessage(0);
            return 0;

        default:
            return DefWindowProc(hWnd, msg, wParam, lParam);
        }
    }

} // namespace DesktopOverlay
