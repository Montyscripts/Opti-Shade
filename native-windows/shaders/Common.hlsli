// ==============================================================================
// OptiShade - Direct3D 11 / HLSL Common Header & Constant Buffers
// Keep this in sync with the embedded copies in src/ShaderPipeline.cpp.
// ==============================================================================

#ifndef COMMON_HLSLI
#define COMMON_HLSLI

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
    float g_ReservedLut0; // was g_LutStrength: 3D LUT feature removed (never
    uint  g_ReservedLut1; // wired). Padding only — keeps the 96-byte layout
    uint  g_DebandEnabled; // the C++ CBColorEnhance struct uploads.

    float g_VignetteIntensity;
    float g_FilmGrainIntensity;
    float2 g_Resolution;

    uint  g_SourceIsLinear; // 1 when the captured frame is linear-light scRGB
                             // (HDR/Advanced Color desktop) and needs an OETF
                             // pass before it matches the 8-bit sRGB pipeline.
    float  g_Dehaze;
    float  g_MidtonePunch;
    float  g_PaddingColorEnhance;

    float g_Intensity;       // 0..1 master blend (1 = full effect)
    float g_HdrTone;         // 0..1 filmic HDR-style tone curve strength
    float g_SkinWarmth;      // -1..+1 warmth shift on skin tones only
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

    float g_LocalTone;       // 0..1 local tone mapping strength
    float g_SkinStructure;   // 0..1 skin-weighted detail boost
    float g_SkinSmoothness;  // 0..1 skin-weighted smoothing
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
// expect. Standard IEC 61966-2-1 OETF, applied per channel.
float3 LinearToSRGB(float3 c)
{
    c = max(c, float3(0.0, 0.0, 0.0));
    float3 lo = c * 12.92;
    float3 hi = 1.055 * pow(c, 1.0 / 2.4) - 0.055;
    return lerp(hi, lo, step(c, 0.0031308));
}

// Soft skin-tone mask (Kovac-style rules, smoothed): ~1 on skin-coloured
// pixels, ~0 elsewhere. Used to weight the Skin & Faces controls so they
// reshape faces without touching the rest of the picture.
float SkinMask(float3 c)
{
    float mx = max(c.r, max(c.g, c.b));
    float mn = min(c.r, min(c.g, c.b));
    float m1 = smoothstep(0.30, 0.45, c.r);            // red channel clearly present
    float m2 = smoothstep(0.02, 0.10, c.r - c.g);      // red above green
    float m3 = smoothstep(0.00, 0.06, c.g - c.b);      // green at/above blue
    float m4 = 1.0 - smoothstep(0.35, 0.60, mx - mn);  // not wildly saturated
    float m5 = smoothstep(0.08, 0.20, mx);             // not near-black
    return saturate(m1 * m2 * m3 * m4 * m5);
}

// Filmic HDR-style tone curve: identity in the shadows, a gentle midtone
// bend, and a soft shoulder so highlights roll off instead of clipping.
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

// Shared bindings: declared once here so every pass agrees on the slots the
// engine binds (t0 = captured desktop, s0 = bilinear, s1 = point).
Texture2D<float4> g_SourceTexture : register(t0);
SamplerState      g_LinearSampler : register(s0);
SamplerState      g_PointSampler  : register(s1);

#endif // COMMON_HLSLI
