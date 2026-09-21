// ==============================================================================
// Lightweight Offline Desktop Visual Enhancement Overlay for Windows 11
// WinMain Entry Point
// ==============================================================================

#include "../include/App.h"
#include <windows.h>

int WINAPI wWinMain(HINSTANCE hInstance, HINSTANCE hPrevInstance, PWSTR pCmdLine, int nCmdShow) {
    // Ensure Per-Monitor V2 DPI awareness for native pixel coordinates on Windows 11
    SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);

    DesktopOverlay::App app;
    if (!app.Initialize(hInstance)) {
        MessageBoxW(
            nullptr,
            L"Failed to initialize Direct3D 11 Desktop Visual Enhancement Overlay.\nPlease ensure Windows 11 and a DirectX 11.1 compatible GPU (e.g. RTX 3060 Ti) are installed.",
            L"Initialization Error",
            MB_ICONERROR | MB_OK
        );
        return -1;
    }

    // Run the high-performance presentation loop
    return app.Run();
}
