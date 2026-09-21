// ==============================================================================
// Lightweight Offline Desktop Visual Enhancement Overlay for Windows 11
// Adobe / DaVinci .cube 3D Look-Up Table Parser
// ==============================================================================

#pragma once

#include <string>
#include <vector>
#include <cstdint>

namespace DesktopOverlay {

    struct Lut3DData {
        uint32_t size = 0;                  // Typically 16, 32, 33, or 64
        float domainMin[3] = { 0, 0, 0 };
        float domainMax[3] = { 1, 1, 1 };
        std::vector<float> tableRGBA;       // RGBA 32-bit floats, ready for D3D11 Texture3D
        bool isValid = false;
    };

    class CubeLutParser {
    public:
        static Lut3DData LoadFromFile(const std::wstring& filePath);
        static Lut3DData ParseFromString(const std::string& cubeContent);

        // Generate synthetic reference LUTs without files
        static Lut3DData GenerateTealOrange(uint32_t size = 32);
        static Lut3DData GenerateGoldenHour(uint32_t size = 32);
        static Lut3DData GenerateBleachBypass(uint32_t size = 32);
    };

} // namespace DesktopOverlay
