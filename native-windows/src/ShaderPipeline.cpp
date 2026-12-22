// ==============================================================================
// Lightweight Offline Desktop Visual Enhancement Overlay for Windows 11
// Modular Shader Execution Graph Implementation
//
// FIX: the pixel shaders were never created, so every pass bound a NULL pixel
// shader and the overlay presented an empty surface. They are now compiled at
// startup from the embedded HLSL below, or from shaders\*.hlsl next to the exe
// when those files exist (handy for tweaking without a rebuild).
// ==============================================================================

#include "../include/ShaderPipeline.h"
#include <d3dcompiler.h>
#include <string>
#include <cstring>
#include <cmath>

#pragma comment(lib, "d3dcompiler.lib")

namespace DesktopOverlay {

    static inline float OsClamp(float v, float lo, float hi) { return v < lo ? lo : (v > hi ? hi : v); }

    // Embedded full-screen triangle vertex shader (no vertex buffer required).
    // g_SrcRotation rotates UVs so an unrotated landscape capture maps correctly
    // onto a portrait (or otherwise rotated) backbuffer without sideways stretch.
    // 0 = identity, 1 = 90° CW, 2 = 180°, 3 = 270° CW (90° CCW).
    static const char* g_FullscreenVSSource = R"HLSL(
        cbuffer CB_Frame : register(b0)
        {
            uint   g_SrcRotation;
            uint3  g_FramePad;
        };
        struct VS_Output {
            float4 Pos : SV_POSITION;
            float2 UV  : TEXCOORD0;
        };
        float2 RotateUV(float2 uv, uint rot) {
            if (rot == 1) return float2(uv.y, 1.0 - uv.x);       // 90 CW
            if (rot == 2) return float2(1.0 - uv.x, 1.0 - uv.y); // 180
            if (rot == 3) return float2(1.0 - uv.y, uv.x);       // 270 CW
            return uv;
        }
        VS_Output main(uint id : SV_VertexID) {
            VS_Output output;
            float2 uv = float2((id << 1) & 2, id & 2);
            output.Pos = float4(uv * float2(2.0, -2.0) + float2(-1.0, 1.0), 0.0, 1.0);
            output.UV = RotateUV(uv, g_SrcRotation);
            return output;
        }
    )HLSL";

    // --- Shared declarations (mirror of shaders/Common.hlsli) ------------------
    static const char* g_CommonHLSL = R"HLSL(
cbuffer CB_ColorEnhance : register(b0)
{
    float g_Exposure;
    float g_Brightness;
    float g_Contrast;
    float g_Gamma;

    float g_Saturation;
    float g_Vibrance;
    float g_HueAngle;
    float g_Temperature;

    float g_Tint;
    float g_Highlights;
    float g_Shadows;
    float g_Blacks;

    float g_Whites;
    float g_ReservedLut0;
    uint  g_ReservedLut1;
    uint  g_DebandEnabled;

    float g_VignetteIntensity;
    float g_FilmGrainIntensity;
    float2 g_Resolution;

    uint  g_SourceIsLinear;
    float g_Dehaze;
    float g_MidtonePunch;
    float g_PaddingColorEnhance;

    float g_Intensity;
    float g_HdrTone;
    float g_SkinWarmth;
    float g_PaddingColorEnhance2;
};

cbuffer CB_Sharpen : register(b1)
{
    float g_SharpenStrength;
    float g_SharpenRadius;
    float g_SharpenThreshold;
    float g_SharpenEdgeSensitivity;

    float2 g_PixelSize;
    float2 g_PaddingSharpen;
};

cbuffer CB_Clarity : register(b2)
{
    float g_ClarityStrength;
    float g_ClarityRadius;
    float g_ClarityThreshold;
    float g_Texture;

    float g_LocalTone;
    float g_SkinStructure;
    float g_SkinSmoothness;
    float g_PaddingClarity;
};

struct VS_Output
{
    float4 Pos : SV_POSITION;
    float2 UV  : TEXCOORD0;
};

static const float3 LumaWeights = float3(0.2126f, 0.7152f, 0.0722f);

float GetLuminance(float3 color)
{
    return dot(color, LumaWeights);
}

float3 RGBtoHSV(float3 c)
{
    float4 K = float4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
    float4 p = lerp(float4(c.bg, K.wz), float4(c.gb, K.xy), step(c.b, c.g));
    float4 q = lerp(float4(p.xyw, c.r), float4(c.r, p.yzx), step(p.x, c.r));

    float d = q.x - min(q.w, q.y);
    float e = 1.0e-10;
    return float3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);
}

float3 HSVtoRGB(float3 c)
{
    float4 K = float4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
    float3 p = abs(frac(c.xxx + K.xyz) * 6.0 - K.www);
    return c.z * lerp(K.xxx, saturate(p - K.xxx), c.y);
}

