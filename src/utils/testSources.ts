import { CaptureSourceType } from '../types';

export function generateTestSceneCanvas(type: CaptureSourceType, width = 1920, height = 1080): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  if (type === 'desktop') {
    // High-productivity Desktop 4K Workstation simulation
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, width, height);

    // Subtle desktop gradient wallpaper
    const bgGrad = ctx.createLinearGradient(0, 0, width, height);
    bgGrad.addColorStop(0, '#090d16');
    bgGrad.addColorStop(0.5, '#1e293b');
    bgGrad.addColorStop(1, '#0f172a');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Mock Code Editor Window
    const winX = 140, winY = 120, winW = width - 280, winH = height - 240;
    ctx.fillStyle = '#1e1e2e';
    ctx.roundRect ? ctx.roundRect(winX, winY, winW, winH, 12) : ctx.fillRect(winX, winY, winW, winH);
    ctx.fill();

    // Window Titlebar
    ctx.fillStyle = '#181825';
    ctx.fillRect(winX, winY, winW, 44);
    // Window dots
    ctx.fillStyle = '#f38ba8'; ctx.beginPath(); ctx.arc(winX + 24, winY + 22, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f9e2af'; ctx.beginPath(); ctx.arc(winX + 44, winY + 22, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#a6e3a1'; ctx.beginPath(); ctx.arc(winX + 64, winY + 22, 6, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = '#cdd6f4';
    ctx.font = 'bold 15px monospace';
    ctx.fillText('DesktopVisualEnhancement.cpp — Direct3D 11 HLSL Overlay', winX + 90, winY + 27);

    // Code lines with fine syntax colors to test edge-adaptive sharpening
    ctx.font = '16px monospace';
    const lines = [
      { text: '// Direct3D 11 Zero-Copy Desktop Capture & Real-time Enhancement', color: '#6c7086' },
      { text: 'IDXGIOutputDuplication* pDeskDupl = nullptr;', color: '#89b4fa' },
      { text: 'HRESULT hr = pOutput1->DuplicateOutput(pDevice, &pDeskDupl);', color: '#cdd6f4' },
      { text: 'if (SUCCEEDED(hr)) {', color: '#cba6f7' },
      { text: '    ID3D11Texture2D* pGpuDesktopTexture = nullptr;', color: '#fab387' },
      { text: '    pDeskDupl->AcquireNextFrame(16, &frameInfo, &pResource);', color: '#a6e3a1' },
      { text: '    // Execute fused Color Grading & CAS Sharpening passes in <0.3ms', color: '#6c7086' },
      { text: '    pPipeline->Execute(pSourceSRV, pBackBufferRTV, pPingSRV, pPongSRV);', color: '#f38ba8' },
      { text: '    pSwapChain->Present(0, DXGI_PRESENT_ALLOW_TEARING); // Zero Latency', color: '#89dceb' },
      { text: '}', color: '#cba6f7' },
      { text: '// Target: RTX 3060 Ti 8GB | 4K 60-144 FPS | 0.42ms GPU Execution Time', color: '#a6adc8' },
    ];

    let lineY = winY + 90;
    lines.forEach((l, i) => {
      ctx.fillStyle = '#45475a';
      ctx.fillText(String(i + 1).padStart(2, ' '), winX + 24, lineY);
      ctx.fillStyle = l.color;
      ctx.fillText(l.text, winX + 70, lineY);
      lineY += 34;
    });

    // Windows Taskbar
    ctx.fillStyle = 'rgba(24, 24, 37, 0.92)';
    ctx.fillRect(0, height - 52, width, 52);
    ctx.fillStyle = '#89b4fa';
    ctx.fillRect(width / 2 - 80, height - 42, 32, 32);
    ctx.fillStyle = '#a6e3a1';
    ctx.fillRect(width / 2 - 36, height - 42, 32, 32);
    ctx.fillStyle = '#f9e2af';
    ctx.fillRect(width / 2 + 8, height - 42, 32, 32);
    ctx.fillStyle = '#cba6f7';
    ctx.fillRect(width / 2 + 52, height - 42, 32, 32);

  } else if (type === 'game') {
    // Cyberpunk Tactical Night Game Scene (high dynamic range, neon lighting, dark shadows)
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#05050f');
    sky.addColorStop(0.6, '#100b24');
    sky.addColorStop(1, '#1b0d2a');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    // Distant Neon City Skyline
    ctx.fillStyle = '#0a0718';
    for (let x = 0; x < width; x += 60) {
      const bh = 200 + Math.sin(x * 0.05) * 120 + ((x * 17) % 150);
      ctx.fillRect(x, height - 400 - bh, 52, bh + 400);

      // Windows
      ctx.fillStyle = (x % 120 === 0) ? '#ff0055' : ((x % 80 === 0) ? '#00f0ff' : '#ffe600');
      for (let wy = height - 400 - bh + 20; wy < height - 400; wy += 25) {
        if ((wy + x) % 3 === 0) ctx.fillRect(x + 10, wy, 8, 12);
        if ((wy + x) % 5 === 0) ctx.fillRect(x + 28, wy, 8, 12);
      }
      ctx.fillStyle = '#0a0718';
    }

    // Wet Asphalt Floor with Neon Reflections
    const ground = ctx.createLinearGradient(0, height - 380, 0, height);
    ground.addColorStop(0, '#090814');
    ground.addColorStop(1, '#131122');
    ctx.fillStyle = ground;
    ctx.fillRect(0, height - 380, width, 380);

    // Neon puddles
    const puddleCyan = ctx.createRadialGradient(width * 0.35, height - 180, 10, width * 0.35, height - 180, 240);
    puddleCyan.addColorStop(0, 'rgba(0, 240, 255, 0.45)');
    puddleCyan.addColorStop(1, 'rgba(0, 240, 255, 0.0)');
    ctx.fillStyle = puddleCyan;
    ctx.fillRect(0, height - 380, width, 380);

    const puddlePink = ctx.createRadialGradient(width * 0.7, height - 160, 10, width * 0.7, height - 160, 260);
    puddlePink.addColorStop(0, 'rgba(255, 0, 85, 0.42)');
    puddlePink.addColorStop(1, 'rgba(255, 0, 85, 0.0)');
    ctx.fillStyle = puddlePink;
    ctx.fillRect(0, height - 380, width, 380);

    // Game HUD Overlay
    ctx.strokeStyle = '#00f0ff';
    ctx.lineWidth = 2;
    ctx.strokeRect(60, 60, 240, 70);
    ctx.fillStyle = 'rgba(0, 240, 255, 0.15)';
    ctx.fillRect(60, 60, 240, 70);
    ctx.fillStyle = '#00f0ff';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('SHIELD: 100%', 80, 92);
    ctx.fillStyle = '#ff0055';
    ctx.fillText('TARGET LOCK: ON', 80, 118);

    // Crosshair
    const cx = width / 2, cy = height / 2;
    ctx.strokeStyle = '#00f0ff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 28, 0, Math.PI * 2);
    ctx.moveTo(cx - 40, cy); ctx.lineTo(cx - 10, cy);
    ctx.moveTo(cx + 10, cy); ctx.lineTo(cx + 40, cy);
    ctx.moveTo(cx, cy - 40); ctx.lineTo(cx, cy - 10);
    ctx.moveTo(cx, cy + 10); ctx.lineTo(cx, cy + 40);
    ctx.stroke();

  } else if (type === 'cinema') {
    // Cinematic 4K Film Portrait & Bokeh
    const warmGrad = ctx.createRadialGradient(width * 0.45, height * 0.4, 50, width / 2, height / 2, width * 0.75);
    warmGrad.addColorStop(0, '#4a3328');
    warmGrad.addColorStop(0.4, '#241a16');
    warmGrad.addColorStop(0.8, '#120d0b');
    warmGrad.addColorStop(1, '#080504');
    ctx.fillStyle = warmGrad;
    ctx.fillRect(0, 0, width, height);

    // Golden Bokeh Circles
    for (let i = 0; i < 35; i++) {
      const bx = (i * 137) % width;
      const by = (i * 93) % height;
      const rad = 25 + (i % 8) * 14;
      const bokeh = ctx.createRadialGradient(bx, by, 0, bx, by, rad);
      bokeh.addColorStop(0, 'rgba(255, 190, 110, 0.28)');
      bokeh.addColorStop(0.8, 'rgba(255, 140, 60, 0.08)');
      bokeh.addColorStop(1, 'rgba(255, 140, 60, 0)');
      ctx.fillStyle = bokeh;
      ctx.beginPath();
      ctx.arc(bx, by, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    // Cinematic Text
    ctx.fillStyle = '#f5e6d3';
    ctx.font = '300 48px serif';
    ctx.textAlign = 'center';
    ctx.fillText('CINEMATIC 4K MASTER', width / 2, height / 2);
    ctx.font = '16px sans-serif';
    ctx.fillStyle = '#b39d82';
    ctx.fillText('35MM GRAIN • 3D TEAL-ORANGE LUT • REC.709 DCI-P3 TONAL RESPONSE', width / 2, height / 2 + 50);
    ctx.textAlign = 'left';

  } else if (type === 'anime') {
    // Vibrant Cel-Shaded Anime Scene
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#38bdf8');
    sky.addColorStop(0.7, '#93c5fd');
    sky.addColorStop(1, '#fbcfe8');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    // Big Stylized Clouds
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(width * 0.3, height * 0.4, 120, 0, Math.PI * 2);
    ctx.arc(width * 0.42, height * 0.35, 150, 0, Math.PI * 2);
    ctx.arc(width * 0.55, height * 0.42, 110, 0, Math.PI * 2);
    ctx.fill();

    // Green Rolling Hills with hard cel-shaded borders
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.moveTo(0, height);
    ctx.quadraticCurveTo(width * 0.25, height - 350, width * 0.6, height - 200);
    ctx.quadraticCurveTo(width * 0.85, height - 100, width, height - 240);
    ctx.lineTo(width, height);
    ctx.fill();

    // Dark Cel-Outline to test debanding and line-art sharpening
    ctx.strokeStyle = '#14532d';
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = '#15803d';
    ctx.beginPath();
    ctx.moveTo(0, height);
    ctx.quadraticCurveTo(width * 0.4, height - 180, width, height - 120);
    ctx.lineTo(width, height);
    ctx.fill();

  } else {
    // HDR Gradient Test Chart
    ctx.fillStyle = '#0a0a0a';
    ctx.fillRect(0, 0, width, height);

    // Stepped Grayscale Ramp
    const steps = 32;
    const barW = (width - 120) / steps;
    for (let s = 0; s < steps; s++) {
      const v = Math.round((s / (steps - 1)) * 255);
      ctx.fillStyle = `rgb(${v}, ${v}, ${v})`;
      ctx.fillRect(60 + s * barW, 100, barW, 140);
    }

    // Continuous RGB Rainbow Gradient
    const rgbGrad = ctx.createLinearGradient(60, 0, width - 60, 0);
    rgbGrad.addColorStop(0, '#ff0000');
    rgbGrad.addColorStop(0.17, '#ffff00');
    rgbGrad.addColorStop(0.33, '#00ff00');
    rgbGrad.addColorStop(0.5, '#00ffff');
    rgbGrad.addColorStop(0.67, '#0000ff');
    rgbGrad.addColorStop(0.83, '#ff00ff');
    rgbGrad.addColorStop(1, '#ff0000');
    ctx.fillStyle = rgbGrad;
    ctx.fillRect(60, 280, width - 120, 160);

    // Fine Frequency Lines for Aliasing & Sharpening Verification
    ctx.strokeStyle = '#ffffff';
    for (let x = 60; x < width - 60; x += 4) {
      ctx.lineWidth = (x % 8 === 0) ? 2 : 1;
      ctx.beginPath();
      ctx.moveTo(x, 480);
      ctx.lineTo(x, 680);
      ctx.stroke();
    }

    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 20px monospace';
    ctx.fillText('HIGH-DYNAMIC-RANGE & SPATIAL FREQUENCY TEST TARGET', 60, 730);
    ctx.font = '14px monospace';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('Tests bit-depth banding, shadow crush, highlight clipping, and unsharp ringing limits.', 60, 760);
  }

  return canvas;
}
