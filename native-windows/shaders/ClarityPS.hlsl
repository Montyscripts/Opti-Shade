// ==============================================================================
// OptiShade - Pass: Local Contrast & Clarity, Local Tone, Skin Structure
// (edge-preserving bilateral blur shared by all four controls)
// Kept identical to the embedded copy in src/ShaderPipeline.cpp.
// ==============================================================================

#include "Common.hlsli"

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
