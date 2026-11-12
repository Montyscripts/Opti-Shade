import React, { useState, useRef } from 'react';
import {
  RotateCcw,
  Sliders,
  Sun,
  Eye,
  Layers,
  Sparkles,
  Palette,
  Scan,
  Film,
  Zap,
  BookmarkPlus,
  Download,
  Upload,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  HelpCircle
} from 'lucide-react';
import { ShaderParameters, EnhancementProfile } from '../types';

interface ParameterControlsProps {
  params: ShaderParameters;
  onChange: (params: ShaderParameters) => void;
  onReset: () => void;
  activeProfile?: EnhancementProfile;
  onOpenSaveModal?: () => void;
  onUpdateActiveProfile?: () => void;
  onExportProfile?: () => void;
  onImportProfile?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  defaultExpanded?: boolean;
}

interface TabTooltip {
  id: string;
  title: string;
  badge: string;
  whatItDoes: string;
  howToUse: string;
}

const TAB_TOOLTIPS: Record<string, TabTooltip> = {
  pipeline_main: {
    id: 'pipeline_main',
    title: 'GPU Shader Pipeline Parameters',
    badge: 'Real-Time Graphics Engine',
    whatItDoes: 'Controls live GPU post-processing effects applied to your display in real time with near-zero latency (< 0.5 ms). Tweak lighting, color grades, and adaptive sharpness.',
    howToUse: 'Click this header bar to expand or collapse your parameter controls. Tune sliders and save your favorite look as a preset profile.'
  },
  exposure_tone: {
    id: 'exposure_tone',
    title: '1. Exposure & Dynamic Tone',
    badge: 'Camera Lighting & Dynamic Range',
    whatItDoes: 'Acts like a camera lens aperture and tone curve. It adjusts overall light intensity, reveals hidden details in dark shadows, and tames blinding bright spots without washing out your picture.',
    howToUse: 'If a game or video is too dark, raise Shadows (+20%) or Exposure (+0.5 EV). If the picture looks foggy or faded, increase Contrast (+10%).'
  },
  texture_detail: {
    id: 'texture_detail',
    title: '6. Texture & Detail',
    badge: 'Fine Detail, Haze & Punch',
    whatItDoes: 'Texture boosts (or softens) the fine surface detail in skin, fabric, foliage and stone without crunching hard edges. Dehaze cuts through fog and washed-out looks. Midtone Punch adds depth by deepening the middle of the tone curve.',
    howToUse: 'Start with Texture around +20 for crisper surfaces, or go negative for a smoother look. Add Dehaze +10 to +30 on foggy or faded scenes. Midtone Punch +20 gives a richer, more dimensional image.'
  },
  color_lut: {
    id: 'color_lut',
    title: '2. Color, Balance & 3D LUT',
    badge: 'Vibrance & Film Color Grading',
    whatItDoes: 'Controls color richness, warmth (temperature), and hue. Also includes hardware 3D LUT (Look-Up Table) support to apply instant Hollywood film grades, sci-fi greens, or anime pops directly on your GPU.',
    howToUse: 'Use Vibrance to boost dull colors without making skin tones look orange. Enable the 3D LUT toggle below to test cinematic film profiles.'
  },
  lut_hardware: {
    id: 'lut_hardware',
    title: 'Hardware 3D LUT (.cube)',
    badge: 'Hollywood Cinema Color Profiles',
    whatItDoes: 'A 3D Look-Up Table (LUT) is a professional color-grading filter. It instantly remaps every pixel on the GPU to give scenes a movie-grade aesthetic with zero frame drops.',
    howToUse: 'Turn on the toggle, pick a preset like "Sci-Fi Matrix Green" or "Cinematic Teal & Orange", and use LUT Intensity to blend it to your taste.'
  },
  cas_sharpening: {
    id: 'cas_sharpening',
    title: '3. CAS Adaptive Sharpening',
    badge: 'Smart Edge Clarity (No Noise)',
    whatItDoes: 'Contrast-Adaptive Sharpening (CAS) smartly sharpens blurry textures and fine details while keeping smooth surfaces (like skies or walls) free of grainy noise. It avoids ugly white halo rings around objects.',
    howToUse: 'Set Sharpen Strength between 25% and 50% to make 1080p content look like crisp 1440p, or to remove motion blur during fast gameplay.'
  },
  clarity_hdr: {
    id: 'clarity_hdr',
    title: '4. Clarity & HDR Specular Bloom',
    badge: 'Tactile 3D Depth & Light Radiance',
    whatItDoes: 'Combines bilateral clarity (local contrast in midtones) to make objects pop off the screen with 3D depth, and adds HDR specular bloom that makes bright lights, torches, and neon glow like real optical cameras.',
    howToUse: 'Turn this on to give flat scenes extra punch. Bloom looks spectacular in night scenes, neon cities, or fantasy games for a high-budget HDR look.'
  },
  bilateral_clarity: {
    id: 'bilateral_clarity',
    title: 'Bilateral Clarity (Local Contrast)',
    badge: 'Tactile Texture Pop',
    whatItDoes: 'Enhances contrast specifically in mid-frequency textures (fabric, stone, hair, grass) while keeping large smooth gradients clean. It makes flat images feel tangible and three-dimensional.',
    howToUse: 'Keep Clarity Strength between 15% and 35% for natural photographic punch without looking overly harsh.'
  },
  specular_bloom: {
    id: 'specular_bloom',
    title: 'HDR Specular Bloom & Glow',
    badge: 'Radiant Optical Light Bloom',
    whatItDoes: 'Detects the most intense light sources on your screen (sun, neon signs, headlights, lasers) and casts a soft atmospheric light bleed around them, mimicking real-world camera lenses.',
    howToUse: 'Enable for movies or games with neon, lasers, or sunlight. Lower the Specular Threshold to make more lights glow, or raise it to keep glow only on bright highlights.'
  },
  photometric_depth: {
    id: 'photometric_depth',
    title: '5. Photometric Depth Stops & Optics',
    badge: 'Exposure Heatmap & Film Optics',
    whatItDoes: 'Professional cinematographer tools! Overlays false-color exposure heatmaps (ARRI/RED cinema camera standard) to spot crushed darks and clipped whites, plus analog lens effects like Vignette and Film Grain.',
    howToUse: 'Turn on Stop Visualization to check monitor exposure calibration (green is optimal mid-gray). Use Vignette to draw the viewer’s eye toward the screen center.'
  },
  depth_modes: {
    id: 'depth_modes',
    title: 'Stop Visualization Modes',
    badge: 'Cinematography Heatmaps',
    whatItDoes: 'Overlays visual false colors calibrated around 18% photographic mid-gray (0 EV, bright green). Purple/blue shows crushed darks; red/white shows blown-out highlights.',
    howToUse: 'Use False Color to audit whether your game brightness or monitor gamma is crushing shadow details or clipping skies.'
  },
  film_optics: {
    id: 'film_optics',
    title: 'Film Optics & Debanding',
    badge: 'Analog Lens Atmosphere',
    whatItDoes: 'Applies a classic optical corner vignette to focus attention inward, along with fine dithered film grain that smooths out ugly digital color banding in dark skies and shadowy gradients.',
    howToUse: 'Add a touch of Vignette (15–30%) for cinematic focus, and Film Grain (10–20%) to eliminate blocky color steps in dark scenes.'
  }
};

