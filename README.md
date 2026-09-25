<div align="center">
  <h1 align="center">OptiShade</h1>
  <h4 align="center">Real-Time, Offline GPU Desktop Visual Enhancement Overlay for Windows</h4>
</div>

<div align="center">

[![Status](https://img.shields.io/badge/Status-Active%20Development-orange)](https://github.com/Montyscripts/Opti-Shade)
[![License](https://img.shields.io/badge/License-Not%20Yet%20Set-lightgrey.svg)](#-license)
[![Engine: C++20 / D3D11](https://img.shields.io/badge/Engine-C%2B%2B20%20%2F%20D3D11-0078D4.svg?logo=cplusplus&logoColor=white)](native-windows)
[![UI: Electron + React](https://img.shields.io/badge/UI-Electron%20%2B%20React-47848F.svg?logo=electron&logoColor=white)](src)
[![Platform: Windows 10 | 11](https://img.shields.io/badge/Platform-Windows%2010%20%7C%2011-0078D6.svg?logo=windows&logoColor=white)](#-quick-start)

**OptiShade is a native GPU overlay that captures your live desktop frame and enhances it in real time — sharpening, color grading, tone mapping, and debanding — without any of it ever leaving your machine.**  
An Electron + React control panel drives a real Direct3D 11 / HLSL engine underneath, so tuning is done through a friendly UI, but the actual pixel work happens in a hardware-accelerated pipeline, not a gamma-ramp trick.

> **Current status**: Active development. The native D3D11 engine, UI, and control channel all work end-to-end on the author's machine. There's no installer yet, 3D LUT upload isn't wired to the UI, and the project hasn't been tested on a wide range of hardware.

[Why OptiShade?](#-why-optishade) • [Current Capabilities](#-current-capabilities) • [Quick Start](#-quick-start) • [Visual Profiles](#-built-in-visual-profiles) • [Control Channel](#-how-the-control-channel-works) • [Project Structure](#-project-structure) • [Roadmap](#-roadmap--current-status) • [Contact](#-contact)

---
</div>

## 💡 Why OptiShade?

Most "screen enhancer" tools are either display-driver gamma tricks or cloud-connected filters. OptiShade is neither:

1. **Real GPU Pipeline, Not a Gamma Hack** — DXGI Desktop Duplication pulls the live frame into VRAM with zero CPU round-trips, then HLSL pixel shaders do the actual work: Contrast-Adaptive Sharpening (CAS), filmic S-curve grading, 3D LUT tone mapping, and gradient debanding.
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
| **Live Parameter Controls** | Working | Electron/React UI with real-time slider-driven tuning. |
| **9 Visual Profiles** | Working | 8 built-in profiles plus a saved custom profile. |
| **Global Hotkeys** | Working | Toggle, cycle, reset, and emergency-disable — active while games have focus. |
| **Multi-Monitor Support** | Working | Per-monitor targeting via UI dropdown or `--monitor` launch flag. |
| **Command/Status File Channel** | Working | Polled `command.ini` / `status.ini` bridge between the UI and the native engine. |
| **3D LUT Tone Mapping** | Partial | Applies in the in-app preview only; native-path `.cube` upload isn't wired to the UI yet. |
| **Legacy C# Fallback** | Limited | `engine/WindowsOverlay.cs` — no GPU sharpening, last-resort only. |
| **Installer / Packaged Build** | Not yet available | Currently run from source; see [Quick Start](#-quick-start). |

---

## 🚀 Quick Start

You only need to do the setup **once**. After that, double-click one file to open the app.

### 1. Install these three things (one time)

| # | What | Where to get it |
|---|------|-----------------|
| 1 | **Node.js** (LTS) | [https://nodejs.org](https://nodejs.org) — run the installer, click Next until it finishes |
| 2 | **Visual Studio 2022 Build Tools** *or* **Visual Studio Community** | [https://visualstudio.microsoft.com/downloads/](https://visualstudio.microsoft.com/downloads/) — during setup, check **“Desktop development with C++”** |
| 3 | **CMake** | Open PowerShell and run: `winget install Kitware.CMake` |

You need **Windows 10 or 11** (64-bit).

---

### 2. Download OptiShade

**Option A — with Git**

```powershell
git clone https://github.com/Montyscripts/Opti-Shade.git
cd Opti-Shade
```

**Option B — without Git**

1. Open the GitHub page → green **Code** button → **Download ZIP**
2. Unzip it somewhere easy, e.g. `Desktop\OptiShade`
3. Open that folder

---

### 3. Set up and start (one script does both)

Double-click:

**`Rebuild_And_Start_OptiShade.bat`**

The first time you run it, it installs any missing tools (Node.js, CMake, C++ Build Tools), installs the npm packages, builds the native D3D11 engine, starts the local web server, and opens OptiShade - all in one go. Wait for the **`[OK] Engine built`** message during the first run.

---

### 4. Start the app (every day after that)

Just double-click **`Rebuild_And_Start_OptiShade.bat`** again. It's safe to run every time - it skips steps that are already done and rebuilds the engine to pick up any code changes.

> Only want to relaunch without rebuilding the engine? Run it from a command prompt with the `/nobuild` flag:
> `Rebuild_And_Start_OptiShade.bat /nobuild`

---

### 5. Enhance your screen

1. In the app, open the **Viewport** tab  
2. Click **Enhance this screen**  
3. Move the sliders — your real desktop updates live  

**Tips**

- **All screens (same preset)** — enhances every monitor at once with one look  
- **Cycle screens (per-preset)** — one overlay; each monitor can keep its own profile  
- **Ctrl + Alt + E** — toggle enhancement on/off without leaving a game  

---

### If something goes wrong

| Problem | Fix |
|---------|-----|
| `npm`, CMake, or the C++ tools are missing | `Rebuild_And_Start_OptiShade.bat` installs these automatically the first time - just let it run |
| Build fails | Restart your PC if the C++ Build Tools were just installed, then run `Rebuild_And_Start_OptiShade.bat` again |
| "Engine not built yet" in the UI | Run `Rebuild_And_Start_OptiShade.bat` once (without the `/nobuild` flag) |
| App window never opens | Watch the messages in the `Rebuild_And_Start_OptiShade.bat` window, and check the separate "OptiShade Web Server" window it opens |

---

## 🎨 Built-In Visual Profiles

| # | Profile | Description |
|---|---|---|
| 1 | HDR Dynamic Expand *(default)* | Expanded dynamic range, vivid color separation, subtle edge crispness |
| 2 | Cinema 4K | Filmic contrast, warm temperature, highlight preservation |
| 3 | Tactical Game | High-performance CAS sharpening and shadow uncrush |
| 4 | Violence Clarity | Aggressive edge contrast for maximum target/object visibility |
| 5 | Anime & Cel-Shaded | High vibrance, bold boundary edge distinction |
| 6 | Night Reading & Eye Care | Blue-light attenuation and soothing warmth |
| 7 | High Clarity & Micro-Texture | Subtle micro-contrast boost for high-density monitors |
| 8 | Natural Faithful | Neutral color response with subtle debanding |
| 9 | Custom Profile | User-defined parameters, saved to `custom_profile.json` |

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
│   ├── App.tsx                 # Tab shell: Viewport, Profiles, Diagnostics, Code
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
- **3D LUTs** currently apply in the in-app preview only — the native path needs a `.cube` file uploaded through `ShaderPipeline::Upload3DLut`, which isn't wired to the UI yet.
- The in-app **Live Capture** preview still works and is clearly labeled as a preview; it isn't needed once the native overlay is running.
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
- [ ] 3D LUT `.cube` upload wired into the UI
- [ ] Broader hardware and driver compatibility testing
- [ ] Automated tests for the capture and shader pipeline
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

No license has been set for this repository yet — all rights are reserved by the author until one is added.

---

**Final note**  
OptiShade is an exploration of what a real GPU-side display enhancement pipeline can do outside of driver-level tricks. It's functional on the author's machine but not yet a polished, widely-tested product. Expect rough edges.
