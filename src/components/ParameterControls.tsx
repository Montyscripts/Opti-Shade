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
    whatItDoes: 'Controls live GPU post-processing effects applied to your display in real time with near-zero latency (< 0.5 ms). Six plain sections: Core, Tone, Structure, Skin & Faces, Color, and Screen. Every slider here drives a real shader control in the native overlay on your screen.',
    howToUse: 'Pick a preset first (Profiles tab), then tune. Start with Intensity and Local Tone — those two do most of the work.'
  },
  core: {
    id: 'core',
    title: '1. Core',
    badge: 'Master & Basic Light/Color',
    whatItDoes: 'The basics. Intensity is the master: it blends EVERY effect in this panel between the untouched picture (0) and the full look (100). Exposure, Brightness, Contrast and Gamma shape overall light; Saturation and Vibrance shape overall color.',
    howToUse: 'Dialed in a look that is a bit much? Drop Intensity to 60–80 instead of retuning ten sliders.'
  },
  tone_neural: {
    id: 'tone_neural',
    title: '2. Tone (Neural-style)',
    badge: 'Local Tone Mapping & HDR Curve',
    whatItDoes: 'Local Tone is the big one: it looks at each neighbourhood of the picture and pulls its brightness toward the middle — dark corners lift so shadow detail appears, blown-out bright spots settle down. HDR Tone adds a film-style curve with a soft shoulder so highlights roll off like an HDR photo instead of clipping. Shadow Detail, Highlights, Blacks and Whites are the classic hand controls for the same job.',
    howToUse: 'Local Tone 25–40 fixes most dark games and murky videos. Add HDR Tone 20–40 when skies or lights look harsh and clipped.'
  },
  structure_neural: {
    id: 'structure_neural',
    title: '3. Structure (Neural-style)',
    badge: 'Local Structure, Sharpening & Fine Detail',
    whatItDoes: 'Local Structure (clarity) adds contrast inside textures — fabric, stone, hair, foliage — so surfaces look tactile instead of flat. Sharpening is contrast-adaptive (CAS): it crisps edges without ringing halos or grainy skies. Fine Detail works at the single-pixel scale, boosting texture or smoothing it when negative.',
    howToUse: 'Local Structure 20–35 is the sweet spot. Sharpen 30–50 makes 1080p look a class higher; past 60 it starts to look crunchy.'
  },
  skin_faces: {
    id: 'skin_faces',
    title: '4. Skin & Faces',
    badge: 'Skin-weighted Structure & Beautify',
    whatItDoes: 'These three only touch pixels that look like skin. Skin Structure adds fine detail there, so faces gain definition — cheekbones and jawlines read clearly. Skin Smoothness does the opposite: a gentle edge-preserving smoothing over skin (the beautify move) that leaves eyes, hair and hard edges alone. Skin Warmth shifts skin tones warmer or cooler without recoloring the whole scene.',
    howToUse: 'For streams and video calls: Skin Structure 20–35, Smoothness 10–25. A little goes a long way — faces go plastic past ~50 smoothness.'
  },
  color_film: {
    id: 'color_film',
    title: '5. Color',
    badge: 'Hue & Color Rotation',
    whatItDoes: 'Hue Angle rotates the whole color wheel — push it a little to fix a color cast, or spin it for fun. A full 360 turn lands every color back where it started.',
    howToUse: 'Small shifts (10-20 degrees) fix a cast. For a film feel, reach for Temperature, HDR Tone and Vibrance instead.'
  },
  screen_finish: {
    id: 'screen_finish',
    title: '6. Screen & Finish',
    badge: 'Temperature, Vignette, Grain & Debanding',
    whatItDoes: 'The finishing touches. Temperature/Tint set the white balance of the whole screen (warm it up at night). Vignette darkens the corners to pull your eye to the center. Film Grain adds fine analog noise that hides ugly color banding, and Debanding dithers gradients smooth.',
    howToUse: 'Night work: Temperature +30 to +45. Vignette 15–30% for movies. Grain 10–20% cleans up dark skies.'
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

  // Merge several field changes into a single update. Firing two sequential
  // updates that each spread the same stale snapshot loses the first change
  // (the second overwrites it), e.g. a master toggle that sets two flags.
  const updateMany = (patch: Partial<ShaderParameters>) => {
    onChange({ ...params, ...patch });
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

  const renderToggle = (
    checked: boolean,
    onToggle: (state: boolean) => void,
    large = true
  ) => (
    <label className="relative inline-flex items-center cursor-pointer">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onToggle(e.target.checked)}
        className="sr-only peer"
      />
      <div className={large
        ? "w-8 h-4.5 bg-zinc-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-black after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-zinc-300 after:border after:rounded-full after:h-3.5 after:w-3.5 after:transition-all peer-checked:bg-[#00ff66] peer-checked:shadow-[0_0_10px_rgba(0,255,102,0.6)]"
        : "w-7 h-4 bg-zinc-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-black after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-zinc-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-[#00ff66]"}></div>
    </label>
  );

  const sectionHeader = (
    tooltipId: string,
    icon: React.ReactNode,
    title: string,
    toggle?: React.ReactNode
  ) => (
    <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
      <div
        onMouseEnter={(e) => handleShowTooltip(tooltipId, e)}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleHideTooltip}
        className="flex items-center gap-2 cursor-help group/tab select-none"
      >
        {icon}
        <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-200 font-display group-hover/tab:text-[#00ff66] transition-colors">
          {title}
        </h3>
        <span className="text-[10px] font-mono text-[#00ff66]/80 group-hover/tab:text-[#00ff66] bg-[#00ff66]/10 px-2 py-0.5 rounded-full border border-[#00ff66]/30 group-hover/tab:border-[#00ff66]/60 flex items-center gap-1 shadow-[0_0_6px_rgba(0,255,102,0.15)] transition-all">
          <HelpCircle className="w-3 h-3" />
          <span className="hidden sm:inline">What's this?</span>
        </span>
      </div>
      {toggle}
    </div>
  );

  const sectionCard = (children: React.ReactNode) => (
    <div className="bg-[#05070c]/85 border border-white/[0.06] hover:border-[#00ff66]/30 transition-all rounded-2xl p-4 flex flex-col gap-4 shadow-sm">
      {children}
    </div>
  );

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

      {/* 6 Settings Sections (Collapsible) */}
      {isExpanded && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 pt-1 animate-in fade-in duration-200">

        {/* Section 1: Core */}
        {sectionCard(<>
          {sectionHeader('core', <Sun className="w-4 h-4 text-[#00ff66]" />, '1. Core')}
          {renderSlider('p-intensity', 'Intensity (Master)', params.intensity, 0, 100, 1, 100, '%', (v) => update('intensity', v), 'Master blend for EVERY effect in this panel. 100 = full look, 0 = untouched original picture.')}
          {renderSlider('p-exposure', 'Exposure', params.exposure, -4.0, 4.0, 0.05, 0.0, ' EV', (v) => update('exposure', v), 'Overall camera light gathering (EV). Positive brightens; negative darkens.')}
          {renderSlider('p-brightness', 'Brightness', params.brightness, -100, 100, 1, 0, '%', (v) => update('brightness', v), 'Lifts or lowers baseline luminance across all pixels.')}
          {renderSlider('p-contrast', 'Contrast', params.contrast, -100, 100, 1, 0, '%', (v) => update('contrast', v), 'Separates lights from darks for crisp punch.')}
          {renderSlider('p-gamma', 'Gamma', params.gamma, 0.2, 3.0, 0.05, 1.0, '', (v) => update('gamma', v), 'Midtone curve adjustment without clipping darks or whites.')}
          {renderSlider('p-saturation', 'Saturation', params.saturation, -100, 100, 1, 0, '%', (v) => update('saturation', v), 'Controls global color saturation across all hues.')}
          {renderSlider('p-vibrance', 'Vibrance (Skin Protect)', params.vibrance, -100, 100, 1, 0, '%', (v) => update('vibrance', v), 'Boosts muted colors while keeping human skin tones natural.')}
        </>)}

        {/* Section 2: Tone (Neural-style) */}
        {sectionCard(<>
          {sectionHeader('tone_neural', <Sparkles className="w-4 h-4 text-[#00ff66]" />, '2. Tone — Neural-style')}
          {renderSlider('p-local-tone', 'Local Tone', params.localTone, 0, 100, 1, 0, '%', (v) => update('localTone', v), 'Local tone mapping: lifts dark neighbourhoods so shadow detail appears, settles bright ones so highlights stop clipping. The single biggest quality lever here.')}
          {renderSlider('p-hdr-tone', 'HDR Tone', params.hdrTone, 0, 100, 1, 0, '%', (v) => update('hdrTone', v), 'Filmic HDR-style tone curve with a soft highlight shoulder — light reshapes like an HDR photo, no HDR signal needed.')}
          {renderSlider('p-shadows', 'Shadow Detail', params.shadows, -100, 100, 1, 0, '%', (v) => update('shadows', v), 'Lifts dark shadows to reveal hidden details (positive), or deepens them (negative).')}
          {renderSlider('p-highlights', 'Highlight Softening', params.highlights, -100, 100, 1, 0, '%', (v) => update('highlights', v), 'Negative softens and recovers bright regions like skies and lamps; positive boosts them.')}
          {renderSlider('p-whites', 'Whites', params.whites, -100, 100, 1, 0, '%', (v) => update('whites', v), 'Adjusts the maximum white clipping ceiling.')}
          {renderSlider('p-blacks', 'Blacks', params.blacks, -100, 100, 1, 0, '%', (v) => update('blacks', v), 'Sets the deepest black level baseline.')}
          {renderSlider('p-midpunch', 'Midtone Punch', params.midtonePunch ?? 0, 0, 100, 1, 0, '%', (v) => update('midtonePunch', v), 'Adds dimensional depth by deepening the midtone curve.')}
          {renderSlider('p-dehaze', 'Dehaze', params.dehaze ?? 0, 0, 100, 1, 0, '%', (v) => update('dehaze', v), 'Removes haze and washed-out fog, restoring depth and color.')}
        </>)}

        {/* Section 3: Structure (Neural-style) */}
        {sectionCard(<>
          {sectionHeader('structure_neural', <Layers className="w-4 h-4 text-[#00ff66]" />, '3. Structure — Neural-style')}

          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-zinc-300 flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#00ff66]" />
                Local Structure (Clarity)
              </span>
              {renderToggle(params.clarityEnabled, (state) => update('clarityEnabled', state), false)}
            </div>
            {params.clarityEnabled && (
              <>
                {renderSlider('p-clar-str', 'Structure Strength', params.clarityStrength, 0, 100, 1, 25, '%', (v) => update('clarityStrength', v), 'Local contrast inside textures — fabric, stone, hair, grass — for tactile depth.')}
                {renderSlider('p-clar-rad', 'Structure Radius', params.clarityRadius, 1, 8, 1, 3, 'px', (v) => update('clarityRadius', v), 'How wide an area counts as "local". Bigger radius = broader, bolder structure.')}
                {renderSlider('p-clar-thr', 'Edge Preservation', params.clarityThreshold, 0, 50, 1, 20, '', (v) => update('clarityThreshold', v), 'Protects sharp boundary edges during local contrast enhancement.')}
              </>
            )}
          </div>

          <div className="border-t border-white/[0.06] pt-3 flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-zinc-300 flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-[#00ff66]" />
                Sharpening (CAS)
              </span>
              {renderToggle(params.sharpenEnabled, (state) => update('sharpenEnabled', state), false)}
            </div>
            {params.sharpenEnabled && (
              <>
                {renderSlider('p-sharp-str', 'Sharpen Strength', params.sharpenStrength, 0, 100, 1, 35, '%', (v) => update('sharpenStrength', v), 'Strength of contrast-adaptive edge sharpening.')}
                {renderSlider('p-sharp-rad', 'Sample Radius', params.sharpenRadius, 0.5, 2.5, 0.1, 1.0, 'x', (v) => update('sharpenRadius', v), 'Pixel neighborhood radius for gradient edge evaluation.')}
                {renderSlider('p-sharp-thr', 'Flat Noise Threshold', params.sharpenThreshold, 0, 50, 1, 12, '', (v) => update('sharpenThreshold', v), 'Suppresses sharpening on flat surfaces like skies or walls to prevent noise.')}
                {renderSlider('p-sharp-edge', 'Anti-Ringing Sensitivity', params.sharpenEdgeSensitivity, 0, 100, 1, 70, '%', (v) => update('sharpenEdgeSensitivity', v), 'Prevents white glowing halo rings around high-contrast edges.')}
              </>
            )}
            <div className="text-[10px] text-zinc-400 bg-white/[0.02] p-2.5 rounded-xl border border-white/[0.06] leading-relaxed">
              <span className="text-[#00ff66] font-semibold">Contrast-Adaptive Filter:</span> Sharpens high-contrast edge gradients while preventing noise amplification on flat surfaces.
            </div>
          </div>

          <div className="border-t border-white/[0.06] pt-3 flex flex-col gap-2.5">
            {renderSlider('p-texture', 'Fine Detail (Texture)', params.textureStrength ?? 0, -100, 100, 1, 0, '%', (v) => update('textureStrength', v), 'Single-pixel detail: boosts fine surface texture (positive) or smooths it (negative) without harsh edge halos.')}
          </div>
        </>)}

        {/* Section 4: Skin & Faces */}
        {sectionCard(<>
          {sectionHeader('skin_faces', <Eye className="w-4 h-4 text-[#00ff66]" />, '4. Skin & Faces')}
          {renderSlider('p-skin-structure', 'Skin Structure', params.skinStructure, 0, 100, 1, 0, '%', (v) => update('skinStructure', v), 'Adds fine detail only where skin is detected — cheekbones, jaw and facial structure gain definition.')}
          {renderSlider('p-skin-smooth', 'Skin Smoothness', params.skinSmoothness, 0, 100, 1, 0, '%', (v) => update('skinSmoothness', v), 'Gentle beautify smoothing over skin only. Edge-preserving, so eyes, hair and outlines stay sharp.')}
          {renderSlider('p-skin-warmth', 'Skin Warmth', params.skinWarmth, -100, 100, 1, 0, '', (v) => update('skinWarmth', v), 'Warms (positive) or cools (negative) skin tones without recoloring the rest of the scene.')}
          <div className="text-[10px] text-zinc-400 bg-white/[0.02] p-2.5 rounded-xl border border-white/[0.06] leading-relaxed">
            <span className="text-[#00ff66] font-semibold">How it works:</span> a skin-tone mask (red-dominant, softly saturated pixels) weights these three controls, so they reshape faces and leave everything else untouched. A little goes a long way.
          </div>
        </>)}

        {/* Section 5: Color & Film Looks */}
        {sectionCard(<>
          {sectionHeader('color_film', <Palette className="w-4 h-4 text-[#00ff66]" />, '5. Color')}
          {renderSlider('p-hue', 'Hue Angle', params.hue, -180, 180, 1, 0, '°', (v) => update('hue', v), 'Rotates hue angle across the color spectrum.')}

        </>)}

        {/* Section 6: Screen & Finish */}
        {sectionCard(<>
          {sectionHeader('screen_finish', <Scan className="w-4 h-4 text-[#00ff66]" />, '6. Screen & Finish')}
          {renderSlider('p-temp', 'Temperature (Cool/Warm)', params.temperature, -100, 100, 1, 0, '', (v) => update('temperature', v), 'Cool blue (left) to golden sunset warmth (right). Warm it up at night to rest your eyes.')}
          {renderSlider('p-tint', 'Tint (Green/Magenta)', params.tint, -100, 100, 1, 0, '', (v) => update('tint', v), 'Balances green versus magenta color cast.')}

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
              {renderToggle(params.debandEnabled, (state) => update('debandEnabled', state), false)}
            </div>
            {renderSlider('p-vignette', 'Vignette Intensity', params.vignetteIntensity, 0, 100, 1, 0, '%', (v) => {
              updateMany({ vignetteIntensity: v, vignetteEnabled: v > 0 });
            }, 'Darkens outer frame edges to draw viewer eyes to screen center.')}
            {renderSlider('p-grain', 'Film Grain Intensity', params.grainIntensity, 0, 100, 1, 0, '%', (v) => {
              updateMany({ grainIntensity: v, grainEnabled: v > 0 });
            }, 'Simulates fine camera film grain to dissolve digital color banding.')}
          </div>

        </>)}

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
