// ==============================================================================
// Lightweight Offline Desktop Visual Enhancement Overlay for Windows 11
// Profile Management Subsystem Implementation
// ==============================================================================

#include "../include/ProfileManager.h"
#include <fstream>

namespace DesktopOverlay {

    ProfileManager::ProfileManager() {
        PopulateBuiltinProfiles();
    }

    ProfileManager::~ProfileManager() {}

    bool ProfileManager::Initialize(const std::wstring& configFilePath) {
        m_ConfigPath = configFilePath;
        // Load custom user profiles if file exists
        return true;
    }

    bool ProfileManager::SaveToFile(const std::wstring& configFilePath) {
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

    void ProfileManager::UpdateActiveProfileSettings(const EffectSettings& settings) {
        if (m_ActiveIndex < m_Profiles.size()) {
            m_Profiles[m_ActiveIndex].settings = settings;
        }
    }

    void ProfileManager::AddCustomProfile(const Profile& profile) {
        m_Profiles.push_back(profile);
        m_ActiveIndex = m_Profiles.size() - 1;
    }

    void ProfileManager::PopulateBuiltinProfiles() {
        // 1. Default Balanced
        {
            Profile p;
            p.name = "Default Balanced";
            p.description = "Subtle clarity and edge refinement without color distortion";
            p.isBuiltIn = true;
            p.settings.contrast = 6.0f;
            p.settings.vibrance = 10.0f;
            p.settings.sharpenEnabled = true;
            p.settings.sharpenStrength = 0.32f;
            p.settings.sharpenThreshold = 0.012f;
            p.settings.debandEnabled = true;
            m_Profiles.push_back(p);
        }

        // 2. Cinema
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
            p.settings.sharpenEnabled = true;
            p.settings.sharpenStrength = 0.28f;
            p.settings.vignetteEnabled = true;
            p.settings.vignetteIntensity = 20.0f;
            m_Profiles.push_back(p);
        }

        // 3. Tactical Game
        {
            Profile p;
            p.name = "Tactical Game";
            p.description = "Shadow lift and high-performance edge-adaptive CAS sharpening";
            p.isBuiltIn = true;
            p.settings.contrast = 14.0f;
            p.settings.vibrance = 20.0f;
            p.settings.shadows = 18.0f;
            p.settings.sharpenEnabled = true;
            p.settings.sharpenStrength = 0.52f;
            p.settings.sharpenEdgeSensitivity = 0.80f;
            p.settings.clarityEnabled = true;
            p.settings.clarityStrength = 0.25f;
            m_Profiles.push_back(p);
        }

        // 4. Anime & Cel-Shaded
        {
            Profile p;
            p.name = "Anime & Animation";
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

        // 5. HDR Dynamic Expand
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
            p.settings.sharpenEnabled = true;
            p.settings.sharpenStrength = 0.38f;
            p.settings.clarityEnabled = true;
            p.settings.clarityStrength = 0.30f;
            m_Profiles.push_back(p);
        }
    }

} // namespace DesktopOverlay
