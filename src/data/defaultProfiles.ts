import { EnhancementProfile, ShaderParameters } from '../types';

// Canonical base values, matching the native engine defaults in
// native-windows/include/Types.h (EffectSettings). The TS slider scale is
// 0..100 for strengths and -100..+100 for tone values, so 0..1 native values
// are multiplied by 100 here (e.g. sharpenStrength 0.35 -> 35).
// One exception: sharpenThreshold. The native threshold (0.015) has no clean
// TS-slider equivalent — the WebGL shader, the native bridge, and the HLSL
// shader each scale it differently — so the established TS slider value (12)
// is kept instead of a misleading conversion.
export const DEFAULT_SHADER_PARAMS: ShaderParameters = {
  intensity: 100,
  exposure: 0.0,
  brightness: 0,
  contrast: 0,
  gamma: 1.0,
  saturation: 0,
  vibrance: 0,
  hue: 0,
  temperature: 0,
  tint: 0,
  highlights: 0,
  shadows: 0,
  blacks: 0,
  whites: 0,
  sharpenEnabled: true,
  sharpenStrength: 35,
  sharpenRadius: 1.0,
  sharpenThreshold: 12,
  sharpenEdgeSensitivity: 70,
  clarityEnabled: false,
  clarityStrength: 25,
  clarityRadius: 3,
  clarityThreshold: 20,
  textureStrength: 0,
  dehaze: 0,
  midtonePunch: 0,
  localTone: 0,
  hdrTone: 0,
  skinStructure: 0,
  skinSmoothness: 0,
  skinWarmth: 0,
  vignetteEnabled: false,
  vignetteIntensity: 0,
  debandEnabled: true,
  grainEnabled: false,
  grainIntensity: 0,
};

// Built-in one-click presets. Every preset is just a combination of the
// same sliders in the six settings sections — there is no separate
// "preset engine". The first four mirror NeuralScreen's control model
// (Faithful / Natural / Cinematic / Extreme), rebuilt with Opti-Shade's
// own shader controls; the rest are aimed at common uses.
//
// The native engine's built-in list (ProfileManager.cpp /
// default_profiles.json) is THIS list — same names, same order, same
// values in native scale (unified in the Dec 27, 2026 audit; the engine
// previously carried a different set of names, so it could show a look
// the panel had no name for). Presets picked here are also sent to the
// engine as plain values while the panel drives.
export const BUILTIN_PROFILES: EnhancementProfile[] = [
  {
    id: 'faithful',
    name: 'Faithful',
    description: 'As close to the original picture as it gets — just a whisper of sharpening to undo monitor softness.',
    category: 'General',
    isBuiltin: true,
    params: {
      ...DEFAULT_SHADER_PARAMS,
      sharpenEnabled: true,
      sharpenStrength: 20,
      sharpenRadius: 0.9,
      sharpenThreshold: 14,
    }
  },
  {
    id: 'natural',
    name: 'Natural',
    description: 'A gentle, believable lift: light local tone, soft structure, faces keep their shape.',
    category: 'General',
    isBuiltin: true,
    params: {
      ...DEFAULT_SHADER_PARAMS,
      vibrance: 6,
      localTone: 20,
      clarityEnabled: true,
      clarityStrength: 20,
      skinStructure: 15,
      sharpenEnabled: true,
      sharpenStrength: 30,
    }
  },
  {
    id: 'cinema',
    name: 'Cinematic',
    description: 'Filmic HDR tone, warm light, soft vignette — the movie look.',
    category: 'Media',
    isBuiltin: true,
    params: {
      ...DEFAULT_SHADER_PARAMS,
      exposure: 0.15,
      contrast: 18,
      temperature: 8,
      highlights: -10,
      shadows: 8,
      hdrTone: 35,
      localTone: 25,
      midtonePunch: 15,
      clarityEnabled: true,
      clarityStrength: 25,
      sharpenEnabled: true,
      sharpenStrength: 28,
      vignetteEnabled: true,
      vignetteIntensity: 20,
    }
  },
  {
    id: 'extreme',
    name: 'Extreme',
    description: 'Everything turned up: heavy local tone, structure and texture. The overdrive look — handle with care.',
    category: 'Creative',
    isBuiltin: true,
    params: {
      ...DEFAULT_SHADER_PARAMS,
      contrast: 18,
      vibrance: 25,
      hdrTone: 55,
      localTone: 60,
      midtonePunch: 30,
      dehaze: 15,
      clarityEnabled: true,
      clarityStrength: 55,
      clarityRadius: 4,
      textureStrength: 35,
      skinStructure: 40,
      sharpenEnabled: true,
      sharpenStrength: 60,
    }
  },
  {
    id: 'video',
    name: 'Video',
    description: 'Made for watching people on screen: faces get structure and a touch of smoothing, light gets an HDR-style roll-off.',
    category: 'Media',
    isBuiltin: true,
    params: {
      ...DEFAULT_SHADER_PARAMS,
      saturation: 8,
      vibrance: 10,
      localTone: 30,
      hdrTone: 30,
      clarityEnabled: true,
      clarityStrength: 30,
      skinStructure: 30,
      skinSmoothness: 20,
      skinWarmth: 8,
      sharpenEnabled: true,
      sharpenStrength: 35,
    }
  },
  {
    id: 'game',
    name: 'Gaming',
    description: 'Shadow lift so enemies stop hiding in the dark, strong clarity and fast adaptive sharpening.',
    category: 'Gaming',
    isBuiltin: true,
    params: {
      ...DEFAULT_SHADER_PARAMS,
      contrast: 14,
      vibrance: 20,
      shadows: 18,
      localTone: 35,
      textureStrength: 15,
      clarityEnabled: true,
      clarityStrength: 25,
      sharpenEnabled: true,
      sharpenStrength: 52,
      sharpenEdgeSensitivity: 80,
    }
  },
  {
    id: 'hdr_enhancement',
    name: 'HDR Pop',
    description: 'Wide-range highlight expansion, HDR-style tone curve and micro-contrast. The big, bright look.',
    category: 'Media',
    isBuiltin: true,
    params: {
      ...DEFAULT_SHADER_PARAMS,
      exposure: 0.25,
      contrast: 16,
      highlights: 20,
      whites: 14,
      shadows: 12,
      hdrTone: 50,
      localTone: 30,
      midtonePunch: 20,
      clarityEnabled: true,
      clarityStrength: 30,
      sharpenEnabled: true,
      sharpenStrength: 38,
    }
  },
  {
    id: 'night',
    name: 'Night / Eye Care',
    description: 'Subdued glare, warm amber bias and softened contrast to prevent eye fatigue on late nights.',
    category: 'General',
    isBuiltin: true,
    params: {
      ...DEFAULT_SHADER_PARAMS,
      brightness: -12,
      contrast: -6,
      gamma: 1.1,
      temperature: 38,
      tint: 4,
      highlights: -25,
      whites: -20,
      saturation: -10,
      sharpenEnabled: true,
      sharpenStrength: 20,
    }
  }
];

export const DEFAULT_PROFILES = BUILTIN_PROFILES;
