// ==============================================================================
// Lightweight Offline Desktop Visual Enhancement Overlay for Windows 11
// Profile Management Subsystem (Local JSON Serialization)
// ==============================================================================

#pragma once

#include "Types.h"
#include <string>
#include <vector>

namespace DesktopOverlay {

    struct Profile {
        std::string name;
        std::string description;
        EffectSettings settings;
        bool isBuiltIn = false;
    };

    class ProfileManager {
    public:
        ProfileManager();
        ~ProfileManager();

        bool Initialize(const std::wstring& configFilePath);
        bool SaveToFile(const std::wstring& configFilePath);

        const std::vector<Profile>& GetProfiles() const { return m_Profiles; }
        size_t GetActiveIndex() const { return m_ActiveIndex; }

        void SetActiveIndex(size_t index);
        void NextProfile();
        void PrevProfile();

        const Profile& GetActiveProfile() const;
        void UpdateActiveProfileSettings(const EffectSettings& settings);
        void AddCustomProfile(const Profile& profile);

    private:
        void PopulateBuiltinProfiles();

        std::vector<Profile> m_Profiles;
        size_t m_ActiveIndex = 0;
        std::wstring m_ConfigPath;
    };

} // namespace DesktopOverlay