// Converts linear-light scRGB (as delivered by Desktop Duplication when the
// desktop is HDR/Advanced Color, DXGI_FORMAT_R16G16B16A16_FLOAT) into the
// gamma-encoded sRGB space every downstream pass and the 8-bit back buffer
// expect. Standard IEC 61966-2-1 OETF, applied per channel. Must stay
// identical to LinearToSRGB in shaders/Common.hlsli.
float3 LinearToSRGB(float3 c)
{
    c = max(c, float3(0.0, 0.0, 0.0));
    float3 lo = c * 12.92;
    float3 hi = 1.055 * pow(c, 1.0 / 2.4) - 0.055;
    return lerp(hi, lo, step(c, 0.0031308));
}

// Soft skin-tone mask (Kovac-style rules, smoothed): ~1 on skin-coloured
// pixels, ~0 elsewhere. Must stay identical to SkinMask in
// shaders/Common.hlsli.
float SkinMask(float3 c)
{
    float mx = max(c.r, max(c.g, c.b));
    float mn = min(c.r, min(c.g, c.b));
    float m1 = smoothstep(0.30, 0.45, c.r);
    float m2 = smoothstep(0.02, 0.10, c.r - c.g);
    float m3 = smoothstep(0.00, 0.06, c.g - c.b);
    float m4 = 1.0 - smoothstep(0.35, 0.60, mx - mn);
    float m5 = smoothstep(0.08, 0.20, mx);
    return saturate(m1 * m2 * m3 * m4 * m5);
}

// Filmic HDR-style tone curve: identity in the shadows, a gentle midtone
// bend, and a soft shoulder so highlights roll off instead of clipping.
// Must stay identical to FilmicTone in shaders/Common.hlsli.
float3 FilmicTone(float3 c)
{
    float3 x = saturate(c);
    return x * (1.0 + 0.25 * x) / (1.0 + 0.45 * x);
}

float TriDither(float2 uv)
{
    float d = frac(sin(dot(uv, float2(12.9898, 78.233))) * 43758.5453);
    float d2 = frac(sin(dot(uv + 0.1, float2(12.9898, 78.233))) * 43758.5453);
    return (d + d2 - 1.0) / 255.0;
}

Texture2D<float4> g_SourceTexture : register(t0);
SamplerState      g_LinearSampler : register(s0);
SamplerState      g_PointSampler  : register(s1);
)HLSL";

    // --- Pass 1: colour grading, tone curves, vignette, deband, grain ----------
    static const char* g_ColorGradingPSSource = R"HLSL(
