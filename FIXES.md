# Opti-Shade — Fixes Applied (Dec 15, 2026)

Thorough review of the public repo, fixes applied, packaged as a fixed
version. Structure and README are unchanged. This file lists what changed
and what is still known-open, so a reviewer can see the work at a glance.

Verified on Linux with `npm run typecheck` (clean), `npm run lint`
(clean) and `npm run build` (clean). The native C++/HLSL changes were
verified by careful code re-reading only — they were **not** compiled on
Windows, so run `native-windows\build.bat` on a Windows machine as the
final check before shipping.

## Security

- **Electron renderer locked down (`main.cjs`, `preload.cjs`,
  `remote-view-preload.cjs`).** The window ran with Node integration ON
  and context isolation OFF while loading Google Fonts, user video URLs
  and imported profile JSON — any script in the renderer was full code
  execution as the user. Now: Node integration OFF, context isolation ON,
  all privileged work behind the preload/IPC bridge. The UI no longer
  loads from `http://localhost:3000` unconditionally; production loads the
  built `dist/index.html`, and the dev server is used only with opt-in
  `OPTISHADE_DEV=1` / `--dev` after verifying it serves our page.
- **Status poller (`main.cjs`).** `pushStatus()` re-read every head's
  `status.ini` three times per 500 ms tick on the main thread. Now one
  read per head per tick, parsed once, flags derived from the results.

## Native engine (C++20 / D3D11 / HLSL)

- **HDR path fixed end to end.** `sourceIsLinear` was never written, so
  the linear-to-sRGB conversion fired randomly per frame on the on-disk
  shader path while the embedded shader ignored the flag entirely.
  Capture now queries the real output colour space (`IDXGIOutput6`)
  instead of hardcoding SDR, offers a float format on HDR desktops,
  refines the flag per frame from the acquired texture format, and the
  flag is written every frame with both shader paths agreeing. HDR
  *output* stays impossible by design (flip-model swap chains don't work
  on layered click-through windows); HDR *capture* is now detected and
  converted to sRGB in-shader.
- **Settings reset fixed (`ControlChannel.cpp`).** The poll started from
  library defaults, so moving one slider silently reset every other
  setting. The poll now seeds from the live settings and merges only the
  keys present in the command file.
- **Monitor-switch race fixed.** The duplication interface is now
  released (outstanding frame first) before the object is reset.
- **Unchecked DXGI chain fixed.** Device/adapter/factory calls are now
  checked with a graceful init abort instead of dereferencing unchecked.
- **Remote-window capture use-after-free fixed.** Closed flag is atomic,
  capture object held by `shared_ptr`, Closed handler captures a
  `weak_ptr`.
- **Swapchain resize / present fixed.** Render targets are unbound before
  `ResizeBuffers`, the result is checked with a restore-on-failure path;
  `EndFrame` returns success/failure and device-removed triggers a
  `RecoverDevice()` path instead of black-screening forever.
- **Shader inputs clamped on ingest.** Every numeric key from the
  control channel is finite-checked and range-clamped (gamma 0.2–3.0,
  tone ±100, sharpen/clarity 0–1, …); gamma is also guarded at upload.
- **Hotkey failures now logged** instead of silent; init fails visibly.
- **ProfileManager is real now.** Load/save were stubs returning success
  while doing nothing. Real JSON load/save (atomic write via `.tmp` +
  rename), built-ins as fallback, custom profiles persist.
- **Profiler throttled.** GPU timestamp queries sampled every 4th frame
  with non-blocking `GetData`; VRAM queried at most every 60 frames.
- **Per-frame COM queries cached** (adapter, immediate context, capture
  SRVs created once and reused).
- **Constant buffers mapped once per frame** (dead double-map removed;
  uniform uploads skipped entirely when nothing changed).
