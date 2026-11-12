export type ProcessingMode = 'low_latency' | 'balanced' | 'quality';

export type CaptureSourceType = 'desktop' | 'game' | 'cinema' | 'anime' | 'hdr' | 'screen' | 'upload' | 'video_url';

export interface ShaderParameters {
  // 1. Exposure & Brightness
  exposure: number;       // -4.0 to +4.0 EV (default 0.0)
  brightness: number;     // -100 to +100 (default 0)
  contrast: number;       // -100 to +100 (default 0)
  gamma: number;          // 0.2 to 3.0 (default 1.0)
  
  // 2. Color & Temperature
  saturation: number;     // -100 to +100 (default 0)
  vibrance: number;       // -100 to +100 (default 0)
  hue: number;            // -180 to +180 deg (default 0)
  temperature: number;    // -100 (cool) to +100 (warm) (default 0)
  tint: number;           // -100 (green) to +100 (magenta) (default 0)

  // 3. Tonal Curves
  highlights: number;     // -100 to +100 (default 0)
  shadows: number;        // -100 to +100 (default 0)
  blacks: number;         // -100 to +100 (default 0)
  whites: number;         // -100 to +100 (default 0)

  // 4. Sharpening (Edge-aware / CAS style)
  sharpenEnabled: boolean;
  sharpenStrength: number;     // 0 to 100 (default 40)
  sharpenRadius: number;       // 0.5 to 3.0 (default 1.0)
  sharpenThreshold: number;    // 0 to 100 (default 15)
  sharpenEdgeSensitivity: number; // 0 to 100 (default 70)

  // 5. Clarity & Local Contrast
  clarityEnabled: boolean;
  clarityStrength: number;     // 0 to 100 (default 25)
  clarityRadius: number;       // 1 to 10 (default 3)
  clarityThreshold: number;    // 0 to 100 (default 20)

  // 6. 3D LUT
  lutEnabled: boolean;
  lutStrength: number;         // 0 to 100% (default 100)
  activeLutId: string;         // 'none' | 'cinematic_teal' | 'golden_hour' | 'bleach_bypass' | 'anime_pop' | 'matrix_green' | 'custom'

  // 6b. Texture & Detail (section 6)
  textureStrength?: number;    // -100 (smooth) to +100 (texture) (default 0)
  dehaze?: number;             // 0 to 100 (default 0)
  midtonePunch?: number;       // 0 to 100 (default 0)

  // 7. Atmosphere & Refinements
  bloomEnabled: boolean;
  bloomIntensity: number;      // 0 to 100 (default 0)
  bloomThreshold?: number;     // 50 to 95 (default 65)
  vignetteEnabled: boolean;
  vignetteIntensity: number;   // 0 to 100 (default 0)
  debandEnabled: boolean;      // dithering / gradient smoothing
  grainEnabled: boolean;
  grainIntensity: number;      // 0 to 100 (default 0)

  // 8. Depth Stop Visual Enhancement Overlay (Photometric f-stop luminance & HDR zone contours)
  depthStopOverlayEnabled: boolean;
  depthStopMode: 'false_color' | 'contour_bands' | 'hdr_headroom';
  depthStopOpacity: number;    // 0 to 100 (default 75)
}

export interface EnhancementProfile {
  id: string;
  name: string;
  description: string;
  category: 'General' | 'Gaming' | 'Media' | 'Creative';
  params: ShaderParameters;
  isBuiltin: boolean;
}

export interface DiagnosticMetrics {
  gpuName: string;
  vramUsageMB: number;
  resolution: { width: number; height: number };
  captureFps: number;
  processingFps: number;
  gpuFrameTimeMs: number;
  cpuFrameTimeMs: number;
  captureLatencyMs: number;
  shaderProcessingLatencyMs: number;
  presentationLatencyMs: number;
  totalEndToEndLatencyMs: number;
  activePassesCount: number;
  hdrStatus: 'SDR (sRGB)' | 'HDR10 (Rec.2020 PQ)' | 'scRGB FP16';
  captureBackend: 'DXGI Desktop Duplication' | 'Windows Graphics Capture';
  passBreakdown: {
    capture: number;
    colorTransform: number;
    lut3D: number;
    clarity: number;
    adaptiveSharpen: number;
    presentation: number;
  };
}

export interface HotkeyConfig {
  toggleKey: string;      // e.g. "Ctrl+Alt+E"
  nextProfileKey: string; // e.g. "Ctrl+Alt+Right"
  prevProfileKey: string; // e.g. "Ctrl+Alt+Left"
  resetKey: string;       // e.g. "Ctrl+Alt+R"
  emergencyKey: string;   // e.g. "Ctrl+Alt+Esc"
  cycleMonitorKey?: string; // e.g. "Ctrl+Alt+M"
  quitKey?: string;         // e.g. "Ctrl+Alt+Q"
}

export interface MonitorInfo {
  id: number;
  name: string;
  resolution: string;
  refreshRate: number;
  isPrimary: boolean;
  hdrSupported: boolean;
}

export interface WindowInfo {
  hwnd: string;
  title: string;
  processName: string;
}
