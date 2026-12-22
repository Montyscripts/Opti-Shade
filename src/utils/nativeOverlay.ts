// ==============================================================================
// OptiShade - bridge between the React control panel and the native D3D11 overlay
//
// The engine reads a tiny key=value command file (written by the Electron main
// process) roughly 25 times a second, so moving a slider here changes the real
// screen almost immediately.
// ==============================================================================

import { useEffect, useState } from 'react';
import { ProcessingMode, ShaderParameters } from '../types';

export interface OverlayMonitor {
  index: number;
  name: string;
  resolution: string;
  isPrimary: boolean;
}

export interface OverlayStatus {
  exeAvailable: boolean;
  processAlive: boolean;
  running: boolean;
  enabled: boolean;
  presenting: boolean;
  live: boolean;
  monitor: number;
  width: number;
  height: number;
  fps: number;
  monitors: OverlayMonitor[];
}

export const EMPTY_STATUS: OverlayStatus = {
  exeAvailable: false,
  processAlive: false,
  running: false,
  enabled: false,
  presenting: false,
  live: false,
  monitor: 0,
  width: 0,
  height: 0,
  fps: 0,
  monitors: []
};

interface OverlayInfo {
  exe?: unknown;
  running?: unknown;
  status?: Partial<OverlayStatus>;
}

interface OptiShadeBridge {
  isElectron: boolean;
  info: () => Promise<OverlayInfo | null>;
  start: (state: Record<string, unknown>) => Promise<{ ok: boolean; error?: string }>;
  stop: () => Promise<{ ok: boolean }>;
  apply: (state: Record<string, unknown>) => Promise<{ ok: boolean }>;
  onStatus: (fn: (status: Partial<OverlayStatus>) => void) => () => void;
}

function bridge(): OptiShadeBridge | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as { optiShade?: OptiShadeBridge }).optiShade;
}

/** True when running inside the Electron shell with the preload loaded. */
export function isNativeOverlaySupported(): boolean {
  return !!bridge();
}

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

export interface NativeOverlayOptions {
  enabled: boolean;
  mode: ProcessingMode;
  monitor?: number;
  /** When true, enhance every connected monitor at once with the same settings. */
  coverAll?: boolean;
}

/**
 * Translate the UI parameter set into the engine's EffectSettings scale.
 *
 * Colour and tone values keep the -100..+100 UI scale (ShaderPipeline divides
 * them by 100). Sharpen and clarity values are normalised to 0..1 here, because
 * the engine passes those straight into the constant buffers.
 */
export function paramsToNativeState(
  params: ShaderParameters,
  options: NativeOverlayOptions
): Record<string, unknown> {
  const state: Record<string, unknown> = {
    enabled: options.enabled,
    mode: options.mode,

    // Master + neural-style controls: normalised 0..1 (skinWarmth -1..+1),
    // the scale ControlChannel clamps on ingest.
    intensity: clamp01(params.intensity / 100),
    localTone: clamp01(params.localTone / 100),
    hdrTone: clamp01(params.hdrTone / 100),
    skinStructure: clamp01(params.skinStructure / 100),
    skinSmoothness: clamp01(params.skinSmoothness / 100),
    skinWarmth: Math.max(-1, Math.min(1, params.skinWarmth / 100)),

    exposure: params.exposure,
    brightness: params.brightness,
    contrast: params.contrast,
    gamma: params.gamma,
    saturation: params.saturation,
    vibrance: params.vibrance,
    hue: params.hue,
    temperature: params.temperature,
    tint: params.tint,
    highlights: params.highlights,
    shadows: params.shadows,
    blacks: params.blacks,
    whites: params.whites,

    sharpenEnabled: params.sharpenEnabled,
    sharpenStrength: clamp01(params.sharpenStrength / 100),
    sharpenRadius: params.sharpenRadius,
    sharpenThreshold: clamp01(params.sharpenThreshold / 100),
    sharpenEdgeSensitivity: clamp01(params.sharpenEdgeSensitivity / 100),

    clarityEnabled: params.clarityEnabled,
    clarityStrength: clamp01(params.clarityStrength / 100),
    clarityRadius: params.clarityRadius,
    clarityThreshold: clamp01(params.clarityThreshold / 100),

    // Texture & Detail (section 6): normalised for the engine.
    textureStrength: Math.max(-1, Math.min(1, (params.textureStrength ?? 0) / 100)),
    dehaze: clamp01((params.dehaze ?? 0) / 100),
    midtonePunch: clamp01((params.midtonePunch ?? 0) / 100),


    vignetteEnabled: params.vignetteEnabled,
    vignetteIntensity: params.vignetteIntensity,
    debandEnabled: params.debandEnabled,
    grainEnabled: params.grainEnabled,
    grainIntensity: params.grainIntensity
    // Every key above traces to a native engine pass — the settings trace
    // check (npm run check:settings) fails if one ever stops reaching a
    // shader uniform.
  };

  if (typeof options.monitor === 'number') {
    state.monitor = options.monitor;
  }
  if (options.coverAll) {
    state.coverAll = true;
  }

  return state;
}

export async function startNativeOverlay(
  params: ShaderParameters,
  options: NativeOverlayOptions
): Promise<{ ok: boolean; error?: string }> {
  const api = bridge();
  if (!api) return { ok: false, error: 'Native overlay is only available in the OptiShade desktop app.' };
  return api.start(paramsToNativeState(params, options));
}

export async function stopNativeOverlay(): Promise<void> {
  const api = bridge();
  if (!api) return;
  await api.stop();
}

// --- throttled live updates -------------------------------------------------
let applyTimer: number | null = null;
let pendingState: Record<string, unknown> | null = null;
const APPLY_INTERVAL_MS = 70;

export function applyNativeOverlay(params: ShaderParameters, options: NativeOverlayOptions): void {
  const api = bridge();
  if (!api) return;

  pendingState = paramsToNativeState(params, options);

  if (applyTimer !== null) return; // a flush is already scheduled

  applyTimer = window.setTimeout(() => {
    applyTimer = null;
    if (!pendingState) return;
    const state = pendingState;
    pendingState = null;
    api.apply(state).catch(() => undefined);
  }, APPLY_INTERVAL_MS);
}

/** Live engine status, pushed from the main process twice a second. */
export function useNativeOverlayStatus(): OverlayStatus {
  const [status, setStatus] = useState<OverlayStatus>(EMPTY_STATUS);

  useEffect(() => {
    const api = bridge();
    if (!api) return;

    const unsubscribe = api.onStatus((next) => {
      setStatus((prev) => ({ ...prev, ...next, monitors: next.monitors ?? prev.monitors }));
    });

    api
      .info()
      .then((info) => {
        if (!info) return;
        setStatus((prev) => ({
          ...prev,
          exeAvailable: !!info.exe,
          processAlive: !!info.running,
          ...(info.status || {})
        }));
      })
      .catch(() => undefined);

    return unsubscribe;
  }, []);

  return status;
}