- **Frame pacing added** from the monitor's real refresh rate.
- **C# fallback fixed:** save-custom combo index, shared-DC release API,
  tray-icon handle leak, CWD-relative profile paths, tuning value reset
  on every slider read, plus sliders no longer routed through
  `ApplyProfile(8)` (which overwrote them from the saved file on every
  move).
- **LUT feature deleted (not wired).** The 3D LUT shader was never
  compiled or bound, the upload path never called, the parser had no
  callers, and the on-disk shader would not have compiled (duplicate
  resource declarations, wrong sampler slot, missing half-texel offset).
  Deleted: `Lut3DPS.hlsl`, `CubeLutParser.h/.cpp`, `Upload3DLut`, LUT
  fields (CB slots kept as `reservedLut0/1` padding so the layout is
  unchanged). The WebGL preview's parametric film-look presets still
  work and are now labelled preview-only. The dead `.cube` generator
  validation and parsed-and-ignored domain min/max died with the parser.

## Profile system — one canonical list

The launcher (9 profiles), the C# fallback (9), the C++ engine (5) and
the web studio (8) all disagreed on order, names and count — and the
engine ignored the launcher's `profile` key entirely. Fixed:

- **One canonical order everywhere:** HDR Dynamic Expand (default),
  Cinema 4K, Default Balanced, Tactical Game, Anime & Cel-Shaded,
  Night Reading & Eye Care, High Clarity & Micro-Texture, Natural
  Faithful (Neutral). Custom Profile is index 8 when one has been saved.
- **Engine now honours `profile=N`.** `ControlChannel` parses the key,
  `App` applies it via `ProfileManager` (out-of-range ignored + logged),
  clearing the live-settings override like the hotkey switches do.
- **C++ built-ins reordered** to the canonical order and the three
  web-only presets ported in (values are the native-bridge equivalents
  of the web preset values). `default_profiles.json` rebuilt from the
  C++ defaults + overrides (8 profiles, all fields explicit,
  `activeProfile` is now HDR Dynamic Expand).
- **Launcher keys 3/4 labels were swapped** relative to the C#
  fallback — fixed (key 3 is Default Balanced, key 4 Tactical Game).
  Reset banner now says HDR Dynamic Expand (index 0 is the default in
  both engines). The C# fallback's display names were renamed to match
  (`Default Balanced`, `Tactical Game`, `HDR Dynamic Expand`).
