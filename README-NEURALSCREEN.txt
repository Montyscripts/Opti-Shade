OptiShade + NeuralScreen (section 6)
====================================

WHAT CHANGED
  Added only (nothing removed from Opti-Shade):
    src/components/NeuralScreenSection.tsx   new 6th section with all sliders
    src/components/ParameterControls.tsx     +1 import, +1 line rendering section 6
    src/types.ts                             +1 interface at the end
    neuralscreen-bridge.cjs / neuralscreen-preload.cjs   new (launch + live control)
    main.cjs / preload.cjs                   +1 line each
    neuralscreen-overlay/                    patched NeuralScreen .py files
    Setup-NeuralScreen.bat                   one-time copy of NeuralScreen into neuralscreen/

INSTALL
  1. Replace your Opti-Shade folder contents with this folder (or copy it over).
  2. Run Setup-NeuralScreen.bat once. It finds your NeuralScreen folder or
     neuralscreen-v1_6_0-full.zip, or you can drag either onto the .bat.
  3. Start Opti-Shade normally. Open settings section "6. NeuralScreen" and flip the switch.

CONTROLS
  Profile, Intensity, Local Tone, Local Structure, Skin Structure, Processing
  Resolution, Before/After wipe - all live while it runs. Closing Opti-Shade
  closes NeuralScreen too. Log: %LOCALAPPDATA%\OptiShade\neuralscreen\neuralscreen.log

BRANDING
  The @perseval_BLR label, the project-page/Help link and the channel link are
  removed from the NeuralScreen menu. NeuralScreen\LICENSE is MIT and requires
  the copyright notice to stay with the software, so that file is kept.

PERFORMANCE
  NeuralScreen runs a neural network on your RTX GPU every frame. If it lags:
  lower "Processing Resolution" (default here is 50%), use a lighter profile,
  and do not run Opti-Shade's own overlay at the same time - both capture the screen.
  Needs an NVIDIA RTX 30/40/50 card. Do not use in online games with anti-cheat.

REMOTE DESKTOP FIX
  Cause: the panel was flagged "exclude from capture" (WDA_EXCLUDEFROMCAPTURE), which
  hides it from Remote Desktop, AnyDesk, Parsec, TeamViewer, Sunshine, OBS, etc.
  Fix: bottom-right "Remote view" selector. Auto (default) makes the panel visible
  while a remote session/app is detected; "Always visible" forces it; "Hidden from
  capture" restores the old behaviour. New files: remote-view.cjs, remote-view-preload.cjs.
  Note: the fullscreen NeuralScreen/native overlay must stay excluded from capture
  (otherwise it would re-capture itself), so a remote viewer sees the control panel
  and the normal desktop, not the enhanced picture. Control everything from OptiShade
  section 6 - the NeuralScreen in-overlay menu is not needed.

REMOTE-VISIBLE ENHANCEMENT (NeuralScreen)
  Whole-screen mode must hide the overlay from capture (or it would capture itself),
  so remote viewers cannot see it. Window mode lifts that, so in section 6 pick
  "Enhance (remote-visible)" -> your game/app window. Remote viewers then see the
  enhanced window. Choose "Whole screen" to go back to local-only full-screen mode.
  The window must not be minimized. Opti-Shade's own native overlay (sections 1-5)
  has no window-capture mode yet, so it still cannot be seen remotely.

NO MORE SEPARATE NEURALSCREEN APP ON SCREEN
  NeuralScreen used to add its own system-tray icon (the perseval_BLR logo)
  and its own taskbar button whenever it ran. Those are now suppressed
  whenever it's launched from Opti-Shade (section 6 is the only control
  surface). New file: optishade_bridge.NullTray / NullTaskbar, used from
  startup.py. If you ever run NeuralScreen on its own (not through Opti-
  Shade), its tray icon and taskbar button still appear as before.
