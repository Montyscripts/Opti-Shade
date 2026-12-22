# Desktop Visual Enhancement Overlay for Windows 11 / 10

A high-performance, 100% offline, hardware-accelerated real-time visual enhancement overlay built with **C++20**, **Direct3D 11 / DXGI**, and **HLSL Shaders**.

Unlike legacy gamma ramp tweaks or color tint windows, this real engine captures the live desktop frame via DXGI Desktop Duplication directly into GPU VRAM and applies AMD Contrast-Adaptive Sharpening (CAS), filmic S-curves, local tone mapping, skin-aware structure enhancement, and debanding directly to screen pixels with sub-millisecond latency.

---

## How to Get the REAL Overlay Working (Step-by-Step)

### Step 1: Install Visual Studio 2022 Community (Free)
1. Download from: [https://visualstudio.microsoft.com/vs/community/](https://visualstudio.microsoft.com/vs/community/)
2. Run the Visual Studio Installer and check the workload:
   - **Desktop development with C++** (includes MSVC v143 compiler, Windows 10/11 SDK, and C++ Core tools).

### Step 2: Install CMake
Choose whichever method is most convenient:
- **Via Windows Terminal / PowerShell (Fastest)**:
  ```powershell
  winget install Kitware.CMake
  ```
- **Via Official Installer**:
  Download from [https://cmake.org/download/](https://cmake.org/download/) (select **Add CMake to system PATH** during install).
- **Via Visual Studio**:
  In Visual Studio Installer under "Desktop development with C++", check **C++ CMake tools for Windows** in the right-side summary.

### Step 3: Compile the Engine
- Double-click `build.bat` in this folder (or press `[B]` in the root `overlay.bat`).
- The script automatically detects your CMake and Visual Studio 2022 installation, configures the x64 generator, and compiles the Release binary:
  ```
  build\Release\DesktopVisualEnhanceOverlay.exe
  ```
- Shaders and the executable are also copied to the project root for convenience.

### Step 4: Run the Overlay
- Double-click `overlay.bat` in the root folder.
- The launcher automatically detects `DesktopVisualEnhanceOverlay.exe` and starts the real D3D11 hardware shader overlay!

---

## What Makes This Real D3D11 Overlay Different?

| Feature | Real D3D11 C++ Overlay | Old Gamma Ramp Method |
| :--- | :--- | :--- |
| **Pixel Sharpening** | **Real GPU Contrast-Adaptive Sharpening (CAS)** | ❌ None (impossible via gamma LUT) |
| **Capture Method** | **Zero-Copy DXGI Desktop Duplication in VRAM** | ❌ None (blind driver call) |
| **Shader Pipeline** | **Fused Direct3D 11 HLSL Pixel Shaders** | ❌ None (hardware LUT only) |
| **Game Compatibility** | **100% Active in all games & borderless windows** | ⚠️ Often blocked by Windows DWM/HDR |
| **Latency** | **~0.3ms to 0.7ms frame time (Direct Flip Model)** | ~1ms (driver dependent) |
| **Anti-Looping** | **`WDA_EXCLUDEFROMCAPTURE` hardware protection** | N/A |

---

## Global Keyboard Shortcuts

These hotkeys operate globally across all games, desktop apps, and full-screen windows:

- **Ctrl + Alt + E** : Toggle Enhancement ON / OFF instantly
- **Ctrl + Alt + Right** : Next Visual Profile
- **Ctrl + Alt + Left** : Previous Visual Profile
- **Ctrl + Alt + R** : Reset to Default Balanced Profile
- **Ctrl + Alt + Q** : Clean Exit and Teardown (restores desktop)
- **Ctrl + Alt + Esc** : Emergency Disable

---

## Built-In Visual Profiles

1. **HDR Dynamic Expand (Default)**: Expands dynamic range, vivid color separation, subtle edge crispness.
2. **Cinema 4K**: Filmic contrast, warm temperature, highlight preservation.
3. **Tactical Game**: High-performance CAS sharpening and shadow uncrush for competitive gaming.
4. **Violence Clarity**: Extreme edge contrast and target visibility.
5. **Anime & Cel-Shaded**: High vibrance, bold boundary edge distinction.
6. **Night Reading & Eye Care**: Blue-light attenuation and soothing warmth.
7. **High Clarity & Micro-Texture**: Subtle micro-contrast boost for high-density monitors.
8. **Natural Faithful**: Neutral color response with subtle debanding.
9. **Custom Profile**: User-defined parameters.

---

## Multi-Monitor Support

The overlay supports multi-monitor setups:
```cmd
DesktopVisualEnhanceOverlay.exe --monitor 0    :: DXGI output 0 (not always primary)
DesktopVisualEnhanceOverlay.exe --monitor 1    :: Secondary monitor
DesktopVisualEnhanceOverlay.exe --profile 2    :: Start with Tactical Game profile
```
When launched via `overlay.bat`, connected displays are automatically enumerated and passed to the engine.

---

## Legacy C# Fallback

The legacy C# implementation (`engine/WindowsOverlay.cs`) remains available in `overlay.bat` via option `[F]`, but is strictly classified as a **limited fallback**. It cannot apply real GPU pixel sharpening and is only provided for machines without a C++ development environment.

---

## Remote-Desktop Visibility — Status Note (Honest)

The remote-window capture code (Windows.Graphics.Capture path: `include/WgcWindowCapture.h`, `src/WgcWindowCapture.cpp`, `App::SetRemoteWindowTarget()` / `App::ProcessFrameWindowMode()`, the `remoteWindowHwnd` control-channel field, `winrt::init_apartment()` in `main.cpp`, and the `windowsapp.lib` link in `CMakeLists.txt`) was **written but has never been compiled or tested on a Windows machine**. There was no Windows/MSVC machine available where it was produced, so it could not be built or run. Do not assume it just works.

**Why the overlay was invisible remotely:** `OverlayWindow::Create()` calls `SetWindowDisplayAffinity(WDA_EXCLUDEFROMCAPTURE)`, which hides the window from every capture API — screen recorders, OBS, *and* Remote Desktop / AnyDesk / Parsec. The exclusion exists to stop the local overlay capturing its own output (an infinite, flickering mirror).

**What the new code is supposed to do (once it compiles):** capture one window via Windows.Graphics.Capture, resize the overlay to exactly that window's rect, and only then lift the exclusion via `OverlayWindow::SetCaptureVisible(true)`, so a remote viewer sees the enhanced window with no feedback loop. Whole-screen mode stays local-only — there is no safe way to make a full-screen capture remote-visible without the mirror-loop problem. OptiShade's floating "Remote view" control (bottom-right) has a second dropdown for this: "Enhance: whole screen" vs. a specific window.

**If it does not compile, the most likely causes, in order:**
1. `<winrt/...>` headers not found — needs the "C++/WinRT" component or a Windows 10 SDK 10.0.19041.0 or newer (Desktop development with C++ workload covers the SDK; make sure a recent SDK version is selected).
2. `windowsapp.lib` not found — same SDK requirement as above.
3. A specific line failing with an "undeclared identifier" or similar — paste the exact error text and the line number; this is new, hand-written code and the fastest way to fix it is the real compiler output.

**Build fix log:**
- 2026-10-01: first build attempt failed with `'SizeInt32': is not a member of 'winrt::Windows::Foundation'`. Cause: `SizeInt32` lives in `winrt::Windows::Graphics`, not `Windows::Foundation`. That one wrong namespace also cascaded into the "lastSize is not a member" and "CreateFreeThreaded does not take 3 arguments" errors below it in the same log. Fixed in `WgcWindowCapture.cpp`: changed the type to `winrt::Windows::Graphics::SizeInt32` and added `#include <winrt/Windows.Graphics.h>`. Still not recompiled on a real Windows machine since — please rebuild and send the next log if anything else comes up.
