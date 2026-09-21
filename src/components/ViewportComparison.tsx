import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  SplitSquareVertical,
  Search,
  Monitor,
  Gamepad2,
  Film,
  Sparkles,
  Layers,
  Upload,
  ScreenShare,
  Maximize2,
  Minimize2,
  Tv,
  Eye,
  Terminal,
  Play,
  Pause,
  Volume2,
  VolumeX,
  HelpCircle,
  Link,
  X,
  Scan,
  Shield,
  BookmarkPlus,
  Download,
  RotateCcw,
  ChevronDown,
  Zap,
  Sliders,
  EyeOff,
  Power,
  LogOut,
  Check,
  Settings
} from 'lucide-react';
import { ShaderParameters, CaptureSourceType, EnhancementProfile } from '../types';
import { WebGLShaderPipeline } from '../utils/webglShaderPipeline';
import { generateTestSceneCanvas } from '../utils/testSources';

interface ViewportComparisonProps {
  params: ShaderParameters;
  enhancementEnabled: boolean;
  onFpsUpdate?: (fps: number, gpuMs: number) => void;
  onToggleEnhancement?: () => void;
  activeProfileId?: string;
  profiles?: EnhancementProfile[];
  onSelectProfile?: (profileId: string) => void;
  onUpdateParams?: (params: ShaderParameters) => void;
  onOpenSaveModal?: () => void;
  onExportProfile?: () => void;
  onImportProfile?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onUpdateActiveProfile?: () => void;
  onResetParams?: () => void;
  onOpenSettings?: (tab?: 'presets' | 'hardware' | 'hotkeys' | 'engine') => void;
  isUiHidden?: boolean;
  onToggleHideUi?: () => void;
  onExit?: () => void;
}

function getAspectRatioLabel(width: number, height: number): string {
  if (!width || !height) return '16:9';
  const ratio = width / height;
  if (Math.abs(ratio - 16 / 9) < 0.03) return '16:9';
  if (Math.abs(ratio - 16 / 10) < 0.03) return '16:10';
  if (Math.abs(ratio - 21 / 9) < 0.06 || Math.abs(ratio - 2.388) < 0.06) return '21:9 Ultrawide';
  if (Math.abs(ratio - 32 / 9) < 0.08) return '32:9 Super Ultrawide';
  if (Math.abs(ratio - 4 / 3) < 0.03) return '4:3';
  if (Math.abs(ratio - 1.0) < 0.03) return '1:1 Square';
  return `${ratio.toFixed(2)}:1`;
}