float4 main(VS_Output input) : SV_TARGET
{
    float2 uv = input.UV;
    float4 srcColor = g_SourceTexture.Sample(g_LinearSampler, uv);
    float3 color = srcColor.rgb;

    // HDR/Advanced Color desktops hand us linear-light scRGB. Everything
    // below (and the 8-bit sRGB back buffer this eventually lands in)
    // assumes gamma-encoded input, so convert once, up front.
    if (g_SourceIsLinear != 0)
    {
        color = LinearToSRGB(color);
    }

    // Kept for the master Intensity blend at the end of the pass.
    float3 origColor = color;

    if (abs(g_Exposure) > 0.001)
    {
        color *= exp2(g_Exposure);
    }

    if (abs(g_Brightness) > 0.001)
    {
        color += g_Brightness;
    }
    if (abs(g_Contrast) > 0.001)
    {
        float contrastFactor = (g_Contrast > 0.0) ? (1.0 + g_Contrast * 1.5) : (1.0 + g_Contrast * 0.7);
        color = (color - 0.5) * contrastFactor + 0.5;
    }

    if (abs(g_Temperature) > 0.001 || abs(g_Tint) > 0.001)
    {
        float3 balance = float3(
            1.0 + g_Temperature * 0.18 + g_Tint * 0.08,
            1.0 - g_Tint * 0.16,
            1.0 - g_Temperature * 0.18 + g_Tint * 0.08
        );
        color *= balance;
    }

    float luma = GetLuminance(color);
    if (abs(g_Highlights) > 0.001 || abs(g_Shadows) > 0.001 || abs(g_Blacks) > 0.001 || abs(g_Whites) > 0.001)
    {
        float highlightMask = smoothstep(0.4, 1.0, luma);
        color += color * (g_Highlights * 0.4 * highlightMask);

        float shadowMask = 1.0 - smoothstep(0.0, 0.6, luma);
        color += (1.0 - color) * (g_Shadows * 0.35 * shadowMask);

        float whiteMask = smoothstep(0.7, 1.0, luma);
        color += g_Whites * 0.25 * whiteMask;

        float blackMask = 1.0 - smoothstep(0.0, 0.3, luma);
        color += g_Blacks * 0.2 * blackMask;
    }

    color = max(color, float3(0.0, 0.0, 0.0));

    if (abs(g_Gamma - 1.0) > 0.01)
    {
        color = pow(max(color, 1e-5), float3(1.0 / g_Gamma, 1.0 / g_Gamma, 1.0 / g_Gamma));
    }

    if (abs(g_HueAngle) > 0.01)
    {
        float3 hsv = RGBtoHSV(color);
        hsv.x = frac(hsv.x + (g_HueAngle / 6.2831853));
        color = HSVtoRGB(hsv);
    }

    if (abs(g_Saturation) > 0.001 || abs(g_Vibrance) > 0.001)
    {
        float currentLuma = GetLuminance(color);
        float satFactor = 1.0 + g_Saturation;
        color = lerp(float3(currentLuma, currentLuma, currentLuma), color, satFactor);

        if (abs(g_Vibrance) > 0.001)
        {
            float maxChan = max(color.r, max(color.g, color.b));
            float minChan = min(color.r, min(color.g, color.b));
            float sat = (maxChan - minChan) / (maxChan + 1e-5);
            float vibFactor = 1.0 + g_Vibrance * (1.0 - sat * 0.7);
            color = lerp(float3(currentLuma, currentLuma, currentLuma), color, vibFactor);
        }
    }

    if (g_Dehaze > 0.001)
    {
        float dhDark = min(color.r, min(color.g, color.b));
        float dhVeil = saturate(dhDark * g_Dehaze * 0.4);
        color = (color - dhVeil) / max(1.0 - dhVeil, 0.05);
        float dhLuma = GetLuminance(color);
        color = lerp(float3(dhLuma, dhLuma, dhLuma), color, 1.0 + g_Dehaze * 0.15);
    }

    if (g_MidtonePunch > 0.001)
    {
        float3 mpBase = saturate(color);
        float3 mpCurve = mpBase * mpBase * (3.0 - 2.0 * mpBase);
        color = lerp(color, mpCurve, g_MidtonePunch * 0.8);
    }

    // HDR Tone: filmic curve with a soft highlight shoulder — the
    // "HDR-style" reshaping of light without any HDR metadata involved.
    if (g_HdrTone > 0.001)
    {
        color = lerp(color, FilmicTone(color), g_HdrTone);
    }

    // Skin Warmth: warm (or cool) only the pixels that look like skin.
    if (abs(g_SkinWarmth) > 0.001)
    {
        float skin = SkinMask(saturate(color));
        float3 warm = color * float3(1.0 + g_SkinWarmth * 0.12, 1.0, 1.0 - g_SkinWarmth * 0.10);
        color = lerp(color, warm, skin);
    }

    if (g_VignetteIntensity > 0.01)
    {
        float2 dist = (uv - 0.5) * float2(g_Resolution.x / max(g_Resolution.y, 1.0), 1.0);
        float d = length(dist);
        float vig = smoothstep(0.8, 0.2, d * g_VignetteIntensity);
        color *= lerp(1.0, vig, g_VignetteIntensity);
    }

    if (g_DebandEnabled != 0)
    {
        float dither = TriDither(uv * g_Resolution);
        color += dither;
    }

    if (g_FilmGrainIntensity > 0.01)
    {
        float noise = frac(sin(dot(uv * g_Resolution, float2(12.9898, 78.233))) * 43758.5453);
        color += (noise - 0.5) * (g_FilmGrainIntensity * 0.08);
    }

    // Master Intensity: blend the whole graded result back toward the
    // untouched source. (In multi-pass mode the clarity/sharpen strengths
    // are pre-scaled by the same factor on upload, so this stays a true
    // master control across the whole pipeline.)
    if (g_Intensity < 0.999)
    {
        color = lerp(origColor, color, g_Intensity);
    }

    return float4(saturate(color), 1.0);
}
)HLSL";

    // --- Pass: contrast adaptive sharpening (anti-ringing) ---------------------
    static const char* g_AdaptiveSharpenPSSource = R"HLSL(
float4 main(VS_Output input) : SV_TARGET
{
    float2 uv = input.UV;
    float2 texStep = g_PixelSize * g_SharpenRadius;

    float3 a = g_SourceTexture.Sample(g_PointSampler, uv + float2( 0.0, -texStep.y)).rgb;
    float3 b = g_SourceTexture.Sample(g_PointSampler, uv + float2(-texStep.x,  0.0)).rgb;
    float3 e = g_SourceTexture.Sample(g_PointSampler, uv).rgb;
    float3 c = g_SourceTexture.Sample(g_PointSampler, uv + float2( texStep.x,  0.0)).rgb;
    float3 d = g_SourceTexture.Sample(g_PointSampler, uv + float2( 0.0,  texStep.y)).rgb;

    float3 minColor = min(min(a, b), min(c, min(d, e)));
    float3 maxColor = max(max(a, b), max(c, max(d, e)));

    float3 contrast = maxColor - minColor;
    float lumaContrast = GetLuminance(contrast);
    if (lumaContrast < (g_SharpenThreshold * 0.05))
    {
        return float4(e, 1.0);
    }

    float3 amp = saturate(min(minColor, 1.0 - maxColor) / (maxColor + 1e-5));
    float3 w = -sqrt(amp) * (g_SharpenStrength * 0.25);

    float3 filtered = (a * w + b * w + c * w + d * w + e) / (4.0 * w + 1.0);

    float3 clampMin = lerp(minColor, e, 1.0 - g_SharpenEdgeSensitivity);
    float3 clampMax = lerp(maxColor, e, 1.0 - g_SharpenEdgeSensitivity);
    filtered = clamp(filtered, clampMin, clampMax);

    return float4(saturate(filtered), 1.0);
}
)HLSL";

    // --- Pass: clarity / local contrast ---------------------------------------
    static const char* g_ClarityPSSource = R"HLSL(
