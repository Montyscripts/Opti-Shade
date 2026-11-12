// ==============================================================================
// OptiShade - Pass 1: Fused colour transformation, tone curves, vignette, deband, grain
// Kept identical to the embedded copy in src/ShaderPipeline.cpp.
// ==============================================================================

#include "Common.hlsli"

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

    return float4(saturate(color), 1.0);
}
