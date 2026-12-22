// ==============================================================================
// Lightweight Offline Desktop Visual Enhancement Overlay for Windows 11
// Profile Management Subsystem Implementation
//
// Load/save are real: profiles are read from (and written back to) the JSON
// file passed to Initialize — normally native-windows/config/
// default_profiles.json next to the exe. The built-ins in
// PopulateBuiltinProfiles are the canonical defaults and are what the file
// is (re)generated from; a missing or unparseable file falls back to them.
// No third-party JSON library is used: the schema is fixed and small, so a
// targeted extractor for the known keys is enough. Unknown keys are ignored,
// so older/newer files stay loadable.
// ==============================================================================

#include "../include/ProfileManager.h"
#include <fstream>
#include <sstream>
#include <cstdlib>
#include <string>

namespace DesktopOverlay {

    namespace {

        std::string ReadWholeFile(const std::wstring& path) {
            std::ifstream in(path, std::ios::binary);
            if (!in.is_open()) return std::string();
            std::ostringstream ss;
            ss << in.rdbuf();
            return ss.str();
        }

        bool WriteWholeFileAtomic(const std::wstring& path, const std::string& text) {
            const std::wstring tmpPath = path + L".tmp";
            {
                std::ofstream out(tmpPath, std::ios::binary | std::ios::trunc);
                if (!out.is_open()) return false;
                out.write(text.data(), static_cast<std::streamsize>(text.size()));
                if (!out) return false;
            }
            return MoveFileExW(tmpPath.c_str(), path.c_str(), MOVEFILE_REPLACE_EXISTING) != 0;
        }

        // Find `"key"` then ':' and parse the value that follows, starting
        // the search at `from`. Returns false when the key or a valid value
        // is absent; callers keep the current (built-in) value in that case.
        bool ExtractNumber(const std::string& obj, const std::string& key, size_t from, double& out) {
            const std::string quoted = "\"" + key + "\"";
            const size_t k = obj.find(quoted, from);
            if (k == std::string::npos) return false;
            const size_t colon = obj.find(':', k + quoted.size());
            if (colon == std::string::npos) return false;
            const char* begin = obj.c_str() + colon + 1;
            char* end = nullptr;
            const double v = std::strtod(begin, &end);
            if (end == begin) return false;
            out = v;
            return true;
        }

        bool ExtractBool(const std::string& obj, const std::string& key, size_t from, bool& out) {
            const std::string quoted = "\"" + key + "\"";
            const size_t k = obj.find(quoted, from);
            if (k == std::string::npos) return false;
            const size_t colon = obj.find(':', k + quoted.size());
            if (colon == std::string::npos) return false;
            size_t p = obj.find_first_not_of(" \t\r\n", colon + 1);
            if (p == std::string::npos) return false;
            if (obj.compare(p, 4, "true") == 0) { out = true; return true; }
            if (obj.compare(p, 5, "false") == 0) { out = false; return true; }
            if (obj[p] == '1') { out = true; return true; }
            if (obj[p] == '0') { out = false; return true; }
            return false;
        }

        bool ExtractString(const std::string& obj, const std::string& key, size_t from, std::string& out) {
            const std::string quoted = "\"" + key + "\"";
            const size_t k = obj.find(quoted, from);
            if (k == std::string::npos) return false;
            const size_t colon = obj.find(':', k + quoted.size());
            if (colon == std::string::npos) return false;
            const size_t open = obj.find('"', colon + 1);
            if (open == std::string::npos) return false;
            const size_t close = obj.find('"', open + 1);
            if (close == std::string::npos) return false;
            out = obj.substr(open + 1, close - open - 1);
            return true;
        }

