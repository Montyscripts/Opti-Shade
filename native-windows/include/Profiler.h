// ==============================================================================
// Lightweight Offline Desktop Visual Enhancement Overlay for Windows 11
// Direct3D 11 GPU Query Timestamp & CPU High-Resolution Profiler
// ==============================================================================

#pragma once

#include "Types.h"
#include <wrl/client.h>
#include <d3d11.h>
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
        void StampGpu(const std::string& name);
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
    };

} // namespace DesktopOverlay
