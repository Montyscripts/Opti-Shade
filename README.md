<p align="center">
  <img src="assets/icon.png" width="128" alt="Opti-Shade" />
</p>

<div align="center">
  <h1 align="center">OptiShade</h1>
  <h4 align="center">Real-Time, Offline GPU Desktop Visual Enhancement Overlay for Windows</h4>
</div>

<div align="center">

[![Status](https://img.shields.io/badge/Status-Active%20Development-orange)](https://github.com/Montyscripts/Opti-Shade)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Engine: C++20 / D3D11](https://img.shields.io/badge/Engine-C%2B%2B20%20%2F%20D3D11-0078D4.svg?logo=cplusplus&logoColor=white)](native-windows)
[![UI: Electron + React](https://img.shields.io/badge/UI-Electron%20%2B%20React-47848F.svg?logo=electron&logoColor=white)](src)
[![Platform: Windows 10 | 11](https://img.shields.io/badge/Platform-Windows%2010%20%7C%2011-0078D6.svg?logo=windows&logoColor=white)](#-quick-start)

**OptiShade is a native GPU overlay that captures your live desktop frame and enhances it in real time — sharpening, color grading, tone mapping, and debanding — without any of it ever leaving your machine.**  
An Electron + React control panel drives a real Direct3D 11 / HLSL engine underneath, so tuning is done through a friendly UI, but the actual pixel work happens in a hardware-accelerated pipeline, not a gamma-ramp trick.

> **Current status**: Active development. The native D3D11 engine, UI, and control channel all work end-to-end on the author's machine. There's a one-click installer on the Releases page. There is no in-app preview: every control in the app drives the native overlay on the real screen. The project hasn't been tested on a wide range of hardware.

[Why OptiShade?](#-why-optishade) • [Current Capabilities](#-current-capabilities) • [Quick Start](#-quick-start) • [Visual Profiles](#-built-in-visual-profiles) • [Control Channel](#-how-the-control-channel-works) • [Project Structure](#-project-structure) • [Roadmap](#-roadmap--current-status) • [Contact](#-contact)

---
</div>

## 💡 Why OptiShade?

Most "screen enhancer" tools are either display-driver gamma tricks or cloud-connected filters. OptiShade is neither:

1. **Real GPU Pipeline, Not a Gamma Hack** — DXGI Desktop Duplication pulls the live frame into VRAM with zero CPU round-trips, then HLSL pixel shaders do the actual work: Contrast-Adaptive Sharpening (CAS), filmic grading, local tone mapping, skin-aware structure enhancement, and gradient debanding.
2. **Works Over Everything** — An always-on-top, click-through overlay renders the result, and is itself excluded from capture (`WDA_EXCLUDEFROMCAPTURE`) so there's no infinite mirror effect.
3. **Sub-Millisecond Latency** — ~0.3–0.7ms frame time via the Direct Flip Model, versus ~1ms+ for driver-level gamma approaches.
4. **100% Offline** — No accounts, no telemetry, no network calls. Nothing about your screen leaves your machine.
5. **Live-Tunable UI** — An Electron/React control panel lets you drag sliders and see the screen change immediately, save custom profiles, and switch monitors on the fly.
6. **Global, Game-Aware Hotkeys** — Toggle, cycle profiles, or emergency-disable from inside a fullscreen game, no alt-tabbing required.

---

## ⚡ Current Capabilities

| Capability | Current Status | Description |
|---|---|---|
| **Native D3D11 Engine** | Working | C++20 engine using DXGI Desktop Duplication, CAS sharpening, and HLSL grading shaders. |
| **Click-Through Overlay** | Working | Always-on-top, input-transparent, and hidden from its own capture. |
| **Live Parameter Controls** | Working | Electron/React UI with real-time slider-driven tuning. Six sections, every slider traced to a real shader control (see `npm run check:settings`). |
| **Neural-style Tone & Skin Controls** | Working | Local tone mapping, an HDR-style filmic curve, and skin-weighted structure/smoothness/warmth — shader-based, inspired by NeuralScreen's control model (not NVIDIA neural rendering). |
| **9 Visual Profiles** | Working | 8 built-in one-click presets in the app plus a saved custom profile. |
| **Global Hotkeys** | Working | Toggle, cycle, reset, and emergency-disable — active while games have focus. |
| **Multi-Monitor Support** | Working | Per-monitor targeting via UI dropdown or `--monitor` launch flag. |
| **Command/Status File Channel** | Working | Polled `command.ini` / `status.ini` bridge between the UI and the native engine. |
| **Film Looks / Bloom / Depth Stops** | Removed | They only ever rendered in the old in-app preview, which no longer exists — cut Dec 22, 2026 rather than ship controls that don't change the real screen. |
| **Legacy C# Fallback** | Limited | `engine/WindowsOverlay.cs` — no GPU sharpening, last-resort only. |
| **Installer / Packaged Build** | Available | One-click Windows installer on the [Releases](https://github.com/Montyscripts/Opti-Shade/releases) page — no tools or commands needed. |

---

## 🚀 Quick Start

### The easy way — installer (recommended)

1. Go to the [Releases](https://github.com/Montyscripts/Opti-Shade/releases) page
2. Download **Opti-Shade-Setup-1.0.1.exe** (the version number may differ)
3. Double-click it — Opti-Shade installs itself and puts a shortcut on your desktop
4. Open Opti-Shade from the shortcut

> **Windows SmartScreen may warn you** the first time — the installer isn't code-signed yet. Click **More info** → **Run anyway**.

---

### Enhance your screen

1. In the app, open the **Viewport** tab
2. Click **Enhance this screen**
3. Move the sliders — your real desktop updates live

**Tips**

- **All screens (same preset)** — enhances every monitor at once with one look
- **Cycle screens (per-preset)** — one overlay; each monitor can keep its own profile
- **Ctrl + Alt + E** — toggle enhancement on/off without leaving a game

---

### Build from source (developers)

You need **Windows 10 or 11** (64-bit), plus:

| # | What | Where to get it |
|---|------|-----------------|
| 1 | **Node.js** (LTS) | [https://nodejs.org](https://nodejs.org) — run the installer, click Next until it finishes |
| 2 | **Visual Studio 2022 or 2026** *or* **Build Tools** | [https://visualstudio.microsoft.com/downloads/](https://visualstudio.microsoft.com/downloads/) — during setup, check **"Desktop development with C++"** |
| 3 | **CMake** | Open PowerShell and run: `winget install Kitware.CMake` |

```powershell
git clone https://github.com/Montyscripts/Opti-Shade.git
cd Opti-Shade
```

Then double-click **`Rebuild_And_Start_OptiShade.bat`** — it installs the npm packages, builds the native D3D11 engine, and opens the app. Run it again any time to relaunch (add `/nobuild` to skip rebuilding the engine).

To package your own one-click installer from source, double-click **`make-installer.bat`** — the setup file lands in the `release` folder.

---

### If something goes wrong

| Problem | Fix |
|---------|-----|
| SmartScreen blocks the installer | Click **More info** → **Run anyway** (the installer isn't code-signed yet) |
| "Engine not built yet" in the UI | Run `Rebuild_And_Start_OptiShade.bat` once (without the `/nobuild` flag) |
| Build fails | Restart your PC if the C++ Build Tools were just installed, then run `Rebuild_And_Start_OptiShade.bat` again |
| App window never opens | Watch the messages in the `Rebuild_And_Start_OptiShade.bat` window, and check the separate "OptiShade Web Server" window it opens |

---

## 🎨 Built-In Visual Profiles

One-click presets in the app. A preset is nothing magic — it's just a saved combination of the same sliders below, so anything a preset does, you can undo or out-tune by hand.

| # | Preset | What it's for |
|---|---|---|
| 1 | Faithful | Basically the original picture, with a whisper of sharpening. |
| 2 | Natural | A gentle, believable lift for everyday use. |
| 3 | Cinematic | Filmic HDR tone, warm light, soft vignette — the movie look. |
| 4 | Extreme | Everything turned up. The overdrive look. |
| 5 | Video | Faces and light tuned for watching people on screen. |
| 6 | Gaming | Shadow lift + strong clarity/sharpening so dark scenes stay readable. |
| 7 | HDR Pop *(default)* | Big, bright, wide-range look with an HDR-style tone curve. |
| 8 | Night / Eye Care | Warm, dim and soft for late nights. |
| 9 | Custom Profile | Your own saved parameters (`custom_profile.json`). |

The standalone native launcher (`overlay.bat`) keeps its own built-in list — HDR Dynamic Expand, Cinema 4K, Default Balanced, Tactical Game, Anime & Cel-Shaded, Night Reading & Eye Care, High Clarity & Micro-Texture, Natural Faithful — and shared looks carry the same values there.

---

## 🎛️ The Settings, in Plain Words

Six sections. Every slider drives a real shader control in the native engine — this is verified by an automated trace (`npm run check:settings`, 1000+ assertions) that fails the build checklist if a control ever stops reaching a shader uniform.

**1. Core** — *Intensity* is the master: 100 = the full look, 0 = the untouched picture, everything else scales with it. Plus Exposure, Brightness, Contrast, Gamma, Saturation and Vibrance.

**2. Tone — Neural-style** — *Local Tone* is local tone mapping: it reads each neighbourhood's average brightness and pulls it toward the middle, so shadow detail appears and blown highlights settle. *HDR Tone* is a filmic curve with a soft highlight shoulder — the "HDR photo" reshape, done in-shader (no HDR signal or metadata involved). Plus Shadow Detail, Highlight Softening, Blacks, Whites, Midtone Punch and Dehaze.

**3. Structure — Neural-style** — *Local Structure* is edge-preserving local contrast (the clarity pass). *Sharpening* is contrast-adaptive (CAS) with anti-ringing. *Fine Detail* works at the single-pixel scale.

**4. Skin & Faces** — a skin-tone mask weights three controls so they only touch skin: *Skin Structure* adds detail so faces gain definition (cheekbones, jaw), *Skin Smoothness* is a gentle edge-preserving beautify smoothing, *Skin Warmth* warms or cools skin only.

**5. Color** — Hue Angle.

**6. Screen & Finish** — Temperature and Tint (white balance), Vignette, Film Grain, Debanding.

> **About the "Neural-style" name:** these controls are modelled on the user-facing controls of [NeuralScreen](https://github.com/perseval-BLR/NeuralScreen) (presets Faithful/Natural/Cinematic/Extreme; sliders like Local Tone, Local Structure, Skin Structure). Opti-Shade does **not** use NVIDIA's neural rendering or any neural network — the same *kind* of look is produced with classic shader math (local tone mapping, multi-scale local contrast, skin-masked detail), which runs on any GPU.

**Global hotkeys** (active across all games, desktop apps, and full-screen windows):

| Hotkey | Action |
|---|---|
| `Ctrl + Alt + E` | Toggle enhancement on/off instantly |
| `Ctrl + Alt + →` / `Ctrl + Alt + ←` | Next / previous visual profile |
| `Ctrl + Alt + R` | Reset to the default balanced profile |
| `Ctrl + Alt + Q` | Clean exit and teardown (restores the desktop) |
| `Ctrl + Alt + Esc` | Emergency disable |
| `Ctrl + Alt + M` | Next monitor |
| `Ctrl + Alt + Shift + M` | Previous monitor |

**Multi-monitor targeting:**

```cmd
DesktopVisualEnhanceOverlay.exe --monitor 0    :: DXGI output 0 (not always primary)
DesktopVisualEnhanceOverlay.exe --monitor 1    :: Secondary monitor
DesktopVisualEnhanceOverlay.exe --profile 2    :: Start with the Tactical Game profile
```

When launched through `overlay.bat`, connected displays are enumerated automatically and passed to the engine for you.

---

## 🔌 How the Control Channel Works

The Electron UI and the native C++ engine are separate processes with no shared memory or sockets — they talk through two small files in `%LOCALAPPDATA%\OptiShade`:

```
                 ┌─────────────────────┐
                 │   Electron + React  │
                 │   Control Panel UI  │
                 └──────────┬──────────┘
                             │ writes command.ini (~atomic, on every change)
                             │ reads status.ini (2×/second)
                             ▼
                 ╔═════════════════════╗
                 ║  %LOCALAPPDATA%\    ║
                 ║     OptiShade\      ║
                 ║  command.ini        ║
                 ║  status.ini         ║
                 ╚══════════╤══════════╝
                             │ polls command.ini (~25×/second)
                             │ writes status.ini
                             ▼
                 ┌─────────────────────┐
                 │  Native D3D11 Engine │
                 │ DesktopVisualEnhance-│
                 │      Overlay.exe     │
                 └─────────────────────┘
```

If something looks stuck, open that folder: `command.ini` shows exactly what the UI last sent, and `status.ini` shows what the engine thinks it's doing (`running`, `enabled`, `presenting`, `fps`, monitor list).

---

## 🧱 Project Structure

```
OptiShade/
├── src/                       # React/TypeScript UI
│   ├── App.tsx                 # Tab shell: Viewport, Profiles, Code
│   ├── components/              # Viewport comparison, parameter controls, profiles,
│   │                             # diagnostics, hotkeys, settings, native code viewer
│   ├── data/                    # Default profiles & embedded native source reference
│   └── utils/                   # Native overlay bridge, project export
├── native-windows/             # Pillar: Native Rendering Engine
│   ├── src/                     # App.cpp, CaptureManager.cpp, OverlayWindow.cpp,
│   │                             # ShaderPipeline.cpp, ControlChannel.cpp
│   ├── include/                 # Matching headers
│   ├── shaders/                 # Common.hlsli, ColorGradingPS, AdaptiveSharpenPS, ClarityPS
│   ├── CMakeLists.txt
│   └── build.bat
├── engine/
│   └── WindowsOverlay.cs        # Legacy C# fallback (no GPU sharpening)
├── main.cjs / preload.cjs      # Electron main process & context-isolated preload bridge
├── Rebuild_And_Start_OptiShade.bat  # One-click setup + build + launch (use this)
├── run_localhost.bat           # Starts the Vite dev server (used internally by the launcher)
├── overlay.bat                 # Native engine launcher / build menu
└── custom_profile.json         # Saved custom visual profile (not committed to git)
```

---

## ⚠️ Notes & Limitations

- **Exclusive fullscreen games** bypass the Windows compositor, so Desktop Duplication can't see them and the overlay can't draw over them. Borderless windowed mode works fine.
- **UAC prompts** temporarily suspend duplication; the engine re-arms itself automatically once the secure desktop closes.
- **No preview-only looks:** the film-look presets, specular bloom, and the depth-stop overlay only ever rendered in the old in-app preview. When the preview was removed (Dec 22, 2026), they were removed with it — every control left in the app changes the real screen through the native engine.
- There is no in-app preview. The app is the control panel; the native overlay over your real screen is the product.
- The **legacy C# fallback** is provided only for machines without a C++ toolchain — it cannot apply real GPU sharpening.
- Only tested on the author's own Windows setup so far — expect rough edges on other hardware/driver combinations.

---

## 📍 Roadmap & Current Status

**Currently working / mostly working**
- [x] Native D3D11 zero-copy desktop capture
- [x] CAS sharpening + filmic color grading shaders
- [x] Click-through, capture-excluded overlay
- [x] Live UI parameter tuning and profile switching
- [x] Global hotkeys across games and desktop apps
- [x] Multi-monitor targeting
- [x] Command/status file bridge between UI and engine

**Still early / needs work**
- [ ] Packaged installer / signed release build
- [ ] Broader hardware and driver compatibility testing
- [x] Automated settings-trace check (`npm run check:settings`) proving every UI control reaches a shader uniform
- [ ] Automated tests for the capture pipeline
- [ ] Retire the legacy C# fallback once the native path is fully hardened

---

## 🤝 Contributing

This is currently a solo project. Feedback, bug reports, and focused pull requests are welcome — especially around capture edge cases, shader correctness, and Windows compatibility.

1. Fork the repository.
2. Create your feature branch (`git checkout -b feature/amazing-feature`).
3. Commit your changes (`git commit -m 'feat: add amazing feature'`).
4. Push to the branch (`git push origin feature/amazing-feature`).
5. Open a Pull Request.

Open an issue before large changes so direction can be discussed.

---

## 📬 Contact

Questions, feedback, or issues about OptiShade?

**Email me:** [montyscriptsfeedback@gmail.com](https://mail.google.com/mail/?view=cm&fs=1&to=montyscriptsfeedback@gmail.com)

## 📄 License

This project is open-source software licensed under the [**MIT License**](LICENSE).

---

**Final note**  
OptiShade is an exploration of what a real GPU-side display enhancement pipeline can do outside of driver-level tricks. It's functional on the author's machine but not yet a polished, widely-tested product. Expect rough edges.
