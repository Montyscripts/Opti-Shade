// ==============================================================================
// Lightweight Offline Desktop Visual Enhancement Overlay for Windows 11
// Direct3D 11 Presentation & Render Pipeline
// ==============================================================================

#pragma once

#include "Types.h"
#include <wrl/client.h>
#include <d3d11.h>
#include <dxgi1_4.h>

namespace DesktopOverlay {

    using Microsoft::WRL::ComPtr;

    class D3D11Renderer {
    public:
        D3D11Renderer();
        ~D3D11Renderer();

        bool Initialize(HWND outputHwnd, uint32_t width, uint32_t height);
        void Shutdown();
        bool ResizeBuffers(uint32_t width, uint32_t height);

        // Frame rendering
        void BeginFrame();
        // Presents and returns false only when the device was removed/reset/
        // hung (caller must recreate the device — see App::RecoverDevice).
        // Any other Present failure is logged and returns true.
        bool EndFrame(bool vsync = false);
        bool IsDeviceRemoved() const { return m_DeviceRemoved; }

        // Persistent intermediate texture pooling (ping-pong render targets)
        ID3D11Texture2D*          GetPingTexture() const { return m_PingTexture.Get(); }
        ID3D11RenderTargetView*   GetPingRTV()     const { return m_PingRTV.Get(); }
        ID3D11ShaderResourceView* GetPingSRV()     const { return m_PingSRV.Get(); }

        ID3D11Texture2D*          GetPongTexture() const { return m_PongTexture.Get(); }
        ID3D11RenderTargetView*   GetPongRTV()     const { return m_PongRTV.Get(); }
        ID3D11ShaderResourceView* GetPongSRV()     const { return m_PongSRV.Get(); }

        ID3D11RenderTargetView*   GetBackBufferRTV() const { return m_BackBufferRTV.Get(); }

        ID3D11Device*        GetDevice()  const { return m_Device.Get(); }
        ID3D11DeviceContext* GetContext() const { return m_Context.Get(); }
        IDXGISwapChain1*     GetSwapChain() const { return m_SwapChain.Get(); }

        uint32_t GetWidth()  const { return m_Width; }
        uint32_t GetHeight() const { return m_Height; }
        bool     IsHdr()     const { return m_IsHdr; }

    private:
        bool CreateDeviceAndSwapChain(HWND hwnd);
        bool CreateRenderTargets(uint32_t width, uint32_t height);

        HWND m_Hwnd = nullptr;
        uint32_t m_Width = 1920;
        uint32_t m_Height = 1080;
        bool m_IsHdr = false; // always false: see Initialize — HDR *output*
        bool m_DeviceRemoved = false;
        DXGI_FORMAT m_BackBufferFormat = DXGI_FORMAT_B8G8R8A8_UNORM;

        ComPtr<ID3D11Device>           m_Device;
        ComPtr<ID3D11DeviceContext>    m_Context;
        ComPtr<IDXGISwapChain1>        m_SwapChain;
        ComPtr<ID3D11RenderTargetView> m_BackBufferRTV;

        // Persistent Ping-Pong Buffers for multipass (Color -> Clarity -> LUT -> Sharpen)
        ComPtr<ID3D11Texture2D>          m_PingTexture;
        ComPtr<ID3D11RenderTargetView>   m_PingRTV;
        ComPtr<ID3D11ShaderResourceView> m_PingSRV;

        ComPtr<ID3D11Texture2D>          m_PongTexture;
        ComPtr<ID3D11RenderTargetView>   m_PongRTV;
        ComPtr<ID3D11ShaderResourceView> m_PongSRV;

        D3D11_VIEWPORT m_Viewport = {};
    };

} // namespace DesktopOverlay
