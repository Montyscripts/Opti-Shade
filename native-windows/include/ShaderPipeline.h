// ==============================================================================
// Lightweight Offline Desktop Visual Enhancement Overlay for Windows 11
// Modular Shader Execution Graph & Constant Buffer Pipeline
// ==============================================================================

#pragma once

#include "Types.h"
#include <wrl/client.h>
#include <d3d11.h>

namespace DesktopOverlay {

    using Microsoft::WRL::ComPtr;

    class ShaderPipeline {
    public:
        ShaderPipeline();
        ~ShaderPipeline();

        bool Initialize(ID3D11Device* device, ID3D11DeviceContext* context);
        void Shutdown();

        // Load 3D LUT texture from raw RGB data
        bool Upload3DLut(const float* lutData, uint32_t size);

        // Execute optimized shader graph
        void Execute(
            ID3D11ShaderResourceView* sourceSRV,
            ID3D11RenderTargetView*   backBufferRTV,
            ID3D11RenderTargetView*   pingRTV,
            ID3D11ShaderResourceView* pingSRV,
            ID3D11RenderTargetView*   pongRTV,
            ID3D11ShaderResourceView* pongSRV,
            const EffectSettings&     settings,
            ProcessingMode            mode,
            uint32_t width,
            uint32_t height
        );

    private:
        bool CreateConstantBuffers();
        bool CreateSamplers();
        bool CompileShaders();

        void RenderFullScreenQuad();

        ComPtr<ID3D11Device>        m_Device;
        ComPtr<ID3D11DeviceContext> m_Context;

        // Shaders
        ComPtr<ID3D11VertexShader> m_FullscreenVS;
        ComPtr<ID3D11PixelShader>  m_ColorGradingPS;
        ComPtr<ID3D11PixelShader>  m_AdaptiveSharpenPS;
        ComPtr<ID3D11PixelShader>  m_ClarityPS;
        ComPtr<ID3D11PixelShader>  m_Lut3DPS;

        // Constant Buffers
        ComPtr<ID3D11Buffer> m_CBColorEnhance;
        ComPtr<ID3D11Buffer> m_CBSharpen;
        ComPtr<ID3D11Buffer> m_CBClarity;

        // Samplers
        ComPtr<ID3D11SamplerState> m_LinearSampler;
        ComPtr<ID3D11SamplerState> m_PointSampler;
        ComPtr<ID3D11SamplerState> m_LutTrilinearSampler;

        // 3D LUT Texture
        ComPtr<ID3D11Texture3D>          m_LutTexture;
        ComPtr<ID3D11ShaderResourceView> m_LutSRV;
        uint32_t                         m_LutSize = 0;
    };

} // namespace DesktopOverlay
