# OptiShade — native overlay patch

Extract this over `C:\Users\Monty\Downloads\OptiShade`, keeping the folder
structure. Every file here replaces an existing one except the three new ones
marked NEW.

```
OptiShade\
  index.html                                   (stray <script> removed)
  main.cjs                                     (overlay process control + picker)
  preload.cjs                              NEW (was preload.js — see note below)
  src\App.tsx                                  (mounts the overlay control bar)
  src\components\NativeOverlayBar.tsx      NEW
  src\utils\nativeOverlay.ts               NEW
  native-windows\CMakeLists.txt                (builds ControlChannel.cpp)
  native-windows\include\App.h
  native-windows\include\CaptureManager.h
  native-windows\include\ControlChannel.h  NEW
  native-windows\src\App.cpp
  native-windows\src\CaptureManager.cpp
  native-windows\src\ControlChannel.cpp    NEW
  native-windows\src\OverlayWindow.cpp
  native-windows\src\ShaderPipeline.cpp
  native-windows\shaders\Common.hlsli
  native-windows\shaders\ColorGradingPS.hlsl
  native-windows\shaders\AdaptiveSharpenPS.hlsl
  native-windows\shaders\ClarityPS.hlsl
```

## After extracting

1. **Delete the old `preload.js`** in the OptiShade root. `package.json` sets
   `"type": "module"`, so a preload named `.js` is parsed as an ES module,
   `require` is undefined, and the preload fails to load without any error
   message. That is why the earlier override never ran. `preload.cjs` works.

2. **Rebuild the engine.**

   ```powershell
   cd C:\Users\Monty\Downloads\OptiShade\native-windows
   .\build.bat
   ```

   Expect `[SUCCESS] Real Direct3D 11 engine built successfully!`.

3. **Start the dev server** (Terminal 1, leave it running):

   ```powershell
   cd C:\Users\Monty\Downloads\OptiShade
   .\run_localhost.bat
   ```

4. **Start OptiShade** (Terminal 2, normal PowerShell — not Administrator):

   ```powershell
   cd C:\Users\Monty\Downloads\OptiShade
   npm start
   ```

5. On the Viewport tab, press **Enhance this screen**.

Your real desktop is now being captured, graded on the GPU, and painted back on
top. Move the sliders and the screen changes as you drag them. Pick a different
screen from the dropdown to move the overlay to another monitor.

## Controls

| Action | Where |
| --- | --- |
| Start / stop enhancing | "Enhance this screen" button |
| Choose which monitor | Dropdown next to the button |
| Adjust effects live | Any slider in Parameter Controls |
| Bypass effects | `Ctrl + Alt + E` |
| Quit the engine | `Ctrl + Alt + Q`, or close OptiShade |

## How the control channel works

The UI and the engine talk through two small files in
`%LOCALAPPDATA%\OptiShade`:

- `command.ini` — written by Electron (atomically), polled by the engine ~25×/sec
- `status.ini` — written by the engine, read by Electron twice a second

If something looks stuck, open that folder: `command.ini` shows exactly what the
UI last sent, and `status.ini` shows what the engine thinks it is doing
(`running`, `enabled`, `presenting`, `fps`, monitor list).

## Notes and limits

- **Exclusive fullscreen games** bypass the desktop compositor, so Desktop
  Duplication cannot see them and the overlay cannot draw over them. Borderless
  windowed mode works.
- **The OptiShade window itself** is hidden from capture on both sides
  (`setContentProtection` in Electron, `WDA_EXCLUDEFROMCAPTURE` in the engine),
  which is what prevents the infinite-mirror effect.
- **UAC prompts** suspend duplication; the engine re-arms itself automatically
  twice a second once the secure desktop goes away.
- **3D LUTs** still apply in the in-app preview only. The native path needs a
  `.cube` uploaded through `ShaderPipeline::Upload3DLut`, which is not wired to
  the UI yet.
- The in-app **Live Capture** preview is still there and still works; it is now
  clearly labelled as a preview. You do not need it when the native overlay is
  running.
