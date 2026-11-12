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

    if (g_ClarityStrength < 0.001 && abs(g_Texture) < 0.001)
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

    if (g_ClarityStrength < 0.001)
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

    float3 detail = center - blur;
    float3 enhanced = texOut + detail * (g_ClarityStrength * 1.8);

    return float4(saturate(enhanced), 1.0);
}