- **Launcher exe search fixed:** it looked for a repo-root exe the
  build no longer creates and missed the `native-windows\` copy the
  build does create. Search list corrected.
- **Web studio renamed** `Tactical Games` → `Tactical Game`,
  `HDR Dynamic Expand Default` → `HDR Dynamic Expand` (including the
  five hardcoded display-name overrides in App/ProfilesPanel/
  SettingsModal/ViewportComparison and the localStorage migration).

## Frontend (React / WebGL preview)

- **Render loop no longer restarts every frame** (loop inputs and FPS
  callback in refs; effect created once).
- **Parameter panel double updates merged** into single updates
  (section master toggle, vignette/grain sliders).
- **Capture streams stopped properly** on source switch/upload/unmount,
  with blob URLs revoked when replaced.
- **Sharpener divide-by-zero clamped** (WebGL; the identical HLSL bug
  was fixed in the native shader too) and sharpen strength clamped on
  upload.
- **Vignette `smoothstep` edges corrected** (was reversed = undefined
  behaviour per spec).
- **WebGL destroy frees all GPU resources**; upload early-returns on
  zero-size images; unused source-resolution uniform removed.
- **Cinema toggle only flips state when fullscreen actually succeeds.**
- **Split mode 1 implemented** (true side-by-side) instead of removed.
- **Exit modal state resets** on reopen; Settings modal persists
  monitor/click-through choices; hotkey modal re-syncs on open so the
  second save no longer clobbers the first; start/stop can't leave the
  UI permanently busy; clipboard copy reports real success/failure;
  Header Settings button opens Settings (not Hotkeys); save-profile
  update path no longer creates duplicates; monitor cycling handles a
  missing current monitor; remote-view toggle appears when the preload
  loads late.
- **Typing/dead-code cleanup:** `as any` casts replaced with proper
  types, `NodeJS.Timeout` → `ReturnType<typeof setTimeout>`, unused
  imports/props/state removed, font tokens moved to Tailwind v4 `@theme`,
  hardcoded "Total: 0.52 ms" badge now shows the live measurement,
  static benchmark data hoisted out of render.
- **`DisplayMediaStreamOptions` type error fixed** with an extended
  constraint type for the Chrome-only capture options.

## Launchers, build, packaging

- **`overlay.bat`:** profile keys 6–9 off-by-one fixed (key N → index
  N−1); launcher now writes to `%LOCALAPPDATA%\OptiShade\command.ini`,
  the file the C++ engine polls (still writes the legacy file for the
  C# fallback); parent-PID now points at the launcher itself, not a
  dead helper; restore/cleanup report honestly when nothing ran.
- **`run_localhost.bat`:** "Bat To Exe Converter" header stripped;
  port 3000 is warn-only (never kills the listener); shutdown kills
  only the dev server it started (tracked PID), not all `node.exe`;
  gamma reset is real now (GDI ramp, honest success/failure); dead
  PowerShell-server references removed.
- **`Rebuild_And_Start_OptiShade.bat`:** hardcoded dependency-version
  restore snippet removed; runs `npm run build` before `npm start`.
- **`native-windows\build.bat`:** generator selected explicitly via
  `vswhere`; CMake cache wiped only with `/clean`; exe copied WITH its
  shaders to `native-windows\`; repo-root copies removed (they
  recreated the stale root `shaders\` tree); blocking pause is opt-in.
- **Installer:** VCRedist added (skipped when the runtime is already
  present).
- **Project ZIP export fixed:** whole-folder globs plus a required-paths
  check — the export now refuses to download instead of claiming a
  broken ZIP is "100% complete".
- **Repo hygiene:** `.gitignore` deduplicated; dead `.env.example`
  deleted; `custom_profile.json` replaced with a valid export-format
  profile; `README-REMOTE-FIX.txt` folded into
  `native-windows/README.md`; root `shaders/` tree deleted (the build
  used the `native-windows/shaders/` copy; the root copy had drifted).
- **Dependencies updated** (verified against npm Dec 15, 2026):
  lucide-react 1.92.0, vite 8.4.4 (now a devDependency), react/react-dom
  19.3.1, Electron 45.7.0, @vitejs/plugin-react 6.3.1,
  @tailwindcss/vite 4.3.5, jszip 3.10.2 (already current).
  **TypeScript added** (`^5.9.2`) with `typecheck` (`tsc --noEmit`),
  `lint` and `build` scripts; `package-lock.json` regenerated.

## Known open items (not fixed here)

- **No Windows compile/run verification.** Native changes were verified
  by re-reading only. Run `native-windows\build.bat` and the Electron
  app on Windows before shipping; the batch/PowerShell fixes are
  text-verified only.
- **HotkeyModal is unreachable from any UI.** Nothing sets
  `isHotkeyModalOpen` — the Settings modal's Hotkeys tab is the live
  path. Decide whether to wire an opener for it or remove it.
- **`DesktopLaunchBanner` is defined but never rendered.** Left in
  place; remove it or wire it up.
- **Threshold scale caveat.** The TS slider values for sharpen/clarity
  thresholds (12 / 15 / 14) have no clean native equivalent — the
  WebGL shader, the native bridge and the HLSL shader each scale them
  differently. The ported C++ profiles use the bridge-equivalent values
  (0.14 / 0.15); treat them as starting points, not gospel.
- **Old `default_profiles.json` on existing installs.** A user with a
  pre-fix config file keeps the old 5-profile order until a custom
  profile is saved (which rewrites the file). Fresh clones ship the
  new 8-profile file.
- **Bundle size warning.** `vite build` warns the JS chunk is ~1.4 MB
  (mostly the embedded native-source strings for the code viewer).
  Consider lazy-loading the code viewer.
- **`vc_redist.x64.exe` is not in the repo.** Place it next to
  `installer.iss` before building the installer (download link is in
  a comment in the `.iss`).

## Use the fixed version

```bat
npm install
npm run build
npm start
```
Or launch `overlay.bat` (builds the engine with
`native-windows\build.bat` if needed). Typecheck with
`npm run typecheck`, lint the main-process files with `npm run lint`.

---

# Update — Settings Rebuild (Dec 18, 2026)

The settings panel was audited control-by-control and rebuilt into six
plain sections. Verified on Linux with `npm run typecheck` (clean),
`npm run lint` (clean), `npm run build` (clean) and the new
`npm run check:settings` trace (**1064 assertions, all passing**). As
before, the native C++/HLSL was **not** compiled on Windows — run
`native-windows\build.bat` there as the final check, then eyeball the
new controls live.

## Audit findings (what was dead or misleading)

- **Bloom was a fake native control.** The UI sent `bloomEnabled` /
  `bloomIntensity` to the engine, which parsed and stored them — but no
  constant buffer or shader ever consumed them. Bloom only ever existed
  in the WebGL preview. It is now labelled "(preview only)", and the
  bridge no longer sends it to the engine.
- **The depth-stop overlay was silently preview-only** (no native field
  at all) while looking like a peer of the real controls. Now labelled
  "(preview only)" like the film-look presets already were.
- Everything else in the old panel traced clean: colour/tone, CAS,
  clarity, texture, dehaze, midtone punch, vignette, grain and deband
  all reach real uniforms in both pipelines.

## What was added (all real, both pipelines)

- **Intensity** — master blend. Native: end-of-pass blend in
  ColorGrading plus pre-scaling of the sharpen/clarity/texture/local-tone/
  skin strengths on upload. Preview: final mix against the source.
- **Local Tone** (Clarity pass) — local tone mapping from the bilateral
  blur's local luminance: dark neighbourhoods lift, bright ones settle.
- **HDR Tone** (ColorGrading pass) — filmic curve (`FilmicTone` in
  Common.hlsli) with a soft highlight shoulder.
- **Skin & Faces** — a soft skin-tone mask (`SkinMask` in Common.hlsli)
  weights **Skin Structure** (detail boost on skin), **Skin Smoothness**
  (blend toward the edge-preserving blur / detail suppression in the
  preview) and **Skin Warmth** (skin-only warm/cool shift).
- Constant buffers grew to fit: `CB_ColorEnhance` 96 → 112 bytes,
  `CB_Clarity` 16 → 32 bytes; C++ structs, HLSL cbuffers, file and
  embedded shader copies all kept in sync (the trace check proves it).
- The Clarity pass now also runs when only Local Tone / Skin controls
  are active (`needsClarity` in ShaderPipeline::Execute).

## Settings layout (six sections)

1. **Core** — Intensity, Exposure, Brightness, Contrast, Gamma,
   Saturation, Vibrance.
2. **Tone — Neural-style** — Local Tone, HDR Tone, Shadow Detail,
   Highlight Softening, Blacks, Whites, Midtone Punch, Dehaze.
3. **Structure — Neural-style** — Local Structure (clarity), Sharpening
   (CAS), Fine Detail (texture).
4. **Skin & Faces** — Skin Structure, Skin Smoothness, Skin Warmth.
5. **Color & Film Looks** — Hue Angle; film-look presets and bloom
   (preview only, labelled).
6. **Screen & Finish** — Temperature, Tint, Vignette, Film Grain,
   Debanding; depth-stop overlay (preview only, labelled).

## Presets

The app's one-click presets are now **Faithful, Natural, Cinematic,
Extreme, Video, Gaming, HDR Pop (default), Night / Eye Care** — each is
just a combination of the same sliders (the trace check asserts presets
only touch real keys). The native launcher's built-in list keeps its
existing names/order; its profiles gained values for the new controls
(HDR Dynamic Expand and Cinema 4K use HDR Tone/Local Tone, Tactical
Game uses Local Tone, etc.) in `ProfileManager.cpp` and
`default_profiles.json`.

## Honesty note

The "Neural-style" controls are modelled on NeuralScreen's user-facing
control model. They are classic shader math — **not** NVIDIA neural
rendering, and no neural network is involved. The README says so too.

---

# Update — Release v1.0.1 (Dec 22, 2026)

Release packaging of the Dec 18 settings rebuild. No app features or
settings behaviour changed in this pass; `package.json` version bumped
1.0.0 → 1.0.1 and the tree was re-verified and packaged as
`Opti-Shade-FIXED.zip` for release.

## What this release contains (from the Dec 18 settings rebuild)

- **Settings rebuilt into six sections** — Core; Tone — Neural-style;
  Structure — Neural-style; Skin & Faces; Color & Film Looks; Screen &
  Finish (full layout in the Dec 18 update above).
- **Presets** — Faithful, Natural, Cinematic, Extreme, Video, Gaming,
  HDR Pop (default), Night / Eye Care, each a combination of the same
  real controls.
- **Bloom honestly labelled preview-only** — it renders in the WebGL
  preview and is marked as such in the UI; it does not reach the native
  shader. The depth-stop overlay is likewise labelled preview-only.

## Verification

Re-run on the packaged tree: `npm run typecheck`, `npm run lint`,
`npm run build`, and `npm run check:settings` (settings traceability).
The native C++ engine was **not** compiled here — run
`native-windows\build.bat` on Windows as the final check before
shipping, as with previous releases.

## Installer packaging (Dec 22, 2026)
- Opti-Shade now ships like Lumin: one setup file a user just double-clicks. No Node, no commands, no compiling for the end user.
- New `make-installer.bat` (repo root) does the whole packaging job in one double-click: npm install, vite build, stages the compiled engine into `engine/`, then runs electron-builder.
- electron-builder (NSIS) config lives in package.json under "build": one-click install, per-user (no admin prompt), Desktop + Start Menu shortcuts named "Opti-Shade", output in `release/` as `Opti-Shade-Setup-<version>.exe`.
- The engine exe and its shaders ship as extraResources (`resources/engine/`); `main.cjs` now checks that packaged location first, then the old dev paths.
- `release/` and `engine/` are gitignored — they are built locally, never committed.

## Logo + README refresh (Dec 22, 2026)
- Caleb's own logo (monitor with shade blinds, made with Gemini) is now the project's logo: `assets/logo.png` (transparent), `assets/icon.png`, and a multi-size `assets/icon.ico`.
- The icon is wired everywhere it should be: the installer exe, the installed app, the desktop/Start Menu shortcuts, and the app window/taskbar (`main.cjs` BrowserWindow icon + electron-builder `win.icon`).
- README: logo at the top, Quick Start now leads with the one-click installer (with a SmartScreen note), the build-from-source steps moved under their own heading, and the stale "no installer yet" lines removed.

## Sources cleanup + logo removal (Dec 22, 2026)
- Caleb's call: the neon wordmark logo looked generic — removed everywhere (README header and window corner). The slats icon (assets/icon.png / icon.ico) stays as the one brand mark: installer, app, shortcuts, window corner.
- Sources are now only the three real ones: Live Capture, Video URL, Upload File. Removed the four generated test scenes (Desktop 4K, Cyberpunk, Cinematic Film, HDR Target), the sample-reel presets in the Video URL modal, the Capture Tips modal, and src/utils/testSources.ts (deleted).
- The stage now shows a plain "Choose a source below" hint until a source is actually loaded, instead of opening on a fake scene. Uploaded videos now register as Upload (not Video URL), and the playback/audio/seek controls key off whether the loaded source is really a video.

## In-app viewing cut + blank window icon (Dec 22, 2026)
- Caleb's call after seeing it live: Opti-Shade is an overlay for the user's real screen, not an in-app viewer. Live Capture and Upload File sources removed (handlers, buttons, and the getDisplayMedia constraints type went with them). Video URL is the only in-app source left, kept for tuning a look before applying it.
- Window corner icon is now a blank transparent image — no logo in the title bar, clean look. The slats icon still ships as the installer/app/shortcut icon (assets/icon.ico) and is no longer used as the window icon.

## Overlay-only cleanup (Dec 22, 2026)
- Caleb's call: OptiShade is an overlay for the real screen, not an in-app viewer. Video URL removed (the last in-app source), and with it the whole preview: WebGL pipeline (src/utils/webglShaderPipeline.ts deleted), canvas stage, split wipe, cinema mode, aspect controls, and the Sources bar.
- Preview-only settings removed everywhere (schema, defaults, UI, bridge, profile badges): film-look LUT presets, specular bloom, depth-stop overlay (9 keys). The settings trace was rewritten to the stronger contract — every remaining key traces UI -> bridge -> engine -> HLSL, and the removed keys are asserted absent. 922 checks, all passing.
- ViewportComparison is now a slim preset/profile bar plus an honest status card (enhancement live or off, active preset, master toggle). Dead main-process capture code removed (display-media handler, GET_SOURCES / SHOW_SOURCE_PICKER, screen-capture switches). DiagnosticsPanel's fake "measured" cards and latency bar removed (they were fed by the preview loop); its benchmark table is now labelled reference figures, not measurements.
- Window corner icon is a blank transparent image (assets/blank.png); the slats icon remains the installer/app/shortcut icon.

## Telemetry tab removed — final overlay-only state (Dec 22, 2026)
- The Telemetry tab is gone (Header tab, App route, DiagnosticsPanel.tsx deleted). Its numbers were a hardcoded table and an explainer — the native engine exposes no live telemetry feed, so an honest app doesn't fake one. If the engine ever reports real frame timings over the control channel, a telemetry view can come back wired to real data.
- Final state: three tabs (Live Tuning, Profiles, C++ Shaders), every settings control traces to the native engine (922-check trace), no preview, no fake or dead UI found in a final sweep.

## Blank window title (Dec 22, 2026)
- Caleb's call: the "OptiShade" text in the Windows title bar (from index.html's <title>) duplicated the in-app header. Window title is now blank — BrowserWindow title: '' plus an empty <title> in index.html. The app's own header still carries the name.

## Crash fix: overlay bar never received the params (Dec 22, 2026)
- Bug (pre-existing, exposed by the cleanup): App.tsx rendered <NativeOverlayBar> WITHOUT its required params prop, so Enhance/Turn-enhancement crashed with "Cannot read properties of undefined (reading 'intensity')" — paramsToNativeState got undefined. Fixed by passing params={params}; also removed a stray params prop on the status card, renamed the Section 5 header to "5. Color" (an earlier rename had only hit the tooltip title), and added a trace-check guard so the wiring can never silently break again.
- Single-monitor use confirmed by design: in local sessions the panel window is capture-protected (remote-view auto mode), so the overlay never enhances the panel itself — Alt-Tab between the panel and the enhanced app freely; Ctrl+Alt+E toggles enhancement globally. The status card now says so.

## One button + guaranteed desktop shortcut (Dec 22, 2026)
- Caleb's call: starting the overlay and toggling enhancement were two separate controls — confusing. Now there is ONE button: "Enhance this screen" starts the overlay with enhancement on; "Stop overlay" stops it and turns enhancement off. The app-level flag syncs from the button, and the status card is display-only (it now keys off the engine's real running state, not the flag). Ctrl+Alt+E remains a soft bypass while running.
- Desktop shortcut: the NSIS config already asked for one, but update-installs could skip recreating it. build/installer.nsh now runs a customInstall macro on every install that explicitly creates the Opti-Shade desktop shortcut.
