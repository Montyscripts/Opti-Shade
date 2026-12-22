// ==============================================================================
// OptiShade - single-window capture via Windows.Graphics.Capture (WGC)
//
// WHY THIS EXISTS (remote-desktop fix):
// The overlay excludes itself from every capture API (WDA_EXCLUDEFROMCAPTURE)
// so a full-screen enhanced copy of the desktop never recaptures itself (an
// infinite visual feedback loop). That exclusion also hides the overlay from
// Remote Desktop, AnyDesk, Parsec, etc. There is no safe way to lift the
// exclusion while capturing the WHOLE screen - the loop would come straight
// back. Capturing a SINGLE other window has no such problem: the overlay can
// resize itself to exactly that window's rect, stop excluding itself, and a
// remote viewer then sees the enhanced window with no feedback loop. This is
// the standard Windows.Graphics.Capture window-capture mechanism.
//
// NOT YET COMPILED/TESTED IN THIS DELIVERY: this file was written and reviewed
// for correctness against the documented WGC interop pattern, but there is no
// Windows/MSVC toolchain available where it was produced, so it has not been
// built. Build with build.bat and send back the exact compiler output if it
// does not compile cleanly - it will be fixed immediately.
// ==============================================================================

#pragma once

#include <windows.h>
#include <wrl/client.h>
#include <d3d11.h>
#include <atomic>
#include <cstdint>
#include <memory>

namespace DesktopOverlay {

    using Microsoft::WRL::ComPtr;

    class WgcWindowCapture {
    public:
        WgcWindowCapture() = default;
        ~WgcWindowCapture();

        WgcWindowCapture(const WgcWindowCapture&) = delete;
        WgcWindowCapture& operator=(const WgcWindowCapture&) = delete;

        // device: the SAME ID3D11Device the renderer uses, so the captured
        // frame can be copied into a texture that device can bind directly.
        bool Start(ID3D11Device* device, HWND window);
        void Stop();

        // Copies the newest captured frame into an internally-owned texture
        // and returns it AddRef'd (same convention as
        // CaptureManager::AcquireFrame). Returns false when there is no new
        // frame since the last call, or on failure.
        bool AcquireFrame(ID3D11Texture2D** outTexture);

        bool IsActive() const { return m_Active; }
        // True once the target window has closed or become invalid - the
        // caller should fall back to whole-screen mode.
        bool IsWindowGone() const { return m_WindowGone; }
        uint32_t GetWidth() const { return m_Width; }
        uint32_t GetHeight() const { return m_Height; }
        HWND GetTargetWindow() const { return m_Window; }

        // Shader-resource view for the cached copy texture, created once
        // and reused across frames (same fix as CaptureManager::GetFrameSRV).
        // Valid only after a successful AcquireFrame; owned by this object.
        ID3D11ShaderResourceView* GetFrameSRV();

    private:
        // pImpl: keeps every C++/WinRT type out of this header so nothing
        // else in the project needs <winrt/...> includes or risks macro
        // clashes with them. Held by shared_ptr: the GraphicsCaptureItem
        // Closed handler runs on a WinRT thread and used to capture a raw
        // Impl pointer that Stop() could delete while the event was still
        // in flight (use-after-free). The handler now holds a weak_ptr and
        // can never outlive the object; the closed flag itself is atomic
        // because it is written on the WinRT thread and read on the main
        // thread (a plain bool shared across threads was a data race).
        struct Impl;
        std::shared_ptr<Impl> m_Impl;

        HWND m_Window = nullptr;
        ComPtr<ID3D11Device> m_Device;
        ComPtr<ID3D11Texture2D> m_CopyTexture;
        ComPtr<ID3D11ShaderResourceView> m_CopySRV;
        uint32_t m_Width = 0;
        uint32_t m_Height = 0;
        bool m_Active = false;
        bool m_WindowGone = false;
    };

} // namespace DesktopOverlay
