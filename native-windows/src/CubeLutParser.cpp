// ==============================================================================
// Lightweight Offline Desktop Visual Enhancement Overlay for Windows 11
// Adobe / DaVinci .cube 3D Look-Up Table Parser Implementation
// ==============================================================================

#include "../include/CubeLutParser.h"
#include <fstream>
#include <sstream>
#include <cmath>
#include <algorithm>

namespace DesktopOverlay {

    Lut3DData CubeLutParser::LoadFromFile(const std::wstring& filePath) {
        std::ifstream file(filePath);
        if (!file.is_open()) return {};

        std::stringstream buffer;
        buffer << file.rdbuf();
        return ParseFromString(buffer.str());
    }

    Lut3DData CubeLutParser::ParseFromString(const std::string& cubeContent) {
        Lut3DData result;
        std::istringstream stream(cubeContent);
        std::string line;

        while (std::getline(stream, line)) {
            // Trim leading whitespace
            line.erase(0, line.find_first_not_of(" \t\r\n"));
            if (line.empty() || line[0] == '#') continue;

            if (line.rfind("LUT_3D_SIZE", 0) == 0) {
                std::istringstream ss(line.substr(11));
                ss >> result.size;
                if (result.size > 0 && result.size <= 128) {
                    result.tableRGBA.reserve(result.size * result.size * result.size * 4);
                }
            } else if (line.rfind("DOMAIN_MIN", 0) == 0) {
                std::istringstream ss(line.substr(10));
                ss >> result.domainMin[0] >> result.domainMin[1] >> result.domainMin[2];
            } else if (line.rfind("DOMAIN_MAX", 0) == 0) {
                std::istringstream ss(line.substr(10));
                ss >> result.domainMax[0] >> result.domainMax[1] >> result.domainMax[2];
            } else if (result.size > 0) {
                // Parse float RGB triplets
                std::istringstream ss(line);
                float r, g, b;
                if (ss >> r >> g >> b) {
                    result.tableRGBA.push_back(r);
                    result.tableRGBA.push_back(g);
                    result.tableRGBA.push_back(b);
                    result.tableRGBA.push_back(1.0f); // Alpha channel
                }
            }
        }

        size_t expectedCount = result.size * result.size * result.size * 4;
        result.isValid = (result.size > 1 && result.tableRGBA.size() == expectedCount);
        return result;
    }

    Lut3DData CubeLutParser::GenerateTealOrange(uint32_t size) {
        Lut3DData lut;
        lut.size = size;
        lut.isValid = true;
        lut.tableRGBA.resize(size * size * size * 4);

        for (uint32_t b = 0; b < size; ++b) {
            for (uint32_t g = 0; g < size; ++g) {
                for (uint32_t r = 0; r < size; ++r) {
                    float rf = static_cast<float>(r) / (size - 1);
                    float gf = static_cast<float>(g) / (size - 1);
                    float bf = static_cast<float>(b) / (size - 1);

                    // Shadows pushed towards teal/cyan, highlights pushed towards warm orange
                    float luma = 0.2126f * rf + 0.7152f * gf + 0.0722f * bf;
                    float shadowWeight = std::max(0.0f, 1.0f - luma * 1.5f);
                    float highlightWeight = std::max(0.0f, luma * 1.4f - 0.2f);

                    float outR = std::clamp(rf + highlightWeight * 0.15f - shadowWeight * 0.10f, 0.0f, 1.0f);
                    float outG = std::clamp(gf + highlightWeight * 0.05f + shadowWeight * 0.08f, 0.0f, 1.0f);
                    float outB = std::clamp(bf - highlightWeight * 0.12f + shadowWeight * 0.20f, 0.0f, 1.0f);

                    size_t idx = (b * size * size + g * size + r) * 4;
                    lut.tableRGBA[idx + 0] = outR;
                    lut.tableRGBA[idx + 1] = outG;
                    lut.tableRGBA[idx + 2] = outB;
                    lut.tableRGBA[idx + 3] = 1.0f;
                }
            }
        }
        return lut;
    }

    Lut3DData CubeLutParser::GenerateGoldenHour(uint32_t size) {
        Lut3DData lut;
        lut.size = size;
        lut.isValid = true;
        lut.tableRGBA.resize(size * size * size * 4);

        for (uint32_t b = 0; b < size; ++b) {
            for (uint32_t g = 0; g < size; ++g) {
                for (uint32_t r = 0; r < size; ++r) {
                    float rf = static_cast<float>(r) / (size - 1);
                    float gf = static_cast<float>(g) / (size - 1);
                    float bf = static_cast<float>(b) / (size - 1);

                    float outR = std::clamp(rf * 1.12f + 0.02f, 0.0f, 1.0f);
                    float outG = std::clamp(gf * 1.05f + 0.01f, 0.0f, 1.0f);
                    float outB = std::clamp(bf * 0.88f, 0.0f, 1.0f);

                    size_t idx = (b * size * size + g * size + r) * 4;
                    lut.tableRGBA[idx + 0] = outR;
                    lut.tableRGBA[idx + 1] = outG;
                    lut.tableRGBA[idx + 2] = outB;
                    lut.tableRGBA[idx + 3] = 1.0f;
                }
            }
        }
        return lut;
    }

    Lut3DData CubeLutParser::GenerateBleachBypass(uint32_t size) {
        Lut3DData lut;
        lut.size = size;
        lut.isValid = true;
        lut.tableRGBA.resize(size * size * size * 4);

        for (uint32_t b = 0; b < size; ++b) {
            for (uint32_t g = 0; g < size; ++g) {
                for (uint32_t r = 0; r < size; ++r) {
                    float rf = static_cast<float>(r) / (size - 1);
                    float gf = static_cast<float>(g) / (size - 1);
                    float bf = static_cast<float>(b) / (size - 1);

                    float luma = 0.2126f * rf + 0.7152f * gf + 0.0722f * bf;
                    // Overlay blending between color and monochrome luma
                    auto blendOverlay = [](float base, float blend) {
                        return (base < 0.5f) ? (2.0f * base * blend) : (1.0f - 2.0f * (1.0f - base) * (1.0f - blend));
                    };

                    float outR = std::clamp(blendOverlay(rf, luma) * 0.6f + rf * 0.4f, 0.0f, 1.0f);
                    float outG = std::clamp(blendOverlay(gf, luma) * 0.6f + gf * 0.4f, 0.0f, 1.0f);
                    float outB = std::clamp(blendOverlay(bf, luma) * 0.6f + bf * 0.4f, 0.0f, 1.0f);

                    size_t idx = (b * size * size + g * size + r) * 4;
                    lut.tableRGBA[idx + 0] = outR;
                    lut.tableRGBA[idx + 1] = outG;
                    lut.tableRGBA[idx + 2] = outB;
                    lut.tableRGBA[idx + 3] = 1.0f;
                }
            }
        }
        return lut;
    }

} // namespace DesktopOverlay
