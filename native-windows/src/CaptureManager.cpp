// ==============================================================================
// Lightweight Offline Desktop Visual Enhancement Overlay for Windows 11
// Direct3D 11 Capture Subsystem Implementation
// ==============================================================================

#include "../include/CaptureManager.h"
#include <dxgi1_6.h>

namespace DesktopOverlay {

    CaptureManager::CaptureManager() {}

    CaptureManager::~CaptureManager() {
        Shutdown();
    }

    bool CaptureManager::Initialize(ID3D11Device* device, ID3D11DeviceContext* context, uint32_t monitorIndex) {
        if (!device || !context) return false;

        m_Device = device;
        m_Context = context;
        m_MonitorIndex = monitorIndex;

        return InitDesktopDuplication(monitorIndex);
    }

    void CaptureManager::Shutdown() {
        ReleaseFrame();
        ResetDuplication();
        m_SharedGpuTexture.Reset();
        m_Device.Reset();
        m_Context.Reset();
    }

    bool CaptureManager::InitDesktopDuplication(uint32_t monitorIndex) {
        ResetDuplication();
        m_HasDeliveredFrame = false;

        if (!m_Device) return false;

        ComPtr<IDXGIDevice> dxgiDevice;
        HRESULT hr = m_Device.As(&dxgiDevice);
        if (FAILED(hr)) return false;

        ComPtr<IDXGIAdapter> dxgiAdapter;
        hr = dxgiDevice->GetAdapter(&dxgiAdapter);
        if (FAILED(hr)) return false;

        ComPtr<IDXGIOutput> dxgiOutput;
        hr = dxgiAdapter->EnumOutputs(monitorIndex, &dxgiOutput);
        if (FAILED(hr)) return false;

        ComPtr<IDXGIOutput1> dxgiOutput1;
        hr = dxgiOutput.As(&dxgiOutput1);
        if (FAILED(hr)) return false;

        DXGI_OUTPUT_DESC outDesc;
        dxgiOutput->GetDesc(&outDesc);
        m_Width = outDesc.DesktopCoordinates.right - outDesc.DesktopCoordinates.left;
        m_Height = outDesc.DesktopCoordinates.bottom - outDesc.DesktopCoordinates.top;

        // Query HDR support on DXGIOutput6 if available
        m_IsHdr = false;
        m_Format = DXGI_FORMAT_B8G8R8A8_UNORM;

        ComPtr<IDXGIOutput6> dxgiOutput6;
        if (SUCCEEDED(dxgiOutput.As(&dxgiOutput6))) {
            DXGI_OUTPUT_DESC1 desc1;
            if (SUCCEEDED(dxgiOutput6->GetDesc1(&desc1))) {
                m_IsHdr = (desc1.ColorSpace == DXGI_COLOR_SPACE_RGB_FULL_G2084_NONE_P2020 ||
                           desc1.BitsPerColor > 8);
                if (m_IsHdr) {
                    m_Format = DXGI_FORMAT_R16G16B16A16_FLOAT;
                }
            }
        }

        // Duplicate output
        hr = dxgiOutput1->DuplicateOutput(m_Device.Get(), &m_DeskDupl);
        if (FAILED(hr)) {
            // Fails while the secure desktop (UAC) is up, or if another process
            // already holds a duplication on this output. AcquireFrame() retries.
            return false;
        }

        // Match the duplication surface format exactly, otherwise CopyResource
        // silently does nothing.
        DXGI_OUTDUPL_DESC duplDesc = {};
        m_DeskDupl->GetDesc(&duplDesc);
        if (duplDesc.ModeDesc.Format != DXGI_FORMAT_UNKNOWN) {
            m_Format = duplDesc.ModeDesc.Format;
        }
        if (duplDesc.ModeDesc.Width > 0 && duplDesc.ModeDesc.Height > 0) {
            m_Width = duplDesc.ModeDesc.Width;
            m_Height = duplDesc.ModeDesc.Height;
        }

        // Persistent internal GPU texture so nothing is recreated per frame
        m_SharedGpuTexture.Reset();

        D3D11_TEXTURE2D_DESC texDesc = {};
        texDesc.Width = m_Width;
        texDesc.Height = m_Height;
        texDesc.MipLevels = 1;
        texDesc.ArraySize = 1;
        texDesc.Format = m_Format;
        texDesc.SampleDesc.Count = 1;
        texDesc.Usage = D3D11_USAGE_DEFAULT;
        texDesc.BindFlags = D3D11_BIND_SHADER_RESOURCE | D3D11_BIND_RENDER_TARGET;
        texDesc.CPUAccessFlags = 0;

        hr = m_Device->CreateTexture2D(&texDesc, nullptr, &m_SharedGpuTexture);
        return SUCCEEDED(hr);
    }

