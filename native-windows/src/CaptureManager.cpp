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

    bool CaptureManager::Initialize(ID3D11Device* device, ID3D11DeviceContext* context,
                                    uint32_t adapterIndex, uint32_t outputIndex) {
        if (!device || !context) return false;

        m_Device = device;
        m_Context = context;
        m_AdapterIndex = adapterIndex;
        m_OutputIndex = outputIndex;

        return InitDesktopDuplication(adapterIndex, outputIndex);
    }

    void CaptureManager::Shutdown() {
        ReleaseFrame();
        ResetDuplication();
        m_FrameSRV.Reset();
        m_SharedGpuTexture.Reset();
        m_Device.Reset();
        m_Context.Reset();
    }

    bool CaptureManager::EnsureSharedTexture(uint32_t width, uint32_t height, DXGI_FORMAT format) {
        if (!m_Device || width == 0 || height == 0) return false;

        if (m_SharedGpuTexture) {
            D3D11_TEXTURE2D_DESC existing = {};
            m_SharedGpuTexture->GetDesc(&existing);
            if (existing.Width == width && existing.Height == height && existing.Format == format) {
                m_Width = width;
                m_Height = height;
                m_Format = format;
                return true;
            }
            m_SharedGpuTexture.Reset();
            m_FrameSRV.Reset(); // the cached view belonged to the old texture
        }

        D3D11_TEXTURE2D_DESC texDesc = {};
        texDesc.Width = width;
        texDesc.Height = height;
        texDesc.MipLevels = 1;
        texDesc.ArraySize = 1;
        texDesc.Format = format;
        texDesc.SampleDesc.Count = 1;
        texDesc.Usage = D3D11_USAGE_DEFAULT;
        texDesc.BindFlags = D3D11_BIND_SHADER_RESOURCE | D3D11_BIND_RENDER_TARGET;
        texDesc.CPUAccessFlags = 0;

        HRESULT hr = m_Device->CreateTexture2D(&texDesc, nullptr, &m_SharedGpuTexture);
        if (FAILED(hr)) return false;

        m_Width = width;
        m_Height = height;
        m_Format = format;
        return true;
    }

    bool CaptureManager::InitDesktopDuplication(uint32_t adapterIndex, uint32_t outputIndex) {
        ResetDuplication();
        m_HasDeliveredFrame = false;
        m_AdapterIndex = adapterIndex;
        m_OutputIndex = outputIndex;

        if (!m_Device) return false;

        ComPtr<IDXGIDevice> dxgiDevice;
        HRESULT hr = m_Device.As(&dxgiDevice);
        if (FAILED(hr)) return false;

        ComPtr<IDXGIAdapter> deviceAdapter;
        hr = dxgiDevice->GetAdapter(&deviceAdapter);
        if (FAILED(hr)) return false;

        ComPtr<IDXGIFactory1> factory;
        {
            ComPtr<IDXGIFactory1> parentFactory;
            if (SUCCEEDED(deviceAdapter->GetParent(IID_PPV_ARGS(&parentFactory)))) {
                factory = parentFactory;
            } else if (FAILED(CreateDXGIFactory1(IID_PPV_ARGS(&factory)))) {
                return false;
            }
        }

        ComPtr<IDXGIAdapter1> targetAdapter1;
        if (FAILED(factory->EnumAdapters1(adapterIndex, &targetAdapter1)) || !targetAdapter1) {
            targetAdapter1.Reset();
            deviceAdapter.As(&targetAdapter1);
            if (!targetAdapter1) return false;
        }

        ComPtr<IDXGIOutput> dxgiOutput;
        hr = targetAdapter1->EnumOutputs(outputIndex, &dxgiOutput);
        if (FAILED(hr) || !dxgiOutput) {
            if (targetAdapter1.Get() != deviceAdapter.Get()) {
                ComPtr<IDXGIAdapter1> deviceAdapter1;
                deviceAdapter.As(&deviceAdapter1);
                if (deviceAdapter1) {
                    dxgiOutput.Reset();
                    hr = deviceAdapter1->EnumOutputs(outputIndex, &dxgiOutput);
                }
            }
            if (FAILED(hr) || !dxgiOutput) return false;
        }

        DXGI_OUTPUT_DESC outDesc = {};
        dxgiOutput->GetDesc(&outDesc);

        // Virtual-desktop size — correct for portrait / rotated monitors
        // (e.g. 1080x1920). The overlay window MUST use these dimensions.
        m_DesktopWidth = static_cast<uint32_t>(outDesc.DesktopCoordinates.right - outDesc.DesktopCoordinates.left);
        m_DesktopHeight = static_cast<uint32_t>(outDesc.DesktopCoordinates.bottom - outDesc.DesktopCoordinates.top);
        m_Rotation = outDesc.Rotation;

        // HDR detection: query the output's real colour space instead of
        // hardcoding SDR. scRGB (linear FP16) and ST2084 desktops deliver
        // linear-light frames that the colour pass must convert to sRGB
        // (see ShaderPipeline::Execute, sourceIsLinear). When the query is
        // unavailable (older DXGI), fall back to SDR — a real queried value,
        // never an uninitialised or hardcoded guess.
        m_IsHdr = false;
        {
            ComPtr<IDXGIOutput6> output6;
            if (SUCCEEDED(dxgiOutput.As(&output6))) {
                DXGI_OUTPUT_DESC1 desc1 = {};
                if (SUCCEEDED(output6->GetDesc1(&desc1))) {
                    m_IsHdr = (desc1.ColorSpace == DXGI_COLOR_SPACE_RGB_FULL_G10_NONE_P709) ||
                              (desc1.ColorSpace == DXGI_COLOR_SPACE_RGB_FULL_G2084_NONE_P2020);
                }
            }
        }

        // An HDR desktop delivers R16G16B16A16_FLOAT frames; an SDR desktop
        // delivers B8G8R8A8_UNORM. Offer the matching format first so
        // DuplicateOutput1 hands us frames in the desktop's native format.
        m_Format = m_IsHdr ? DXGI_FORMAT_R16G16B16A16_FLOAT : DXGI_FORMAT_B8G8R8A8_UNORM;

        auto tryDuplicate = [&](IDXGIOutput* output) -> HRESULT {
            if (!output) return E_POINTER;
            ComPtr<IDXGIOutput5> output5;
            if (SUCCEEDED(output->QueryInterface(IID_PPV_ARGS(&output5)))) {
                const DXGI_FORMAT supported[] = {
                    m_Format,
                    DXGI_FORMAT_B8G8R8A8_UNORM  // fallback: always acceptable
                };
                // Do not list the fallback twice when the desktop is SDR.
                const UINT supportedCount = (m_Format == DXGI_FORMAT_B8G8R8A8_UNORM) ? 1u : 2u;
                ComPtr<IDXGIOutputDuplication> dupl;
                HRESULT dhr = output5->DuplicateOutput1(
                    m_Device.Get(),
                    0,
                    supportedCount,
                    supported,
                    &dupl);
                if (SUCCEEDED(dhr) && dupl) {
                    m_DeskDupl = dupl;
                    return S_OK;
                }
            }
            ComPtr<IDXGIOutput1> output1;
            HRESULT dhr = output->QueryInterface(IID_PPV_ARGS(&output1));
            if (FAILED(dhr) || !output1) return dhr;
            return output1->DuplicateOutput(m_Device.Get(), &m_DeskDupl);
        };

        hr = tryDuplicate(dxgiOutput.Get());
        if (FAILED(hr)) {
            m_DeskDupl.Reset();

            ComPtr<IDXGIAdapter1> deviceAdapter1;
            deviceAdapter.As(&deviceAdapter1);
            if (!deviceAdapter1) return false;

            const RECT want = outDesc.DesktopCoordinates;
            bool found = false;
            for (UINT i = 0; ; ++i) {
                ComPtr<IDXGIOutput> cand;
                if (deviceAdapter1->EnumOutputs(i, &cand) == DXGI_ERROR_NOT_FOUND) break;
                if (!cand) break;

                DXGI_OUTPUT_DESC candDesc = {};
                if (FAILED(cand->GetDesc(&candDesc))) continue;
                if (!candDesc.AttachedToDesktop) continue;

                if (candDesc.DesktopCoordinates.left   == want.left &&
                    candDesc.DesktopCoordinates.top    == want.top &&
                    candDesc.DesktopCoordinates.right  == want.right &&
                    candDesc.DesktopCoordinates.bottom == want.bottom) {
                    hr = tryDuplicate(cand.Get());
                    if (SUCCEEDED(hr)) {
                        dxgiOutput = cand;
                        outDesc = candDesc;
                        m_DesktopWidth = static_cast<uint32_t>(candDesc.DesktopCoordinates.right - candDesc.DesktopCoordinates.left);
                        m_DesktopHeight = static_cast<uint32_t>(candDesc.DesktopCoordinates.bottom - candDesc.DesktopCoordinates.top);
                        m_Rotation = candDesc.Rotation;
                        found = true;
                        break;
                    }
                }
            }

            if (!found) return false;
        }

        DXGI_OUTDUPL_DESC duplDesc = {};
        m_DeskDupl->GetDesc(&duplDesc);
        // m_Format stays as selected above from the output colour space
        // (FP16 for HDR, BGRA8 for SDR); the acquired frame's real format
        // refines it per frame in AcquireFrame.
        if (duplDesc.Rotation != DXGI_MODE_ROTATION_UNSPECIFIED &&
            duplDesc.Rotation != DXGI_MODE_ROTATION_IDENTITY) {
            m_Rotation = duplDesc.Rotation;
        }

        // Prefer DesktopCoordinates for the initial texture size. ModeDesc on a
        // portrait monitor often reports the unrotated panel (1920x1080) which
        // would make CopyResource fail against a frame that is actually
        // 1080x1920, or would resize the overlay window into a landscape box
        // that does not cover the portrait screen (black monitor).
        uint32_t texW = m_DesktopWidth;
        uint32_t texH = m_DesktopHeight;
        if (duplDesc.ModeDesc.Width > 0 && duplDesc.ModeDesc.Height > 0) {
            // Only trust ModeDesc when it matches desktop aspect (same orientation).
            const bool modePortrait = duplDesc.ModeDesc.Height > duplDesc.ModeDesc.Width;
            const bool deskPortrait = m_DesktopHeight > m_DesktopWidth;
            if (modePortrait == deskPortrait) {
                texW = duplDesc.ModeDesc.Width;
                texH = duplDesc.ModeDesc.Height;
            }
        }

        return EnsureSharedTexture(texW, texH, m_Format);
    }

    void CaptureManager::ResetDuplication() {
        // Release any outstanding frame BEFORE dropping the duplication
        // interface: releasing after the reset would call ReleaseFrame on
        // the NEW interface without a matching AcquireNextFrame (and the
        // old interface would leak an acquired frame).
        ReleaseFrame();
        if (m_DeskDupl) {
            m_DeskDupl.Reset();
        }
    }

    ID3D11ShaderResourceView* CaptureManager::GetFrameSRV() {
        if (!m_SharedGpuTexture) return nullptr;
        if (m_FrameSRV) return m_FrameSRV.Get();

        D3D11_SHADER_RESOURCE_VIEW_DESC srvDesc = {};
        srvDesc.Format = m_Format;
        srvDesc.ViewDimension = D3D11_SRV_DIMENSION_TEXTURE2D;
        srvDesc.Texture2D.MipLevels = 1;
        if (FAILED(m_Device->CreateShaderResourceView(m_SharedGpuTexture.Get(), &srvDesc, &m_FrameSRV))) {
            return nullptr;
        }
        return m_FrameSRV.Get();
    }

    bool CaptureManager::AcquireFrame(ID3D11Texture2D** ppOutTexture, uint32_t timeoutMs) {
        if (!ppOutTexture) return false;

        if (!m_DeskDupl) {
            const unsigned long long now = GetTickCount64();
            if (now < m_NextRetryTick) return false;
            m_NextRetryTick = now + 500;
            if (!InitDesktopDuplication(m_AdapterIndex, m_OutputIndex)) return false;
        }

        ReleaseFrame();

        DXGI_OUTDUPL_FRAME_INFO frameInfo = {};
        ComPtr<IDXGIResource> desktopResource;
        HRESULT hr = m_DeskDupl->AcquireNextFrame(timeoutMs, &frameInfo, &desktopResource);

        if (hr == DXGI_ERROR_WAIT_TIMEOUT) {
            return false;
        }

        if (hr == DXGI_ERROR_ACCESS_LOST) {
            ResetDuplication();
            m_NextRetryTick = GetTickCount64() + 200;
            return false;
        }

        if (FAILED(hr)) {
            return false;
        }

        m_FrameAcquired = true;

        if (m_HasDeliveredFrame && frameInfo.LastPresentTime.QuadPart == 0) {
            ReleaseFrame();
            return false;
        }

        hr = desktopResource.As(&m_AcquiredDesktopImage);
        if (FAILED(hr) || !m_AcquiredDesktopImage) {
            ReleaseFrame();
            return false;
        }

        // Ground truth: size the staging texture from the *actual* acquired
        // frame. On rotated monitors ModeDesc and DesktopCoordinates can
        // disagree; CopyResource requires an exact size match or the texture
        // stays black.
        D3D11_TEXTURE2D_DESC srcDesc = {};
        m_AcquiredDesktopImage->GetDesc(&srcDesc);
        if (srcDesc.Width == 0 || srcDesc.Height == 0) {
            ReleaseFrame();
            return false;
        }

        DXGI_FORMAT copyFormat = m_Format;
        if (srcDesc.Format != DXGI_FORMAT_UNKNOWN) {
            // Prefer the source format for CopyResource; fall back to BGRA8
            // only when we cannot create an SRV of that format later.
            copyFormat = srcDesc.Format;
        }

        if (!EnsureSharedTexture(srcDesc.Width, srcDesc.Height, copyFormat)) {
            // Last resort: try BGRA8 if the source format was exotic
            if (copyFormat != DXGI_FORMAT_B8G8R8A8_UNORM) {
                if (!EnsureSharedTexture(srcDesc.Width, srcDesc.Height, DXGI_FORMAT_B8G8R8A8_UNORM)) {
                    ReleaseFrame();
                    return false;
                }
            } else {
                ReleaseFrame();
                return false;
            }
        }

        // CopyResource requires identical dimensions and compatible formats.
        D3D11_TEXTURE2D_DESC dstDesc = {};
        m_SharedGpuTexture->GetDesc(&dstDesc);
        if (dstDesc.Width != srcDesc.Width || dstDesc.Height != srcDesc.Height) {
            ReleaseFrame();
            return false;
        }

        // Ground truth for the shader flag: whether the texture the SRV
        // will actually sample is linear-light FP16 (HDR desktop) or
        // gamma-encoded BGRA8 (SDR). This can differ from the colour-space
        // query at init if the duplication fell back to BGRA8.
        m_IsHdr = (dstDesc.Format == DXGI_FORMAT_R16G16B16A16_FLOAT);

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

    bool CaptureManager::SetTargetMonitor(uint32_t adapterIndex, uint32_t outputIndex) {
        m_AdapterIndex = adapterIndex;
        m_OutputIndex = outputIndex;
        return InitDesktopDuplication(adapterIndex, outputIndex);
    }

    bool CaptureManager::SetTargetWindow(HWND hwnd) {
        m_TargetWindow = hwnd;
        return true;
    }

    void CaptureManager::SetCaptureBackend(CaptureBackend backend) {
        m_Backend = backend;
    }

} // namespace DesktopOverlay
