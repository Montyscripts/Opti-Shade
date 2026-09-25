// ==============================================================================
// OptiShade - Pass: Contrast-Adaptive Edge-Aware Sharpening (anti-ringing)
// Kept identical to the embedded copy in src/ShaderPipeline.cpp.
// ==============================================================================

#include "Common.hlsli"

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
