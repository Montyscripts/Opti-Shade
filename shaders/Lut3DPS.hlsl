// ==============================================================================
// Lightweight Offline Desktop Visual Enhancement Overlay for Windows 11
// Pass: 3D Look-Up Table (LUT) Hardware Trilinear Interpolation
// ==============================================================================

#include "Common.hlsli"

Texture2D<float4> g_SourceTexture : register(t0);
Texture3D<float4> g_Lut3D         : register(t1);
SamplerState      g_LinearSampler : register(s0);
SamplerState      g_LutSampler    : register(s1);

float4 main(VS_Output input) : SV_TARGET
{
    float2 uv = input.UV;
    float4 srcColor = g_SourceTexture.Sample(g_LinearSampler, uv);

    if (g_LutEnabled == 0 || g_LutStrength < 0.001)
    {
        return srcColor;
    }

    // Direct3D 3D Texture sampling requires half-texel offset for accurate coordinate mapping:
    // coord = (color * (N - 1) + 0.5) / N
    // Assuming 33x33x33 or 64x64x64 LUT (clamped 0..1)
    float3 lutCoord = saturate(srcColor.rgb);

    // Sample 3D texture using GPU hardware trilinear interpolation
    float3 gradedColor = g_Lut3D.Sample(g_LutSampler, lutCoord).rgb;

    // Blend between original and graded color using g_LutStrength
    float3 finalColor = lerp(srcColor.rgb, gradedColor, g_LutStrength);

    return float4(saturate(finalColor), srcColor.a);
}
