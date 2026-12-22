// ==============================================================================
// OptiShade - single-window capture via Windows.Graphics.Capture (WGC)
// See include/WgcWindowCapture.h for why this exists.
//
// NOT YET COMPILED/TESTED - see the note in the header. Report compiler
// errors verbatim and they will be fixed immediately.
// ==============================================================================

#include "../include/WgcWindowCapture.h"

#include <dxgi1_2.h>
#include <windows.graphics.capture.interop.h>
#include <windows.graphics.directx.direct3d11.interop.h>

#include <winrt/base.h>
#include <winrt/Windows.Foundation.h>
#include <winrt/Windows.Graphics.h>
#include <winrt/Windows.Graphics.Capture.h>
#include <winrt/Windows.Graphics.DirectX.h>
#include <winrt/Windows.Graphics.DirectX.Direct3D11.h>

namespace DesktopOverlay {

    namespace WGC    = winrt::Windows::Graphics::Capture;
    namespace WGDX   = winrt::Windows::Graphics::DirectX;
    namespace WGDXD3 = winrt::Windows::Graphics::DirectX::Direct3D11;

    struct WgcWindowCapture::Impl {
        WGDXD3::IDirect3DDevice winrtDevice{ nullptr };
        WGC::GraphicsCaptureItem item{ nullptr };
        WGC::Direct3D11CaptureFramePool framePool{ nullptr };
        WGC::GraphicsCaptureSession session{ nullptr };
        // SizeInt32 lives in winrt::Windows::Graphics, NOT Windows::Foundation -
        // that wrong namespace was the compile error reported after the first
        // build attempt. GraphicsCaptureItem::Size() and
        // Direct3D11CaptureFrame::ContentSize() both return this same type.
        winrt::Windows::Graphics::SizeInt32 lastSize{ 0, 0 };
        winrt::event_token closedToken{};
        // Atomic: written by the Closed handler on a WinRT thread, read by
        // AcquireFrame on the main thread. A plain bool here was a race.
        std::atomic<bool> closed{ false };
        // Immediate context, fetched once at Start: AcquireFrame used to
        // call GetImmediateContext on every frame.
        ComPtr<ID3D11DeviceContext> context;
    };

    namespace {
        bool MakeWinRTDevice(ID3D11Device* device, WGDXD3::IDirect3DDevice& out) {
            ComPtr<IDXGIDevice> dxgiDevice;
            if (FAILED(device->QueryInterface(IID_PPV_ARGS(&dxgiDevice)))) return false;
            winrt::com_ptr<::IInspectable> inspectable;
            if (FAILED(CreateDirect3D11DeviceFromDXGIDevice(dxgiDevice.Get(), inspectable.put()))) return false;
            out = inspectable.as<WGDXD3::IDirect3DDevice>();
            return true;
        }
    }

    WgcWindowCapture::~WgcWindowCapture() { Stop(); }

    bool WgcWindowCapture::Start(ID3D11Device* device, HWND window) {
        Stop();
        if (!device || !window || !IsWindow(window)) return false;

        // Harmless if this thread already has an apartment (e.g. a second
        // Start() call) - WinRT reports that as a specific HRESULT, not a
        // crash, so swallowing it here is intentional and safe.
        try { winrt::init_apartment(winrt::apartment_type::multi_threaded); } catch (...) {}

        auto impl = std::make_shared<Impl>();

        if (!MakeWinRTDevice(device, impl->winrtDevice)) { return false; }
        device->GetImmediateContext(impl->context.GetAddressOf());
        if (!impl->context) { return false; }

        try {
            auto interopFactory = winrt::get_activation_factory<WGC::GraphicsCaptureItem,
                                                                 IGraphicsCaptureItemInterop>();
            HRESULT hr = interopFactory->CreateForWindow(
                window, winrt::guid_of<WGC::GraphicsCaptureItem>(),
                reinterpret_cast<void**>(winrt::put_abi(impl->item)));
            if (FAILED(hr) || !impl->item) { return false; }

            impl->lastSize = impl->item.Size();
            if (impl->lastSize.Width <= 0 || impl->lastSize.Height <= 0) { return false; }

            impl->framePool = WGC::Direct3D11CaptureFramePool::CreateFreeThreaded(
                impl->winrtDevice, WGDX::DirectXPixelFormat::B8G8R8A8UIntNormalized, 2, impl->lastSize);
            impl->session = impl->framePool.CreateCaptureSession(impl->item);

            // Both are "nice to have" and not supported on every Windows
            // build (cursor-capture toggle needs the Windows 10 2004+
            // contract, border-removal needs Windows 11 22H2+) - a failure
            // here must not stop the capture from starting.
            try { impl->session.IsCursorCaptureEnabled(false); } catch (...) {}
            try { impl->session.IsBorderRequired(false); } catch (...) {}

            // The handler holds only a weak_ptr: if Stop() destroys the
            // Impl while this event is in flight, lock() fails and the
            // handler touches nothing (the old raw capture was a
            // use-after-free). Revoking the token in Stop() is still done
            // first; this is the backstop for the race window.
            std::weak_ptr<Impl> weakImpl = impl;
            impl->closedToken = impl->item.Closed([weakImpl](auto&&, auto&&) {
                if (auto locked = weakImpl.lock()) {
                    locked->closed.store(true);
                }
            });

            impl->session.StartCapture();
        } catch (...) {
            return false;
        }

        m_Impl = impl;
        m_Window = window;
        m_Device = device;
        m_Active = true;
        m_WindowGone = false;
        return true;
    }

