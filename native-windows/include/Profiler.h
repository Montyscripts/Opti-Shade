// ==============================================================================
// Lightweight Offline Desktop Visual Enhancement Overlay for Windows 11
// Direct3D 11 GPU Query Timestamp & CPU High-Resolution Profiler
// ==============================================================================

#pragma once

#include "Types.h"
#include <wrl/client.h>
#include <d3d11.h>
#include <dxgi1_4.h>
#include <chrono>

namespace DesktopOverlay {

    using Microsoft::WRL::ComPtr;

    class Profiler {
    public:
        Profiler();
        ~Profiler();

        bool Initialize(ID3D11Device* device, ID3D11DeviceContext* context);
        void Shutdown();

        void BeginFrame();
        void EndFrame();

        const PerformanceMetrics& GetMetrics() const { return m_Metrics; }

    private:
        ComPtr<ID3D11Device>        m_Device;
        ComPtr<ID3D11DeviceContext> m_Context;

        ComPtr<ID3D11Query> m_DisjointQuery;
        ComPtr<ID3D11Query> m_StartQuery;
        ComPtr<ID3D11Query> m_EndQuery;

        std::chrono::high_resolution_clock::time_point m_CpuFrameStart;
        PerformanceMetrics m_Metrics;

        uint32_t m_FrameCounter = 0;
        double m_AccumulatedTime = 0.0;

        // GPU timestamp queries stall the pipeline while the results are
        // fetched, so they are sampled, not taken every frame: one sample
        // every kGpuSampleInterval frames is plenty for a millisecond-scale
        // frame-time readout. m_GpuSampleActive pairs Begin/End for the
        // frames that are sampled.
        static constexpr uint32_t kGpuSampleInterval = 4;
        bool m_GpuSampleActive = false;

        // VRAM usage barely moves frame to frame; re-querying the adapter
        // every frame was pure overhead. Sample at most once per
        // kVramSampleInterval frames and keep the queried adapter cached
        // instead of re-walking device -> adapter -> adapter3 per frame.
        static constexpr uint32_t kVramSampleInterval = 60;
        ComPtr<IDXGIAdapter3> m_Adapter3;
        uint32_t m_FramesSinceVramQuery = kVramSampleInterval; // query on the first frame
    };

} // namespace DesktopOverlay
