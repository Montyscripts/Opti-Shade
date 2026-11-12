// ==============================================================================
// OptiShade - Live Control Channel Implementation
// ==============================================================================

#include "../include/ControlChannel.h"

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
        return true;
    }

    bool ControlChannel::Poll(LiveCommand& out, uint32_t minIntervalMs) {
        if (m_CommandPath.empty()) return false;

        const ULONGLONG now = GetTickCount64();
        if (now - m_LastPollTick < minIntervalMs) return false;
        m_LastPollTick = now;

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
        EffectSettings s;   // starts from library defaults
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

            // ---- effect settings -----------------------------------------
            // Colour / tone values use the same -100..+100 scale the UI uses,
            // because ShaderPipeline divides them by 100 before upload.
            bool matched = true;
            if      (key == "exposure")               s.exposure = ToFloat(val);
            else if (key == "brightness")             s.brightness = ToFloat(val);
            else if (key == "contrast")               s.contrast = ToFloat(val);
            else if (key == "gamma")                  s.gamma = ToFloat(val);
            else if (key == "saturation")             s.saturation = ToFloat(val);
            else if (key == "vibrance")               s.vibrance = ToFloat(val);
            else if (key == "hue")                    s.hue = ToFloat(val);
            else if (key == "temperature")            s.temperature = ToFloat(val);
            else if (key == "tint")                   s.tint = ToFloat(val);
            else if (key == "highlights")             s.highlights = ToFloat(val);
            else if (key == "shadows")                s.shadows = ToFloat(val);
            else if (key == "blacks")                 s.blacks = ToFloat(val);
            else if (key == "whites")                 s.whites = ToFloat(val);

            // Sharpen / clarity are normalised 0..1 by the UI bridge.
            else if (key == "sharpenEnabled")         s.sharpenEnabled = ToBool(val);
            else if (key == "sharpenStrength")        s.sharpenStrength = ToFloat(val);
            else if (key == "sharpenRadius")          s.sharpenRadius = ToFloat(val);
            else if (key == "sharpenThreshold")       s.sharpenThreshold = ToFloat(val);
            else if (key == "sharpenEdgeSensitivity") s.sharpenEdgeSensitivity = ToFloat(val);

            else if (key == "clarityEnabled")         s.clarityEnabled = ToBool(val);
            else if (key == "clarityStrength")        s.clarityStrength = ToFloat(val);
            else if (key == "clarityRadius")          s.clarityRadius = ToFloat(val);
            else if (key == "clarityThreshold")       s.clarityThreshold = ToFloat(val);

            // Texture & Detail (section 6): already normalised by the UI bridge.
            else if (key == "textureStrength")       s.textureStrength = ToFloat(val);
            else if (key == "dehaze")                 s.dehaze = ToFloat(val);
            else if (key == "midtonePunch")           s.midtonePunch = ToFloat(val);

            else if (key == "lutEnabled")             s.lutEnabled = ToBool(val);
            else if (key == "lutStrength")            s.lutStrength = ToFloat(val);

            else if (key == "vignetteEnabled")        s.vignetteEnabled = ToBool(val);
            else if (key == "vignetteIntensity")      s.vignetteIntensity = ToFloat(val);
            else if (key == "debandEnabled")          s.debandEnabled = ToBool(val);
            else if (key == "grainEnabled")           s.grainEnabled = ToBool(val);
            else if (key == "grainIntensity")         s.grainIntensity = ToFloat(val);
            else if (key == "bloomEnabled")           s.bloomEnabled = ToBool(val);
            else if (key == "bloomIntensity")         s.bloomIntensity = ToFloat(val);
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