        void ApplySettingsField(EffectSettings& s, const std::string& obj) {
            double v = 0.0;
            bool b = false;
            // Master + neural-style (normalised: intensity/localTone/hdrTone/
            // skinStructure/skinSmoothness 0..1, skinWarmth -1..+1)
            if (ExtractNumber(obj, "intensity", 0, v)) s.intensity = static_cast<float>(v);
            if (ExtractNumber(obj, "localTone", 0, v)) s.localTone = static_cast<float>(v);
            if (ExtractNumber(obj, "hdrTone", 0, v)) s.hdrTone = static_cast<float>(v);
            if (ExtractNumber(obj, "skinStructure", 0, v)) s.skinStructure = static_cast<float>(v);
            if (ExtractNumber(obj, "skinSmoothness", 0, v)) s.skinSmoothness = static_cast<float>(v);
            if (ExtractNumber(obj, "skinWarmth", 0, v)) s.skinWarmth = static_cast<float>(v);
            // Colour / tone (-100..+100 UI scale, gamma 0.2..3.0)
            if (ExtractNumber(obj, "exposure", 0, v)) s.exposure = static_cast<float>(v);
            if (ExtractNumber(obj, "brightness", 0, v)) s.brightness = static_cast<float>(v);
            if (ExtractNumber(obj, "contrast", 0, v)) s.contrast = static_cast<float>(v);
            if (ExtractNumber(obj, "gamma", 0, v)) s.gamma = static_cast<float>(v);
            if (ExtractNumber(obj, "saturation", 0, v)) s.saturation = static_cast<float>(v);
            if (ExtractNumber(obj, "vibrance", 0, v)) s.vibrance = static_cast<float>(v);
            if (ExtractNumber(obj, "hue", 0, v)) s.hue = static_cast<float>(v);
            if (ExtractNumber(obj, "temperature", 0, v)) s.temperature = static_cast<float>(v);
            if (ExtractNumber(obj, "tint", 0, v)) s.tint = static_cast<float>(v);
            if (ExtractNumber(obj, "highlights", 0, v)) s.highlights = static_cast<float>(v);
            if (ExtractNumber(obj, "shadows", 0, v)) s.shadows = static_cast<float>(v);
            if (ExtractNumber(obj, "blacks", 0, v)) s.blacks = static_cast<float>(v);
            if (ExtractNumber(obj, "whites", 0, v)) s.whites = static_cast<float>(v);
            // Sharpen / clarity (0..1 normalised)
            if (ExtractBool(obj, "sharpenEnabled", 0, b)) s.sharpenEnabled = b;
            if (ExtractNumber(obj, "sharpenStrength", 0, v)) s.sharpenStrength = static_cast<float>(v);
            if (ExtractNumber(obj, "sharpenRadius", 0, v)) s.sharpenRadius = static_cast<float>(v);
            if (ExtractNumber(obj, "sharpenThreshold", 0, v)) s.sharpenThreshold = static_cast<float>(v);
            if (ExtractNumber(obj, "sharpenEdgeSensitivity", 0, v)) s.sharpenEdgeSensitivity = static_cast<float>(v);
            if (ExtractBool(obj, "clarityEnabled", 0, b)) s.clarityEnabled = b;
            if (ExtractNumber(obj, "clarityStrength", 0, v)) s.clarityStrength = static_cast<float>(v);
            if (ExtractNumber(obj, "clarityRadius", 0, v)) s.clarityRadius = static_cast<float>(v);
            if (ExtractNumber(obj, "clarityThreshold", 0, v)) s.clarityThreshold = static_cast<float>(v);
            // Texture & Detail
            if (ExtractNumber(obj, "textureStrength", 0, v)) s.textureStrength = static_cast<float>(v);
            if (ExtractNumber(obj, "dehaze", 0, v)) s.dehaze = static_cast<float>(v);
            if (ExtractNumber(obj, "midtonePunch", 0, v)) s.midtonePunch = static_cast<float>(v);
            // Atmospheric
            if (ExtractBool(obj, "bloomEnabled", 0, b)) s.bloomEnabled = b;
            if (ExtractNumber(obj, "bloomIntensity", 0, v)) s.bloomIntensity = static_cast<float>(v);
            if (ExtractBool(obj, "vignetteEnabled", 0, b)) s.vignetteEnabled = b;
            if (ExtractNumber(obj, "vignetteIntensity", 0, v)) s.vignetteIntensity = static_cast<float>(v);
            if (ExtractBool(obj, "debandEnabled", 0, b)) s.debandEnabled = b;
            if (ExtractBool(obj, "grainEnabled", 0, b)) s.grainEnabled = b;
            if (ExtractNumber(obj, "grainIntensity", 0, v)) s.grainIntensity = static_cast<float>(v);
        }

