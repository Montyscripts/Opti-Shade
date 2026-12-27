// ==============================================================================
// Lightweight Offline Desktop Visual Enhancement Overlay for Windows 11
// Global Hotkey Management Subsystem Implementation
// ==============================================================================

#include "../include/HotkeyManager.h"

#include <cctype>
#include <cstdio>
#include <cstdlib>
#include <sstream>
#include <vector>

namespace DesktopOverlay {

    namespace {

        // Action order shared by ApplySpecs, m_CurrentSpecs and the UI:
        // toggle, emergency, nextProfile, prevProfile, nextMonitor,
        // prevMonitor, reset, quit.
        const HotkeyAction kActionOrder[8] = {
            HotkeyAction::ToggleEnhancement,
            HotkeyAction::EmergencyDisable,
            HotkeyAction::NextProfile,
            HotkeyAction::PrevProfile,
            HotkeyAction::NextMonitor,
            HotkeyAction::PrevMonitor,
            HotkeyAction::ResetEffects,
            HotkeyAction::QuitApplication
        };

        // Factory defaults — identical to the bindings this manager used to
        // hardcode, so a fresh install behaves exactly as before until the
        // user customises a set in the control panel.
        const char* const kDefaultSpecs[8] = {
            "Ctrl+Alt+E",        // toggle
            "Ctrl+Alt+Esc",      // emergency disable
            "Ctrl+Alt+Right",    // next profile
            "Ctrl+Alt+Left",     // previous profile
            "Ctrl+Alt+M",        // next monitor
            "Ctrl+Alt+Shift+M",  // previous monitor
            "Ctrl+Alt+R",        // reset effects
            "Ctrl+Alt+Q"         // quit
        };

        std::string TrimLower(const std::string& in) {
            size_t b = in.find_first_not_of(" \t\r\n");
            if (b == std::string::npos) return std::string();
            size_t e = in.find_last_not_of(" \t\r\n");
            std::string out = in.substr(b, e - b + 1);
            for (char& c : out) c = static_cast<char>(std::tolower(static_cast<unsigned char>(c)));
            return out;
        }

    } // anonymous namespace

    HotkeyManager::HotkeyManager() {}

    HotkeyManager::~HotkeyManager() {
        Shutdown();
    }

    bool HotkeyManager::Initialize(HWND hwnd) {
        m_Hwnd = hwnd;

        // Register the default bindings through the same spec path the UI
        // uses, so defaults and custom bindings can never drift apart.
        // Registration can fail (another app already owns the combo, or the
        // window handle is bad); RegisterAction logs every failure.
        std::string specs[8];
        for (int i = 0; i < 8; ++i) specs[i] = kDefaultSpecs[i];
        return ApplySpecs(specs);
    }

    bool HotkeyManager::ParseSpec(const std::string& spec, UINT& modifiers, UINT& vkCode) {
        modifiers = MOD_NOREPEAT; // prevents key-repeat spam
        vkCode = 0;

        std::vector<std::string> tokens;
        std::stringstream ss(spec);
        std::string part;
        while (std::getline(ss, part, '+')) {
            tokens.push_back(TrimLower(part));
        }
        if (tokens.empty()) return false;

        // Every token but the last must be a modifier.
        for (size_t i = 0; i + 1 < tokens.size(); ++i) {
            const std::string& t = tokens[i];
            if (t == "ctrl" || t == "control") modifiers |= MOD_CONTROL;
            else if (t == "alt") modifiers |= MOD_ALT;
            else if (t == "shift") modifiers |= MOD_SHIFT;
            else if (t == "win" || t == "meta" || t == "windows") modifiers |= MOD_WIN;
            else return false;
        }

        const std::string& key = tokens.back();
        if (key.size() == 1) {
            const char c = key[0];
            if (c >= 'a' && c <= 'z') { vkCode = static_cast<UINT>(c - 'a' + 'A'); return true; }
            if (c >= '0' && c <= '9') { vkCode = static_cast<UINT>(c); return true; }
            return false;
        }
        if (key[0] == 'f' && key.size() <= 3) {
            const int n = std::atoi(key.c_str() + 1);
            if (n >= 1 && n <= 24) { vkCode = VK_F1 + static_cast<UINT>(n - 1); return true; }
            return false;
        }
        if      (key == "right")                          vkCode = VK_RIGHT;
        else if (key == "left")                           vkCode = VK_LEFT;
        else if (key == "up")                             vkCode = VK_UP;
        else if (key == "down")                           vkCode = VK_DOWN;
        else if (key == "escape" || key == "esc")         vkCode = VK_ESCAPE;
        else if (key == "pageup" || key == "pgup")        vkCode = VK_PRIOR;
        else if (key == "pagedown" || key == "pgdn")      vkCode = VK_NEXT;
        else if (key == "home")                           vkCode = VK_HOME;
        else if (key == "end")                            vkCode = VK_END;
        else if (key == "insert" || key == "ins")         vkCode = VK_INSERT;
        else if (key == "delete" || key == "del")         vkCode = VK_DELETE;
        else if (key == "space")                          vkCode = VK_SPACE;
        else if (key == "tab")                            vkCode = VK_TAB;
        else if (key == "enter" || key == "return")       vkCode = VK_RETURN;
        else if (key == "backspace")                      vkCode = VK_BACK;
        else return false;
        return true;
    }

    bool HotkeyManager::ApplySpecs(const std::string (&specs)[8]) {
        if (!m_Hwnd) return false;
        bool allOk = true;
        for (int i = 0; i < 8; ++i) {
            if (specs[i] == m_CurrentSpecs[i]) continue; // unchanged: leave it registered
            const HotkeyAction action = kActionOrder[i];
            if (specs[i].empty()) {
                UnregisterAction(action);
                m_CurrentSpecs[i].clear();
                continue;
            }
            UINT modifiers = 0, vkCode = 0;
            if (!ParseSpec(specs[i], modifiers, vkCode)) {
                wchar_t buf[256];
                swprintf_s(buf, L"[OptiShade] Ignoring unparsable hotkey spec for action %d.\n",
                           static_cast<int>(action));
                OutputDebugStringW(buf);
                allOk = false;
                continue; // keep the previous binding rather than dropping it
            }
            if (RegisterAction(action, modifiers, vkCode)) {
                m_CurrentSpecs[i] = specs[i];
            } else {
                // Combo owned by another app (or a second engine head): keep
                // the spec recorded so we don't retry on every command poll;
                // RegisterAction already logged the Win32 error.
                m_CurrentSpecs[i] = specs[i];
                allOk = false;
            }
        }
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
        for (auto& spec : m_CurrentSpecs) spec.clear();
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