export const ViewportComparison: React.FC<ViewportComparisonProps> = ({
  params,
  enhancementEnabled,
  onFpsUpdate,
  onToggleEnhancement,
  activeProfileId,
  profiles,
  onSelectProfile,
  onUpdateParams,
  onOpenSaveModal,
  onExportProfile,
  onImportProfile,
  onUpdateActiveProfile,
  onResetParams,
  onOpenSettings,
  isUiHidden,
  onToggleHideUi,
  onExit
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const cinemaStageRef = useRef<HTMLDivElement | null>(null);
  const pipelineRef = useRef<WebGLShaderPipeline | null>(null);
  const sourceImageRef = useRef<HTMLCanvasElement | HTMLImageElement | HTMLVideoElement | null>(null);

  const [sourceType, setSourceType] = useState<CaptureSourceType>('desktop');
  const [sourceDimensions, setSourceDimensions] = useState<{ width: number; height: number }>({ width: 1920, height: 1080 });
  const [aspectFitMode, setAspectFitMode] = useState<'native' | 'fit' | '16:9'>('native');
  const [splitEnabled, setSplitEnabled] = useState<boolean>(true);
  const [splitPosition, setSplitPosition] = useState<number>(0.5);
  const [splitMode, setSplitMode] = useState<number>(0); // 0 = Vertical Wipe, 2 = Loupe
  const [loupeCenter, setLoupeCenter] = useState<[number, number]>([0.5, 0.5]);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [currentFps, setCurrentFps] = useState<number>(60);
  const [gpuFrameTime, setGpuFrameTime] = useState<number>(0.35);

  // Preset Section Interaction State
  const [presetSectionActive, setPresetSectionActive] = useState<boolean>(true);
  const [presetPulse, setPresetPulse] = useState<boolean>(false);

  const activeProfile = profiles?.find((p) => p.id === activeProfileId) || profiles?.[0];

  const handleStageClick = () => {
    setPresetSectionActive(true);
    setPresetPulse(true);
    setTimeout(() => setPresetPulse(false), 1200);
  };

  // Cinema Mode State
  const [isCinemaMode, setIsCinemaMode] = useState<boolean>(false);
  const [cinemaUiActive, setCinemaUiActive] = useState<boolean>(false);
  const cinemaAutoHideTimerRef = useRef<NodeJS.Timeout | null>(null);

  // Media Playback & Audio State
  const [isVideoPlaying, setIsVideoPlaying] = useState<boolean>(true);
  const [isAudioMuted, setIsAudioMuted] = useState<boolean>(false);
  const [videoDuration, setVideoDuration] = useState<number>(0);
  const [videoCurrentTime, setVideoCurrentTime] = useState<number>(0);
  const [showUrlModal, setShowUrlModal] = useState<boolean>(false);
  const [customVideoUrl, setCustomVideoUrl] = useState<string>('');
  const [showSingleMonitorTip, setShowSingleMonitorTip] = useState<boolean>(false);

  const [isPresetMenuOpen, setIsPresetMenuOpen] = useState<boolean>(false);
  const [uiHiddenBarVisible, setUiHiddenBarVisible] = useState<boolean>(true);
  const hiddenBarTimerRef = useRef<NodeJS.Timeout | null>(null);
  const presetMenuRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const screenStreamRef = useRef<MediaStream | null>(null);
  const videoElemRef = useRef<HTMLVideoElement | null>(null);

  // Close preset dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (presetMenuRef.current && !presetMenuRef.current.contains(e.target as Node)) {
        setIsPresetMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Mouse activity in UI hidden mode
  const handleStageMouseMove = useCallback(() => {
    if (isUiHidden) {
      setUiHiddenBarVisible(true);
      if (hiddenBarTimerRef.current) {
        clearTimeout(hiddenBarTimerRef.current);
      }
      hiddenBarTimerRef.current = setTimeout(() => {
        setUiHiddenBarVisible(false);
      }, 3200);
    }
  }, [isUiHidden]);

  // Initialize pipeline
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const pipeline = new WebGLShaderPipeline();
    if (pipeline.initialize(canvas)) {
      pipelineRef.current = pipeline;
    }

    return () => {
      pipeline.destroy();
      pipelineRef.current = null;
    };
  }, []);

  // Update source content
  const loadSourceContent = useCallback((type: CaptureSourceType) => {
    if (type === 'screen') return;
    if (type === 'upload') return;
    if (type === 'video_url') return;

    // If switching away from live capture or video, pause video element
    if (videoElemRef.current && !videoElemRef.current.paused) {
      videoElemRef.current.pause();
    }

    const w = 1920;
    const h = 1080;
    setSourceDimensions({ width: w, height: h });
    if (canvasRef.current) {
      canvasRef.current.width = w;
      canvasRef.current.height = h;
    }

    const testCanvas = generateTestSceneCanvas(type, w, h);
    sourceImageRef.current = testCanvas;
    if (pipelineRef.current) {
      pipelineRef.current.uploadImage(testCanvas);
    }
  }, []);

  useEffect(() => {
    loadSourceContent(sourceType);
  }, [sourceType, loadSourceContent]);

  // Handle Screen / Window / Browser Tab Capture
  // CRITICAL FIX: Removed displaySurface: 'monitor' and added selfBrowserSurface: 'exclude'
  // This allows selecting the YouTube Browser Tab or Window directly, which streams
  // from compositor memory even when this app is in Cinema Fullscreen on a SINGLE monitor!
  const handleStartScreenCapture = async () => {
    try {
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
      }

      const captureConstraints: any = {
        video: {
          frameRate: { ideal: 60, max: 120 },
          width: { ideal: 3840, max: 7680 },
          height: { ideal: 2160, max: 4320 }
        },
        audio: {
          autoGainControl: false,
          echoCancellation: false,
          noiseSuppression: false
        },
        // Allows user to pick Tab / Window / Screen; excludes current tab to prevent mirror loops
        selfBrowserSurface: 'exclude',
        surfaceSwitching: 'include',
        systemAudio: 'include',
        preferCurrentTab: false
      };

      const stream = await navigator.mediaDevices.getDisplayMedia(captureConstraints);
      screenStreamRef.current = stream;

      const video = document.createElement('video');
      video.srcObject = stream;
      video.autoplay = true;
      // Audio Loop Shield: Mute preview audio by default to eliminate echo feedback loops
      // (Operating system/game already outputs audio directly to headphones/speakers)
      video.muted = true;
      setIsAudioMuted(true);
      video.playsInline = true;
      video.setAttribute('playsinline', 'true');
      video.setAttribute('webkit-playsinline', 'true');
      video.play().catch(console.warn);
      videoElemRef.current = video;

      const syncDimensions = () => {
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        if (vw > 0 && vh > 0) {
          setSourceDimensions({ width: vw, height: vh });
          if (canvasRef.current) {
            canvasRef.current.width = vw;
            canvasRef.current.height = vh;
          }
        }
      };

      video.onloadedmetadata = () => {
        sourceImageRef.current = video;
        syncDimensions();
        setSourceType('screen');
        setIsVideoPlaying(true);
      };

      video.onresize = () => {
        syncDimensions();
      };

      const track = stream.getVideoTracks()[0];
      if (track) {
        // Zero-Delay Gaming Optimization: hints the compositor pipeline to minimize latency
        if ('contentHint' in track) {
          (track as any).contentHint = 'motion';
        }
        track.onended = () => {
          setSourceType('desktop');
        };
      }
    } catch (err) {
      console.warn('Screen/Tab capture cancelled or unavailable:', err);
    }
  };

  // Handle Direct Video / Image File Upload
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.type.startsWith('video/')) {
      // Direct Video File Playback
      if (videoElemRef.current) {
        videoElemRef.current.pause();
      }
      const video = document.createElement('video');
      const url = URL.createObjectURL(file);
      video.src = url;
      video.autoplay = true;
      video.loop = true;
      video.muted = isAudioMuted;
      video.playsInline = true;
      video.setAttribute('playsinline', 'true');
      video.play().catch(console.warn);
      videoElemRef.current = video;

      video.onloadedmetadata = () => {
        sourceImageRef.current = video;
        setVideoDuration(video.duration || 0);
        const w = video.videoWidth || 1920;
        const h = video.videoHeight || 1080;
        setSourceDimensions({ width: w, height: h });
        if (canvasRef.current) {
          canvasRef.current.width = w;
          canvasRef.current.height = h;
        }
        setSourceType('video_url');
        setIsVideoPlaying(true);
      };

      video.ontimeupdate = () => {
        setVideoCurrentTime(video.currentTime || 0);
      };
      return;
    }

    // Image File
    const img = new Image();
    img.onload = () => {
      sourceImageRef.current = img;
      const w = img.naturalWidth || 1920;
      const h = img.naturalHeight || 1080;
      setSourceDimensions({ width: w, height: h });
      if (canvasRef.current) {
        canvasRef.current.width = w;
        canvasRef.current.height = h;
      }
      if (pipelineRef.current) {
        pipelineRef.current.uploadImage(img);
      }
      setSourceType('upload');
    };
    img.src = URL.createObjectURL(file);
  };

  // Handle Direct Video URL Loading
  const handleLoadVideoUrl = (url: string) => {
    if (!url.trim()) return;
    if (videoElemRef.current) {
      videoElemRef.current.pause();
    }
    const video = document.createElement('video');
    video.crossOrigin = 'anonymous';
    video.src = url.trim();
    video.autoplay = true;
    video.loop = true;
    video.muted = isAudioMuted;
    video.playsInline = true;
    video.setAttribute('playsinline', 'true');
    video.play().catch(console.warn);
    videoElemRef.current = video;

    video.onloadedmetadata = () => {
      sourceImageRef.current = video;
      setVideoDuration(video.duration || 0);
      const w = video.videoWidth || 1920;
      const h = video.videoHeight || 1080;
      setSourceDimensions({ width: w, height: h });
      if (canvasRef.current) {
        canvasRef.current.width = w;
        canvasRef.current.height = h;
      }
      setSourceType('video_url');
      setIsVideoPlaying(true);
      setShowUrlModal(false);
    };

    video.ontimeupdate = () => {
      setVideoCurrentTime(video.currentTime || 0);
    };
  };

  const toggleVideoPlayback = () => {
    if (!videoElemRef.current) return;
    if (videoElemRef.current.paused) {
      videoElemRef.current.play().catch(console.warn);
      setIsVideoPlaying(true);
    } else {
      videoElemRef.current.pause();
      setIsVideoPlaying(false);
    }
  };

  const toggleAudioMute = () => {
    const nextMute = !isAudioMuted;
    setIsAudioMuted(nextMute);
    if (videoElemRef.current) {
      videoElemRef.current.muted = nextMute;
    }
  };

  const handleSeekVideo = (e: React.ChangeEvent<HTMLInputElement>) => {
    const time = parseFloat(e.target.value);
    if (videoElemRef.current) {
      videoElemRef.current.currentTime = time;
      setVideoCurrentTime(time);
    }
  };

  // Fullscreen / Cinema Mode Toggle
  const toggleCinemaMode = async () => {
    try {
      if (!isCinemaMode) {
        if (cinemaStageRef.current?.requestFullscreen) {
          await cinemaStageRef.current.requestFullscreen();
        }
        setIsCinemaMode(true);
        // By default, start with ZERO UI visible in cinema mode
        setCinemaUiActive(false);
      } else {
        if (document.fullscreenElement && document.exitFullscreen) {
          await document.exitFullscreen();
        }
        setIsCinemaMode(false);
        setCinemaUiActive(false);
      }
    } catch {
      setIsCinemaMode((prev) => !prev);
      setCinemaUiActive(false);
    }
  };

  // Sync fullscreen state with native browser events
  useEffect(() => {
    const onFullscreenChange = () => {
      const isDocFullscreen = Boolean(document.fullscreenElement);
      setIsCinemaMode(isDocFullscreen);
      if (!isDocFullscreen) {
        setCinemaUiActive(false);
      }
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  // Keyboard Shortcuts: 'F' for Cinema Fullscreen, 'Esc' to exit, 'Space' to toggle enhance
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) {
        return;
      }

      if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        toggleCinemaMode();
      } else if (e.key === 'Escape' && isCinemaMode) {
        e.preventDefault();
        if (document.fullscreenElement && document.exitFullscreen) {
          document.exitFullscreen().catch(() => {});
        }
        setIsCinemaMode(false);
        setCinemaUiActive(false);
      } else if (e.code === 'Space') {
        e.preventDefault();
        if (sourceType === 'video_url') {
          toggleVideoPlayback();
        } else {
          onToggleEnhancement?.();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isCinemaMode, onToggleEnhancement, sourceType]);

  // Keep UI alive while interacting in cinema mode, or schedule auto-hide
  const keepCinemaUiAlive = () => {
    if (cinemaAutoHideTimerRef.current) {
      clearTimeout(cinemaAutoHideTimerRef.current);
    }
    cinemaAutoHideTimerRef.current = setTimeout(() => {
      if (!isDragging) {
        setCinemaUiActive(false);
      }
    }, 4500);
  };

  // Render animation loop
  useEffect(() => {
    let animId: number;
    let frameCount = 0;
    let fpsTimer = performance.now();

    const renderLoop = () => {
      const now = performance.now();
      const canvas = canvasRef.current;
      const pipeline = pipelineRef.current;

      if (canvas && pipeline) {
        const isVideoActive = (sourceType === 'screen' || sourceType === 'video_url') &&
          videoElemRef.current &&
          videoElemRef.current.readyState >= 2;

        let srcW = sourceDimensions.width || 1920;
        let srcH = sourceDimensions.height || 1080;

        if (isVideoActive) {
          const vid = videoElemRef.current!;
          if (vid.videoWidth > 0 && vid.videoHeight > 0) {
            srcW = vid.videoWidth;
            srcH = vid.videoHeight;
            if (sourceDimensions.width !== vid.videoWidth || sourceDimensions.height !== vid.videoHeight) {
              setSourceDimensions({ width: vid.videoWidth, height: vid.videoHeight });
            }
          }
          pipeline.uploadImage(vid);
        }

        // Native 1:1 Resolution (Zero-Artifact, Pixel-Perfect GPU Rendering)
        if (canvas.width !== srcW || canvas.height !== srcH) {
          canvas.width = srcW;
          canvas.height = srcH;
        }

        const effectiveSplitEnabled = isCinemaMode ? (cinemaUiActive && splitEnabled) : splitEnabled;

        const t0 = performance.now();
        pipeline.render(
          params,
          enhancementEnabled,
          effectiveSplitEnabled,
          splitPosition,
          splitMode,
          loupeCenter,
          canvas.width,
          canvas.height,
          srcW,
          srcH
        );
        const t1 = performance.now();
        const duration = Math.max(0.12, t1 - t0);
        setGpuFrameTime(parseFloat(duration.toFixed(2)));
      }

      frameCount++;
      if (now - fpsTimer >= 1000) {
        const measured = Math.round((frameCount * 1000) / (now - fpsTimer));
        setCurrentFps(measured);
        onFpsUpdate?.(measured, gpuFrameTime);
        frameCount = 0;
        fpsTimer = now;
      }

      animId = requestAnimationFrame(renderLoop);
    };

    animId = requestAnimationFrame(renderLoop);
    return () => cancelAnimationFrame(animId);
  }, [params, enhancementEnabled, splitEnabled, splitPosition, splitMode, loupeCenter, sourceType, isCinemaMode, cinemaUiActive, gpuFrameTime, onFpsUpdate]);

  // Pointer event handlers for split wipe
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // If clicking on an interactive control (button, input, select, link, or custom control), do not capture or start drag
    if ((e.target as HTMLElement)?.closest('button, select, input, a, [role="button"], .interactive-control')) {
      return;
    }

    if (isCinemaMode) {
      if (!cinemaUiActive) {
        setCinemaUiActive(true);
        keepCinemaUiAlive();
        return;
      }
      keepCinemaUiAlive();
    } else {
      handleStageClick();
    }
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {}
    setIsDragging(true);
    updateSplitFromPointer(e);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isCinemaMode && cinemaUiActive) {
      keepCinemaUiAlive();
    }
    if (!isDragging && splitMode !== 2) return;
    updateSplitFromPointer(e);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {}
    setIsDragging(false);
    if (isCinemaMode && cinemaUiActive) {
      keepCinemaUiAlive();
    }
  };

  const updateSplitFromPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = canvasRef.current || containerRef.current || e.currentTarget;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));

    if (splitMode === 0) {
      setSplitPosition(x);
    } else if (splitMode === 2) {
      setLoupeCenter([x, 1.0 - y]);
    }
  };

  const aspectLabel = getAspectRatioLabel(sourceDimensions.width, sourceDimensions.height);

  return (
    <div className="flex flex-col gap-3.5">
      {/* Studio Viewport Top Control Bar: Symmetrical 3-Zone Layout with Single Major Preset Dropdown */}
      <div className="relative z-30 w-full bg-[#0a0c12]/95 border border-white/[0.08] p-2 sm:p-2.5 rounded-2xl text-xs text-zinc-300 shadow-xl backdrop-blur-xl">
        <div className="flex items-center justify-between gap-2 sm:gap-3 w-full">
          {/* Left Zone: The ONE Major Visual Preset Dropdown */}
          <div className="flex items-center shrink-0">
            <div className="relative z-40" ref={presetMenuRef}>
              <button
                id="btn-preset-menu-dropdown"
                onClick={() => setIsPresetMenuOpen(!isPresetMenuOpen)}
                className="flex items-center justify-between gap-2.5 px-3 py-1.5 sm:px-3.5 sm:py-2 rounded-xl bg-[#0d101a] hover:bg-[#131826] border border-[#00ff66]/40 hover:border-[#00ff66] text-xs text-white font-medium shadow-md transition-all active:scale-[0.98]"
                title="Select active visual enhancement preset (applies to preview & overlay)"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-2 h-2 rounded-full bg-[#00ff66] shadow-[0_0_8px_rgba(0,255,102,0.9)] animate-pulse shrink-0" />
                  <span className="text-zinc-400 text-xs font-semibold uppercase tracking-wider hidden sm:inline shrink-0">Preset:</span>
                  <span className="font-bold text-[#00ff66] truncate max-w-[140px] sm:max-w-[190px] md:max-w-[220px]">
                    {activeProfile?.id === 'hdr_enhancement' ? 'HDR Dynamic Expand Default' : (activeProfile?.name || 'HDR Dynamic Expand Default')}
                  </span>
                </div>
                <ChevronDown className={`w-3.5 h-3.5 text-[#00ff66] shrink-0 transition-transform duration-200 ${isPresetMenuOpen ? 'rotate-180' : ''}`} />
              </button>

              {isPresetMenuOpen && (
                <div className="absolute top-full left-0 mt-2 w-80 sm:w-96 bg-[#0c101a] border border-white/[0.12] rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.95),0_0_20px_rgba(0,255,102,0.15)] z-50 p-2.5 text-xs backdrop-blur-2xl animate-in fade-in slide-in-from-top-2 duration-150">
                  <div className="px-3.5 py-2.5 border-b border-white/[0.08] flex items-center justify-between">
                    <div>
                      <div className="text-xs font-bold text-white uppercase tracking-wider">Visual Enhancement Presets</div>
                      <div className="text-[10px] text-zinc-400">Controls live video & Windows direct overlay</div>
                    </div>
                    <span className="text-[11px] text-[#00ff66] font-mono font-semibold bg-[#00ff66]/10 px-2 py-0.5 rounded-full border border-[#00ff66]/30">
                      {(profiles || []).length} Available
                    </span>
                  </div>
                  <div className="max-h-80 overflow-y-auto py-1.5 space-y-1 custom-scrollbar">
                    {(profiles || []).map((prof) => {
                      const isActive = prof.id === activeProfileId;
                      const displayName = prof.id === 'hdr_enhancement' ? 'HDR Dynamic Expand Default' : prof.name;
                      return (
                        <button
                          key={prof.id}
                          onClick={() => {
                            if (onSelectProfile) onSelectProfile(prof.id);
                            setIsPresetMenuOpen(false);
                          }}
                          className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-left transition-all ${
                            isActive
                              ? 'bg-[#00ff66]/15 text-[#00ff66] border border-[#00ff66]/40 font-semibold shadow-sm'
                              : 'text-zinc-200 hover:text-white hover:bg-white/[0.05] border border-transparent'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className={`w-2 h-2 rounded-full shrink-0 ${isActive ? 'bg-[#00ff66] shadow-[0_0_8px_rgba(0,255,102,0.9)]' : 'bg-zinc-600'}`} />
                            <div className="min-w-0">
                              <div className="font-semibold text-xs sm:text-sm text-white truncate">{displayName}</div>
                              <div className="text-[11px] text-zinc-400 font-mono truncate">{prof.category} {!prof.isBuiltin ? '• Custom' : ''}</div>
                            </div>
                          </div>
                          {isActive && <Check className="w-4 h-4 text-[#00ff66] shrink-0 ml-2" />}
                        </button>
                      );
                    })}
                  </div>
                  {onOpenSettings && (
                    <div className="pt-2 mt-1 border-t border-white/[0.08]">
                      <button
                        onClick={() => {
                          setIsPresetMenuOpen(false);
                          onOpenSettings('presets');
                        }}
                        className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-white/[0.04] hover:bg-[#00ff66]/15 text-zinc-300 hover:text-[#00ff66] font-medium text-xs transition-all border border-white/[0.06] hover:border-[#00ff66]/30"
                      >
                        <Settings className="w-3.5 h-3.5 text-[#00ff66]" />
                        <span>Manage & Create Custom Presets</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Center Zone: Symmetrical Before & After Split Wipe Comparison */}
          <div className="flex items-center justify-center gap-2 bg-black/60 rounded-xl px-2.5 py-1.5 border border-white/[0.08] shadow-inner shrink-0">
            <button
              id="btn-split-toggle"
              onClick={() => setSplitEnabled(!splitEnabled)}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all ${
                splitEnabled
                  ? 'bg-[#00ff66]/20 text-[#00ff66] border border-[#00ff66]/50 shadow-[0_0_10px_rgba(0,255,102,0.2)]'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
              title="Toggle Comparison Split Wipe (Compare RAW vs HDR)"
            >
              <SplitSquareVertical className="w-3.5 h-3.5 text-[#00ff66]" />
              <span>Split Wipe</span>
            </button>

            {/* Slider to slide wipe back and forth */}
            <div className="flex items-center gap-1.5 px-1">
              <input
                id="input-split-slider"
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={splitPosition}
                onChange={(e) => {
                  setSplitPosition(parseFloat(e.target.value));
                  if (!splitEnabled) setSplitEnabled(true);
                  if (splitMode !== 0) setSplitMode(0);
                }}
                className="w-16 sm:w-20 md:w-24 h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-ew-resize accent-[#00ff66]"
                title="Slide comparison wipe back and forth smoothly"
              />
              <span className="font-mono text-xs text-[#00ff66] w-7 text-right font-bold">
                {Math.round(splitPosition * 100)}%
              </span>
            </div>

            {/* Quick wipe presets */}
            <div className="hidden sm:flex items-center gap-1 pl-1 border-l border-white/[0.08]">
              <button
                onClick={() => { setSplitPosition(0.25); setSplitEnabled(true); if (splitMode !== 0) setSplitMode(0); }}
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-medium transition-all ${Math.abs(splitPosition - 0.25) < 0.03 && splitEnabled ? 'bg-[#00ff66]/20 text-[#00ff66] font-bold' : 'text-zinc-400 hover:text-zinc-200'}`}
                title="Wipe 25%"
              >
                25%
              </button>
              <button
                onClick={() => { setSplitPosition(0.5); setSplitEnabled(true); if (splitMode !== 0) setSplitMode(0); }}
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-medium transition-all ${Math.abs(splitPosition - 0.5) < 0.03 && splitEnabled ? 'bg-[#00ff66]/20 text-[#00ff66] font-bold' : 'text-zinc-400 hover:text-zinc-200'}`}
                title="Wipe 50%"
              >
                50%
              </button>
              <button
                onClick={() => { setSplitPosition(0.75); setSplitEnabled(true); if (splitMode !== 0) setSplitMode(0); }}
                className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-medium transition-all ${Math.abs(splitPosition - 0.75) < 0.03 && splitEnabled ? 'bg-[#00ff66]/20 text-[#00ff66] font-bold' : 'text-zinc-400 hover:text-zinc-200'}`}
                title="Wipe 75%"
              >
                75%
              </button>
            </div>
          </div>

          {/* Right Zone: Production-Grade View Actions */}
          <div className="flex items-center justify-end gap-1 sm:gap-1.5 shrink-0">
            {/* Aspect Ratio Selector */}
            <div className="hidden md:flex items-center bg-black/60 rounded-xl p-0.5 border border-white/[0.06] text-xs">
              <button
                onClick={() => setAspectFitMode('native')}
                className={`px-2 py-1 rounded-lg font-medium transition-all ${
                  aspectFitMode === 'native' ? 'bg-white/[0.1] text-white font-semibold' : 'text-zinc-400 hover:text-zinc-200'
                }`}
                title="Native Aspect Ratio: auto-matches exact source dimensions"
              >
                Native
              </button>
              <button
                onClick={() => setAspectFitMode('fit')}
                className={`px-2 py-1 rounded-lg font-medium transition-all ${
                  aspectFitMode === 'fit' ? 'bg-white/[0.1] text-white font-semibold' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Fit
              </button>
              <button
                onClick={() => setAspectFitMode('16:9')}
                className={`px-2 py-1 rounded-lg font-medium transition-all ${
                  aspectFitMode === '16:9' ? 'bg-white/[0.1] text-white font-semibold' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                16:9
              </button>
            </div>

            {/* Cinema Screen Button */}
            <button
              id="btn-cinema-mode"
              onClick={toggleCinemaMode}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/[0.06] hover:bg-[#00ff66]/15 text-zinc-100 hover:text-[#00ff66] border border-white/[0.1] hover:border-[#00ff66]/40 font-semibold text-xs transition-all shadow-sm active:scale-[0.98]"
              title="Launch Full Screen Cinema Mode (Shortcut: F)"
            >
              <Maximize2 className="w-3.5 h-3.5 text-[#00ff66]" />
              <span>Cinema</span>
              <kbd className="hidden sm:inline text-[9px] bg-white/[0.08] px-1 py-0.5 rounded text-zinc-400 font-mono">F</kbd>
            </button>

            {/* Hide UI Button */}
            <button
              id="btn-hide-ui"
              onClick={onToggleHideUi}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] text-zinc-300 hover:text-white border border-white/[0.08] text-xs font-medium transition-all active:scale-[0.98]"
              title="Hide all UI controls for pure view (Shortcut: H)"
            >
              <EyeOff className="w-3.5 h-3.5 text-zinc-400" />
              <span>Hide UI</span>
            </button>

            {/* Save Profile Button */}
            <button
              id="btn-save-profile"
              onClick={onOpenSaveModal}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/[0.04] hover:bg-[#00ff66]/15 text-zinc-300 hover:text-[#00ff66] border border-white/[0.08] hover:border-[#00ff66]/30 text-xs font-medium transition-all active:scale-[0.98]"
              title="Save current parameter adjustments to preset profile"
            >
              <BookmarkPlus className="w-3.5 h-3.5 text-[#00ff66]" />
              <span>Save</span>
            </button>

            {/* Import Profile Button */}
            <button
              id="btn-import-profile"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] text-zinc-300 hover:text-white border border-white/[0.08] text-xs font-medium transition-all active:scale-[0.98]"
              title="Import custom profile JSON file"
            >
              <Upload className="w-3.5 h-3.5 text-zinc-400" />
              <span>Import</span>
            </button>

            {/* Hidden file input for import */}
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              onChange={onImportProfile}
              className="hidden"
            />

            {/* Exit Overlay Button (if provided) */}
            {onExit && (
              <button
                id="btn-exit-overlay"
                onClick={onExit}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-400 hover:text-red-300 border border-red-500/35 hover:border-red-500/60 text-xs font-semibold transition-all shadow-[0_0_10px_rgba(239,68,68,0.15)] active:scale-[0.98]"
                title="Exit overlay session and restore monitor displays"
              >
                <Power className="w-3.5 h-3.5 text-red-400" />
                <span>Exit</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Viewport Stage / Fullscreen Cinema Container */}
      <div
        ref={cinemaStageRef}
        className={
          isCinemaMode
            ? 'fixed inset-0 z-50 w-screen h-screen bg-[#050608] flex items-center justify-center overflow-hidden select-none'
            : 'relative z-10 w-full bg-[#050608] rounded-2xl p-2 border border-white/[0.08] shadow-[0_25px_50px_-12px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(255,255,255,0.04)] flex items-center justify-center overflow-hidden'
        }
        style={!isCinemaMode ? { minHeight: '380px' } : undefined}
      >
        <div
          ref={containerRef}
          onPointerDown={handlePointerDown}
          onPointerMove={(e) => {
            handlePointerMove(e);
            if (isUiHidden) handleStageMouseMove();
          }}
          onPointerUp={handlePointerUp}
          onDoubleClick={toggleCinemaMode}
          style={{
            aspectRatio:
              aspectFitMode === 'native'
                ? `${sourceDimensions.width} / ${sourceDimensions.height}`
                : aspectFitMode === '16:9'
                ? '16 / 9'
                : undefined,
            maxHeight: isCinemaMode ? '100vh' : '75vh',
            maxWidth: isCinemaMode ? '100vw' : '100%'
          }}
          className={`relative max-w-full h-auto bg-black overflow-hidden select-none flex items-center justify-center ${
            isCinemaMode ? 'rounded-none border-0' : 'rounded-xl border border-white/[0.04]'
          } ${isCinemaMode && !cinemaUiActive ? 'cursor-none' : 'cursor-crosshair'}`}
        >
          {/* Pristine Source / Enhanced Video Canvas */}
          <canvas
            ref={canvasRef}
            width={sourceDimensions.width}
            height={sourceDimensions.height}
            className="w-full h-full block pointer-events-none"
          />

          {/* Split Divider Overlay Handle */}
          {((!isCinemaMode && splitEnabled) || (isCinemaMode && cinemaUiActive && splitEnabled)) && splitMode === 0 && (
            <div
              className="absolute top-0 bottom-0 pointer-events-none flex items-center justify-center z-10 -translate-x-1/2"
              style={{ left: `${splitPosition * 100}%` }}
            >
              <div className="w-0.5 h-full bg-white shadow-[0_0_10px_rgba(255,255,255,0.9)]" />
              <div className="absolute w-7 h-7 rounded-full bg-zinc-950/95 border-2 border-white text-white flex items-center justify-center shadow-[0_0_16px_rgba(0,0,0,0.9),0_0_8px_rgba(255,255,255,0.5)] backdrop-blur-md">
                <SplitSquareVertical className="w-3.5 h-3.5 text-white" />
              </div>
            </div>
          )}

          {/* Split Wipe Before & After Labels */}
          {((!isCinemaMode && splitEnabled) || (isCinemaMode && cinemaUiActive && splitEnabled)) && splitMode === 0 && (
            <>
              <div className="absolute top-4 left-4 bg-zinc-950/80 backdrop-blur-md border border-white/[0.08] px-3 py-1 rounded-full text-[11px] font-mono text-zinc-300 pointer-events-none shadow-lg z-10 tracking-wider">
                RAW / UNPROCESSED
              </div>
              <div className="absolute top-4 right-4 bg-zinc-950/80 backdrop-blur-md border border-[#00ff66]/40 px-3 py-1 rounded-full text-[11px] font-mono text-[#00ff66] pointer-events-none shadow-[0_0_15px_rgba(0,255,102,0.25)] z-10 tracking-wider font-semibold">
                CALIBRATED / HDR EXPANDED
              </div>
            </>
          )}

          {/* Floating HUD Bar when UI is hidden */}
          {isUiHidden && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              onPointerUp={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              className={`interactive-control absolute bottom-6 left-1/2 -translate-x-1/2 z-40 transition-opacity duration-300 ${
                uiHiddenBarVisible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
              }`}
            >
              <div className="flex items-center gap-2.5 bg-black/90 backdrop-blur-2xl border border-white/[0.12] px-4 py-2 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.9),0_0_25px_rgba(0,255,102,0.2)] text-xs text-white">
                <div className="flex items-center gap-2 pr-3 border-r border-white/[0.1]">
                  <span className="w-2 h-2 rounded-full bg-[#00ff66] shadow-[0_0_8px_rgba(0,255,102,0.9)] animate-pulse" />
                  <span className="font-semibold text-[#00ff66] max-w-[150px] sm:max-w-[200px] truncate">
                    {activeProfile?.name || 'Enhanced HDR'}
                  </span>
                </div>

                {/* Wipe Slider in hidden HUD */}
                <div className="flex items-center gap-2 pr-3 border-r border-white/[0.1]">
                  <span className="text-[11px] text-zinc-400">Wipe:</span>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={splitPosition}
                    onChange={(e) => {
                      setSplitPosition(parseFloat(e.target.value));
                      if (!splitEnabled) setSplitEnabled(true);
                      if (splitMode !== 0) setSplitMode(0);
                    }}
                    className="w-16 sm:w-24 h-1.5 bg-zinc-800 rounded-lg appearance-none cursor-pointer accent-[#00ff66]"
                  />
                  <span className="font-mono text-[10px] text-[#00ff66]">{Math.round(splitPosition * 100)}%</span>
                </div>

                {/* Show UI Button */}
                <button
                  onClick={onToggleHideUi}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.1] hover:bg-white/[0.18] text-white font-medium transition-all"
                  title="Show UI controls (Shortcut: H or Esc)"
                >
                  <Eye className="w-3.5 h-3.5 text-[#00ff66]" />
                  <span>Show UI (H)</span>
                </button>

                {/* Exit Button */}
                <button
                  onClick={onExit}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-red-500/20 hover:bg-red-500/30 text-red-400 font-medium transition-all"
                  title="Exit overlay session"
                >
                  <Power className="w-3.5 h-3.5" />
                  <span>Exit</span>
                </button>
              </div>
            </div>
          )}

          {/* Floating Cinema Control Bar: ONLY available when user clicks in Cinema Mode */}
          {isCinemaMode && cinemaUiActive && (
            <div
              onPointerDown={(e) => e.stopPropagation()}
              onPointerUp={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              className="interactive-control absolute bottom-6 left-1/2 -translate-x-1/2 bg-zinc-950/90 backdrop-blur-2xl border border-white/[0.1] px-5 py-3 rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.9)] flex items-center gap-3.5 z-30 text-xs text-zinc-200 transition-all duration-300 max-w-[95vw] overflow-x-auto"
            >
              {/* Cinema Status Indicator */}
              <div className="flex items-center gap-2 pr-3 border-r border-white/[0.08] shrink-0">
                <span className="w-2 h-2 rounded-full bg-[#00ff66] shadow-[0_0_8px_rgba(0,255,102,0.9)] animate-pulse" />
                <span className="font-semibold text-white tracking-tight flex items-center gap-1.5 font-display">
                  <Tv className="w-4 h-4 text-[#00ff66]" />
                  Cinema HDR
                </span>
              </div>

              {/* Video Play / Pause (if video) */}
              {sourceType === 'video_url' && (
                <button
                  onClick={toggleVideoPlayback}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-[#00ff66] border border-white/[0.08] font-medium shrink-0 transition-all"
                >
                  {isVideoPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {isVideoPlaying ? 'Pause' : 'Play'}
                </button>
              )}

              {/* Audio Toggle */}
              {(sourceType === 'screen' || sourceType === 'video_url') && (
                <button
                  onClick={toggleAudioMute}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-all shrink-0 ${
                    !isAudioMuted ? 'bg-[#00ff66]/15 text-[#00ff66] border-[#00ff66]/30 font-semibold' : 'bg-white/[0.04] text-zinc-500 border-white/[0.06]'
                  }`}
                >
                  {isAudioMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5 text-[#00ff66]" />}
                  {isAudioMuted ? 'Unmute' : 'Audio'}
                </button>
              )}

              {/* Enhance Toggle */}
              <button
                onClick={onToggleEnhancement}
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl font-extrabold border transition-all shrink-0 ${
                  enhancementEnabled
                    ? 'bg-gradient-to-b from-[#00ff66] to-[#00cc52] text-black shadow-[0_0_15px_rgba(0,255,102,0.4)] border-[#00ff66]/40'
                    : 'bg-white/[0.04] text-zinc-500 border-white/[0.06]'
                }`}
                title="Toggle visual enhancement (Space)"
              >
                <Eye className="w-3.5 h-3.5" />
                {enhancementEnabled ? 'ENHANCE ON' : 'ENHANCE OFF'}
              </button>

              {/* Split Wipe Toggle & Quick Presets */}
              <div className="flex items-center gap-1 bg-black/60 border border-white/[0.08] rounded-xl p-1 shrink-0">
                <button
                  onClick={() => setSplitEnabled(!splitEnabled)}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                    splitEnabled ? 'bg-white/[0.08] text-white font-semibold' : 'text-zinc-400 hover:text-white'
                  }`}
                  title="Toggle Split Wipe Comparison"
                >
                  <SplitSquareVertical className="w-3.5 h-3.5" />
                  Wipe
                </button>
                {splitEnabled && (
                  <div className="flex items-center gap-0.5 border-l border-white/[0.08] pl-1 text-[11px] font-mono">
                    <button
                      onClick={() => setSplitPosition(0.25)}
                      className={`px-1.5 py-0.5 rounded hover:bg-white/[0.06] ${
                        Math.abs(splitPosition - 0.25) < 0.05 ? 'text-[#00ff66] font-bold' : 'text-zinc-400'
                      }`}
                    >
                      25%
                    </button>
                    <button
                      onClick={() => setSplitPosition(0.5)}
                      className={`px-1.5 py-0.5 rounded hover:bg-white/[0.06] ${
                        Math.abs(splitPosition - 0.5) < 0.05 ? 'text-[#00ff66] font-bold' : 'text-zinc-400'
                      }`}
                    >
                      50%
                    </button>
                    <button
                      onClick={() => setSplitPosition(0.75)}
                      className={`px-1.5 py-0.5 rounded hover:bg-white/[0.06] ${
                        Math.abs(splitPosition - 0.75) < 0.05 ? 'text-[#00ff66] font-bold' : 'text-zinc-400'
                      }`}
                    >
                      75%
                    </button>
                  </div>
                )}
              </div>

              {/* Profiles Quick Switcher in Cinema Mode */}
              {profiles && onSelectProfile && (
                <div className="flex items-center gap-1.5 border-l border-white/[0.08] pl-2 shrink-0">
                  <select
                    value={activeProfileId || 'hdr_enhancement'}
                    onChange={(e) => onSelectProfile(e.target.value)}
                    className="bg-black/80 border border-[#00ff66]/40 text-xs text-[#00ff66] font-semibold rounded-xl px-2.5 py-1.5 focus:outline-none focus:border-[#00ff66]"
                  >
                    {profiles.map((p) => (
                      <option key={p.id} value={p.id} className="bg-[#0b0e17] text-white">
                        {p.name} {!p.isBuiltin ? '★ (Custom)' : ''}
                      </option>
                    ))}
                  </select>
                  {onOpenSaveModal && (
                    <button
                      onClick={onOpenSaveModal}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#00ff66]/15 hover:bg-[#00ff66]/25 text-[#00ff66] border border-[#00ff66]/40 text-xs font-semibold"
                      title="Save as Profile"
                    >
                      <BookmarkPlus className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Save</span>
                    </button>
                  )}
                  {onExportProfile && (
                    <button
                      onClick={onExportProfile}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-zinc-300 border border-white/[0.08] text-xs font-medium"
                      title="Export Profile JSON"
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}

              {/* Depth Stop Cinema Controls */}
              {onUpdateParams && (
                <div className="flex items-center gap-2 border-l border-white/[0.08] pl-2 shrink-0">
                  <button
                    onClick={() =>
                      onUpdateParams({
                        ...params,
                        depthStopOverlayEnabled: !params.depthStopOverlayEnabled
                      })
                    }
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-all ${
                      params.depthStopOverlayEnabled
                        ? 'bg-[#00ff66]/20 text-[#00ff66] border-[#00ff66]/40 font-semibold shadow-[0_0_8px_rgba(0,255,102,0.2)]'
                        : 'bg-white/[0.04] text-zinc-500 border-white/[0.06]'
                    }`}
                  >
                    <Scan className="w-3.5 h-3.5" />
                    Depth Stops
                  </button>
                </div>
              )}

              {/* Hide UI (Pure Cinema) */}
              <button
                onClick={() => setCinemaUiActive(false)}
                className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] text-zinc-300 hover:text-white border border-white/[0.08] text-xs transition-colors shrink-0 font-medium"
                title="Hide UI to watch in pure full screen"
              >
                Hide UI
              </button>

              {/* Exit Cinema Fullscreen */}
              <button
                onClick={toggleCinemaMode}
                className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-red-500/15 hover:bg-red-500/25 text-red-300 border border-red-500/30 text-xs transition-colors shrink-0 font-medium"
                title="Exit Cinema Mode (Esc or F)"
              >
                <Minimize2 className="w-3.5 h-3.5" />
                Exit (Esc)
              </button>
            </div>
          )}

          {/* Overlay Disabled Watermark */}
          {!enhancementEnabled && (
            <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px] flex items-center justify-center pointer-events-none z-20">
              <div className="bg-[#0b0d14]/95 border border-amber-500/30 px-5 py-2.5 rounded-xl text-xs font-mono text-amber-300 shadow-2xl flex items-center gap-2.5">
                <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
                <span>OVERLAY SUSPENDED &bull; Press Space to Activate</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Video Progress Scrubber (when playing direct video file or URL) */}
      {sourceType === 'video_url' && videoDuration > 0 && (
        <div className="flex items-center gap-3 px-4 py-2.5 bg-[#0a0c12]/90 border border-white/[0.06] rounded-xl text-xs text-zinc-300 shadow-sm backdrop-blur-md">
          <button
            onClick={toggleVideoPlayback}
            className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.08] text-[#00ff66] transition-colors shadow-[0_0_8px_rgba(0,255,102,0.2)]"
          >
            {isVideoPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
          </button>
          <span className="text-[11px] text-zinc-400 font-mono">
            {Math.floor(videoCurrentTime / 60)}:{(Math.floor(videoCurrentTime % 60)).toString().padStart(2, '0')} /{' '}
            {Math.floor(videoDuration / 60)}:{(Math.floor(videoDuration % 60)).toString().padStart(2, '0')}
          </span>
          <input
            type="range"
            min="0"
            max={videoDuration}
            step="0.1"
            value={videoCurrentTime}
            onChange={handleSeekVideo}
            className="flex-1"
          />
        </div>
      )}

      {/* Primary Capture Source Selector (Positioned Below Live Preview) */}
      {!isCinemaMode && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0a0c12]/90 border border-white/[0.08] p-3 rounded-2xl text-xs text-zinc-300 shadow-xl backdrop-blur-xl">
          {/* Source Switcher Buttons */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-zinc-500 font-mono text-[11px] uppercase tracking-wider px-1 flex items-center gap-1">
              <Layers className="w-3.5 h-3.5 text-[#00ff66]" />
              Source:
            </span>
            <button
              id="src-desktop"
              onClick={() => setSourceType('desktop')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-all ${
                sourceType === 'desktop'
                  ? 'bg-[#00ff66]/15 text-[#00ff66] border-[#00ff66]/40 shadow-[0_0_10px_rgba(0,255,102,0.2)] font-semibold'
                  : 'bg-white/[0.03] text-zinc-400 border-white/[0.06] hover:text-zinc-200 hover:bg-white/[0.06]'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              Desktop 4K
            </button>
            <button
              id="src-game"
              onClick={() => setSourceType('game')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-all ${
                sourceType === 'game'
                  ? 'bg-[#00ff66]/15 text-[#00ff66] border-[#00ff66]/40 shadow-[0_0_10px_rgba(0,255,102,0.2)] font-semibold'
                  : 'bg-white/[0.03] text-zinc-400 border-white/[0.06] hover:text-zinc-200 hover:bg-white/[0.06]'
              }`}
            >
              <Gamepad2 className="w-3.5 h-3.5" />
              Cyberpunk
            </button>
            <button
              id="src-cinema"
              onClick={() => setSourceType('cinema')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-all ${
                sourceType === 'cinema'
                  ? 'bg-[#00ff66]/15 text-[#00ff66] border-[#00ff66]/40 shadow-[0_0_10px_rgba(0,255,102,0.2)] font-semibold'
                  : 'bg-white/[0.03] text-zinc-400 border-white/[0.06] hover:text-zinc-200 hover:bg-white/[0.06]'
              }`}
            >
              <Film className="w-3.5 h-3.5" />
              Cinematic Film
            </button>
            <button
              id="src-hdr"
              onClick={() => setSourceType('hdr')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-all ${
                sourceType === 'hdr'
                  ? 'bg-[#00ff66]/15 text-[#00ff66] border-[#00ff66]/40 shadow-[0_0_10px_rgba(0,255,102,0.2)] font-semibold'
                  : 'bg-white/[0.03] text-zinc-400 border-white/[0.06] hover:text-zinc-200 hover:bg-white/[0.06]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              HDR Target
            </button>

            {/* Live Capture (Tab / Window / Screen) */}
            <button
              id="src-screen"
              onClick={handleStartScreenCapture}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-all ${
                sourceType === 'screen'
                  ? 'bg-[#00ff66]/20 text-[#00ff66] border-[#00ff66]/50 shadow-[0_0_15px_rgba(0,255,102,0.25)] font-semibold'
                  : 'bg-white/[0.03] text-zinc-400 border-white/[0.06] hover:text-[#00ff66] hover:bg-[#00ff66]/10'
              }`}
              title="Live Capture YouTube Tab, Window, or Screen (works in background on single screen)"
            >
              <ScreenShare className="w-3.5 h-3.5 text-[#00ff66]" />
              Live Capture
              {sourceType === 'screen' && <span className="w-1.5 h-1.5 rounded-full bg-[#00ff66] shadow-[0_0_8px_rgba(0,255,102,0.9)] animate-pulse" />}
            </button>

            {/* Open Video URL */}
            <button
              onClick={() => setShowUrlModal(true)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-medium transition-all ${
                sourceType === 'video_url'
                  ? 'bg-[#00ff66]/20 text-[#00ff66] border-[#00ff66]/50 font-semibold shadow-[0_0_10px_rgba(0,255,102,0.2)]'
                  : 'bg-white/[0.03] text-zinc-400 border-white/[0.06] hover:text-[#00ff66] hover:bg-white/[0.06]'
              }`}
              title="Load Direct 4K Video URL / Stream"
            >
              <Link className="w-3.5 h-3.5 text-[#00ff66]" />
              Video URL
            </button>

            {/* File Upload (Video or Image) */}
            <label className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.03] text-zinc-400 hover:text-zinc-200 border border-white/[0.06] hover:bg-white/[0.06] cursor-pointer transition-all text-xs font-medium" title="Upload local MP4, WebM video or image file">
              <Upload className="w-3.5 h-3.5 text-[#00ff66]" />
              Upload File
              <input type="file" accept="image/*,video/*,.mp4,.webm,.mov,.mkv" onChange={handleFileUpload} className="hidden" />
            </label>
          </div>

          {/* Right Action Items: Audio Controls & Capture Guide Button */}
          <div className="flex items-center gap-2">
            {(sourceType === 'screen' || sourceType === 'video_url') && (
              <button
                onClick={toggleAudioMute}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs font-medium transition-all ${
                  !isAudioMuted
                    ? 'bg-[#00ff66]/15 text-[#00ff66] border-[#00ff66]/35 font-semibold shadow-[0_0_8px_rgba(0,255,102,0.15)]'
                    : 'bg-white/[0.03] text-zinc-500 border-white/[0.06]'
                }`}
                title={isAudioMuted ? 'Unmute Audio' : 'Mute Audio'}
              >
                {isAudioMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5 text-[#00ff66]" />}
                <span>{isAudioMuted ? 'Muted' : 'Audio On'}</span>
              </button>
            )}

            <button
              onClick={() => setShowSingleMonitorTip(true)}
              className="flex items-center gap-1 text-[11px] text-zinc-400 hover:text-[#00ff66] px-2.5 py-1.5 rounded-xl bg-white/[0.02] hover:bg-[#00ff66]/10 border border-white/[0.06] hover:border-[#00ff66]/30 transition-all font-medium"
              title="Single-screen and background tab capture tips"
            >
              <HelpCircle className="w-3.5 h-3.5 text-[#00ff66]" />
              <span>Capture Tips</span>
            </button>
          </div>
        </div>
      )}

      {/* Modal: Single Monitor Background Capture Guide */}
      {showSingleMonitorTip && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-[#0c0e16] border border-white/[0.1] rounded-2xl p-6 max-w-lg w-full shadow-2xl flex flex-col gap-4 text-xs text-zinc-200">
            <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2 font-display">
                <ScreenShare className="w-4 h-4 text-[#00ff66]" />
                Single Monitor Background Capture Guide
              </h3>
              <button onClick={() => setShowSingleMonitorTip(false)} className="text-zinc-400 hover:text-white p-1 rounded-lg transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col gap-3 leading-relaxed text-zinc-300">
              <p className="text-zinc-400 text-xs">
                Capturing the &quot;Entire Screen&quot; on a single monitor causes a visual feedback loop when full screen is engaged. Use targeted tab capture instead:
              </p>
              <div className="bg-[#07080d] border border-white/[0.06] p-3.5 rounded-xl flex flex-col gap-1.5">
                <span className="font-semibold text-white flex items-center gap-2">
                  <span className="w-4 h-4 rounded-full bg-[#00ff66]/15 text-[#00ff66] text-[10px] font-bold flex items-center justify-center border border-[#00ff66]/30">1</span>
                  Select Chrome Tab Capture
                </span>
                <p className="text-zinc-400 text-[11px] pl-6">
                  Click <strong>Live Capture</strong>, open the <strong>Chrome Tab</strong> tab in the browser dialog, and choose your <strong>YouTube</strong> or media tab.
                </p>
              </div>
              <div className="bg-[#07080d] border border-white/[0.06] p-3.5 rounded-xl flex flex-col gap-1.5">
                <span className="font-semibold text-white flex items-center gap-2">
                  <span className="w-4 h-4 rounded-full bg-[#00ff66]/15 text-[#00ff66] text-[10px] font-bold flex items-center justify-center border border-[#00ff66]/30">2</span>
                  Zero-Occlusion Background Streaming
                </span>
                <p className="text-zinc-400 text-[11px] pl-6">
                  Because Chrome Tab capture reads from browser compositor memory directly, the media streams continuously without occlusion even in <strong>Cinema Full Screen</strong>.
                </p>
              </div>
              <div className="bg-[#07080d] border border-white/[0.06] p-3.5 rounded-xl flex flex-col gap-1.5">
                <span className="font-semibold text-white flex items-center gap-2">
                  <span className="w-4 h-4 rounded-full bg-[#00ff66]/15 text-[#00ff66] text-[10px] font-bold flex items-center justify-center border border-[#00ff66]/30">3</span>
                  Direct Video URL or File Upload
                </span>
                <p className="text-zinc-400 text-[11px] pl-6">
                  You can also click <strong>Video URL</strong> or <strong>Upload File</strong> to play MP4/WebM videos directly in the engine without needing any browser window open.
                </p>
              </div>
            </div>

            <div className="flex justify-end pt-3 border-t border-white/[0.06]">
              <button
                onClick={() => setShowSingleMonitorTip(false)}
                className="px-4 py-2 bg-gradient-to-b from-[#00ff66] to-[#00cc52] hover:from-[#33ff85] hover:to-[#00ff66] text-black font-extrabold text-xs rounded-xl transition-all shadow-[0_0_15px_rgba(0,255,102,0.4)]"
              >
                Understood
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Direct Video URL Loader */}
      {showUrlModal && (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4">
          <div className="bg-[#0c0e16] border border-white/[0.1] rounded-2xl p-6 max-w-md w-full shadow-2xl flex flex-col gap-4 text-xs text-zinc-200">
            <div className="flex items-center justify-between border-b border-white/[0.06] pb-3">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2 font-display">
                <Link className="w-4 h-4 text-[#00ff66]" />
                Direct Video Stream / URL Player
              </h3>
              <button onClick={() => setShowUrlModal(false)} className="text-zinc-400 hover:text-white p-1 rounded-lg transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col gap-2">
              <label className="text-zinc-400">Enter Direct Video URL (.mp4, .webm, .mkv):</label>
              <input
                type="url"
                value={customVideoUrl}
                onChange={(e) => setCustomVideoUrl(e.target.value)}
                placeholder="https://.../video.mp4"
                className="w-full bg-[#07080d] border border-white/[0.08] rounded-xl p-2.5 text-zinc-100 outline-none focus:border-[#00ff66] font-mono text-xs transition-colors"
              />
            </div>

            {/* Quick Presets */}
            <div className="flex flex-col gap-2">
              <span className="text-zinc-500 text-[11px] font-medium">Or choose 4K HDR Sample Cinema Reel:</span>
              <div className="grid grid-cols-1 gap-2">
                <button
                  onClick={() => handleLoadVideoUrl('https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4')}
                  className="p-3 rounded-xl bg-[#07080d] hover:bg-white/[0.04] border border-white/[0.06] hover:border-[#00ff66]/30 text-left text-zinc-300 transition-all flex items-center justify-between"
                >
                  <span className="font-medium text-zinc-200">Big Buck Bunny 4K Nature Animation</span>
                  <span className="text-[10px] text-[#00ff66] font-mono font-bold bg-[#00ff66]/10 px-2 py-0.5 rounded-full border border-[#00ff66]/30 shadow-[0_0_6px_rgba(0,255,102,0.15)]">1080p / 4K</span>
                </button>
                <button
                  onClick={() => handleLoadVideoUrl('https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4')}
                  className="p-3 rounded-xl bg-[#07080d] hover:bg-white/[0.04] border border-white/[0.06] hover:border-[#00ff66]/30 text-left text-zinc-300 transition-all flex items-center justify-between"
                >
                  <span className="font-medium text-zinc-200">Tears of Steel 4K Sci-Fi CGI Reel</span>
                  <span className="text-[10px] text-[#00ff66] font-mono font-bold bg-[#00ff66]/10 px-2 py-0.5 rounded-full border border-[#00ff66]/30 shadow-[0_0_6px_rgba(0,255,102,0.15)]">Cinema 4K</span>
                </button>
                <button
                  onClick={() => handleLoadVideoUrl('https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/Sintel.mp4')}
                  className="p-3 rounded-xl bg-[#07080d] hover:bg-white/[0.04] border border-white/[0.06] hover:border-[#00ff66]/30 text-left text-zinc-300 transition-all flex items-center justify-between"
                >
                  <span className="font-medium text-zinc-200">Sintel 4K Cinematic Fantasy Film</span>
                  <span className="text-[10px] text-[#00ff66] font-mono font-bold bg-[#00ff66]/10 px-2 py-0.5 rounded-full border border-[#00ff66]/30 shadow-[0_0_6px_rgba(0,255,102,0.15)]">High Bitrate</span>
                </button>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-white/[0.06]">
              <button
                type="button"
                onClick={() => setShowUrlModal(false)}
                className="px-3.5 py-2 text-zinc-400 hover:text-white rounded-xl transition-colors font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleLoadVideoUrl(customVideoUrl)}
                className="px-4 py-2 bg-gradient-to-b from-[#00ff66] to-[#00cc52] hover:from-[#33ff85] hover:to-[#00ff66] text-black font-extrabold text-xs rounded-xl transition-all shadow-[0_0_15px_rgba(0,255,102,0.4)]"
              >
                Load &amp; Play
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