        std::string JsonEscape(const std::string& in) {
            std::string out;
            for (char c : in) {
                switch (c) {
                case '"': out += "\\\""; break;
                case '\\': out += "\\\\"; break;
                case '\n': out += "\\n"; break;
                case '\r': out += "\\r"; break;
                case '\t': out += "\\t"; break;
                default: out += c; break;
                }
            }
            return out;
        }

        std::string Fmt(double v) {
            std::ostringstream ss;
            ss << v;
            return ss.str();
        }

    } // anonymous namespace

    ProfileManager::ProfileManager() {
        PopulateBuiltinProfiles();
    }

    ProfileManager::~ProfileManager() {}

    bool ProfileManager::Initialize(const std::wstring& configFilePath) {
        m_ConfigPath = configFilePath;
        if (configFilePath.empty()) return !m_Profiles.empty();

        const std::string text = ReadWholeFile(configFilePath);
        if (text.empty()) {
            // No file (first run / portable copy): built-ins stay active.
            OutputDebugStringW(L"[OptiShade] No profile config found; using built-in profiles.\n");
            return !m_Profiles.empty();
        }

        // Parse the "profiles" array: split it into top-level {...} objects
        // by brace depth, then extract each profile's known fields. A file
        // that yields zero valid profiles is ignored (built-ins stay).
        const size_t arrKey = text.find("\"profiles\"");
        if (arrKey == std::string::npos) return !m_Profiles.empty();
        const size_t arrOpen = text.find('[', arrKey);
        if (arrOpen == std::string::npos) return !m_Profiles.empty();

        std::vector<Profile> loaded;
        size_t pos = arrOpen + 1;
        while (pos < text.size()) {
            const size_t open = text.find('{', pos);
            if (open == std::string::npos) break;
            int depth = 0;
            size_t close = std::string::npos;
            for (size_t i = open; i < text.size(); ++i) {
                if (text[i] == '{') ++depth;
                else if (text[i] == '}') {
                    if (--depth == 0) { close = i; break; }
                }
            }
            if (close == std::string::npos) break;
            const std::string obj = text.substr(open, close - open + 1);

            Profile p; // starts from EffectSettings defaults
            std::string name;
            if (ExtractString(obj, "name", 0, name) && !name.empty()) {
                p.name = name;
            } else {
                pos = close + 1;
                continue; // a profile without a name is not loadable
            }
            std::string desc;
            if (ExtractString(obj, "description", 0, desc)) p.description = desc;
            bool builtIn = false;
            if (ExtractBool(obj, "isBuiltIn", 0, builtIn)) p.isBuiltIn = builtIn;
            ApplySettingsField(p.settings, obj);
            loaded.push_back(p);
            pos = close + 1;
        }

        if (!loaded.empty()) {
            m_Profiles = loaded;
            std::string activeName;
            if (ExtractString(text, "activeProfile", 0, activeName)) {
                for (size_t i = 0; i < m_Profiles.size(); ++i) {
                    if (m_Profiles[i].name == activeName) { m_ActiveIndex = i; break; }
                }
            }
            if (m_ActiveIndex >= m_Profiles.size()) m_ActiveIndex = 0;
        }
        return !m_Profiles.empty();
    }