    void WgcWindowCapture::Stop() {
        if (m_Impl) {
            try {
                if (m_Impl->item) m_Impl->item.Closed(m_Impl->closedToken);
                if (m_Impl->session) m_Impl->session.Close();
                if (m_Impl->framePool) m_Impl->framePool.Close();
            } catch (...) {}
            // shared_ptr: any Closed handler still in flight holds a
            // weak_ptr only, so dropping our last strong reference here
            // cannot free memory out from under it.
            m_Impl.reset();
        }
        m_CopySRV.Reset();
        m_CopyTexture.Reset();
        m_Device.Reset();
        m_Window = nullptr;
        m_Active = false;
        m_Width = m_Height = 0;
    }

    ID3D11ShaderResourceView* WgcWindowCapture::GetFrameSRV() {
        if (!m_CopyTexture) return nullptr;
        if (m_CopySRV) return m_CopySRV.Get();

        D3D11_SHADER_RESOURCE_VIEW_DESC srvDesc = {};
        srvDesc.Format = DXGI_FORMAT_B8G8R8A8_UNORM;
        srvDesc.ViewDimension = D3D11_SRV_DIMENSION_TEXTURE2D;
        srvDesc.Texture2D.MipLevels = 1;
        if (FAILED(m_Device->CreateShaderResourceView(m_CopyTexture.Get(), &srvDesc, &m_CopySRV))) {
            return nullptr;
        }
        return m_CopySRV.Get();
    }

    bool WgcWindowCapture::AcquireFrame(ID3D11Texture2D** outTexture) {
        if (!outTexture) return false;
        *outTexture = nullptr;
        if (!m_Active || !m_Impl) return false;

        if (m_Impl->closed.load() || !IsWindow(m_Window)) {
            m_WindowGone = true;
            return false;
        }

        WGC::Direct3D11CaptureFrame frame{ nullptr };
        try {
            frame = m_Impl->framePool.TryGetNextFrame();
        } catch (...) {
            m_WindowGone = true;
            return false;
        }
        if (!frame) return false; // nothing new since the last poll - normal, not an error

        auto size = frame.ContentSize();
        if (size.Width != m_Impl->lastSize.Width || size.Height != m_Impl->lastSize.Height) {
            m_Impl->lastSize = size;
            try {
                m_Impl->framePool.Recreate(m_Impl->winrtDevice,
                                            WGDX::DirectXPixelFormat::B8G8R8A8UIntNormalized, 2, size);
            } catch (...) {}
        }

        ComPtr<ID3D11Texture2D> srcTex;
        try {
            auto access = frame.Surface().as<::Windows::Graphics::DirectX::Direct3D11::IDirect3DDxgiInterfaceAccess>();
            if (FAILED(access->GetInterface(IID_PPV_ARGS(srcTex.GetAddressOf())))) return false;
        } catch (...) {
            return false;
        }

        D3D11_TEXTURE2D_DESC desc = {};
        srcTex->GetDesc(&desc);
        if (desc.Width == 0 || desc.Height == 0) return false;

        if (!m_CopyTexture || m_Width != desc.Width || m_Height != desc.Height) {
            D3D11_TEXTURE2D_DESC copyDesc = desc;
            copyDesc.BindFlags = D3D11_BIND_SHADER_RESOURCE;
            copyDesc.MiscFlags = 0;
            copyDesc.Usage = D3D11_USAGE_DEFAULT;
            copyDesc.CPUAccessFlags = 0;
            m_CopyTexture.Reset();
            m_CopySRV.Reset(); // the cached view belonged to the old texture
            if (FAILED(m_Device->CreateTexture2D(&copyDesc, nullptr, &m_CopyTexture))) return false;
            m_Width = desc.Width;
            m_Height = desc.Height;
        }

        // Immediate context cached at Start, not re-queried every frame.
        m_Impl->context->CopyResource(m_CopyTexture.Get(), srcTex.Get());

        *outTexture = m_CopyTexture.Get();
        (*outTexture)->AddRef();
        return true;
    }

} // namespace DesktopOverlay
