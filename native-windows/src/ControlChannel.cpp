// ==============================================================================
// OptiShade - Live Control Channel Implementation
// ==============================================================================

#include "../include/ControlChannel.h"

#include <cmath>
#include <fstream>
#include <sstream>
#include <cstdlib>
#include <cstring>

namespace DesktopOverlay {

    namespace {

        std::string Trim(const std::string& in) {
            size_t b = in.find_first_not_of(" \t\r\n");
            if (b == std::string::npos) return std::string();
            size_t e = in.find_last_not_of(" \t\r\n");
            return in.substr(b, e - b + 1);
        }

        float ToFloat(const std::string& v) {
            return static_cast<float>(std::atof(v.c_str()));
        }

        bool ToBool(const std::string& v) {
            if (v.empty()) return false;
            if (v == "1" || v == "true" || v == "TRUE" || v == "on") return true;
            return std::atoi(v.c_str()) != 0;
        }

        // Clamp an ingested number into its documented range. Non-finite
        // input (e.g. "nan" / "inf" from a corrupt or hostile command file)
        // falls back to `fallback` instead of poisoning the shader with a
        // NaN — gamma 0 used to reach the shader as 1.0/gamma = infinity.
        float ClampNum(float v, float lo, float hi, float fallback) {
            if (!std::isfinite(v)) return fallback;
            if (v < lo) return lo;
            if (v > hi) return hi;
            return v;
        }

    } // anonymous namespace

    bool ControlChannel::Initialize(const std::wstring& overrideDir) {
        if (!overrideDir.empty()) {
            m_Dir = overrideDir;
        } else {
            wchar_t buffer[MAX_PATH] = {};
            DWORD len = GetEnvironmentVariableW(L"LOCALAPPDATA", buffer, MAX_PATH);
            if (len == 0 || len >= MAX_PATH) {
                len = GetEnvironmentVariableW(L"TEMP", buffer, MAX_PATH);
                if (len == 0 || len >= MAX_PATH) return false;
            }
            m_Dir = std::wstring(buffer) + L"\\OptiShade";
        }

        if (!m_Dir.empty() && (m_Dir.back() == L'\\' || m_Dir.back() == L'/')) {
            m_Dir.pop_back();
        }

        CreateDirectoryW(m_Dir.c_str(), nullptr); // ok if it already exists

        m_CommandPath    = m_Dir + L"\\command.ini";
        m_StatusPath     = m_Dir + L"\\status.ini";
        m_StatusTempPath = m_Dir + L"\\status.tmp";

        // A fresh engine must never act on a PREVIOUS session's leftover
        // command file (a stale quit=1 would kill it on the first poll;
        // stale settings would silently override the panel). The panel
        // rewrites the command file as soon as it starts the engine, so
        // deleting leftovers here loses nothing.
        DeleteFileW(m_CommandPath.c_str());
        return true;
    }

