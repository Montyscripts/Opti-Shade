// ==============================================================================
// Lightweight Offline Desktop Visual Enhancement Overlay for Windows 11
// Core Data Types & Structs
// ==============================================================================

#pragma once

#include <windows.h>
#include <d3d11.h>
#include <dxgi1_2.h>
#include <directxmath.h>
#include <string>
#include <vector>
#include <memory>

namespace DesktopOverlay {

    using namespace DirectX;

    enum class ProcessingMode {
        LowLatency, // 1 fused pass, minimal latency
        Balanced,   // Color + CAS Adaptive Sharpen
        Quality     // Full pipeline: Color + Clarity + CAS + Deband/Grain
    };

    enum class CaptureBackend {
        DesktopDuplication,    // Low-overhead IDXGIOutputDuplication
        WindowsGraphicsCapture // Modern WinRT Windows.Graphics.Capture
    };

    enum class CaptureTargetType {
        EntireDesktop,
        SpecificMonitor,
        SpecificWindow
    };

    // 16-byte aligned constant buffer for ColorGradingPS.hlsl
    __declspec(align(16)) struct CBColorEnhance {
        float exposure;          // EV (-4.0 to +4.0)
        float brightness;        // -1.0 to +1.0
        float contrast;          // -1.0 to +1.0
        float gamma;             // 0.2 to 3.0 (1.0 default)

        float saturation;        // -1.0 to +1.0
        float vibrance;          // -1.0 to +1.0
        float hueAngle;          // Radians (-PI to +PI)
        float temperature;       // -1.0 (cool) to +1.0 (warm)

        float tint;              // -1.0 (green) to +1.0 (magenta)
        float highlights;        // -1.0 to +1.0
        float shadows;           // -1.0 to +1.0
        float blacks;            // -1.0 to +1.0

        float whites;            // -1.0 to +1.0
        float reservedLut0;      // was lutStrength: the 3D LUT feature was
        uint32_t reservedLut1;   // removed (never wired: no shader bind, no
                                 // upload caller). Kept as padding so this
                                 // struct stays 96 bytes and keeps the exact
                                 // register layout the HLSL cbuffer expects.
        uint32_t debandEnabled;  // 0 or 1

        float vignetteIntensity; // 0.0 to 1.0
        float filmGrainIntensity;// 0.0 to 1.0
        XMFLOAT2 resolution;     // (width, height)

        uint32_t sourceIsLinear; // 1 if the captured frame is linear-light scRGB
                                  // (HDR/Advanced Color desktop, R16G16B16A16_FLOAT),
                                  // requiring an OETF pass before it can be written
                                  // into the 8-bit sRGB pipeline. 0 for normal SDR.
        float    dehaze;         // 0.0 to 1.0  (section 6)
        float    midtonePunch;   // 0.0 to 1.0  (section 6)
        float    padding2;

        float    intensity;      // 0.0 to 1.0 master blend (1.0 = full effect)
        float    hdrTone;        // 0.0 to 1.0 filmic HDR-style tone curve
        float    skinWarmth;     // -1.0 to +1.0, skin tones only
        float    padding3;       // pad struct to 112 bytes (7 x 16-byte registers)
    };

    // 16-byte aligned constant buffer for AdaptiveSharpenPS.hlsl
    __declspec(align(16)) struct CBSharpen {
        float sharpenStrength;       // 0.0 to 1.0
        float sharpenRadius;         // Sample radius multiplier
        float sharpenThreshold;      // Minimum gradient threshold
        float sharpenEdgeSensitivity;// Clamping for anti-ringing

        XMFLOAT2 pixelSize;          // 1.0 / Resolution
        XMFLOAT2 padding;
    };

    // 16-byte aligned constant buffer for ClarityPS.hlsl
    __declspec(align(16)) struct CBClarity {
        float clarityStrength;       // 0.0 to 1.0
        float clarityRadius;         // Radius
        float clarityThreshold;      // Edge threshold
        float textureStrength;       // -1.0 (smooth) to +1.0 (texture), 0 = off

        float localTone;             // 0.0 to 1.0 local tone mapping
        float skinStructure;         // 0.0 to 1.0 skin-weighted detail boost
        float skinSmoothness;        // 0.0 to 1.0 skin-weighted smoothing
        float padding;               // pad struct to 32 bytes
    };

    struct EffectSettings {
        // Master
        float intensity = 1.0f;      // 0..1 (1 = full effect, 0 = original)

