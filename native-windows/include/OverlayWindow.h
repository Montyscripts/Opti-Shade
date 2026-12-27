// ==============================================================================
// Lightweight Offline Desktop Visual Enhancement Overlay for Windows 11
// Transparent Topmost Click-Through Win32 Overlay Window
// ==============================================================================

#pragma once

#include <windows.h>
#include <atomic>
#include <cstdint>

#ifndef WDA_EXCLUDEFROMCAPTURE
#define WDA_EXCLUDEFROMCAPTURE 0x00000011
#endif

namespace DesktopOverlay {

    class OverlayWindow {
    public:
        OverlayWindow();
        ~OverlayWindow();

        bool Create(HINSTANCE hInstance, int x, int y, int width, int height);
        void Destroy();

        void Show(bool show);
        void SetClickThrough(bool enable);
        void SetGeometry(int x, int y, int width, int height);

        // Remote-desktop fix: false (default) = excluded from every capture
        // API (the original anti-mirror behaviour). true = NOT excluded, so
        // Remote Desktop/AnyDesk/etc can see this window. Only call with
        // true while this overlay is scoped to a SINGLE other window (see
        // WgcWindowCapture) - calling it with true in whole-screen mode
        // reintroduces the infinite self-capture mirror.
        void SetCaptureVisible(bool visible);

        HWND GetHwnd() const { return m_Hwnd; }
        bool IsVisible() const { return m_IsVisible; }

        // Display-change notification: WndProc sets this on
        // WM_DISPLAYCHANGE (plug/unplug/resolution/rotation); the App
        // loop consumes it and re-enumerates its monitor list.
        void NoteDisplayChange() { m_DisplayChanged.store(true); }
        bool ConsumeDisplayChange() { return m_DisplayChanged.exchange(false); }

        static LRESULT CALLBACK WndProc(HWND hWnd, UINT msg, WPARAM wParam, LPARAM lParam);

    private:
        HWND m_Hwnd = nullptr;
        HINSTANCE m_HInstance = nullptr;
        bool m_IsVisible = false;
        bool m_ClickThrough = true;
        bool m_RemoteVisible = false;  // remote-desktop fix: see SetCaptureVisible
        std::atomic<bool> m_DisplayChanged{false};

        // Whatever window was legitimately focused (the game, a browser,
        // OptiShade itself) before this overlay appeared, or the last window
        // that took focus away from us normally. WndProc restores focus here
        // if this overlay is ever activated by mistake, since a fully
        // click-through window has no legitimate way for the user to focus it.
        HWND m_LastKnownForeground = nullptr;
    };

} // namespace DesktopOverlay