    void CaptureManager::ResetDuplication() {
        if (m_DeskDupl) {
            m_DeskDupl.Reset();
        }
    }

    bool CaptureManager::AcquireFrame(ID3D11Texture2D** ppOutTexture, uint32_t timeoutMs) {
        if (!ppOutTexture) return false;

        // Duplication not currently available (UAC prompt, display change,
        // another capture app): retry twice a second without spinning.
        if (!m_DeskDupl) {
            const unsigned long long now = GetTickCount64();
            if (now < m_NextRetryTick) return false;
            m_NextRetryTick = now + 500;
            if (!InitDesktopDuplication(m_MonitorIndex)) return false;
        }

        ReleaseFrame();

        DXGI_OUTDUPL_FRAME_INFO frameInfo = {};
        ComPtr<IDXGIResource> desktopResource;
        HRESULT hr = m_DeskDupl->AcquireNextFrame(timeoutMs, &frameInfo, &desktopResource);

        if (hr == DXGI_ERROR_WAIT_TIMEOUT) {
            // Screen is idle. Report "no new frame" so the caller can skip the
            // whole render/present path instead of burning GPU on a static image.
            return false;
        }

        if (hr == DXGI_ERROR_ACCESS_LOST) {
            // Resolution change, GPU mode switch or UAC transition: rebuild.
            ResetDuplication();
            m_NextRetryTick = GetTickCount64() + 200;
            return false;
        }

        if (FAILED(hr)) {
            return false;
        }

        m_FrameAcquired = true;

        // LastPresentTime == 0 means only the mouse pointer moved. The desktop
        // image itself is unchanged, so there is nothing to re-process.
        if (m_HasDeliveredFrame && frameInfo.LastPresentTime.QuadPart == 0) {
            ReleaseFrame();
            return false;
        }

        hr = desktopResource.As(&m_AcquiredDesktopImage);
        if (FAILED(hr)) {
            ReleaseFrame();
            return false;
        }

        if (!m_SharedGpuTexture) {
            ReleaseFrame();
            return false;
        }

        // Fast GPU-to-GPU copy into our persistent texture (no CPU roundtrip)
        m_Context->CopyResource(m_SharedGpuTexture.Get(), m_AcquiredDesktopImage.Get());

        *ppOutTexture = m_SharedGpuTexture.Get();
        (*ppOutTexture)->AddRef();

        m_HasDeliveredFrame = true;
        return true;
    }

    void CaptureManager::ReleaseFrame() {
        if (m_FrameAcquired && m_DeskDupl) {
            m_DeskDupl->ReleaseFrame();
            m_AcquiredDesktopImage.Reset();
            m_FrameAcquired = false;
        }
    }

    bool CaptureManager::SetTargetMonitor(uint32_t monitorIndex) {
        m_MonitorIndex = monitorIndex;
        return InitDesktopDuplication(monitorIndex);
    }

    bool CaptureManager::SetTargetWindow(HWND hwnd) {
        m_TargetWindow = hwnd;
        return true;
    }

    void CaptureManager::SetCaptureBackend(CaptureBackend backend) {
        m_Backend = backend;
    }

} // namespace DesktopOverlay