    bool ProfileManager::SaveToFile(const std::wstring& configFilePath) {
        const std::wstring path = configFilePath.empty() ? m_ConfigPath : configFilePath;
        if (path.empty() || m_Profiles.empty()) return false;

        std::ostringstream out;
        out << "{\n  \"activeProfile\": \"" << JsonEscape(GetActiveProfile().name) << "\",\n";
        out << "  \"profiles\": [\n";
        for (size_t i = 0; i < m_Profiles.size(); ++i) {
            const Profile& p = m_Profiles[i];
            const EffectSettings& s = p.settings;
            out << "    {\n";
            out << "      \"name\": \"" << JsonEscape(p.name) << "\",\n";
            out << "      \"description\": \"" << JsonEscape(p.description) << "\",\n";
            out << "      \"isBuiltIn\": " << (p.isBuiltIn ? "true" : "false") << ",\n";
            out << "      \"intensity\": " << Fmt(s.intensity) << ",\n";
            out << "      \"localTone\": " << Fmt(s.localTone) << ",\n";
            out << "      \"hdrTone\": " << Fmt(s.hdrTone) << ",\n";
            out << "      \"skinStructure\": " << Fmt(s.skinStructure) << ",\n";
            out << "      \"skinSmoothness\": " << Fmt(s.skinSmoothness) << ",\n";
            out << "      \"skinWarmth\": " << Fmt(s.skinWarmth) << ",\n";
            out << "      \"exposure\": " << Fmt(s.exposure) << ",\n";
            out << "      \"brightness\": " << Fmt(s.brightness) << ",\n";
            out << "      \"contrast\": " << Fmt(s.contrast) << ",\n";
            out << "      \"gamma\": " << Fmt(s.gamma) << ",\n";
            out << "      \"saturation\": " << Fmt(s.saturation) << ",\n";
            out << "      \"vibrance\": " << Fmt(s.vibrance) << ",\n";
            out << "      \"hue\": " << Fmt(s.hue) << ",\n";
            out << "      \"temperature\": " << Fmt(s.temperature) << ",\n";
            out << "      \"tint\": " << Fmt(s.tint) << ",\n";
            out << "      \"highlights\": " << Fmt(s.highlights) << ",\n";
            out << "      \"shadows\": " << Fmt(s.shadows) << ",\n";
            out << "      \"blacks\": " << Fmt(s.blacks) << ",\n";
            out << "      \"whites\": " << Fmt(s.whites) << ",\n";
            out << "      \"sharpenEnabled\": " << (s.sharpenEnabled ? "true" : "false") << ",\n";
            out << "      \"sharpenStrength\": " << Fmt(s.sharpenStrength) << ",\n";
            out << "      \"sharpenRadius\": " << Fmt(s.sharpenRadius) << ",\n";
            out << "      \"sharpenThreshold\": " << Fmt(s.sharpenThreshold) << ",\n";
            out << "      \"sharpenEdgeSensitivity\": " << Fmt(s.sharpenEdgeSensitivity) << ",\n";
            out << "      \"clarityEnabled\": " << (s.clarityEnabled ? "true" : "false") << ",\n";
            out << "      \"clarityStrength\": " << Fmt(s.clarityStrength) << ",\n";
            out << "      \"clarityRadius\": " << Fmt(s.clarityRadius) << ",\n";
            out << "      \"clarityThreshold\": " << Fmt(s.clarityThreshold) << ",\n";
            out << "      \"textureStrength\": " << Fmt(s.textureStrength) << ",\n";
            out << "      \"dehaze\": " << Fmt(s.dehaze) << ",\n";
            out << "      \"midtonePunch\": " << Fmt(s.midtonePunch) << ",\n";
            out << "      \"bloomEnabled\": " << (s.bloomEnabled ? "true" : "false") << ",\n";
            out << "      \"bloomIntensity\": " << Fmt(s.bloomIntensity) << ",\n";
            out << "      \"vignetteEnabled\": " << (s.vignetteEnabled ? "true" : "false") << ",\n";
            out << "      \"vignetteIntensity\": " << Fmt(s.vignetteIntensity) << ",\n";
            out << "      \"debandEnabled\": " << (s.debandEnabled ? "true" : "false") << ",\n";
            out << "      \"grainEnabled\": " << (s.grainEnabled ? "true" : "false") << ",\n";
            out << "      \"grainIntensity\": " << Fmt(s.grainIntensity) << "\n";
            out << "    }" << (i + 1 < m_Profiles.size() ? "," : "") << "\n";
        }
        out << "  ]\n}\n";

        if (!WriteWholeFileAtomic(path, out.str())) {
            OutputDebugStringW(L"[OptiShade] Failed to save profiles to config file.\n");
            return false;
        }
        m_ConfigPath = path;
        return true;
    }

