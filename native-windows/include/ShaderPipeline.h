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

        // Execute optimized shader graph.
        // sourceWidth/Height = capture texture size; dest width/height = backbuffer
        // (desktop) size. rotation is DXGI_MODE_ROTATION; when the capture is
        // unrotated landscape and the monitor is portrait, UVs are rotated so
        // the image is not stretched sideways.
        // sourceIsLinear = true when the captured frame is linear-light scRGB
        // (HDR/Advanced Color desktop, R16G16B16A16_FLOAT): the colour pass
        // converts it to sRGB up front. Always pass the live value from
        // CaptureManager::IsHdr() — never leave it unwritten.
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
            uint32_t height,
            uint32_t sourceWidth = 0,
            uint32_t sourceHeight = 0,
            uint32_t rotation = 0,  // DXGI_MODE_ROTATION value
            bool sourceIsLinear = false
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

        // Constant Buffers
        ComPtr<ID3D11Buffer> m_CBColorEnhance;
        ComPtr<ID3D11Buffer> m_CBSharpen;
        ComPtr<ID3D11Buffer> m_CBClarity;
        ComPtr<ID3D11Buffer> m_CBFrame;  // rotation / source size for VS

        // Samplers
        ComPtr<ID3D11SamplerState> m_LinearSampler;
        ComPtr<ID3D11SamplerState> m_PointSampler;

        // Constant-buffer upload cache: the CBs are DYNAMIC/WRITE_DISCARD,
        // so skipping a Map/Unmap when nothing changed is safe and keeps
        // ~50 uniform writes per frame off the hot path. The pass shape
        // (sharpen/clarity on or off) is part of the key: a pass that did
        // not run last frame never uploaded its CB, so a shape change must
        // re-upload even when the settings are identical.
        EffectSettings m_LastSettings;
        uint32_t m_LastWidth = 0;
        uint32_t m_LastHeight = 0;
        uint32_t m_LastRotation = 0xFFFFFFFFu;
        bool m_LastSourceIsLinear = false;
        bool m_LastNeedsSharpen = false;
        bool m_LastNeedsClarity = false;
        bool m_HaveLastUpload = false;
    };

} // namespace DesktopOverlay
