// ==============================================================================
// Lightweight Offline Desktop Visual Enhancement Overlay for Windows 11
// Global Hotkey Management Subsystem Implementation
// ==============================================================================

#include "../include/HotkeyManager.h"

#include <cstdio>

namespace DesktopOverlay {

    HotkeyManager::HotkeyManager() {}

    HotkeyManager::~HotkeyManager() {
        Shutdown();
    }

    bool HotkeyManager::Initialize(HWND hwnd) {
        m_Hwnd = hwnd;

        // Register default production hotkeys (MOD_NOREPEAT prevents key-repeat spam)
        UINT flags = MOD_CONTROL | MOD_ALT | MOD_NOREPEAT;

        // Registration can fail (another app already owns the combo, or the
        // window handle is bad). The old code ignored the result, so a dead
        // hotkey looked identical to a working one. Log every failure and
        // report overall success so the app can warn instead of guessing.
        bool allOk = true;
        allOk &= RegisterAction(HotkeyAction::ToggleEnhancement, flags, 'E');        // Ctrl + Alt + E
        allOk &= RegisterAction(HotkeyAction::NextProfile,       flags, VK_RIGHT);   // Ctrl + Alt + Right
        allOk &= RegisterAction(HotkeyAction::PrevProfile,       flags, VK_LEFT);    // Ctrl + Alt + Left
        allOk &= RegisterAction(HotkeyAction::ResetEffects,      flags, 'R');        // Ctrl + Alt + R
        allOk &= RegisterAction(HotkeyAction::QuitApplication,   flags, 'Q');        // Ctrl + Alt + Q (Graceful quit)
        allOk &= RegisterAction(HotkeyAction::EmergencyDisable,  flags, VK_ESCAPE);  // Ctrl + Alt + Esc
        allOk &= RegisterAction(HotkeyAction::NextMonitor,       flags, 'M');        // Ctrl + Alt + M
        allOk &= RegisterAction(HotkeyAction::PrevMonitor,       flags | MOD_SHIFT, 'M'); // Ctrl + Alt + Shift + M

        return allOk;
    }

    void HotkeyManager::Shutdown() {
        if (m_Hwnd) {
            for (const auto& pair : m_Hotkeys) {
                UnregisterHotKey(m_Hwnd, pair.first);
            }
            m_Hotkeys.clear();
            m_Hwnd = nullptr;
        }
    }

    bool HotkeyManager::RegisterAction(HotkeyAction action, UINT modifiers, UINT vkCode) {
        if (!m_Hwnd) return false;

        int id = static_cast<int>(action);
        UnregisterHotKey(m_Hwnd, id);

        BOOL success = RegisterHotKey(m_Hwnd, id, modifiers, vkCode);
        if (success) {
            m_Hotkeys[id] = action;
            return true;
        }

        // RegisterHotKey fails most often with ERROR_HOTKEY_ALREADY_REGISTERED
        // (another app owns the combo). Say so in the debugger instead of
        // silently leaving the action unreachable.
        wchar_t buf[256];
        swprintf_s(buf, L"[OptiShade] RegisterHotKey failed for action %d (vk 0x%02X, error %lu).\n",
                   id, static_cast<unsigned>(vkCode), GetLastError());
        OutputDebugStringW(buf);
        return false;
    }

    void HotkeyManager::UnregisterAction(HotkeyAction action) {
        if (!m_Hwnd) return;
        int id = static_cast<int>(action);
        UnregisterHotKey(m_Hwnd, id);
        m_Hotkeys.erase(id);
    }

    void HotkeyManager::SetCallback(std::function<void(HotkeyAction)> callback) {
        m_Callback = callback;
    }

    bool HotkeyManager::ProcessMessage(HWND hwnd, UINT msg, WPARAM wParam, LPARAM lParam) {
        if (msg == WM_HOTKEY) {
            int id = static_cast<int>(wParam);
            auto it = m_Hotkeys.find(id);
            if (it != m_Hotkeys.end() && m_Callback) {
                m_Callback(it->second);
                return true;
            }
        }
        return false;
    }

} // namespace DesktopOverlay
