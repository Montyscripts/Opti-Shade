# OptiShade patch: can't interact with the screen while the overlay is on

## What was wrong

1. **Clicks never reached anything under the overlay.**
   The overlay window had `WS_EX_TRANSPARENT` but not `WS_EX_LAYERED`. On its
   own that does not make a window click-through for *other processes*, and
   `WM_NCHITTEST -> HTTRANSPARENT` only falls through to windows owned by the
   same thread. So the full-screen topmost overlay swallowed every click.
   (The earlier focus fixes only protected keyboard focus.)
2. **The OptiShade panel was hidden underneath the overlay.**
   The panel is excluded from capture, so the overlay's picture doesn't
   contain it, and the overlay sits above it. Once clicks pass through, you
   would be clicking on an invisible panel.

## What changed

| File | Change |
| --- | --- |
| `native-windows/src/OverlayWindow.cpp` | Adds `WS_EX_LAYERED` + `SetLayeredWindowAttributes(…, 255, LWA_ALPHA)` (fully opaque, input passes through). `SetClickThrough` keeps `WS_EX_LAYERED`. Failures of the layered/affinity calls are now reported via `OutputDebugString`. |
| `native-windows/src/D3D11Renderer.cpp` | Swap chain moves from flip-model to bit-blt (`DXGI_SWAP_EFFECT_DISCARD`), because layered windows can't use flip model. Removes the tearing flags (creation, `ResizeBuffers`, `Present`) which are flip-only. |
| `main.cjs` | While the overlay is presenting, the control panel is made always-on-top and raised so it stays visible and usable above the overlay; released when the overlay stops. |

## Apply

1. **Stop the running engine first** (`Ctrl+Alt+Q`, close OptiShade, or
   `taskkill /F /IM DesktopVisualEnhanceOverlay.exe`). Otherwise `build.bat`
   can't overwrite the .exe because it is in use.
2. Extract this zip over `C:\Users\Monty\Downloads\OptiShade`, keeping the
   folder structure.
3. Rebuild the engine (**required**; the .exe you have still has the bug):
   ```powershell
   cd C:\Users\Monty\Downloads\OptiShade\native-windows
   .\build.bat
   ```
   Expect `[SUCCESS] Real Direct3D 11 engine built successfully!`
4. Start as usual (`run_localhost.bat`, then `npm start`) and press
   **Enhance this screen**.

## Check it works

- Click a desktop icon / another app, drag a window, scroll, type in Notepad.
  All of it should work normally while the screen is enhanced.
- The OptiShade panel should stay visible on top; sliders change the screen live.
- Minimize the panel to see the whole enhanced screen. Restoring it from the
  taskbar brings it back on top.
- Panic button: `Ctrl+Alt+Esc` (bypass) or `Ctrl+Alt+Q` (quit engine).

## If something is off

- **Overlay shows nothing / black:** run Sysinternals DebugView and look for
  lines starting with `[OptiShade]`.
- **Mirror / tunnel effect:** `SetWindowDisplayAffinity` failed (needs Windows
  10 version 2004 or later). DebugView will show it.

## Notes

- The panel-on-top behaviour only applies to the Electron app (`npm start`).
  With standalone `overlay.bat` there is no panel, and only fix #1 matters.
- Bit-blt presentation has slightly more latency than flip model and there is
  no tearing option. HDR output (flip-only) was never enabled, so nothing is lost.
