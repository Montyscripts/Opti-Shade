// ==============================================================================
// Lightweight Offline Desktop Visual Enhancement Overlay for Windows 11
// Direct3D 11 Presentation & Render Pipeline Implementation
// ==============================================================================

#include "../include/D3D11Renderer.h"

#include <cstdio>

namespace DesktopOverlay {

    D3D11Renderer::D3D11Renderer() {}

    D3D11Renderer::~D3D11Renderer() {
        Shutdown();
    }

    bool D3D11Renderer::Initialize(HWND outputHwnd, uint32_t width, uint32_t height) {
        m_Hwnd = outputHwnd;
        m_Width = width;
        m_Height = height;
        // HDR *output* is not available here by design, so there is no
        // enableHdr parameter anymore: SetColorSpace1 needs a flip-model
        // swap chain, and flip-model is not supported on the layered
        // click-through overlay window (see CreateDeviceAndSwapChain).
        // HDR *capture* still works — the capture layer detects a linear
        // scRGB desktop and the colour pass converts it to sRGB before it
        // lands in this 8-bit back buffer (sourceIsLinear).
        m_IsHdr = false;
        m_BackBufferFormat = DXGI_FORMAT_B8G8R8A8_UNORM;

        if (!CreateDeviceAndSwapChain(outputHwnd)) return false;
        if (!CreateRenderTargets(width, height)) return false;

        return true;
    }

    void D3D11Renderer::Shutdown() {
        m_PingSRV.Reset();
        m_PingRTV.Reset();
        m_PingTexture.Reset();

        m_PongSRV.Reset();
        m_PongRTV.Reset();
        m_PongTexture.Reset();

        m_BackBufferRTV.Reset();
        m_SwapChain.Reset();
        m_Context.Reset();
        m_Device.Reset();
    }

