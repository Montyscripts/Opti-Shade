==============================================================================
   OPTISHADE REAL DIRECT3D 11 DESKTOP VISUAL ENHANCEMENT OVERLAY
   Zero-Copy GPU Desktop Capture & Contrast-Adaptive Sharpening (CAS)
==============================================================================

WHAT MAKES THE REAL D3D11 OVERLAY DIFFERENT?
------------------------------------------------------------------------------
The real Direct3D 11 native engine (DesktopVisualEnhanceOverlay.exe) does NOT
rely on display gamma ramps or tint tricks.

Instead, it operates as a true high-performance graphics pipeline:
 1. Uses DXGI Desktop Duplication to acquire the live desktop frame directly
    into GPU VRAM with ZERO CPU roundtrips (sub-millisecond latency).
 2. Applies Contrast-Adaptive Sharpening (AMD CAS 5-tap anti-ringing kernels)
    and gradient debanding directly to screen pixels.
 3. Runs full filmic color grading, S-curve contrast expansion, and 3D LUT
    tone mapping via Direct3D 11 HLSL pixel shaders.
 4. Renders on an always-on-top, click-through overlay with anti-looping
    protection (WDA_EXCLUDEFROMCAPTURE), meaning 100% full mouse and keyboard
    pass-through to games and desktop applications.

==============================================================================
HOW TO GET THE REAL D3D11 OVERLAY WORKING (STEP-BY-STEP)
==============================================================================

STEP 1: Install Visual Studio 2022 Community (Free)
   * Download from: https://visualstudio.microsoft.com/vs/community/
   * In the Visual Studio Installer, ensure the workload:
     [x] "Desktop development with C++"
     is checked! (This includes the MSVC C++ compiler and Windows 10/11 SDK).

STEP 2: Install CMake
   * Option A (Fastest via Terminal / PowerShell):
       winget install Kitware.CMake
   * Option B (Official Installer):
       Download from https://cmake.org/download/
       (IMPORTANT: check "Add CMake to system PATH" during installation)
   * Option C (Visual Studio Installer):
       In Visual Studio Installer under "Desktop development with C++",
       check "C++ CMake tools for Windows" in the right sidebar.

STEP 3: Compile the Engine
   * Double-click "native-windows\build.bat" (or select [B] in overlay.bat).
   * It will automatically detect CMake, configure the Visual Studio 2022
     generator, and compile the optimized Release x64 binary:
     build\Release\DesktopVisualEnhanceOverlay.exe
   * It also copies the executable and shaders directly to the project root.

STEP 4: Run the Overlay
   * Double-click "overlay.bat".
   * It will detect DesktopVisualEnhanceOverlay.exe and launch the real D3D11
     engine immediately!

==============================================================================
GLOBAL KEYBOARD SHORTCUTS (Active across all games & full-screen windows):
==============================================================================
 * [Ctrl + Alt + E]           : Toggle Enhancement ON / OFF instantly
 * [Ctrl + Alt + Right/Left]  : Cycle Next / Previous Visual Profile (1-9)
 * [Ctrl + Alt + R]           : Reset to Default Balanced Profile
 * [Ctrl + Alt + Q]           : QUIT Overlay & restore desktop cleanly
 * [Ctrl + Alt + Esc]         : Emergency disable

==============================================================================
BUILT-IN VISUAL PROFILES:
==============================================================================
 [1] HDR Dynamic Expand (Default - Rich contrast, vibrant clarity)
 [2] Cinema 4K (Warm filmic tone, high dynamic range)
 [3] Tactical Game (Contrast-Adaptive Sharpening + shadow uncrush)
 [4] Violence Clarity (Aggressive edge enhancement & weapon visibility)
 [5] Anime & Cel-Shaded (Vivid edge separation & saturated pigments)
 [6] Night Reading & Eye Care (Blue-light attenuation & soothing warmth)
 [7] High Clarity & Micro-Texture (Precision edge details)
 [8] Natural Faithful (Neutral balanced tone)
 [9] Custom Saved Profile (custom_profile.json)

==============================================================================
LIMITED C# FALLBACK ENGINE (LAST-RESORT ONLY)
==============================================================================
If you do not have Visual Studio or CMake installed yet, overlay.bat provides
a limited C# fallback (WindowsOverlay.exe) by pressing [F].
  * NOTICE: This fallback engine is LOW QUALITY. It only adjusts Windows
    gamma ramps and cannot perform real GPU pixel sharpening (CAS) or DXGI
    desktop duplication.
  * For real visual clarity and edge sharpening, follow the 4 steps above
    to compile the real D3D11 engine!

==============================================================================
OPTIONAL LOCALHOST WEB STUDIO:
==============================================================================
- The Web Studio is completely OPTIONAL.
- You do NOT need to run it just to use the overlay and cycle presets.
- If you want the visual web comparison wipe-slider and parameter inspection:
  * Double-click "run_localhost.bat".
  * Starts local server on http://localhost:3000 and opens your browser.

==============================================================================
CLEAN EXIT & TEARDOWN:
==============================================================================
When you press [Q] in overlay.bat or [Ctrl + Alt + Q]:
 - The D3D11 overlay swapchain and DXGI duplication are cleanly closed.
 - Zero background services or persistent processes remain running.
 - Your desktop is instantly restored to its pristine original state.
==============================================================================