        // Color & Tone
        float exposure = 0.0f;
        float brightness = 0.0f;
        float contrast = 0.0f;
        float gamma = 1.0f;
        float saturation = 0.0f;
        float vibrance = 0.0f;
        float hue = 0.0f;
        float temperature = 0.0f;
        float tint = 0.0f;
        float highlights = 0.0f;
        float shadows = 0.0f;
        float blacks = 0.0f;
        float whites = 0.0f;

        // Sharpening
        bool  sharpenEnabled = true;
        float sharpenStrength = 0.35f;
        float sharpenRadius = 1.0f;
        float sharpenThreshold = 0.015f;
        float sharpenEdgeSensitivity = 0.70f;

        // Clarity
        bool  clarityEnabled = false;
        float clarityStrength = 0.25f;
        float clarityRadius = 3.0f;
        float clarityThreshold = 0.02f;

        // Texture & Detail (section 6)
        float textureStrength = 0.0f;   // -1..+1
        float dehaze = 0.0f;            // 0..1
        float midtonePunch = 0.0f;      // 0..1

        // Neural-style Tone & Skin (shader-based local enhancement)
        float localTone = 0.0f;         // 0..1 local tone mapping (Clarity pass)
        float hdrTone = 0.0f;           // 0..1 filmic HDR-style curve (Color pass)
        float skinStructure = 0.0f;     // 0..1 skin-weighted detail (Clarity pass)
        float skinSmoothness = 0.0f;    // 0..1 skin-weighted smoothing (Clarity pass)
        float skinWarmth = 0.0f;        // -1..+1 skin-only warmth (Color pass)

        // Atmospheric
        // NOTE: bloom was a preview-only effect and the preview is gone;
        // the panel has no bloom control (removed Dec 22, 2026). These
        // two fields are kept only so old profile files round-trip — no
        // shader consumes them and nothing in the UI exposes them.
        bool  bloomEnabled = false;
        float bloomIntensity = 0.0f;
        bool  vignetteEnabled = false;
        float vignetteIntensity = 0.0f;
        bool  debandEnabled = true;
        bool  grainEnabled = false;
        float grainIntensity = 0.0f;

        // Exact-value equality: used by ShaderPipeline to skip constant
        // buffer re-uploads when nothing changed since the last frame.
        // (Inputs are clamped finite on ingest, so NaN can never sneak in
        // and defeat the comparison.)
        bool operator==(const EffectSettings& o) const {
            return intensity == o.intensity &&
                   exposure == o.exposure && brightness == o.brightness &&
                   contrast == o.contrast && gamma == o.gamma &&
                   saturation == o.saturation && vibrance == o.vibrance &&
                   hue == o.hue && temperature == o.temperature &&
                   tint == o.tint && highlights == o.highlights &&
                   shadows == o.shadows && blacks == o.blacks &&
                   whites == o.whites &&
                   sharpenEnabled == o.sharpenEnabled &&
                   sharpenStrength == o.sharpenStrength &&
                   sharpenRadius == o.sharpenRadius &&
                   sharpenThreshold == o.sharpenThreshold &&
                   sharpenEdgeSensitivity == o.sharpenEdgeSensitivity &&
                   clarityEnabled == o.clarityEnabled &&
                   clarityStrength == o.clarityStrength &&
                   clarityRadius == o.clarityRadius &&
                   clarityThreshold == o.clarityThreshold &&
                   textureStrength == o.textureStrength &&
                   dehaze == o.dehaze && midtonePunch == o.midtonePunch &&
                   localTone == o.localTone && hdrTone == o.hdrTone &&
                   skinStructure == o.skinStructure &&
                   skinSmoothness == o.skinSmoothness &&
                   skinWarmth == o.skinWarmth &&
                   bloomEnabled == o.bloomEnabled &&
                   bloomIntensity == o.bloomIntensity &&
                   vignetteEnabled == o.vignetteEnabled &&
                   vignetteIntensity == o.vignetteIntensity &&
                   debandEnabled == o.debandEnabled &&
                   grainEnabled == o.grainEnabled &&
                   grainIntensity == o.grainIntensity;
        }
        bool operator!=(const EffectSettings& o) const { return !(*this == o); }
    };

    struct PerformanceMetrics {
        double captureTimeMs = 0.0;
        double colorProcessingTimeMs = 0.0;
        double clarityProcessingTimeMs = 0.0;
        double sharpenProcessingTimeMs = 0.0;
        double presentationTimeMs = 0.0;
        double totalGpuFrameTimeMs = 0.0;
        double totalCpuFrameTimeMs = 0.0;
        double endToEndLatencyMs = 0.0;
        float  currentFps = 0.0f;
        size_t vramUsageBytes = 0;
        uint32_t frameWidth = 0;
        uint32_t frameHeight = 0;
    };

} // namespace DesktopOverlay