export const ParameterControls: React.FC<ParameterControlsProps> = ({
  params,
  onChange,
  onReset,
  activeProfile,
  onOpenSaveModal,
  onUpdateActiveProfile,
  onExportProfile,
  onImportProfile,
  defaultExpanded = false
}) => {
  const [isExpanded, setIsExpanded] = useState<boolean>(defaultExpanded);
  const [activeTooltip, setActiveTooltip] = useState<TabTooltip | null>(null);
  const [mousePos, setMousePos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const handleShowTooltip = (id: string, e: React.MouseEvent) => {
    const item = TAB_TOOLTIPS[id];
    if (item) {
      setActiveTooltip(item);
      setMousePos({ x: e.clientX, y: e.clientY });
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    setMousePos({ x: e.clientX, y: e.clientY });
  };

  const handleHideTooltip = () => {
    setActiveTooltip(null);
  };

  const update = <K extends keyof ShaderParameters>(key: K, value: ShaderParameters[K]) => {
    onChange({ ...params, [key]: value });
  };

  const isCustomProfile = activeProfile && !activeProfile.isBuiltin;

  const renderSlider = (
    id: string,
    label: string,
    value: number,
    min: number,
    max: number,
    step: number,
    defaultValue: number,
    unit: string,
    onChangeVal: (val: number) => void,
    description?: string
  ) => {
    const isModified = value !== defaultValue;
    return (
      <div className="flex flex-col gap-1.5 text-xs group" title={description}>
        <div className="flex items-center justify-between">
          <label htmlFor={id} className="text-zinc-300 font-medium select-none flex items-center gap-1.5 text-xs cursor-pointer">
            <span className="w-1.5 h-1.5 rounded-full bg-[#00ff66] shadow-[0_0_6px_rgba(0,255,102,0.8)]" />
            {label}
          </label>
          <div className="flex items-center gap-1.5 font-mono">
            <span className="text-[#00ff66] font-semibold text-[11px] bg-[#00ff66]/10 px-1.5 py-0.5 rounded-md border border-[#00ff66]/30 shadow-[0_0_8px_rgba(0,255,102,0.15)]">
              {value > 0 && unit !== 'x' && unit !== ' EV' && unit !== '°' ? `+${value}` : value}
              {unit}
            </span>
            {isModified && (
              <button
                onClick={() => onChangeVal(defaultValue)}
                title="Reset to default"
                className="text-zinc-500 hover:text-[#00ff66] transition-colors p-0.5 rounded hover:bg-white/[0.04]"
              >
                <RotateCcw className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChangeVal(parseFloat(e.target.value))}
          className="w-full"
        />
      </div>
    );
  };

  return (
    <div className="bg-[#080b10]/90 border border-white/[0.08] rounded-2xl p-5 flex flex-col gap-5 text-zinc-200 shadow-xl backdrop-blur-xl transition-all relative">
      {/* Header with Expand/Collapse Toggle & Quick Actions */}
      <div className={`flex flex-wrap items-center justify-between gap-3 ${isExpanded ? 'border-b border-white/[0.06] pb-4' : ''}`}>
        <button
          type="button"
          onClick={() => setIsExpanded(!isExpanded)}
          onMouseEnter={(e) => handleShowTooltip('pipeline_main', e)}
          onMouseMove={handleMouseMove}
          onMouseLeave={handleHideTooltip}
          className="flex items-center gap-3 text-left group cursor-pointer focus:outline-none select-none"
          title={isExpanded ? 'Click to collapse GPU parameters' : 'Click to expand GPU parameters'}
        >
          <div className="w-8 h-8 rounded-xl bg-[#00ff66]/10 border border-[#00ff66]/30 group-hover:border-[#00ff66] flex items-center justify-center text-[#00ff66] shadow-[0_0_12px_rgba(0,255,102,0.2)] transition-colors">
            <Sliders className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-white tracking-tight font-display flex flex-wrap items-center gap-2 group-hover:text-[#00ff66] transition-colors">
              GPU Shader Pipeline Parameters
              <span className="text-[10px] font-mono font-medium text-[#00ff66] bg-[#00ff66]/10 border border-[#00ff66]/30 px-2 py-0.5 rounded-full shadow-[0_0_8px_rgba(0,255,102,0.25)]">
                Zero Latency
              </span>
              {activeProfile && (
                <span className="text-[10px] font-mono text-zinc-300 bg-white/[0.05] border border-white/[0.08] px-2 py-0.5 rounded-full">
                  Profile: {activeProfile.name}
                </span>
              )}
              <span className="text-[10px] font-mono text-[#00ff66]/80 group-hover:text-[#00ff66] bg-[#00ff66]/10 px-2 py-0.5 rounded-full border border-[#00ff66]/30 flex items-center gap-1">
                <HelpCircle className="w-3 h-3" />
                <span>Hover for Info</span>
              </span>
              <span className="text-xs text-zinc-400 ml-1 flex items-center gap-1 font-sans font-normal">
                {isExpanded ? (
                  <>
                    <ChevronUp className="w-4 h-4 text-[#00ff66]" />
                    <span className="text-[11px] text-[#00ff66]">Hide</span>
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-4 h-4 text-zinc-400 group-hover:text-[#00ff66]" />
                    <span className="text-[11px] text-zinc-400 group-hover:text-[#00ff66]">Tune Parameters</span>
                  </>
                )}
              </span>
            </h2>
          </div>
        </button>

        <div className="flex items-center gap-2 flex-wrap">
          {onOpenSaveModal && (
            <button
              onClick={onOpenSaveModal}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#00ff66]/15 hover:bg-[#00ff66]/25 text-[#00ff66] border border-[#00ff66]/40 text-xs font-semibold shadow-[0_0_10px_rgba(0,255,102,0.15)] transition-all"
              title="Save current slider values as a new profile"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              <span>Save As Profile</span>
            </button>
          )}

          {isCustomProfile && onUpdateActiveProfile && (
            <button
              onClick={onUpdateActiveProfile}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-emerald-300 border border-emerald-500/30 text-xs font-medium transition-all"
              title="Save slider changes directly into active custom profile"
            >
              <RefreshCw className="w-3.5 h-3.5 text-emerald-400" />
              <span>Update Profile</span>
            </button>
          )}

          {onExportProfile && (
            <button
              onClick={onExportProfile}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] text-zinc-300 hover:text-white border border-white/[0.06] text-xs font-medium transition-all"
              title="Export current profile parameters as custom_profile.json"
            >
              <Download className="w-3.5 h-3.5 text-zinc-400" />
              <span>Export</span>
            </button>
          )}

          {onImportProfile && (
            <label
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] text-zinc-300 hover:text-white border border-white/[0.06] text-xs font-medium transition-all cursor-pointer"
              title="Import saved profile JSON"
            >
              <Upload className="w-3.5 h-3.5 text-zinc-400" />
              <span>Import</span>
              <input
                type="file"
                accept=".json"
                onChange={onImportProfile}
                className="hidden"
              />
            </label>
          )}

          <button
            onClick={onReset}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:text-[#00ff66] bg-white/[0.03] hover:bg-[#00ff66]/10 rounded-xl border border-white/[0.06] hover:border-[#00ff66]/40 transition-all shadow-xs"
            title="Reset parameters back to profile defaults"
          >
            <RotateCcw className="w-3.5 h-3.5 text-zinc-400 group-hover:text-[#00ff66]" />
            Reset Defaults
          </button>

          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] text-zinc-300 hover:text-[#00ff66] border border-white/[0.08] text-xs font-medium transition-all"
            title={isExpanded ? 'Collapse parameters' : 'Expand parameters'}
          >
            {isExpanded ? (
              <>
                <ChevronUp className="w-3.5 h-3.5 text-[#00ff66]" />
                <span>Collapse</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span>Expand Controls</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* 5 Tuned Pipeline Sections (Collapsible) */}
      {isExpanded && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 pt-1 animate-in fade-in duration-200">
        
        {/* Section 1: Fused Exposure & Tonal Balance */}
        <div className="bg-[#05070c]/85 border border-white/[0.06] hover:border-[#00ff66]/30 transition-all rounded-2xl p-4 flex flex-col gap-4 shadow-sm">
          <div 
            onMouseEnter={(e) => handleShowTooltip('exposure_tone', e)}
            onMouseMove={handleMouseMove}
            onMouseLeave={handleHideTooltip}
            className="flex items-center justify-between border-b border-white/[0.06] pb-3 cursor-help group/tab select-none"
          >
            <div className="flex items-center gap-2">
              <Sun className="w-4 h-4 text-[#00ff66] group-hover/tab:scale-110 transition-transform" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-200 font-display group-hover/tab:text-[#00ff66] transition-colors">
                1. Exposure &amp; Dynamic Tone
              </h3>
            </div>
            <span className="text-[10px] font-mono text-[#00ff66]/80 group-hover/tab:text-[#00ff66] bg-[#00ff66]/10 px-2 py-0.5 rounded-full border border-[#00ff66]/30 group-hover/tab:border-[#00ff66]/60 flex items-center gap-1 shadow-[0_0_6px_rgba(0,255,102,0.15)] transition-all">
              <HelpCircle className="w-3 h-3" />
              <span>What's this?</span>
            </span>
          </div>
          {renderSlider('p-exposure', 'Exposure', params.exposure, -4.0, 4.0, 0.05, 0.0, ' EV', (v) => update('exposure', v), 'Overall camera light gathering (EV). Positive brightens; negative darkens.')}
          {renderSlider('p-brightness', 'Brightness', params.brightness, -100, 100, 1, 0, '%', (v) => update('brightness', v), 'Lifts or lowers baseline luminance across all pixels.')}
          {renderSlider('p-contrast', 'Contrast', params.contrast, -100, 100, 1, 0, '%', (v) => update('contrast', v), 'Separates lights from darks for crisp punch.')}
          {renderSlider('p-gamma', 'Gamma', params.gamma, 0.2, 3.0, 0.05, 1.0, '', (v) => update('gamma', v), 'Midtone curve adjustment without clipping darks or whites.')}
          {renderSlider('p-highlights', 'Highlights', params.highlights, -100, 100, 1, 0, '%', (v) => update('highlights', v), 'Recovers or boosts bright regions like skies and lamps.')}
          {renderSlider('p-shadows', 'Shadows', params.shadows, -100, 100, 1, 0, '%', (v) => update('shadows', v), 'Lifts dark shadows to reveal hidden details.')}
          {renderSlider('p-whites', 'Whites', params.whites, -100, 100, 1, 0, '%', (v) => update('whites', v), 'Adjusts the maximum white clipping ceiling.')}
          {renderSlider('p-blacks', 'Blacks', params.blacks, -100, 100, 1, 0, '%', (v) => update('blacks', v), 'Sets the deepest black level baseline.')}
        </div>

        {/* Section 2: Color, White Balance & 3D LUT */}
        <div className="bg-[#05070c]/85 border border-white/[0.06] hover:border-[#00ff66]/30 transition-all rounded-2xl p-4 flex flex-col gap-4 shadow-sm">
          <div 
            onMouseEnter={(e) => handleShowTooltip('color_lut', e)}
            onMouseMove={handleMouseMove}
            onMouseLeave={handleHideTooltip}
            className="flex items-center justify-between border-b border-white/[0.06] pb-3 cursor-help group/tab select-none"
          >
            <div className="flex items-center gap-2">
              <Palette className="w-4 h-4 text-[#00ff66] group-hover/tab:scale-110 transition-transform" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-200 font-display group-hover/tab:text-[#00ff66] transition-colors">
                2. Color, Balance &amp; 3D LUT
              </h3>
            </div>
            <span className="text-[10px] font-mono text-[#00ff66]/80 group-hover/tab:text-[#00ff66] bg-[#00ff66]/10 px-2 py-0.5 rounded-full border border-[#00ff66]/30 group-hover/tab:border-[#00ff66]/60 flex items-center gap-1 shadow-[0_0_6px_rgba(0,255,102,0.15)] transition-all">
              <HelpCircle className="w-3 h-3" />
              <span>What's this?</span>
            </span>
          </div>
          {renderSlider('p-saturation', 'Saturation', params.saturation, -100, 100, 1, 10, '%', (v) => update('saturation', v), 'Controls global color saturation across all hues.')}
          {renderSlider('p-vibrance', 'Vibrance (Skin Protect)', params.vibrance, -100, 100, 1, -50, '%', (v) => update('vibrance', v), 'Boosts muted colors while keeping human skin tones natural.')}
          {renderSlider('p-hue', 'Hue Angle', params.hue, -180, 180, 1, 0, '°', (v) => update('hue', v), 'Rotates hue angle across the color spectrum.')}
          {renderSlider('p-temp', 'Temperature (Cool/Warm)', params.temperature, -100, 100, 1, 10, '', (v) => update('temperature', v), 'Cool blue (left) to golden sunset warmth (right).')}
          {renderSlider('p-tint', 'Tint (Green/Magenta)', params.tint, -100, 100, 1, 0, '', (v) => update('tint', v), 'Balances green versus magenta color cast.')}

          {/* 3D LUT controls */}
          <div className="border-t border-white/[0.06] pt-3 flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <span 
                onMouseEnter={(e) => handleShowTooltip('lut_hardware', e)}
                onMouseMove={handleMouseMove}
                onMouseLeave={handleHideTooltip}
                className="text-xs font-semibold text-zinc-300 flex items-center gap-2 cursor-help hover:text-[#00ff66] transition-colors group/subtab"
              >
                <Layers className="w-3.5 h-3.5 text-[#00ff66]" />
                Hardware 3D LUT (.cube)
                <span className="text-[10px] font-mono text-[#00ff66]/70 group-hover/subtab:text-[#00ff66] flex items-center gap-0.5">
                  <HelpCircle className="w-3 h-3" />
                </span>
              </span>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={params.lutEnabled}
                  onChange={(e) => update('lutEnabled', e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-8 h-4.5 bg-zinc-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-black after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-zinc-300 after:border after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-[#00ff66] peer-checked:shadow-[0_0_10px_rgba(0,255,102,0.6)]"></div>
              </label>
            </div>
            {params.lutEnabled && (
              <>
                <select
                  value={params.activeLutId}
                  onChange={(e) => update('activeLutId', e.target.value)}
                  className="bg-[#07080d] border border-white/[0.08] rounded-xl p-2 text-xs text-zinc-200 outline-none focus:border-[#00ff66] transition-colors"
                >
                  <option value="none">None (Identity Neutral)</option>
                  <option value="matrix_green">Sci-Fi Matrix Phosphor Green</option>
                  <option value="cinematic_teal">Cinematic Teal &amp; Orange</option>
                  <option value="golden_hour">Golden Hour Warmth</option>
                  <option value="bleach_bypass">Bleach Bypass Gritty</option>
                  <option value="anime_pop">Anime Cel-Shaded Pop</option>
                </select>
                {renderSlider('p-lut-str', 'LUT Intensity', params.lutStrength, 0, 100, 1, 100, '%', (v) => update('lutStrength', v), 'Blend intensity of the selected 3D color lookup table.')}
              </>
            )}
          </div>
        </div>

        {/* Section 3: Adaptive CAS Sharpening */}
        <div className="bg-[#05070c]/85 border border-white/[0.06] hover:border-[#00ff66]/30 transition-all rounded-2xl p-4 flex flex-col gap-4 shadow-sm">
          <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
            <div 
              onMouseEnter={(e) => handleShowTooltip('cas_sharpening', e)}
              onMouseMove={handleMouseMove}
              onMouseLeave={handleHideTooltip}
              className="flex items-center gap-2 cursor-help group/tab select-none"
            >
              <Eye className="w-4 h-4 text-[#00ff66] group-hover/tab:scale-110 transition-transform" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-200 font-display group-hover/tab:text-[#00ff66] transition-colors">
                3. CAS Adaptive Sharpening
              </h3>
              <span className="text-[10px] font-mono text-[#00ff66]/80 group-hover/tab:text-[#00ff66] bg-[#00ff66]/10 px-2 py-0.5 rounded-full border border-[#00ff66]/30 group-hover/tab:border-[#00ff66]/60 flex items-center gap-1 shadow-[0_0_6px_rgba(0,255,102,0.15)] transition-all">
                <HelpCircle className="w-3 h-3" />
                <span className="hidden sm:inline">What's this?</span>
              </span>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={params.sharpenEnabled}
                onChange={(e) => update('sharpenEnabled', e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-8 h-4.5 bg-zinc-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-black after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-zinc-300 after:border after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-[#00ff66] peer-checked:shadow-[0_0_10px_rgba(0,255,102,0.6)]"></div>
            </label>
          </div>

          {renderSlider('p-sharp-str', 'Sharpen Strength', params.sharpenStrength, 0, 100, 1, 35, '%', (v) => update('sharpenStrength', v), 'Strength of contrast-adaptive edge sharpening.')}
          {renderSlider('p-sharp-rad', 'Sample Radius', params.sharpenRadius, 0.5, 2.5, 0.1, 1.0, 'x', (v) => update('sharpenRadius', v), 'Pixel neighborhood radius for gradient edge evaluation.')}
          {renderSlider('p-sharp-thr', 'Flat Noise Threshold', params.sharpenThreshold, 0, 50, 1, 12, '', (v) => update('sharpenThreshold', v), 'Suppresses sharpening on flat surfaces like skies or walls to prevent noise.')}
          {renderSlider('p-sharp-edge', 'Anti-Ringing Sensitivity', params.sharpenEdgeSensitivity, 0, 100, 1, 70, '%', (v) => update('sharpenEdgeSensitivity', v), 'Prevents white glowing halo rings around high-contrast edges.')}

          <div className="text-[10px] text-zinc-400 bg-white/[0.02] p-2.5 rounded-xl border border-white/[0.06] leading-relaxed">
            <span className="text-[#00ff66] font-semibold">Contrast-Adaptive Filter:</span> Sharpens high-contrast edge gradients while preventing noise amplification on flat surfaces.
          </div>
        </div>

        {/* Section 4: Clarity & HDR Specular Bloom */}
        <div className="bg-[#05070c]/85 border border-white/[0.06] hover:border-[#00ff66]/30 transition-all rounded-2xl p-4 flex flex-col gap-4 shadow-sm">
          <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
            <div 
              onMouseEnter={(e) => handleShowTooltip('clarity_hdr', e)}
              onMouseMove={handleMouseMove}
              onMouseLeave={handleHideTooltip}
              className="flex items-center gap-2 cursor-help group/tab select-none"
            >
              <Sparkles className="w-4 h-4 text-[#00ff66] group-hover/tab:scale-110 transition-transform" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-200 font-display group-hover/tab:text-[#00ff66] transition-colors">
                4. Clarity &amp; HDR Specular Bloom
              </h3>
              <span className="text-[10px] font-mono text-[#00ff66]/80 group-hover/tab:text-[#00ff66] bg-[#00ff66]/10 px-2 py-0.5 rounded-full border border-[#00ff66]/30 group-hover/tab:border-[#00ff66]/60 flex items-center gap-1 shadow-[0_0_6px_rgba(0,255,102,0.15)] transition-all">
                <HelpCircle className="w-3 h-3" />
                <span className="hidden sm:inline">What's this?</span>
              </span>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={params.clarityEnabled || params.bloomEnabled}
                onChange={(e) => {
                  const state = e.target.checked;
                  update('clarityEnabled', state);
                  update('bloomEnabled', state);
                }}
                className="sr-only peer"
              />
              <div className="w-8 h-4.5 bg-zinc-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-black after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-zinc-300 after:border after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-[#00ff66] peer-checked:shadow-[0_0_10px_rgba(0,255,102,0.6)]"></div>
            </label>
          </div>

          {/* Clarity Sub-Group */}
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-xs">
              <span 
                onMouseEnter={(e) => handleShowTooltip('bilateral_clarity', e)}
                onMouseMove={handleMouseMove}
                onMouseLeave={handleHideTooltip}
                className="font-semibold text-zinc-300 flex items-center gap-1.5 cursor-help hover:text-[#00ff66] transition-colors group/subtab"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-[#00ff66]" />
                Bilateral Clarity (Local Contrast)
                <span className="text-[10px] font-mono text-[#00ff66]/70 group-hover/subtab:text-[#00ff66] flex items-center gap-0.5">
                  <HelpCircle className="w-3 h-3" />
                </span>
              </span>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={params.clarityEnabled}
                  onChange={(e) => update('clarityEnabled', e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-7 h-4 bg-zinc-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-black after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-zinc-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-[#00ff66]"></div>
              </label>
            </div>
            {params.clarityEnabled && (
              <>
                {renderSlider('p-clar-str', 'Clarity Strength', params.clarityStrength, 0, 100, 1, 20, '%', (v) => update('clarityStrength', v), 'Bilateral midtone contrast boost for tactile depth.')}
                {renderSlider('p-clar-rad', 'Bilateral Radius', params.clarityRadius, 1, 8, 1, 3, 'px', (v) => update('clarityRadius', v), 'Spatial pixel radius for local contrast calculation.')}
                {renderSlider('p-clar-thr', 'Edge Preservation', params.clarityThreshold, 0, 50, 1, 20, '', (v) => update('clarityThreshold', v), 'Protects sharp boundary edges during local contrast enhancement.')}
              </>
            )}
          </div>

          {/* HDR Specular Bloom Sub-Group */}
          <div className="border-t border-white/[0.06] pt-3 flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-xs">
              <span 
                onMouseEnter={(e) => handleShowTooltip('specular_bloom', e)}
                onMouseMove={handleMouseMove}
                onMouseLeave={handleHideTooltip}
                className="font-semibold text-zinc-300 flex items-center gap-1.5 cursor-help hover:text-[#00ff66] transition-colors group/subtab"
              >
                <Zap className="w-3.5 h-3.5 text-[#00ff66]" />
                HDR Specular Bloom &amp; Glow
                <span className="text-[10px] font-mono text-[#00ff66]/70 group-hover/subtab:text-[#00ff66] flex items-center gap-0.5">
                  <HelpCircle className="w-3 h-3" />
                </span>
              </span>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={params.bloomEnabled}
                  onChange={(e) => update('bloomEnabled', e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-7 h-4 bg-zinc-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-black after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-zinc-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-[#00ff66]"></div>
              </label>
            </div>
            {params.bloomEnabled && (
              <>
                {renderSlider('p-bloom-int', 'Bloom Glow Intensity', params.bloomIntensity, 0, 100, 1, 15, '%', (v) => update('bloomIntensity', v), 'Intensity of radiant optical bloom on bright pixels.')}
                {renderSlider('p-bloom-thr', 'Specular Threshold', params.bloomThreshold ?? 65, 50, 95, 1, 65, '%', (v) => update('bloomThreshold', v), 'Luminance threshold required before pixels emit bloom glow.')}
              </>
            )}
          </div>
        </div>

        {/* Section 5: Photometric Depth Stops & Film Optics */}
        <div className="bg-[#05070c]/85 border border-white/[0.06] hover:border-[#00ff66]/30 transition-all rounded-2xl p-4 flex flex-col gap-4 shadow-sm">
          <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
            <div 
              onMouseEnter={(e) => handleShowTooltip('photometric_depth', e)}
              onMouseMove={handleMouseMove}
              onMouseLeave={handleHideTooltip}
              className="flex items-center gap-2 cursor-help group/tab select-none"
            >
              <Scan className="w-4 h-4 text-[#00ff66] group-hover/tab:scale-110 transition-transform" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-200 font-display group-hover/tab:text-[#00ff66] transition-colors">
                5. Photometric Depth Stops &amp; Optics
              </h3>
              <span className="text-[10px] font-mono text-[#00ff66]/80 group-hover/tab:text-[#00ff66] bg-[#00ff66]/10 px-2 py-0.5 rounded-full border border-[#00ff66]/30 group-hover/tab:border-[#00ff66]/60 flex items-center gap-1 shadow-[0_0_6px_rgba(0,255,102,0.15)] transition-all">
                <HelpCircle className="w-3 h-3" />
                <span className="hidden sm:inline">What's this?</span>
              </span>
            </div>
            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                checked={params.depthStopOverlayEnabled}
                onChange={(e) => update('depthStopOverlayEnabled', e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-8 h-4.5 bg-zinc-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-black after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-zinc-300 after:border after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-[#00ff66] peer-checked:shadow-[0_0_10px_rgba(0,255,102,0.6)]"></div>
            </label>
          </div>

          <div className="flex flex-col gap-1.5 text-xs">
            <label 
              onMouseEnter={(e) => handleShowTooltip('depth_modes', e)}
              onMouseMove={handleMouseMove}
              onMouseLeave={handleHideTooltip}
              className="text-zinc-300 font-medium flex items-center gap-1.5 cursor-help hover:text-[#00ff66] transition-colors group/subtab"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-[#00ff66]" />
              Stop Visualization Mode
              <span className="text-[10px] font-mono text-[#00ff66]/70 group-hover/subtab:text-[#00ff66] flex items-center gap-0.5">
                <HelpCircle className="w-3 h-3" />
              </span>
            </label>
            <select
              value={params.depthStopMode}
              onChange={(e) => update('depthStopMode', e.target.value as any)}
              className="bg-[#07080d] border border-white/[0.08] rounded-xl p-2 text-xs text-zinc-200 outline-none focus:border-[#00ff66] transition-colors"
            >
              <option value="false_color">Photometric False Color (ARRI/RED EV Stops)</option>
              <option value="contour_bands">Dynamic Iso-Stop Contour Zebra Bands</option>
              <option value="hdr_headroom">HDR Dynamic Headroom Expansion Heatmap</option>
            </select>
          </div>

          {renderSlider('p-depth-op', 'Overlay Blend Opacity', params.depthStopOpacity ?? 75, 10, 100, 1, 75, '%', (v) => update('depthStopOpacity', v), 'Opacity of the false color EV stop heatmap overlay.')}

          {/* Film Optics & Atmosphere Sub-controls */}
          <div className="border-t border-white/[0.06] pt-3 flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-xs">
              <span 
                onMouseEnter={(e) => handleShowTooltip('film_optics', e)}
                onMouseMove={handleMouseMove}
                onMouseLeave={handleHideTooltip}
                className="font-semibold text-zinc-300 flex items-center gap-1.5 cursor-help hover:text-[#00ff66] transition-colors group/subtab"
              >
                <Film className="w-3.5 h-3.5 text-[#00ff66]" />
                Film Optics &amp; Debanding
                <span className="text-[10px] font-mono text-[#00ff66]/70 group-hover/subtab:text-[#00ff66] flex items-center gap-0.5">
                  <HelpCircle className="w-3 h-3" />
                </span>
              </span>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={params.debandEnabled}
                  onChange={(e) => update('debandEnabled', e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-7 h-4 bg-zinc-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-black after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-zinc-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-[#00ff66]"></div>
              </label>
            </div>
            {renderSlider('p-vignette', 'Vignette Intensity', params.vignetteIntensity, 0, 100, 1, 0, '%', (v) => {
              update('vignetteIntensity', v);
              update('vignetteEnabled', v > 0);
            }, 'Darkens outer frame edges to draw viewer eyes to screen center.')}
            {renderSlider('p-grain', 'Film Grain Intensity', params.grainIntensity, 0, 100, 1, 0, '%', (v) => {
              update('grainIntensity', v);
              update('grainEnabled', v > 0);
            }, 'Simulates fine camera film grain to dissolve digital color banding.')}
          </div>

          {/* Photometric Stop Zones Legend */}
          <div className="border border-white/[0.06] rounded-xl p-2.5 bg-[#07080d] flex flex-col gap-2">
            <span className="text-[10px] font-semibold text-zinc-400 uppercase tracking-wider font-mono">
              Photometric Stop Key (18% Mid-Gray Calibrated)
            </span>
            <div className="grid grid-cols-2 gap-1.5 text-[9px] font-mono">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#6a0da6] shrink-0 border border-white/10" />
                <span className="text-zinc-300">&lt; -4 EV (Crushed)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#0d33d9] shrink-0 border border-white/10" />
                <span className="text-zinc-300">-3 EV (Shadows)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#0db2e6] shrink-0 border border-white/10" />
                <span className="text-zinc-300">-2 EV (Shadow Detail)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#00ff66] shrink-0 shadow-[0_0_8px_rgba(0,255,102,0.9)]" />
                <span className="text-[#00ff66] font-bold">0 EV (Key Skin/Mid)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#f2e11a] shrink-0 border border-white/10" />
                <span className="text-zinc-300">+1 EV (Light Mids)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#ff850d] shrink-0 border border-white/10" />
                <span className="text-zinc-300">+2 EV (Highlights)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#ff2626] shrink-0 border border-white/10" />
                <span className="text-zinc-300">+3 EV (Bright Knee)</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-white shrink-0 shadow-[0_0_6px_#ffffff]" />
                <span className="text-white font-bold">&gt; +4 EV (HDR Peak)</span>
              </div>
            </div>
          </div>
        </div>

        {/* Section 6: Texture & Detail */}
        <div className="bg-[#05070c]/85 border border-white/[0.06] hover:border-[#00ff66]/30 transition-all rounded-2xl p-4 flex flex-col gap-4 shadow-sm">
          <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
            <div
              onMouseEnter={(e) => handleShowTooltip('texture_detail', e)}
              onMouseMove={handleMouseMove}
              onMouseLeave={handleHideTooltip}
              className="flex items-center gap-2 cursor-help group/tab select-none"
            >
              <Layers className="w-4 h-4 text-[#00ff66] group-hover/tab:scale-110 transition-transform" />
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-200 font-display group-hover/tab:text-[#00ff66] transition-colors">
                6. Texture &amp; Detail
              </h3>
              <span className="text-[10px] font-mono text-[#00ff66]/80 group-hover/tab:text-[#00ff66] bg-[#00ff66]/10 px-2 py-0.5 rounded-full border border-[#00ff66]/30 group-hover/tab:border-[#00ff66]/60 flex items-center gap-1 shadow-[0_0_6px_rgba(0,255,102,0.15)] transition-all">
                <HelpCircle className="w-3 h-3" />
                <span className="hidden sm:inline">What's this?</span>
              </span>
            </div>
          </div>
          {renderSlider('p-texture', 'Texture', params.textureStrength ?? 0, -100, 100, 1, 0, '%', (v) => update('textureStrength', v), 'Boosts fine surface detail (positive) or smooths it (negative) without harsh edge halos.')}
          {renderSlider('p-dehaze', 'Dehaze', params.dehaze ?? 0, 0, 100, 1, 0, '%', (v) => update('dehaze', v), 'Removes haze and washed-out fog, restoring depth and color.')}
          {renderSlider('p-midpunch', 'Midtone Punch', params.midtonePunch ?? 0, 0, 100, 1, 0, '%', (v) => update('midtonePunch', v), 'Adds dimensional depth by deepening the midtone curve.')}
        </div>

      </div>
      )}

      {/* Floating Hover Description Bubble (positioned right next to or above mouse cursor, pointer-events-none) */}
      {activeTooltip && (() => {
        const BUBBLE_WIDTH = 340;
        const BUBBLE_HEIGHT = 200;
        let posX = mousePos.x + 16;
        let posY = mousePos.y + 16;
        if (typeof window !== 'undefined') {
          if (posX + BUBBLE_WIDTH > window.innerWidth - 16) {
            posX = Math.max(16, mousePos.x - BUBBLE_WIDTH - 16);
          }
          if (posY + BUBBLE_HEIGHT > window.innerHeight - 16) {
            posY = Math.max(16, mousePos.y - BUBBLE_HEIGHT - 16);
          }
        }

        return (
          <div
            style={{ left: `${posX}px`, top: `${posY}px` }}
            className="fixed pointer-events-none z-[100] w-[340px] max-w-[calc(100vw-32px)] bg-[#070a12]/95 border border-[#00ff66]/45 rounded-2xl p-4 text-zinc-100 shadow-[0_20px_45px_rgba(0,0,0,0.9),0_0_20px_rgba(0,255,102,0.2)] backdrop-blur-xl animate-in fade-in zoom-in-95 duration-150 transition-transform select-none"
          >
            {/* Top radiant neon line */}
            <div className="absolute top-0 left-4 right-4 h-[2px] bg-gradient-to-r from-transparent via-[#00ff66] to-transparent" />

            {/* Header */}
            <div className="flex items-start justify-between gap-2 border-b border-white/[0.08] pb-2 mb-2.5">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-lg bg-[#00ff66]/15 border border-[#00ff66]/40 flex items-center justify-center text-[#00ff66] shadow-[0_0_8px_rgba(0,255,102,0.3)] shrink-0">
                  <HelpCircle className="w-3.5 h-3.5" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-white tracking-tight font-display">
                    {activeTooltip.title}
                  </h4>
                  <span className="text-[10px] font-mono font-medium text-[#00ff66] bg-[#00ff66]/10 px-1.5 py-0.5 rounded border border-[#00ff66]/20">
                    {activeTooltip.badge}
                  </span>
                </div>
              </div>
            </div>

            {/* Plain English explanation */}
            <div className="space-y-2 text-xs">
              <div>
                <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 block mb-0.5 font-semibold">
                  What this does:
                </span>
                <p className="text-zinc-200 leading-relaxed text-[11.5px]">
                  {activeTooltip.whatItDoes}
                </p>
              </div>

              <div className="bg-white/[0.04] border border-[#00ff66]/20 rounded-xl p-2 flex items-start gap-2 text-[11px] shadow-inner">
                <span className="text-[#00ff66] font-semibold shrink-0">💡 Tip:</span>
                <span className="text-zinc-300 leading-snug">{activeTooltip.howToUse}</span>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