    bool ControlChannel::Poll(LiveCommand& out, const EffectSettings& currentSettings, uint32_t minIntervalMs) {
        if (m_CommandPath.empty()) return false;

        const ULONGLONG now = GetTickCount64();
        if (now - m_LastPollTick < minIntervalMs) return false;
        m_LastPollTick = now;

        // Filesystem check is already gated by the poll interval above, so
        // it runs at most ~25x/sec — never once per frame on the hot path.
        WIN32_FILE_ATTRIBUTE_DATA attr = {};
        if (!GetFileAttributesExW(m_CommandPath.c_str(), GetFileExInfoStandard, &attr)) {
            return false; // no command file yet
        }

        if (m_HasLastWrite && CompareFileTime(&attr.ftLastWriteTime, &m_LastWrite) == 0) {
            return false; // unchanged
        }

        std::ifstream file(m_CommandPath.c_str());
        if (!file.is_open()) {
            return false; // being replaced right now; try again next poll
        }

        LiveCommand cmd;
        // Seed from the LIVE settings, not library defaults: only the keys
        // present in the command file are overwritten below, so untouched
        // sliders keep their current values.
        EffectSettings s = currentSettings;
        bool sawSetting = false;

        std::string line;
        while (std::getline(file, line)) {
            line = Trim(line);
            if (line.empty() || line[0] == '#' || line[0] == ';') continue;

            const size_t eq = line.find('=');
            if (eq == std::string::npos) continue;

            const std::string key = Trim(line.substr(0, eq));
            const std::string val = Trim(line.substr(eq + 1));
            if (key.empty()) continue;

            // ---- session / transport -------------------------------------
            if (key == "seq")            { cmd.seq = _atoi64(val.c_str()); continue; }
            if (key == "quit")           { cmd.quit = ToBool(val); continue; }
            if (key == "enabled")        { cmd.enabled = ToBool(val); cmd.hasEnabled = true; continue; }
            if (key == "monitor")        { cmd.monitorIndex = static_cast<uint32_t>(std::atoi(val.c_str())); cmd.hasMonitor = true; continue; }
            if (key == "remoteWindowHwnd") { cmd.remoteWindowHwnd = _strtoui64(val.c_str(), nullptr, 10); cmd.hasRemoteWindow = true; continue; }
            if (key == "mode") {
                cmd.hasMode = true;
                if (val == "low_latency")   cmd.mode = ProcessingMode::LowLatency;
                else if (val == "quality")  cmd.mode = ProcessingMode::Quality;
                else                        cmd.mode = ProcessingMode::Balanced;
                continue;
            }
            // Launcher profile keys write profile=N (0-based index). The
            // range check happens in App, which knows the profile count.
            if (key == "profile") {
                const int idx = std::atoi(val.c_str());
                if (idx >= 0) { cmd.hasProfile = true; cmd.profileIndex = idx; }
                continue;
            }
            // User hotkeys: spec strings ("Ctrl+Alt+E"); empty value unbinds.
            if (key == "hotkey_toggle")       { cmd.hasHotkeys = true; cmd.hotkeyToggle = val; continue; }
            if (key == "hotkey_emergency")    { cmd.hasHotkeys = true; cmd.hotkeyEmergency = val; continue; }
            if (key == "hotkey_next_profile") { cmd.hasHotkeys = true; cmd.hotkeyNextProfile = val; continue; }
            if (key == "hotkey_prev_profile") { cmd.hasHotkeys = true; cmd.hotkeyPrevProfile = val; continue; }
            if (key == "hotkey_next_monitor") { cmd.hasHotkeys = true; cmd.hotkeyNextMonitor = val; continue; }
            if (key == "hotkey_prev_monitor") { cmd.hasHotkeys = true; cmd.hotkeyPrevMonitor = val; continue; }
            if (key == "hotkey_reset")        { cmd.hasHotkeys = true; cmd.hotkeyReset = val; continue; }
            if (key == "hotkey_quit")         { cmd.hasHotkeys = true; cmd.hotkeyQuit = val; continue; }

            // ---- effect settings -----------------------------------------
            // Colour / tone values use the same -100..+100 scale the UI uses,
            // because ShaderPipeline divides them by 100 before upload.
            // Every value is clamped to its documented range on ingest:
            // unclamped input used to reach the shader (gamma 0 -> 1/0,
            // negative clarity thresholds, ...).
            bool matched = true;
            // Master + neural-style controls are normalised 0..1 (skinWarmth
            // -1..+1) by the UI bridge, like sharpen/clarity.
            if      (key == "intensity")              s.intensity = ClampNum(ToFloat(val), 0.0f, 1.0f, 1.0f);
            else if (key == "localTone")              s.localTone = ClampNum(ToFloat(val), 0.0f, 1.0f, 0.0f);
            else if (key == "hdrTone")                s.hdrTone = ClampNum(ToFloat(val), 0.0f, 1.0f, 0.0f);
            else if (key == "skinStructure")          s.skinStructure = ClampNum(ToFloat(val), 0.0f, 1.0f, 0.0f);
            else if (key == "skinSmoothness")         s.skinSmoothness = ClampNum(ToFloat(val), 0.0f, 1.0f, 0.0f);
            else if (key == "skinWarmth")             s.skinWarmth = ClampNum(ToFloat(val), -1.0f, 1.0f, 0.0f);
            else if (key == "exposure")               s.exposure = ClampNum(ToFloat(val), -4.0f, 4.0f, 0.0f);
            else if (key == "brightness")             s.brightness = ClampNum(ToFloat(val), -100.0f, 100.0f, 0.0f);
            else if (key == "contrast")               s.contrast = ClampNum(ToFloat(val), -100.0f, 100.0f, 0.0f);
            else if (key == "gamma")                  s.gamma = ClampNum(ToFloat(val), 0.2f, 3.0f, 1.0f);
            else if (key == "saturation")             s.saturation = ClampNum(ToFloat(val), -100.0f, 100.0f, 0.0f);
            else if (key == "vibrance")               s.vibrance = ClampNum(ToFloat(val), -100.0f, 100.0f, 0.0f);
            else if (key == "hue")                    s.hue = ClampNum(ToFloat(val), -180.0f, 180.0f, 0.0f);
            else if (key == "temperature")            s.temperature = ClampNum(ToFloat(val), -100.0f, 100.0f, 0.0f);
            else if (key == "tint")                   s.tint = ClampNum(ToFloat(val), -100.0f, 100.0f, 0.0f);
            else if (key == "highlights")             s.highlights = ClampNum(ToFloat(val), -100.0f, 100.0f, 0.0f);
            else if (key == "shadows")                s.shadows = ClampNum(ToFloat(val), -100.0f, 100.0f, 0.0f);
            else if (key == "blacks")                 s.blacks = ClampNum(ToFloat(val), -100.0f, 100.0f, 0.0f);
            else if (key == "whites")                 s.whites = ClampNum(ToFloat(val), -100.0f, 100.0f, 0.0f);

            // Sharpen / clarity are normalised 0..1 by the UI bridge.
            else if (key == "sharpenEnabled")         s.sharpenEnabled = ToBool(val);
            else if (key == "sharpenStrength")        s.sharpenStrength = ClampNum(ToFloat(val), 0.0f, 1.0f, 0.35f);
            else if (key == "sharpenRadius")          s.sharpenRadius = ClampNum(ToFloat(val), 0.1f, 8.0f, 1.0f);
            else if (key == "sharpenThreshold")       s.sharpenThreshold = ClampNum(ToFloat(val), 0.0f, 1.0f, 0.015f);
            else if (key == "sharpenEdgeSensitivity") s.sharpenEdgeSensitivity = ClampNum(ToFloat(val), 0.0f, 1.0f, 0.70f);

            else if (key == "clarityEnabled")         s.clarityEnabled = ToBool(val);
            else if (key == "clarityStrength")        s.clarityStrength = ClampNum(ToFloat(val), 0.0f, 1.0f, 0.25f);
            else if (key == "clarityRadius")          s.clarityRadius = ClampNum(ToFloat(val), 0.5f, 10.0f, 3.0f);
            else if (key == "clarityThreshold")       s.clarityThreshold = ClampNum(ToFloat(val), 0.001f, 1.0f, 0.02f);

            // Texture & Detail (section 6): already normalised by the UI bridge.
            else if (key == "textureStrength")       s.textureStrength = ClampNum(ToFloat(val), -1.0f, 1.0f, 0.0f);
            else if (key == "dehaze")                 s.dehaze = ClampNum(ToFloat(val), 0.0f, 1.0f, 0.0f);
            else if (key == "midtonePunch")           s.midtonePunch = ClampNum(ToFloat(val), 0.0f, 1.0f, 0.0f);

            else if (key == "vignetteEnabled")        s.vignetteEnabled = ToBool(val);
            else if (key == "vignetteIntensity")      s.vignetteIntensity = ClampNum(ToFloat(val), 0.0f, 100.0f, 0.0f);
            else if (key == "debandEnabled")          s.debandEnabled = ToBool(val);
            else if (key == "grainEnabled")           s.grainEnabled = ToBool(val);
            else if (key == "grainIntensity")         s.grainIntensity = ClampNum(ToFloat(val), 0.0f, 100.0f, 0.0f);
            else if (key == "bloomEnabled")           s.bloomEnabled = ToBool(val);
            else if (key == "bloomIntensity")         s.bloomIntensity = ClampNum(ToFloat(val), 0.0f, 100.0f, 0.0f);
            else                                      matched = false; // unknown key: ignored

            if (matched) sawSetting = true;
        }

        file.close();

        m_LastWrite = attr.ftLastWriteTime;
        m_HasLastWrite = true;

        if (sawSetting) {
            cmd.hasSettings = true;
            cmd.settings = s;
        }

        out = cmd;
        return true;
    }

    void ControlChannel::WriteStatus(const std::string& utf8Text) {
        if (m_StatusTempPath.empty()) return;

        {
            std::ofstream file(m_StatusTempPath.c_str(), std::ios::binary | std::ios::trunc);
            if (!file.is_open()) return;
            file.write(utf8Text.c_str(), static_cast<std::streamsize>(utf8Text.size()));
        }

        MoveFileExW(m_StatusTempPath.c_str(), m_StatusPath.c_str(), MOVEFILE_REPLACE_EXISTING);
    }

} // namespace DesktopOverlay
