// ==============================================================================
// Lightweight Offline Desktop Visual Enhancement Overlay for Windows 11
// Global Hotkey Management Subsystem (Win32 RegisterHotKey)
// ==============================================================================

#pragma once

#include <windows.h>
#include <functional>
#include <string>
#include <unordered_map>

namespace DesktopOverlay {

    enum class HotkeyAction {
        ToggleEnhancement = 1001,
        NextProfile       = 1002,
        PrevProfile       = 1003,
        ResetEffects      = 1004,
        EmergencyDisable  = 1005,
        QuitApplication   = 1006,
        NextMonitor       = 1007,
        PrevMonitor       = 1008
    };

    class HotkeyManager {
    public:
        HotkeyManager();
        ~HotkeyManager();

        bool Initialize(HWND hwnd);
        void Shutdown();

        bool RegisterAction(HotkeyAction action, UINT modifiers, UINT vkCode);
        void UnregisterAction(HotkeyAction action);

        // Apply user bindings given as spec strings ("Ctrl+Alt+E", "F5", ...
        // an empty string unbinds). Order: toggle, emergency, nextProfile,
        // prevProfile, nextMonitor, prevMonitor, reset, quit — the same order
        // as the UI's HOTKEY_FIELDS. Only specs that changed are
        // re-registered, so a full command-file rewrite costs nothing.
        // Returns false when any non-empty spec failed to parse or register.
        bool ApplySpecs(const std::string (&specs)[8]);

        void SetCallback(std::function<void(HotkeyAction)> callback);
        bool ProcessMessage(HWND hwnd, UINT msg, WPARAM wParam, LPARAM lParam);

    private:
        static bool ParseSpec(const std::string& spec, UINT& modifiers, UINT& vkCode);

        HWND m_Hwnd = nullptr;
        std::function<void(HotkeyAction)> m_Callback;
        std::unordered_map<int, HotkeyAction> m_Hotkeys;
        std::string m_CurrentSpecs[8];
    };

} // namespace DesktopOverlay
