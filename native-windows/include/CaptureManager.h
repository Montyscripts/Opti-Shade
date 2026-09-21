// ==============================================================================
// Lightweight Offline Desktop Visual Enhancement Overlay for Windows 11
// Direct3D 11 Capture Subsystem (DXGI Desktop Duplication)
// ==============================================================================

#pragma once

#include "Types.h"
#include <wrl/client.h>
#include <dxgi1_2.h>
#include <d3d11.h>

namespace DesktopOverlay {

    using Microsoft::WRL::ComPtr;

    class CaptureManager {
    public:
        CaptureManager();
        ~CaptureManager();

        bool Initialize(ID3D11Device* device, ID3D11DeviceContext* context, uint32_t monitorIndex = 0);
        void Shutdown();

        // Capture the next desktop frame directly into a GPU texture.
        // Returns true ONLY when there is new content worth re-rendering.
        bool AcquireFrame(ID3D11Texture2D** ppOutTexture, uint32_t timeoutMs = 16);
        void ReleaseFrame();

        // Target management
        bool SetTargetMonitor(uint32_t monitorIndex);
        bool SetTargetWindow(HWND hwnd);
        void SetCaptureBackend(CaptureBackend backend);

        uint32_t GetWidth() const { return m_Width; }
        uint32_t GetHeight() const { return m_Height; }
        DXGI_FORMAT GetFormat() const { return m_Format; }
        bool IsHdr() const { return m_IsHdr; }
        bool IsReady() const { return m_DeskDupl != nullptr; }

    private:
        bool InitDesktopDuplication(uint32_t monitorIndex);
        void ResetDuplication();

        ComPtr<ID3D11Device>        m_Device;
        ComPtr<ID3D11DeviceContext> m_Context;
        ComPtr<IDXGIOutputDuplication> m_DeskDupl;
        ComPtr<ID3D11Texture2D>     m_SharedGpuTexture;
        ComPtr<ID3D11Texture2D>     m_AcquiredDesktopImage;

        uint32_t m_Width = 0;
        uint32_t m_Height = 0;
        uint32_t m_MonitorIndex = 0;
        HWND     m_TargetWindow = nullptr;
        DXGI_FORMAT m_Format = DXGI_FORMAT_B8G8R8A8_UNORM;
        bool     m_IsHdr = false;
        bool     m_FrameAcquired = false;
        bool     m_HasDeliveredFrame = false;   // first real desktop image delivered
        unsigned long long m_NextRetryTick = 0; // re-arm duplication after failure
        CaptureBackend m_Backend = CaptureBackend::DesktopDuplication;
    };

} // namespace DesktopOverlay