    bool D3D11Renderer::CreateDeviceAndSwapChain(HWND hwnd) {
        D3D_FEATURE_LEVEL featureLevels[] = {
            D3D_FEATURE_LEVEL_11_1,
            D3D_FEATURE_LEVEL_11_0
        };

        UINT createFlags = D3D11_CREATE_DEVICE_BGRA_SUPPORT;
        // Always try the debug/validation layer first, not just in _DEBUG
        // builds: build.bat only ever produces a Release binary, so the old
        // #if defined(_DEBUG) guard meant this path was never reachable and
        // every D3D11 validation warning/error was silently lost. If the
        // "Graphics Tools" optional Windows feature isn't installed this
        // just fails and falls through to the plain device below, so it's
        // free to leave on.
        createFlags |= D3D11_CREATE_DEVICE_DEBUG;

        ComPtr<ID3D11Device> baseDevice;
        ComPtr<ID3D11DeviceContext> baseContext;
        D3D_FEATURE_LEVEL chosenLevel;

        HRESULT hr = D3D11CreateDevice(
            nullptr,
            D3D_DRIVER_TYPE_HARDWARE,
            nullptr,
            createFlags,
            featureLevels,
            _countof(featureLevels),
            D3D11_SDK_VERSION,
            &baseDevice,
            &chosenLevel,
            &baseContext
        );

        if (FAILED(hr)) {
            // Fallback without debug flag
            hr = D3D11CreateDevice(
                nullptr,
                D3D_DRIVER_TYPE_HARDWARE,
                nullptr,
                D3D11_CREATE_DEVICE_BGRA_SUPPORT,
                featureLevels,
                _countof(featureLevels),
                D3D11_SDK_VERSION,
                &baseDevice,
                &chosenLevel,
                &baseContext
            );
            if (FAILED(hr)) return false;
        }

        m_Device = baseDevice;
        m_Context = baseContext;

        // DXGI Factory — every call in this chain used to be unchecked, so
        // a failure dereferenced a null factory and crashed startup instead
        // of failing cleanly. Check each step and abort init gracefully.
        ComPtr<IDXGIDevice> dxgiDevice;
        hr = m_Device.As(&dxgiDevice);
        if (FAILED(hr) || !dxgiDevice) {
            OutputDebugStringW(L"[OptiShade] D3D11 device has no IDXGIDevice interface; aborting init.\n");
            return false;
        }
        ComPtr<IDXGIAdapter> dxgiAdapter;
        hr = dxgiDevice->GetAdapter(&dxgiAdapter);
        if (FAILED(hr) || !dxgiAdapter) {
            OutputDebugStringW(L"[OptiShade] IDXGIDevice::GetAdapter failed; aborting init.\n");
            return false;
        }
        ComPtr<IDXGIFactory2> dxgiFactory;
        hr = dxgiAdapter->GetParent(IID_PPV_ARGS(&dxgiFactory));
        if (FAILED(hr) || !dxgiFactory) {
            OutputDebugStringW(L"[OptiShade] IDXGIAdapter::GetParent(IDXGIFactory2) failed; aborting init.\n");
            return false;
        }

        // Bit-blt model swap chain.
        //
        // The overlay window is WS_EX_LAYERED (that is what makes it
        // click-through for other processes - see OverlayWindow::Create), and
        // flip-model swap chains (FLIP_DISCARD / FLIP_SEQUENTIAL) are not
        // supported on layered windows. DXGI_SWAP_EFFECT_DISCARD is the model
        // used by the common click-through D3D overlay pattern.
        //
        // Consequences of the bit-blt model, all handled below:
        //   * DXGI_SCALING_NONE is flip-only, so STRETCH is used (the buffer
        //     is exactly window-sized, so nothing is actually scaled).
        //   * DXGI_SWAP_CHAIN_FLAG_ALLOW_TEARING / DXGI_PRESENT_ALLOW_TEARING
        //     are flip-only and must not be used (Present would fail).
        //   * ResizeBuffers must pass the same (zero) flags.
        DXGI_SWAP_CHAIN_DESC1 swapDesc = {};
        swapDesc.Width = m_Width;
        swapDesc.Height = m_Height;
        swapDesc.Format = m_BackBufferFormat;
        swapDesc.SampleDesc.Count = 1;
        swapDesc.SampleDesc.Quality = 0;
        swapDesc.BufferUsage = DXGI_USAGE_RENDER_TARGET_OUTPUT;
        swapDesc.BufferCount = 2;
        swapDesc.Scaling = DXGI_SCALING_STRETCH;
        swapDesc.SwapEffect = DXGI_SWAP_EFFECT_DISCARD;
        swapDesc.AlphaMode = DXGI_ALPHA_MODE_UNSPECIFIED;
        swapDesc.Flags = 0;

        hr = dxgiFactory->CreateSwapChainForHwnd(
            m_Device.Get(),
            hwnd,
            &swapDesc,
            nullptr,
            nullptr,
            &m_SwapChain
        );

        if (FAILED(hr) || !m_SwapChain) {
            OutputDebugStringW(L"[OptiShade] CreateSwapChainForHwnd failed; aborting init.\n");
            return false;
        }

        return true;
    }

    bool D3D11Renderer::CreateRenderTargets(uint32_t width, uint32_t height) {
        m_Width = width;
        m_Height = height;

        // 1. Backbuffer RTV
        ComPtr<ID3D11Texture2D> backBuffer;
        HRESULT hr = m_SwapChain->GetBuffer(0, IID_PPV_ARGS(&backBuffer));
        if (FAILED(hr)) return false;

        hr = m_Device->CreateRenderTargetView(backBuffer.Get(), nullptr, &m_BackBufferRTV);
        if (FAILED(hr)) return false;

        // 2. Persistent Ping & Pong Intermediate Buffers (High-precision FP16 or UNORM)
        D3D11_TEXTURE2D_DESC texDesc = {};
        texDesc.Width = width;
        texDesc.Height = height;
        texDesc.MipLevels = 1;
        texDesc.ArraySize = 1;
        texDesc.Format = m_BackBufferFormat;
        texDesc.SampleDesc.Count = 1;
        texDesc.Usage = D3D11_USAGE_DEFAULT;
        texDesc.BindFlags = D3D11_BIND_RENDER_TARGET | D3D11_BIND_SHADER_RESOURCE;

        // Ping
        hr = m_Device->CreateTexture2D(&texDesc, nullptr, &m_PingTexture);
        if (FAILED(hr)) return false;
        hr = m_Device->CreateRenderTargetView(m_PingTexture.Get(), nullptr, &m_PingRTV);
        if (FAILED(hr)) return false;
        hr = m_Device->CreateShaderResourceView(m_PingTexture.Get(), nullptr, &m_PingSRV);
        if (FAILED(hr)) return false;

        // Pong
        hr = m_Device->CreateTexture2D(&texDesc, nullptr, &m_PongTexture);
        if (FAILED(hr)) return false;
        hr = m_Device->CreateRenderTargetView(m_PongTexture.Get(), nullptr, &m_PongRTV);
        if (FAILED(hr)) return false;
        hr = m_Device->CreateShaderResourceView(m_PongTexture.Get(), nullptr, &m_PongSRV);
        if (FAILED(hr)) return false;

        // Viewport
        m_Viewport.TopLeftX = 0.0f;
        m_Viewport.TopLeftY = 0.0f;
        m_Viewport.Width = static_cast<float>(width);
        m_Viewport.Height = static_cast<float>(height);
        m_Viewport.MinDepth = 0.0f;
        m_Viewport.MaxDepth = 1.0f;

        return true;
    }