    const Profile& ProfileManager::GetActiveProfile() const {
        if (m_ActiveIndex < m_Profiles.size()) {
            return m_Profiles[m_ActiveIndex];
        }
        return m_Profiles[0];
    }

    void ProfileManager::SetActiveIndex(size_t index) {
        if (index < m_Profiles.size()) {
            m_ActiveIndex = index;
        }
    }

    void ProfileManager::NextProfile() {
        m_ActiveIndex = (m_ActiveIndex + 1) % m_Profiles.size();
    }

    void ProfileManager::PrevProfile() {
        m_ActiveIndex = (m_ActiveIndex == 0) ? (m_Profiles.size() - 1) : (m_ActiveIndex - 1);
    }

    void ProfileManager::AddCustomProfile(const Profile& profile) {
        m_Profiles.push_back(profile);
        m_ActiveIndex = m_Profiles.size() - 1;
        if (!m_ConfigPath.empty()) {
            SaveToFile(m_ConfigPath); // persist; failure keeps it in memory only
        }
    }

    void ProfileManager::PopulateBuiltinProfiles() {
        // Canonical order, shared by the launcher (overlay.bat keys 1-9),
        // the legacy C# fallback (ApplyProfile), default_profiles.json and
        // the web studio (src/data/defaultProfiles.ts). Index 0 is the
        // default profile: HDR Dynamic Expand, same as the C# fallback's
        // "(Default)". Do NOT reorder without updating all four.
        // 1. HDR Dynamic Expand (default)
        {
            Profile p;
            p.name = "HDR Dynamic Expand";
            p.description = "Wide-range highlight expansion and micro-contrast";
            p.isBuiltIn = true;
            p.settings.exposure = 0.25f;
            p.settings.contrast = 16.0f;
            p.settings.highlights = 20.0f;
            p.settings.whites = 14.0f;
            p.settings.shadows = 12.0f;
            p.settings.hdrTone = 0.50f;
            p.settings.localTone = 0.30f;
            p.settings.midtonePunch = 0.20f;
            p.settings.sharpenEnabled = true;
            p.settings.sharpenStrength = 0.38f;
            p.settings.clarityEnabled = true;
            p.settings.clarityStrength = 0.30f;
            m_Profiles.push_back(p);
        }

        // 2. Cinema 4K
        {
            Profile p;
            p.name = "Cinema 4K";
            p.description = "Filmic contrast, warm temperature, and subtle vignette";
            p.isBuiltIn = true;
            p.settings.exposure = 0.15f;
            p.settings.contrast = 18.0f;
            p.settings.temperature = 8.0f;
            p.settings.highlights = -10.0f;
            p.settings.shadows = 8.0f;
            p.settings.hdrTone = 0.35f;
            p.settings.localTone = 0.25f;
            p.settings.midtonePunch = 0.15f;
            p.settings.sharpenEnabled = true;
            p.settings.sharpenStrength = 0.28f;
            p.settings.vignetteEnabled = true;
            p.settings.vignetteIntensity = 20.0f;
            m_Profiles.push_back(p);
        }

        // 3. Default Balanced (called "Violence Clarity" in the legacy C#
        // fallback; renamed here and in the launcher for clarity)
        {
            Profile p;
            p.name = "Default Balanced";
            p.description = "Subtle clarity and edge refinement without color distortion";
            p.isBuiltIn = true;
            p.settings.contrast = 6.0f;
            p.settings.vibrance = 10.0f;
            p.settings.localTone = 0.15f;
            p.settings.sharpenEnabled = true;
            p.settings.sharpenStrength = 0.32f;
            p.settings.sharpenThreshold = 0.012f;
            p.settings.debandEnabled = true;
            m_Profiles.push_back(p);
        }

        // 4. Tactical Game
        {
            Profile p;
            p.name = "Tactical Game";
            p.description = "Shadow lift and high-performance edge-adaptive CAS sharpening";
            p.isBuiltIn = true;
            p.settings.contrast = 14.0f;
            p.settings.vibrance = 20.0f;
            p.settings.shadows = 18.0f;
            p.settings.localTone = 0.35f;
            p.settings.textureStrength = 0.15f;
            p.settings.sharpenEnabled = true;
            p.settings.sharpenStrength = 0.52f;
            p.settings.sharpenEdgeSensitivity = 0.80f;
            p.settings.clarityEnabled = true;
            p.settings.clarityStrength = 0.25f;
            m_Profiles.push_back(p);
        }

        // 5. Anime & Cel-Shaded
        {
            Profile p;
            p.name = "Anime & Cel-Shaded";
            p.description = "Vibrant line-art edge clarity and clean color fills";
            p.isBuiltIn = true;
            p.settings.contrast = 12.0f;
            p.settings.saturation = 22.0f;
            p.settings.vibrance = 28.0f;
            p.settings.sharpenEnabled = true;
            p.settings.sharpenStrength = 0.45f;
            p.settings.debandEnabled = true;
            m_Profiles.push_back(p);
        }

        // 6. Night Reading & Eye Care (ported from the web studio preset;
        // values are the native-bridge equivalents of its UI values)
        {
            Profile p;
            p.name = "Night Reading & Eye Care";
            p.description = "Subdued glare, reduced blue-light excitation with warm amber bias, and softened contrast to prevent eye fatigue.";
            p.isBuiltIn = true;
            p.settings.brightness = -12.0f;
            p.settings.contrast = -6.0f;
            p.settings.gamma = 1.1f;
            p.settings.temperature = 38.0f;
            p.settings.tint = 4.0f;
            p.settings.highlights = -25.0f;
            p.settings.whites = -20.0f;
            p.settings.saturation = -10.0f;
            p.settings.sharpenEnabled = true;
            p.settings.sharpenStrength = 0.20f;
            m_Profiles.push_back(p);
        }

        // 7. High Clarity & Micro-Texture (ported from the web studio preset)
        {
            Profile p;
            p.name = "High Clarity & Micro-Texture";
            p.description = "Maximizes mid-tone separation and fine textile/surface relief using local contrast and edge-preserving filters.";
            p.isBuiltIn = true;
            p.settings.contrast = 10.0f;
            p.settings.vibrance = 10.0f;
            p.settings.localTone = 0.20f;
            p.settings.textureStrength = 0.30f;
            p.settings.clarityEnabled = true;
            p.settings.clarityStrength = 0.45f;
            p.settings.clarityRadius = 4.0f;
            p.settings.clarityThreshold = 0.15f;
            p.settings.sharpenEnabled = true;
            p.settings.sharpenStrength = 0.55f;
            p.settings.sharpenRadius = 1.0f;
            p.settings.sharpenEdgeSensitivity = 0.80f;
            m_Profiles.push_back(p);
        }

        // 8. Natural Faithful (Neutral) (ported from the web studio preset)
        {
            Profile p;
            p.name = "Natural Faithful (Neutral)";
            p.description = "Zero color distortion; strictly performs conservative unsharp masking to counteract monitor anti-aliasing blur.";
            p.isBuiltIn = true;
            p.settings.localTone = 0.10f;
            p.settings.skinStructure = 0.15f;
            p.settings.sharpenEnabled = true;
            p.settings.sharpenStrength = 0.25f;
            p.settings.sharpenRadius = 0.8f;
            p.settings.sharpenThreshold = 0.14f;
            p.settings.debandEnabled = true;
            m_Profiles.push_back(p);
        }

        // Index 8 ("Custom Profile" in the launcher) is not a built-in:
        // AddCustomProfile appends a saved custom profile there at runtime.
    }

} // namespace DesktopOverlay
