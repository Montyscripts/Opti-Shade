// ==============================================================================
// OptiShade - Live Control Channel
// Lets the Electron control panel drive the running D3D11 overlay in real time.
//
// Transport: a tiny key=value file that the UI writes atomically and the engine
// polls (~25 Hz). No sockets, no admin rights, no extra dependencies.
//
//   %LOCALAPPDATA%\OptiShade\command.ini   (UI  -> engine)
//   %LOCALAPPDATA%\OptiShade\status.ini    (engine -> UI)
// ==============================================================================

#pragma once

#include "Types.h"
#include <windows.h>
#include <string>

namespace DesktopOverlay {

    struct LiveCommand {
        long long seq = -1;
        bool quit = false;

        bool hasEnabled = false;
        bool enabled = true;

        bool hasMonitor = false;
        uint32_t monitorIndex = 0;

        bool hasMode = false;
        ProcessingMode mode = ProcessingMode::Balanced;

        bool hasSettings = false;
        EffectSettings settings;

        // Remote-desktop fix: 0 = whole screen (default), nonzero = capture
        // only this HWND via WGC so the overlay can be un-excluded from
        // capture without self-capturing the whole desktop. Set from Opti-
        // Shade's "Remote view" window picker.
        bool hasRemoteWindow = false;
        unsigned long long remoteWindowHwnd = 0;

        // Launcher profile selection: key N (1-9) writes profile=N-1.
        // Applied by App via ProfileManager; out-of-range indices are ignored.
        bool hasProfile = false;
        int profileIndex = -1;

        // User-configurable hotkeys: hotkey_* keys carry spec strings like
        // "Ctrl+Alt+E" (an empty value unbinds the action). hasHotkeys is set
        // when the file carried at least one hotkey_* key; App hands the
        // specs to HotkeyManager, which re-registers only what changed.
        bool hasHotkeys = false;
        std::string hotkeyToggle;
        std::string hotkeyEmergency;
        std::string hotkeyNextProfile;
        std::string hotkeyPrevProfile;
        std::string hotkeyNextMonitor;
        std::string hotkeyPrevMonitor;
        std::string hotkeyReset;
        std::string hotkeyQuit;
    };

    class ControlChannel {
    public:
        // overrideDir may be empty -> %LOCALAPPDATA%\OptiShade
        bool Initialize(const std::wstring& overrideDir);

        // Returns true only when a NEW command file has been written since last read.
        // `currentSettings` seeds the result: the command file only carries
        // the keys the UI changed, so starting from library defaults here
        // used to silently reset every untouched slider (sharpen, clarity,
        // vignette, ...) to its default on every single-key change.
        bool Poll(LiveCommand& out, const EffectSettings& currentSettings, uint32_t minIntervalMs = 40);

        // Atomic status publish (written to .tmp then renamed).
        void WriteStatus(const std::string& utf8Text);

        const std::wstring& GetDirectory() const { return m_Dir; }
        const std::wstring& GetCommandPath() const { return m_CommandPath; }
        const std::wstring& GetStatusPath() const { return m_StatusPath; }

    private:
        std::wstring m_Dir;
        std::wstring m_CommandPath;
        std::wstring m_StatusPath;
        std::wstring m_StatusTempPath;

        FILETIME  m_LastWrite = {};
        bool      m_HasLastWrite = false;
        ULONGLONG m_LastPollTick = 0;
    };

} // namespace DesktopOverlay