    bool D3D11Renderer::ResizeBuffers(uint32_t width, uint32_t height) {
        if (width == m_Width && height == m_Height) return true;

        // Unbind the render targets BEFORE resizing: ResizeBuffers fails
        // while any of them is still bound to the output-merger stage, and
        // the old code reset the ComPtrs (releasing the views) without
        // unbinding first.
        if (m_Context) {
            ID3D11RenderTargetView* nullRTV = nullptr;
            m_Context->OMSetRenderTargets(1, &nullRTV, nullptr);
            ID3D11ShaderResourceView* nullSRV = nullptr;
            m_Context->PSSetShaderResources(0, 1, &nullSRV);
        }

        const uint32_t oldWidth = m_Width;
        const uint32_t oldHeight = m_Height;

        m_BackBufferRTV.Reset();
        m_PingSRV.Reset();
        m_PingRTV.Reset();
        m_PingTexture.Reset();
        m_PongSRV.Reset();
        m_PongRTV.Reset();
        m_PongTexture.Reset();

        HRESULT hr = m_SwapChain->ResizeBuffers(0, width, height, DXGI_FORMAT_UNKNOWN, 0);
        if (FAILED(hr)) {
            // Recovery: keep the OLD dimensions recorded so the caller's
            // size check sees a mismatch next frame and retries the resize
            // instead of silently presenting a black screen forever.
            m_Width = oldWidth;
            m_Height = oldHeight;
            OutputDebugStringW(L"[OptiShade] ResizeBuffers failed; will retry on the next frame.\n");
            return false;
        }

        if (!CreateRenderTargets(width, height)) {
            m_Width = oldWidth;
            m_Height = oldHeight;
            OutputDebugStringW(L"[OptiShade] CreateRenderTargets failed after resize; will retry on the next frame.\n");
            return false;
        }
        return true;
    }

    void D3D11Renderer::BeginFrame() {
        m_Context->RSSetViewports(1, &m_Viewport);
    }

    bool D3D11Renderer::EndFrame(bool vsync) {
        // Bit-blt windowed presentation: DWM composes the result, so there is
        // no tearing to opt into. DXGI_PRESENT_ALLOW_TEARING is invalid here
        // and would make Present() fail with DXGI_ERROR_INVALID_CALL.
        UINT syncInterval = vsync ? 1 : 0;
        HRESULT hr = m_SwapChain->Present(syncInterval, 0);
        if (hr == DXGI_ERROR_DEVICE_REMOVED || hr == DXGI_ERROR_DEVICE_RESET ||
            hr == DXGI_ERROR_DEVICE_HUNG) {
            // A removed device used to be silently ignored, so the overlay
            // kept presenting into a dead device forever. Report it so the
            // app can recreate the device (App::RecoverDevice).
            m_DeviceRemoved = true;
            if (m_Device) {
                HRESULT reason = m_Device->GetDeviceRemovedReason();
                wchar_t buf[128];
                swprintf_s(buf, L"[OptiShade] D3D11 device removed (reason 0x%08X); recreating.\n",
                           static_cast<unsigned>(reason));
                OutputDebugStringW(buf);
            } else {
                OutputDebugStringW(L"[OptiShade] D3D11 device removed; recreating.\n");
            }
            return false;
        }
        if (FAILED(hr)) {
            OutputDebugStringW(L"[OptiShade] Present failed (transient); continuing.\n");
            return true;
        }
        m_DeviceRemoved = false;
        return true;
    }

} // namespace DesktopOverlay
