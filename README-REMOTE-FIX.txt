OptiShade native overlay - remote desktop fix (section 1-5 engine)
====================================================================
STATUS: written, NOT compiled or tested. There is no Windows/MSVC machine
available where this was produced, so it could not be built or run. Please
run build.bat and tell me the EXACT compiler output if it fails - it will
be fixed immediately. I'm saying this plainly instead of claiming it just
works, because I have no way to verify that from here.

WHY THE OVERLAY WAS INVISIBLE REMOTELY
  OverlayWindow::Create() calls SetWindowDisplayAffinity(WDA_EXCLUDEFROMCAPTURE).
  That hides the window from EVERY capture API - screen recorders, OBS, AND
  Remote Desktop/AnyDesk/Parsec. It has to be excluded while it covers the
  whole screen, or Desktop Duplication would capture the overlay's own output
  and feed it back into itself every frame (an infinite, flickering mirror).

WHAT WAS ADDED (all additive - the existing whole-screen path is untouched
when no window is selected)
  include/WgcWindowCapture.h, src/WgcWindowCapture.cpp
    Captures ONE window via Windows.Graphics.Capture (WGC) - the same
    Windows API family used for single-window capture.
  App::SetRemoteWindowTarget() / App::ProcessFrameWindowMode() (App.cpp/.h)
    New path: resizes the overlay to exactly the target window's rect, then
    - only once it no longer covers the whole screen - calls the new
    OverlayWindow::SetCaptureVisible(true), which lifts the exclusion. A
    remote viewer then sees the enhanced window with no feedback loop,
    because the overlay is no longer capturing (or covering) the whole
    desktop, just that one window.
  ControlChannel: new "remoteWindowHwnd" command field (0 = whole screen).
  CMakeLists.txt: new source/header, links windowsapp.lib (needed for the
    Windows.Graphics.Capture activation factory).
  main.cpp: added winrt::init_apartment() (required once per process for
    any WinRT API call; the rest of the engine is unaffected by it).

HOW TO USE IT (once it compiles)
  Opti-Shade's floating "Remote view" control (bottom-right) now has a
  second dropdown: "Enhance: whole screen" vs. a specific window. Pick a
  window to make sections 1-5's enhancement visible over Remote Desktop/
  AnyDesk/Parsec for that window. Whole screen stays local-only, same as
  before - there is no safe way to make a full-screen capture remote-visible
  without the mirror-loop problem above.

IF IT DOES NOT COMPILE
  Most likely causes, in order:
    1. <winrt/...> headers not found - needs the "C++/WinRT" component or a
       Windows 10 SDK 10.0.19041.0 or newer installed via the Visual Studio
       Installer (Desktop development with C++ workload already covers the
       SDK; make sure a recent SDK version is selected).
    2. windowsapp.lib not found - same SDK requirement as above.
    3. A specific line failing with an "undeclared identifier" or similar -
       paste the exact error text and the line number; this is new, hand-
       written code and the fastest way to fix it is the real compiler output.

BUILD FIX LOG
  2026-10-01: first build attempt failed with
    "'SizeInt32': is not a member of 'winrt::Windows::Foundation'"
  Cause: SizeInt32 (the type GraphicsCaptureItem::Size() and
  Direct3D11CaptureFrame::ContentSize() return) lives in the
  winrt::Windows::Graphics namespace, not Windows::Foundation. That one wrong
  namespace also cascaded into the "lastSize is not a member" and
  "CreateFreeThreaded does not take 3 arguments" errors below it in the same
  log - all from the same root cause. Fixed in WgcWindowCapture.cpp: changed
  the type to winrt::Windows::Graphics::SizeInt32 and added
  #include <winrt/Windows.Graphics.h>. Still not recompiled on a real
  Windows machine since - please rebuild and send the next log if anything
  else comes up.
