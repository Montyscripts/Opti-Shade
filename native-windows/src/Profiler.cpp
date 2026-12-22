// ==============================================================================
// Lightweight Offline Desktop Visual Enhancement Overlay for Windows 11
// Direct3D 11 GPU Query Timestamp & CPU High-Resolution Profiler Implementation
// ==============================================================================

#include "../include/Profiler.h"
#include <dxgi1_4.h>

namespace DesktopOverlay {

    Profiler::Profiler() {}

    Profiler::~Profiler() {
        Shutdown();
    }

    bool Profiler::Initialize(ID3D11Device* device, ID3D11DeviceContext* context) {
        m_Device = device;
        m_Context = context;

        D3D11_QUERY_DESC desc = {};
        desc.Query = D3D11_QUERY_TIMESTAMP_DISJOINT;
        if (FAILED(m_Device->CreateQuery(&desc, &m_DisjointQuery))) return false;

        desc.Query = D3D11_QUERY_TIMESTAMP;
        if (FAILED(m_Device->CreateQuery(&desc, &m_StartQuery))) return false;
        if (FAILED(m_Device->CreateQuery(&desc, &m_EndQuery))) return false;

        // Cache the DXGI adapter once: EndFrame used to re-query device ->
        // adapter -> adapter3 on every single frame just to read VRAM.
        m_Adapter3.Reset();
        if (m_Device) {
            ComPtr<IDXGIDevice> dxgiDevice;
            if (SUCCEEDED(m_Device.As(&dxgiDevice))) {
                ComPtr<IDXGIAdapter> adapter;
                if (SUCCEEDED(dxgiDevice->GetAdapter(&adapter))) {
                    adapter.As(&m_Adapter3); // may stay null on older DXGI; VRAM then stays 0
                }
            }
        }
        m_FramesSinceVramQuery = kVramSampleInterval;

        return true;
    }

    void Profiler::Shutdown() {
        m_DisjointQuery.Reset();
        m_StartQuery.Reset();
        m_EndQuery.Reset();
        m_Adapter3.Reset();
        m_Device.Reset();
        m_Context.Reset();
    }

    void Profiler::BeginFrame() {
        m_CpuFrameStart = std::chrono::high_resolution_clock::now();

        // Sampled GPU timing: only stamp a disjoint query every
        // kGpuSampleInterval frames. GetData below would otherwise block
        // the pipeline on every frame waiting for the GPU to catch up.
        m_GpuSampleActive = (m_FrameCounter % kGpuSampleInterval) == 0;
        if (m_GpuSampleActive && m_Context && m_DisjointQuery && m_StartQuery) {
            m_Context->Begin(m_DisjointQuery.Get());
            m_Context->End(m_StartQuery.Get());
        }
    }

    void Profiler::EndFrame() {
        auto cpuEnd = std::chrono::high_resolution_clock::now();
        std::chrono::duration<double, std::milli> cpuElapsed = cpuEnd - m_CpuFrameStart;
        m_Metrics.totalCpuFrameTimeMs = cpuElapsed.count();

        if (m_GpuSampleActive && m_Context && m_DisjointQuery && m_EndQuery) {
            m_Context->End(m_EndQuery.Get());
            m_Context->End(m_DisjointQuery.Get());

            // Non-blocking query fetch: DONOTFLUSH on every GetData. The
            // old code passed 0 (blocking) for the start/end timestamps,
            // stalling the CPU until the GPU finished the frame.
            D3D11_QUERY_DATA_TIMESTAMP_DISJOINT disjointData;
            if (m_Context->GetData(m_DisjointQuery.Get(), &disjointData, sizeof(disjointData), D3D11_ASYNC_GETDATA_DONOTFLUSH) == S_OK) {
                if (!disjointData.Disjoint && disjointData.Frequency != 0) {
                    UINT64 start = 0, end = 0;
                    if (m_Context->GetData(m_StartQuery.Get(), &start, sizeof(start), D3D11_ASYNC_GETDATA_DONOTFLUSH) == S_OK &&
                        m_Context->GetData(m_EndQuery.Get(), &end, sizeof(end), D3D11_ASYNC_GETDATA_DONOTFLUSH) == S_OK) {
                        double delta = static_cast<double>(end - start);
                        m_Metrics.totalGpuFrameTimeMs = (delta / static_cast<double>(disjointData.Frequency)) * 1000.0;
                    }
                }
            }
        }

        // VRAM is cached: query at most once per kVramSampleInterval
        // frames from the adapter cached at Initialize, instead of
        // re-walking the COM chain and re-querying every frame.
        if (m_Adapter3 && m_FramesSinceVramQuery >= kVramSampleInterval) {
            DXGI_QUERY_VIDEO_MEMORY_INFO memInfo;
            if (SUCCEEDED(m_Adapter3->QueryVideoMemoryInfo(0, DXGI_MEMORY_SEGMENT_GROUP_LOCAL, &memInfo))) {
                m_Metrics.vramUsageBytes = memInfo.CurrentUsage;
            }
            m_FramesSinceVramQuery = 0;
        }
        ++m_FramesSinceVramQuery;

        m_FrameCounter++;
        m_AccumulatedTime += m_Metrics.totalCpuFrameTimeMs;
        if (m_AccumulatedTime >= 1000.0) {
            m_Metrics.currentFps = static_cast<float>(m_FrameCounter * 1000.0 / m_AccumulatedTime);
            m_FrameCounter = 0;
            m_AccumulatedTime = 0.0;
        }
    }

} // namespace DesktopOverlay