float4 main(VS_Output input) : SV_TARGET
{
    float2 uv = input.UV;
    float4 centerSample = g_SourceTexture.Sample(g_LinearSampler, uv);
    float3 center = centerSample.rgb;

    if (g_ClarityStrength < 0.001 && abs(g_Texture) < 0.001 &&
        g_LocalTone < 0.001 && g_SkinStructure < 0.001 && g_SkinSmoothness < 0.001)
    {
        return centerSample;
    }

    // Texture: fine-scale (1px) detail, boosted away from hard edges when
    // positive, smoothed when negative.
    float3 texOut = center;
    if (abs(g_Texture) > 0.001)
    {
        float3 fineMean = (g_SourceTexture.Sample(g_LinearSampler, uv + float2(g_PixelSize.x, 0.0)).rgb
                         + g_SourceTexture.Sample(g_LinearSampler, uv - float2(g_PixelSize.x, 0.0)).rgb
                         + g_SourceTexture.Sample(g_LinearSampler, uv + float2(0.0, g_PixelSize.y)).rgb
                         + g_SourceTexture.Sample(g_LinearSampler, uv - float2(0.0, g_PixelSize.y)).rgb) * 0.25;
        float3 fineDetail = center - fineMean;
        if (g_Texture > 0.0)
        {
            float edgeMask = 1.0 - saturate(GetLuminance(abs(fineDetail)) * 6.0);
            texOut = center + fineDetail * (g_Texture * 2.5 * edgeMask);
        }
        else
        {
            texOut = center - fineDetail * saturate(-g_Texture);
        }
    }

    // The bilateral blur below feeds four controls: clarity, local tone,
    // skin structure and skin smoothness. Skip it only when none are on.
    const bool needBlur = g_ClarityStrength > 0.001 || g_LocalTone > 0.001 ||
                          g_SkinStructure > 0.001 || g_SkinSmoothness > 0.001;
    if (!needBlur)
    {
        return float4(saturate(texOut), 1.0);
    }

    float2 r = g_PixelSize * g_ClarityRadius * 2.0;

    float3 blur = float3(0.0, 0.0, 0.0);
    float totalWeight = 0.0;

    [unroll]
    for (int y = -1; y <= 1; y++)
    {
        [unroll]
        for (int x = -1; x <= 1; x++)
        {
            float2 offset = float2(x, y) * r;
            float3 s = g_SourceTexture.Sample(g_LinearSampler, uv + offset).rgb;

            float lumaDiff = abs(GetLuminance(s) - GetLuminance(center));
            float rangeWeight = exp(-lumaDiff * lumaDiff / (g_ClarityThreshold * 0.05 + 1e-4));

            float spatialWeight = 1.0 / (1.0 + dot(float2(x, y), float2(x, y)));
            float w = spatialWeight * rangeWeight;

            blur += s * w;
            totalWeight += w;
        }
    }

    blur /= max(totalWeight, 1e-4);

    float3 base = texOut;

    // Local Tone: pull each neighbourhood's brightness toward mid-grey —
    // dark areas lift (shadow detail appears), bright areas settle
    // (highlights stop clipping). Driven by the local average luminance.
    float toneScale = 1.0;
    if (g_LocalTone > 0.001)
    {
        float localLuma = GetLuminance(blur);
        float toneRatio = pow(0.32 / max(localLuma, 0.03), 0.45);
        toneScale = lerp(1.0, clamp(toneRatio, 0.55, 2.2), g_LocalTone * 0.85);
        base *= toneScale;
    }

    float3 detail = center - blur;
    float3 enhanced = base;
    if (g_ClarityStrength > 0.001)
    {
        enhanced += detail * (g_ClarityStrength * 1.8);
    }

    // Skin & Faces: same detail term, but weighted to skin tones so faces
    // gain structure (cheekbones, jaw) without sharpening the whole frame;
    // smoothness blends skin toward the edge-preserving blur instead —
    // the classic beautify move, kept off hard edges by the bilateral blur.
    if (g_SkinStructure > 0.001 || g_SkinSmoothness > 0.001)
    {
        float skin = SkinMask(center);
        if (g_SkinStructure > 0.001)
        {
            enhanced += detail * (g_SkinStructure * 2.2) * skin;
        }
        if (g_SkinSmoothness > 0.001)
        {
            enhanced = lerp(enhanced, blur * toneScale, g_SkinSmoothness * 0.75 * skin);
        }
    }

    return float4(saturate(enhanced), 1.0);
}
)HLSL";

    namespace {

        std::wstring GetShaderDirectory() {
            wchar_t path[MAX_PATH] = {};
            DWORD len = GetModuleFileNameW(nullptr, path, MAX_PATH);
            if (len == 0 || len >= MAX_PATH) return std::wstring();

            std::wstring full(path, len);
            const size_t slash = full.find_last_of(L"\\/");
            if (slash == std::wstring::npos) return std::wstring();

            return full.substr(0, slash + 1) + L"shaders\\";
        }

        bool FileExists(const std::wstring& path) {
            const DWORD attr = GetFileAttributesW(path.c_str());
            return attr != INVALID_FILE_ATTRIBUTES && !(attr & FILE_ATTRIBUTE_DIRECTORY);
        }

    } // anonymous namespace

    ShaderPipeline::ShaderPipeline() {}

    ShaderPipeline::~ShaderPipeline() {
        Shutdown();
    }

    bool ShaderPipeline::Initialize(ID3D11Device* device, ID3D11DeviceContext* context) {
        m_Device = device;
        m_Context = context;

        if (!CreateConstantBuffers()) return false;
        if (!CreateSamplers()) return false;
        if (!CompileShaders()) return false;

        return true;
    }

    void ShaderPipeline::Shutdown() {
        m_FullscreenVS.Reset();
        m_ColorGradingPS.Reset();
        m_AdaptiveSharpenPS.Reset();
        m_ClarityPS.Reset();

        m_CBColorEnhance.Reset();
        m_CBSharpen.Reset();
        m_CBClarity.Reset();
        m_CBFrame.Reset();

        m_LinearSampler.Reset();
        m_PointSampler.Reset();

        m_HaveLastUpload = false;
        m_LastRotation = 0xFFFFFFFFu;
    }

    bool ShaderPipeline::CreateConstantBuffers() {
        D3D11_BUFFER_DESC desc = {};
        desc.Usage = D3D11_USAGE_DYNAMIC;
        desc.BindFlags = D3D11_BIND_CONSTANT_BUFFER;
        desc.CPUAccessFlags = D3D11_CPU_ACCESS_WRITE;

        desc.ByteWidth = sizeof(CBColorEnhance);
        HRESULT hr = m_Device->CreateBuffer(&desc, nullptr, &m_CBColorEnhance);
        if (FAILED(hr)) return false;

        desc.ByteWidth = sizeof(CBSharpen);
        hr = m_Device->CreateBuffer(&desc, nullptr, &m_CBSharpen);
        if (FAILED(hr)) return false;

        desc.ByteWidth = sizeof(CBClarity);
        hr = m_Device->CreateBuffer(&desc, nullptr, &m_CBClarity);
        if (FAILED(hr)) return false;

        // VS frame CB: rotation + padding (16-byte aligned)
        struct CBFrame { UINT rotation; UINT pad[3]; };
        desc.ByteWidth = sizeof(CBFrame);
        hr = m_Device->CreateBuffer(&desc, nullptr, &m_CBFrame);
        if (FAILED(hr)) return false;

        return true;
    }

    bool ShaderPipeline::CreateSamplers() {
        D3D11_SAMPLER_DESC desc = {};
        desc.AddressU = D3D11_TEXTURE_ADDRESS_CLAMP;
        desc.AddressV = D3D11_TEXTURE_ADDRESS_CLAMP;
        desc.AddressW = D3D11_TEXTURE_ADDRESS_CLAMP;

        desc.Filter = D3D11_FILTER_MIN_MAG_MIP_LINEAR;
        HRESULT hr = m_Device->CreateSamplerState(&desc, &m_LinearSampler);
        if (FAILED(hr)) return false;

        desc.Filter = D3D11_FILTER_MIN_MAG_MIP_POINT;
        hr = m_Device->CreateSamplerState(&desc, &m_PointSampler);
        return SUCCEEDED(hr);
    }

    bool ShaderPipeline::CompileShaders() {
        const UINT flags = D3DCOMPILE_OPTIMIZATION_LEVEL3 | D3DCOMPILE_ENABLE_STRICTNESS;

        // ---- Vertex shader ------------------------------------------------
        ComPtr<ID3DBlob> vsBlob;
        ComPtr<ID3DBlob> errorBlob;

        HRESULT hr = D3DCompile(
            g_FullscreenVSSource, strlen(g_FullscreenVSSource),
            "OptiShadeFullscreenVS", nullptr, nullptr, "main", "vs_5_0",
            flags, 0, &vsBlob, &errorBlob
        );
        if (FAILED(hr)) return false;

        hr = m_Device->CreateVertexShader(vsBlob->GetBufferPointer(), vsBlob->GetBufferSize(), nullptr, &m_FullscreenVS);
        if (FAILED(hr)) return false;

        // ---- Pixel shaders -------------------------------------------------
        const std::wstring shaderDir = GetShaderDirectory();

        struct PassDef {
            const char*  name;
            const char*  embeddedBody;
            const wchar_t* fileName;
            ComPtr<ID3D11PixelShader>* target;
        };

        PassDef passes[] = {
            { "ColorGradingPS",    g_ColorGradingPSSource,    L"ColorGradingPS.hlsl",    &m_ColorGradingPS },
            { "AdaptiveSharpenPS", g_AdaptiveSharpenPSSource, L"AdaptiveSharpenPS.hlsl", &m_AdaptiveSharpenPS },
            { "ClarityPS",         g_ClarityPSSource,         L"ClarityPS.hlsl",         &m_ClarityPS },
        };

        for (const PassDef& pass : passes) {
            ComPtr<ID3DBlob> psBlob;
            ComPtr<ID3DBlob> psError;
            bool compiled = false;

            // 1. Prefer an on-disk shader next to the executable, if present.
            if (!shaderDir.empty()) {
                const std::wstring filePath = shaderDir + pass.fileName;
                if (FileExists(filePath)) {
                    hr = D3DCompileFromFile(
                        filePath.c_str(), nullptr, D3D_COMPILE_STANDARD_FILE_INCLUDE,
                        "main", "ps_5_0", flags, 0, &psBlob, &psError
                    );
                    compiled = SUCCEEDED(hr);
                }
            }

            // 2. Otherwise (or if the file failed to compile) use the embedded copy.
            if (!compiled) {
                psBlob.Reset();
                psError.Reset();

                const std::string source = std::string(g_CommonHLSL) + pass.embeddedBody;
                hr = D3DCompile(
                    source.c_str(), source.size(),
                    pass.name, nullptr, nullptr, "main", "ps_5_0",
                    flags, 0, &psBlob, &psError
                );
                compiled = SUCCEEDED(hr);
            }

            if (!compiled || !psBlob) {
                return false; // without pixel shaders there is nothing to present
            }

            hr = m_Device->CreatePixelShader(
                psBlob->GetBufferPointer(), psBlob->GetBufferSize(), nullptr, pass.target->ReleaseAndGetAddressOf()
            );
            if (FAILED(hr)) return false;
        }

        return true;
    }

    void ShaderPipeline::RenderFullScreenQuad() {
        m_Context->IASetPrimitiveTopology(D3D11_PRIMITIVE_TOPOLOGY_TRIANGLELIST);
        m_Context->IASetInputLayout(nullptr);
        m_Context->VSSetShader(m_FullscreenVS.Get(), nullptr, 0);
        m_Context->Draw(3, 0);
    }

    void ShaderPipeline::Execute(
        ID3D11ShaderResourceView* sourceSRV,
        ID3D11RenderTargetView*   backBufferRTV,
        ID3D11RenderTargetView*   pingRTV,
        ID3D11ShaderResourceView* pingSRV,
        ID3D11RenderTargetView*   pongRTV,
        ID3D11ShaderResourceView* pongSRV,
        const EffectSettings&     settings,
        ProcessingMode            mode,
        uint32_t width,
        uint32_t height,
        uint32_t sourceWidth,
        uint32_t sourceHeight,
        uint32_t rotation,
        bool sourceIsLinear
    ) {
        const float safeWidth  = static_cast<float>(width  ? width  : 1);
        const float safeHeight = static_cast<float>(height ? height : 1);

        // Decide how much to rotate the source UVs so landscape captures fill
        // portrait backbuffers (and vice versa) without sideways stretch.
        const uint32_t srcW = sourceWidth  ? sourceWidth  : width;
        const uint32_t srcH = sourceHeight ? sourceHeight : height;
        const bool srcLandscape  = srcW > srcH;
        const bool destPortrait  = height > width;
        const bool srcPortrait   = srcH > srcW;
        const bool destLandscape = width > height;

        // DXGI_MODE_ROTATION: UNSPECIFIED=0 IDENTITY=1 ROTATE90=2 ROTATE180=3 ROTATE270=4
        UINT uvRotation = 0;
        if (srcLandscape && destPortrait) {
            // Unrotated panel content → portrait desktop
            if (rotation == 4) {          // ROTATE270
                uvRotation = 3;           // 270 CW
            } else {
                uvRotation = 1;           // 90 CW (ROTATE90 or unspecified mismatch)
            }
        } else if (srcPortrait && destLandscape) {
            if (rotation == 4) {
                uvRotation = 1;
            } else {
                uvRotation = 3;
            }
        } else if (rotation == 3) {        // ROTATE180, same orientation
            uvRotation = 2;
        }

        // The VS frame CB only needs a Map when the rotation actually
        // changed; the bind itself is cheap and happens every time.
        auto setVSRotation = [&](UINT rot) {
            if (!m_CBFrame) return;
            if (rot != m_LastRotation) {
                D3D11_MAPPED_SUBRESOURCE mappedFrame = {};
                if (SUCCEEDED(m_Context->Map(m_CBFrame.Get(), 0, D3D11_MAP_WRITE_DISCARD, 0, &mappedFrame))) {
                    UINT* data = static_cast<UINT*>(mappedFrame.pData);
                    data[0] = rot;
                    data[1] = 0;
                    data[2] = 0;
                    data[3] = 0;
                    m_Context->Unmap(m_CBFrame.Get(), 0);
                }
                m_LastRotation = rot;
            }
            ID3D11Buffer* frameCB = m_CBFrame.Get();
            m_Context->VSSetConstantBuffers(0, 1, &frameCB);
        };

        // First pass samples the capture texture (may need UV rotation).
        // Later passes sample dest-sized intermediates — rotation must be 0.
        setVSRotation(uvRotation);

        const bool needsSharpen = settings.sharpenEnabled && (settings.sharpenStrength > 0.01f);
        const bool needsClarity = ((settings.clarityEnabled && settings.clarityStrength > 0.01f) ||
                                   std::fabs(settings.textureStrength) > 0.01f ||
                                   settings.localTone > 0.01f ||
                                   settings.skinStructure > 0.01f ||
                                   settings.skinSmoothness > 0.01f) &&
                                  (mode != ProcessingMode::LowLatency);

        // Uniform-upload cache: the CBs are DYNAMIC/WRITE_DISCARD, so when
        // settings, size, HDR flag and pass shape are all unchanged since
        // the last frame, the GPU already holds the right values and every
        // Map/Unmap below can be skipped (this also covers the "effect
        // bypassed / identity settings" case: after the first identity
        // upload there is nothing new to send). The pass shape is part of
        // the key because a pass that did not run last frame never uploaded
        // its CB — a shape change must re-upload even with identical
        // settings.
        const bool uniformsChanged =
            !m_HaveLastUpload ||
            settings != m_LastSettings ||
            width != m_LastWidth || height != m_LastHeight ||
            sourceIsLinear != m_LastSourceIsLinear ||
            needsSharpen != m_LastNeedsSharpen ||
            needsClarity != m_LastNeedsClarity;

        if (uniformsChanged) {
            D3D11_MAPPED_SUBRESOURCE mapped;

            if (SUCCEEDED(m_Context->Map(m_CBColorEnhance.Get(), 0, D3D11_MAP_WRITE_DISCARD, 0, &mapped))) {
                CBColorEnhance* cb = static_cast<CBColorEnhance*>(mapped.pData);
                cb->exposure = settings.exposure;
                cb->brightness = settings.brightness / 100.0f;
                cb->contrast = settings.contrast / 100.0f;
                // Defence in depth (ingest clamps first in ControlChannel):
                // gamma <= 0 would divide by zero / infinity in the shader.
                float safeGamma = settings.gamma;
                if (!(safeGamma > 0.0f)) safeGamma = 1.0f;
                cb->gamma = OsClamp(safeGamma, 0.2f, 3.0f);
                cb->saturation = settings.saturation / 100.0f;
                cb->vibrance = settings.vibrance / 100.0f;
                cb->hueAngle = settings.hue * (3.14159265f / 180.0f);
                cb->temperature = settings.temperature / 100.0f;
                cb->tint = settings.tint / 100.0f;
                cb->highlights = settings.highlights / 100.0f;
                cb->shadows = settings.shadows / 100.0f;
                cb->blacks = settings.blacks / 100.0f;
                cb->whites = settings.whites / 100.0f;
                cb->reservedLut0 = 0.0f;
                cb->reservedLut1 = 0u;
                cb->debandEnabled = settings.debandEnabled ? 1u : 0u;
                cb->vignetteIntensity = settings.vignetteEnabled ? (settings.vignetteIntensity / 100.0f) : 0.0f;
                cb->filmGrainIntensity = settings.grainEnabled ? (settings.grainIntensity / 100.0f) : 0.0f;
                cb->resolution = XMFLOAT2(safeWidth, safeHeight);
                // Written EVERY frame from the live HDR flag: this field
                // used to be left uninitialised, so the linear-to-sRGB
                // conversion fired randomly per frame on HDR desktops.
                cb->sourceIsLinear = sourceIsLinear ? 1u : 0u;
                cb->dehaze = OsClamp(settings.dehaze, 0.0f, 1.0f);
                cb->midtonePunch = OsClamp(settings.midtonePunch, 0.0f, 1.0f);
                cb->padding2 = 0.0f;
                cb->intensity = OsClamp(settings.intensity, 0.0f, 1.0f);
                cb->hdrTone = OsClamp(settings.hdrTone, 0.0f, 1.0f);
                cb->skinWarmth = OsClamp(settings.skinWarmth, -1.0f, 1.0f);
                cb->padding3 = 0.0f;
                m_Context->Unmap(m_CBColorEnhance.Get(), 0);
            }

            // Each constant buffer is mapped ONCE per frame. The old code
            // mapped CBSharpen twice (once with the source texel size, once
            // with the dest texel size); the first map was dead — the colour
            // pass never reads CBSharpen, and every sharpen/clarity pass
            // runs on dest-sized intermediates, so only the dest texel size
            // below is ever consumed.
            // Master Intensity pre-scales the detail-pass strengths so the
            // ColorGrading end-blend and these passes agree: intensity 0
            // means every pass reproduces its input untouched.
            const float master = OsClamp(settings.intensity, 0.0f, 1.0f);

            if (SUCCEEDED(m_Context->Map(m_CBSharpen.Get(), 0, D3D11_MAP_WRITE_DISCARD, 0, &mapped))) {
                CBSharpen* cb = static_cast<CBSharpen*>(mapped.pData);
                cb->sharpenStrength = settings.sharpenStrength * master;
                cb->sharpenRadius = settings.sharpenRadius;
                cb->sharpenThreshold = settings.sharpenThreshold;
                cb->sharpenEdgeSensitivity = settings.sharpenEdgeSensitivity;
                cb->pixelSize = XMFLOAT2(1.0f / safeWidth, 1.0f / safeHeight);
                cb->padding = XMFLOAT2(0.0f, 0.0f);
                m_Context->Unmap(m_CBSharpen.Get(), 0);
            }

            if (SUCCEEDED(m_Context->Map(m_CBClarity.Get(), 0, D3D11_MAP_WRITE_DISCARD, 0, &mapped))) {
                CBClarity* cb = static_cast<CBClarity*>(mapped.pData);
                cb->clarityStrength = (settings.clarityEnabled ? settings.clarityStrength : 0.0f) * master;
                cb->clarityRadius = settings.clarityRadius;
                cb->clarityThreshold = settings.clarityThreshold;
                cb->textureStrength = OsClamp(settings.textureStrength * master, -1.0f, 1.0f);
                cb->localTone = OsClamp(settings.localTone, 0.0f, 1.0f) * master;
                cb->skinStructure = OsClamp(settings.skinStructure, 0.0f, 1.0f) * master;
                cb->skinSmoothness = OsClamp(settings.skinSmoothness, 0.0f, 1.0f) * master;
                cb->padding = 0.0f;
                m_Context->Unmap(m_CBClarity.Get(), 0);
            }

            m_LastSettings = settings;
            m_LastWidth = width;
            m_LastHeight = height;
            m_LastSourceIsLinear = sourceIsLinear;
            m_LastNeedsSharpen = needsSharpen;
            m_LastNeedsClarity = needsClarity;
            m_HaveLastUpload = true;
        }

        ID3D11Buffer* cbs[] = { m_CBColorEnhance.Get(), m_CBSharpen.Get(), m_CBClarity.Get() };
        m_Context->PSSetConstantBuffers(0, 3, cbs);

        ID3D11SamplerState* samplers[] = { m_LinearSampler.Get(), m_PointSampler.Get() };
        m_Context->PSSetSamplers(0, 2, samplers);

        if (!needsSharpen && !needsClarity) {
            // Single direct pass: lowest possible latency
            m_Context->OMSetRenderTargets(1, &backBufferRTV, nullptr);
            m_Context->PSSetShader(m_ColorGradingPS.Get(), nullptr, 0);
            m_Context->PSSetShaderResources(0, 1, &sourceSRV);
            RenderFullScreenQuad();

            ID3D11ShaderResourceView* nullSRV0 = nullptr;
            m_Context->PSSetShaderResources(0, 1, &nullSRV0);
            return;
        }

        // PASS 1: colour grading into ping (rotate UVs if capture is unrotated)
        m_Context->OMSetRenderTargets(1, &pingRTV, nullptr);
        m_Context->PSSetShader(m_ColorGradingPS.Get(), nullptr, 0);
        m_Context->PSSetShaderResources(0, 1, &sourceSRV);
        RenderFullScreenQuad();

        ID3D11RenderTargetView* nullRTV = nullptr;
        m_Context->OMSetRenderTargets(1, &nullRTV, nullptr);

        // Intermediate textures are dest-sized and already oriented — no rotation.
        // (CBSharpen was already uploaded once above with the dest texel size;
        // the old second Map here was the duplicate.)
        setVSRotation(0);

        ID3D11ShaderResourceView* currentInputSRV = pingSRV;

        // PASS 2: clarity into pong, only when a sharpen pass still has to follow
        if (needsClarity && needsSharpen) {
            m_Context->OMSetRenderTargets(1, &pongRTV, nullptr);
            m_Context->PSSetShader(m_ClarityPS.Get(), nullptr, 0);
            m_Context->PSSetShaderResources(0, 1, &pingSRV);
            RenderFullScreenQuad();
            m_Context->OMSetRenderTargets(1, &nullRTV, nullptr);
            currentInputSRV = pongSRV;
        }

        // FINAL PASS straight to the back buffer
        m_Context->OMSetRenderTargets(1, &backBufferRTV, nullptr);
        m_Context->PSSetShader(needsSharpen ? m_AdaptiveSharpenPS.Get() : m_ClarityPS.Get(), nullptr, 0);
        m_Context->PSSetShaderResources(0, 1, &currentInputSRV);
        RenderFullScreenQuad();

        ID3D11ShaderResourceView* nullSRV = nullptr;
        m_Context->PSSetShaderResources(0, 1, &nullSRV);
    }

} // namespace DesktopOverlay
