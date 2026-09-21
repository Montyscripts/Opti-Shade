// ==============================================================================
// OptiShade - Pass: Local Contrast & Clarity (edge-preserving unsharp)
// Kept identical to the embedded copy in src/ShaderPipeline.cpp.
// ==============================================================================

#include "Common.hlsli"

float4 main(VS_Output input) : SV_TARGET
{
    float2 uv = input.UV;
    float4 centerSample = g_SourceTexture.Sample(g_LinearSampler, uv);
    float3 center = centerSample.rgb;

    if (g_ClarityStrength < 0.001)
    {
        return centerSample;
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

    float3 detail = center - blur;
    float3 enhanced = center + detail * (g_ClarityStrength * 1.8);

    return float4(saturate(enhanced), 1.0);
}
