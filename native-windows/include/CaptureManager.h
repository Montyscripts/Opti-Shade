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

        bool Initialize(ID3D11Device* device, ID3D11DeviceContext* context,
                        uint32_t adapterIndex = 0, uint32_t outputIndex = 0);
        void Shutdown();

        // Capture the next desktop frame directly into a GPU texture.
        // Returns true ONLY when there is new content worth re-rendering.
        bool AcquireFrame(ID3D11Texture2D** ppOutTexture, uint32_t timeoutMs = 16);
        void ReleaseFrame();

        // Target management — adapterIndex/outputIndex are the DXGI indices of
        // the output on its owning GPU (see MonitorDesc in App.h).
        bool SetTargetMonitor(uint32_t adapterIndex, uint32_t outputIndex);
        // (SetTargetWindow / SetCaptureBackend used to live here: written
        // but never consulted by the capture path — window capture is
        // WgcWindowCapture's job. Removed in the Dec 27, 2026 audit.)

        // Size of the GPU capture texture (matches the acquired DXGI frame).
        uint32_t GetWidth() const { return m_Width; }
        uint32_t GetHeight() const { return m_Height; }

        // Virtual-desktop rectangle size from DXGI_OUTPUT_DESC.DesktopCoordinates.
        // On portrait / rotated monitors this is the orientation the overlay
        // window must use (e.g. 1080x1920). ModeDesc can report the unrotated
        // panel size instead — never size the overlay window from ModeDesc.
        uint32_t GetDesktopWidth() const { return m_DesktopWidth; }
        uint32_t GetDesktopHeight() const { return m_DesktopHeight; }

        DXGI_MODE_ROTATION GetRotation() const { return m_Rotation; }
        DXGI_FORMAT GetFormat() const { return m_Format; }
        bool IsHdr() const { return m_IsHdr; }
        bool IsReady() const { return m_DeskDupl != nullptr; }

        // Shader-resource view for the shared capture texture, created once
        // and reused across frames (the old code created a fresh SRV via
        // CreateShaderResourceView on every presented frame). Valid only
        // after a successful AcquireFrame; owned by this manager.
        ID3D11ShaderResourceView* GetFrameSRV();

    private:
        bool InitDesktopDuplication(uint32_t adapterIndex, uint32_t outputIndex);
        void ResetDuplication();
        bool EnsureSharedTexture(uint32_t width, uint32_t height, DXGI_FORMAT format);

        ComPtr<ID3D11Device>        m_Device;
        ComPtr<ID3D11DeviceContext> m_Context;
        ComPtr<IDXGIOutputDuplication> m_DeskDupl;
        ComPtr<ID3D11Texture2D>     m_SharedGpuTexture;
        ComPtr<ID3D11Texture2D>     m_AcquiredDesktopImage;
        ComPtr<ID3D11ShaderResourceView> m_FrameSRV; // cached view of m_SharedGpuTexture

        uint32_t m_Width = 0;          // capture texture size
        uint32_t m_Height = 0;
        uint32_t m_DesktopWidth = 0;   // overlay window size (virtual desktop)
        uint32_t m_DesktopHeight = 0;
        DXGI_MODE_ROTATION m_Rotation = DXGI_MODE_ROTATION_IDENTITY;
        uint32_t m_AdapterIndex = 0;
        uint32_t m_OutputIndex = 0;
        DXGI_FORMAT m_Format = DXGI_FORMAT_B8G8R8A8_UNORM;
        bool     m_IsHdr = false;
        bool     m_FrameAcquired = false;
        bool     m_HasDeliveredFrame = false;   // first real desktop image delivered
        unsigned long long m_NextRetryTick = 0; // re-arm duplication after failure
    };

} // namespace DesktopOverlay
